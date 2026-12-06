"""T02 · the demo account "technicien" signs in with its simple password.

The password is never written in a tracked file: it comes from the environment
variable T02_MDP_TECHNICIEN (those tests are skipped without it). Only the scrypt
hash is in backend/config/comptes.json.
"""

from __future__ import annotations

import os

import pytest

from hal.auth.accounts import AuthService, load_accounts
from hal.auth.sessions import SessionCodec
from hal.config import BACKEND_DIR

COMPTES = BACKEND_DIR / "config" / "comptes.json"
MDP = os.environ.get("T02_MDP_TECHNICIEN")
needs_password = pytest.mark.skipif(not MDP, reason="T02_MDP_TECHNICIEN absent")


@pytest.fixture
def services(services):
    services.auth = AuthService(load_accounts(COMPTES), SessionCodec(b"secret-de-test-t02-32-octets-min!", ttl_seconds=3600))
    return services


def login(client, who: str, password: str):
    return client.post("/auth/connexion", json={"identifiant": who, "mot_de_passe": password})


@needs_password
def test_technicien_signs_in_with_the_simple_password(client):
    response = login(client, "technicien", MDP)

    assert response.status_code == 200
    body = response.json()
    assert body["utilisateur"]["identifiant"] == "technicien"
    assert body["utilisateur"]["niveau"] == 2
    assert body["utilisateur"]["nom"].startswith("Quentin")
    assert client.get("/auth/moi").json()["utilisateur"]["identifiant"] == "technicien"


def test_a_wrong_password_is_refused(client):
    response = login(client, "technicien", "pas-le-bon-mot-de-passe")

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "IDENTIFIANTS_INVALIDES"


@needs_password
def test_the_simple_password_opens_no_other_account(client):
    for who in ("stagiaire", "referent", "admin"):
        response = login(client, who, MDP)
        assert response.status_code == 401, who
        assert response.json()["error"]["code"] == "IDENTIFIANTS_INVALIDES"


def test_the_other_accounts_keep_their_hash():
    accounts = load_accounts(COMPTES)

    assert list(accounts) == ["stagiaire", "technicien", "referent", "admin"]
    # Scheme, cost and the start of the salt: a changed hash would show here.
    assert accounts["stagiaire"].password_hash.startswith("scrypt$16384$8$1$NJvI3g4ZZWGy")
    assert accounts["referent"].password_hash.startswith("scrypt$16384$8$1$6qpd3kFSm5aG")
    assert accounts["admin"].password_hash.startswith("scrypt$16384$8$1$eDam+eRJPTpo")
