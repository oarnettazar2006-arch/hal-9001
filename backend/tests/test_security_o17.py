"""Security review O17: two sign-in findings, fixed and pinned by tests.

1. A session cookie with a non-ASCII character made hmac.compare_digest raise
   TypeError: every route reading the cookie answered 500 instead of
   "no session".
2. An unknown account was refused without any scrypt work, so its answer came
   back faster than a wrong password: the timing told which accounts exist.
"""

from __future__ import annotations

import pytest

from hal.auth import accounts as accounts_module
from hal.auth.accounts import Account, AuthService
from hal.auth.passwords import hash_password
from hal.auth.sessions import COOKIE_NAME, SessionCodec
from hal.errors import ApiError

SECRET = b"secret-de-test-o17-32-octets-min"


@pytest.fixture
def services(services):
    account = Account(
        identifiant="stagiaire", nom="Stagiaire", role="stagiaire", niveau=1, password_hash=hash_password("mdp-stagiaire")
    )
    services.auth = AuthService({"stagiaire": account}, SessionCodec(SECRET, ttl_seconds=3600))
    return services


@pytest.mark.parametrize("token", ["abc.é", "été.abc", "a.☃"])
def test_non_ascii_cookie_reads_as_no_session(token):
    assert SessionCodec(SECRET, ttl_seconds=60).read(token) is None


def test_non_ascii_cookie_never_gives_a_server_error(client):
    # A browser or a script may send any Latin-1 byte in a cookie.
    headers = {"cookie": f"{COOKIE_NAME}=abc.é".encode("latin-1")}
    response = client.get("/auth/moi", headers=headers)
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "SESSION_INVALIDE"


def test_unknown_account_runs_the_same_scrypt_check(monkeypatch, services):
    checked: list[str] = []
    real = accounts_module.verify_password

    def spy(password: str, encoded: str) -> bool:
        checked.append(encoded)
        return real(password, encoded)

    monkeypatch.setattr(accounts_module, "verify_password", spy)
    auth = services.auth
    for identifiant in ("inconnu", "stagiaire"):
        with pytest.raises(ApiError) as refused:
            auth.login(identifiant, "mauvais")
        assert refused.value.code == "IDENTIFIANTS_INVALIDES"
    # One scrypt check per attempt, known account or not, with the same cost.
    assert len(checked) == 2
    assert checked[0].split("$")[:4] == checked[1].split("$")[:4]


def test_valid_cookie_still_signs_in(client):
    assert client.post("/auth/connexion", json={"identifiant": "stagiaire", "mot_de_passe": "mdp-stagiaire"}).status_code == 200
    assert client.get("/auth/moi").json()["utilisateur"]["identifiant"] == "stagiaire"
