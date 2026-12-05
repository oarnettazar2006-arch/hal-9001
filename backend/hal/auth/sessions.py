"""Session cookie signed with HMAC-SHA256 (O15). Nothing is stored on the server.

Value: ``<payload>.<signature>``, both base64url without padding. The payload
is the JSON ``{"u": identifiant, "exp": unix seconds}``. The relay of the
replay mode (frontend/app/api/_lib/session.ts) reads and writes the same
format; with the same HAL_SESSION_SECRET, both accept each other's cookies.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from collections.abc import Callable

COOKIE_NAME = "hal_session"


def _encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def new_secret() -> bytes:
    """A random secret: sessions end when the server restarts."""

    return secrets.token_bytes(32)


class SessionCodec:
    def __init__(self, secret: bytes, *, ttl_seconds: int, clock: Callable[[], float] = time.time) -> None:
        if len(secret) < 16:
            raise ValueError("HAL_SESSION_SECRET : 16 caractères au moins.")
        self._secret = secret
        self.ttl_seconds = ttl_seconds
        self._clock = clock

    def _sign(self, payload: str) -> str:
        return _encode(hmac.new(self._secret, payload.encode(), hashlib.sha256).digest())

    def create(self, identifiant: str) -> str:
        claims = {"u": identifiant, "exp": int(self._clock()) + self.ttl_seconds, "aud": "live"}
        payload = _encode(json.dumps(claims, separators=(",", ":")).encode())
        return f"{payload}.{self._sign(payload)}"

    def read(self, token: str | None) -> str | None:
        """The identifiant of a valid cookie; None if absent, forged, altered or expired."""

        if not token:
            return None
        payload, _, signature = token.partition(".")
        if not payload or not signature:
            return None
        # Bytes, not str: compare_digest raises TypeError on a non-ASCII str (O17).
        if not hmac.compare_digest(signature.encode(), self._sign(payload).encode()):
            return None
        try:
            claims = json.loads(_decode(payload))
            identifiant = claims["u"]
            expires = int(claims["exp"])
        except (ValueError, KeyError, TypeError):
            return None
        if claims.get("aud") != "live" or not isinstance(identifiant, str) or self._clock() >= expires:
            return None
        return identifiant
