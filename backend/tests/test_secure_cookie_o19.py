"""O19: the session cookie is Secure over HTTPS, before going online on Vercel.

HAL_SESSION_SECURE_COOKIE empty: automatic (Secure when x-forwarded-proto says
https, as on Vercel and through the Next.js relay); 1: always; 0: never.
Over plain HTTP on localhost, sign-in still works.
"""

from __future__ import annotations

import pytest

from hal.auth.accounts import Account, AuthService
from hal.auth.passwords import hash_password
from hal.auth.sessions import COOKIE_NAME, SessionCodec
from hal.config import Settings

SECRET = b"secret-de-test-o19-32-octets-min"
CREDENTIALS = {"identifiant": "stagiaire", "mot_de_passe": "mdp-stagiaire"}
HTTPS = {"x-forwarded-proto": "https"}


def _auth(secure_cookie: bool | None) -> AuthService:
    account = Account(
        identifiant="stagiaire", nom="Stagiaire", role="stagiaire", niveau=1, password_hash=hash_password("mdp-stagiaire")
    )
    return AuthService({"stagiaire": account}, SessionCodec(SECRET, ttl_seconds=3600), secure_cookie=secure_cookie)


def _set_cookie(response) -> str:
    values = [v for k, v in response.headers.multi_items() if k.lower() == "set-cookie"]
    assert len(values) == 1, values
    assert values[0].startswith(f"{COOKIE_NAME}=")
    return values[0]


def _is_secure(header: str) -> bool:
    return "secure" in [part.strip().lower() for part in header.split(";")]


@pytest.mark.parametrize(
    ("forced", "headers", "secure"),
    [
        (None, {}, False),  # automatic, local HTTP: no Secure, sign-in works
        (None, HTTPS, True),  # automatic, behind Vercel (or the relay) over HTTPS
        (None, {"x-forwarded-proto": "https, http"}, True),  # first proxy hop wins
        (None, {"x-forwarded-proto": "http"}, False),
        (True, {}, True),  # HAL_SESSION_SECURE_COOKIE=1 forces it, even over HTTP
        (False, HTTPS, False),  # HAL_SESSION_SECURE_COOKIE=0 turns it off, even over HTTPS
    ],
)
def test_login_cookie_secure_flag(client, services, forced, headers, secure):
    services.auth = _auth(forced)

    response = client.post("/auth/connexion", json=CREDENTIALS, headers=headers)

    assert response.status_code == 200, response.text
    cookie = _set_cookie(response)
    assert _is_secure(cookie) is secure
    assert "httponly" in cookie.lower() and "samesite=lax" in cookie.lower()


def test_local_http_sign_in_keeps_the_session(client, services):
    services.auth = _auth(None)

    assert client.post("/auth/connexion", json=CREDENTIALS).status_code == 200
    me = client.get("/auth/moi")

    assert me.status_code == 200
    assert me.json()["utilisateur"]["identifiant"] == "stagiaire"


@pytest.mark.parametrize("path", ["/auth/deconnexion"])
def test_logout_cookie_follows_the_same_rule(client, services, path):
    services.auth = _auth(None)

    assert _is_secure(_set_cookie(client.post(path, headers=HTTPS)))
    assert not _is_secure(_set_cookie(client.post(path)))


@pytest.mark.parametrize(("raw", "expected"), [("", None), ("  ", None), ("1", True), ("0", False)])
def test_setting_is_tri_state(monkeypatch, raw, expected):
    monkeypatch.setenv("HAL_SESSION_SECURE_COOKIE", raw)

    assert Settings().session_secure_cookie is expected
