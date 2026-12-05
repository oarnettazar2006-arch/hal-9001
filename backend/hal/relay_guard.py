"""Shared relay key (O10): only the Next.js relay may talk to the Python server.

In direct mode the server is reachable from the Internet through a tunnel
(ngrok). With HAL_RELAY_KEY set, every request must carry the key in the
x-hal-relay-key header; otherwise the answer is 401 RELAIS_REFUSE, with the
x-hal-relay: refuse header so the relay can tell it from a wrong password.
GET /health stays open, reduced to {"statut": "ok"}: the relay uses it to know
whether the Mac is up, and it says nothing else to a stranger.
"""

from __future__ import annotations

import hmac

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

RELAY_KEY_HEADER = "x-hal-relay-key"
RELAY_REFUSED_HEADER = "x-hal-relay"
HEALTH_PATH = "/health"


def configured_key(request: Request) -> str:
    """The server's relay key, empty when the check is off."""

    return request.app.state.services.settings.relay_key.get_secret_value()


def has_valid_key(request: Request) -> bool:
    """True when the check is off, or when the header carries the right key."""

    expected = configured_key(request)
    if not expected:
        return True
    given = request.headers.get(RELAY_KEY_HEADER, "")
    # Constant-time comparison: the time taken says nothing about the key.
    return hmac.compare_digest(given.encode(), expected.encode())


def install_relay_guard(app: FastAPI) -> None:
    @app.middleware("http")
    async def _relay_guard(request: Request, call_next):
        if request.url.path == HEALTH_PATH and request.method in ("GET", "HEAD"):
            return await call_next(request)
        if not has_valid_key(request):
            return JSONResponse(
                status_code=401,
                content={"error": {"code": "RELAIS_REFUSE", "message": "Clé du relais absente ou fausse."}},
                headers={RELAY_REFUSED_HEADER: "refuse"},
            )
        return await call_next(request)
