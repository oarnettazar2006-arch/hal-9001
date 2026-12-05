"""Audience of live field reports: the signed-in maintenance team."""

from fastapi import Request

from hal.auth.accounts import Account
from hal.errors import ApiError
from hal.relay_guard import configured_key


def field_account(request: Request) -> Account | None:
    # The local recorder calls the loopback-only backend directly. The Next
    # relay always supplies x-forwarded-proto, including on localhost.
    local_recorder = (
        request.client is not None and request.client.host in {"127.0.0.1", "::1"}
        and request.app.state.services.settings.host in {"127.0.0.1", "::1", "localhost"}
        and "x-forwarded-proto" not in request.headers and not configured_key(request)
    )
    account = request.app.state.services.auth.current(request)
    if account is None and not local_recorder:
        raise ApiError(401, "CONNEXION_REQUISE", "Connecte-toi pour accéder aux signalements en direct.")
    return account


def referent_account(request: Request) -> Account | None:
    account = field_account(request)
    if account is not None and account.role not in {"referent", "admin"}:
        raise ApiError(403, "ACCES_REFUSE", "Cette décision est réservée au référent.")
    return account
