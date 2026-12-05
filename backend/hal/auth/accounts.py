"""Fictional demo accounts and the access rule (O15).

backend/config/comptes.json lists each account: identifiant, nom, role,
niveau and the scrypt hash of its password. The passwords themselves are
never in Git.
"""

from __future__ import annotations

import json
import secrets
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from fastapi import Request
from pydantic import BaseModel

from hal.auth.passwords import hash_password, verify_password
from hal.auth.sessions import COOKIE_NAME, SessionCodec
from hal.errors import ApiError

Role = Literal["stagiaire", "technicien", "referent", "admin"]
# Without a session, a visitor reads level 1 only.
PUBLIC_LEVEL = 1
LEVELS = (1, 2, 3)
# A user who sees everything (the administrator): no level filter at all.
ALL_LEVELS = None


class Utilisateur(BaseModel):
    """The signed-in user, as the front sees it (never the hash)."""

    identifiant: str
    nom: str
    role: Role
    niveau: int
    voit_tout: bool


class SessionResponse(BaseModel):
    """GET /auth/moi and the sign-in routes. `niveau` is the level actually applied."""

    utilisateur: Utilisateur | None
    niveau: int
    voit_tout: bool


@dataclass(frozen=True)
class Account:
    identifiant: str
    nom: str
    role: Role
    niveau: int
    password_hash: str

    @property
    def sees_all(self) -> bool:
        return self.role == "admin"

    @property
    def max_level(self) -> int | None:
        """Highest chunk level this account reads; None: every level."""

        return ALL_LEVELS if self.sees_all else self.niveau

    def public(self) -> Utilisateur:
        return Utilisateur(
            identifiant=self.identifiant, nom=self.nom, role=self.role, niveau=self.niveau, voit_tout=self.sees_all
        )


def load_accounts(path: Path) -> dict[str, Account]:
    """Reads comptes.json. A missing file means no account: everyone is level 1."""

    if not path.is_file():
        return {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    accounts: dict[str, Account] = {}
    for item in raw.get("comptes", []):
        niveau = int(item["niveau"])
        if niveau not in LEVELS:
            raise ValueError(f"comptes.json : niveau {niveau} hors de {LEVELS} pour {item['identifiant']}")
        if item["role"] not in ("stagiaire", "technicien", "referent", "admin"):
            raise ValueError(f"comptes.json : rôle inconnu pour {item['identifiant']}")
        account = Account(
            identifiant=str(item["identifiant"]).strip().lower(),
            nom=str(item["nom"]),
            role=item["role"],
            niveau=niveau,
            password_hash=str(item["hash"]),
        )
        accounts[account.identifiant] = account
    return accounts


class AuthService:
    def __init__(self, accounts: dict[str, Account], codec: SessionCodec, *, secure_cookie: bool | None = None) -> None:
        self.accounts = accounts
        self.codec = codec
        # True: always Secure; False: never; None: Secure when the request came over HTTPS (O19).
        self.secure_cookie = secure_cookie
        # Checked for an unknown account, so that it costs the same scrypt work
        # as a wrong password: the timing does not tell which accounts exist (O17).
        self._decoy_hash = hash_password(secrets.token_urlsafe(16))

    def login(self, identifiant: str | None, password: str | None) -> Account:
        missing = [name for name, value in (("identifiant", identifiant), ("mot_de_passe", password)) if not (value or "").strip()]
        if missing:
            raise ApiError(400, "CHAMP_MANQUANT", f"Champ à remplir : {', '.join(missing)}.")
        account = self.accounts.get((identifiant or "").strip().lower())
        # Same answer, and the same scrypt work, for an unknown account and a wrong password.
        matches = verify_password(password or "", account.password_hash if account else self._decoy_hash)
        if account is None or not matches:
            raise ApiError(401, "IDENTIFIANTS_INVALIDES", "Identifiant ou mot de passe incorrect.")
        return account

    def cookie_secure(self, request: Request) -> bool:
        """Secure flag of the session cookie for this request (O19).

        Forced by HAL_SESSION_SECURE_COOKIE=1 or 0; otherwise on when the browser
        reached the site over HTTPS: the URL scheme, or the first value of
        x-forwarded-proto set by the proxy (Vercel, or the Next.js relay).
        """

        if self.secure_cookie is not None:
            return self.secure_cookie
        forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip().lower()
        return forwarded == "https" or request.url.scheme == "https"

    def account_from_token(self, token: str | None) -> Account | None:
        identifiant = self.codec.read(token)
        return self.accounts.get(identifiant) if identifiant else None

    def current(self, request: Request) -> Account | None:
        return self.account_from_token(request.cookies.get(COOKIE_NAME))

    def max_level(self, request: Request) -> int | None:
        """The level filter of this request: the account's, every level for the admin, else 1.

        A forged, altered or expired cookie counts as no session: level 1.
        """

        account = self.current(request)
        return PUBLIC_LEVEL if account is None else account.max_level


def session_response(account: Account | None) -> SessionResponse:
    if account is None:
        return SessionResponse(utilisateur=None, niveau=PUBLIC_LEVEL, voit_tout=False)
    return SessionResponse(utilisateur=account.public(), niveau=account.niveau, voit_tout=account.sees_all)


def max_level(request: Request) -> int | None:
    """Level filter of a request, for the Formation and Brief routes."""

    return request.app.state.services.auth.max_level(request)
