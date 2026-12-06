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


# O32: the sources of Formation and their review, level 3 only (referent, admin).
SOURCES_LEVEL = 3


def sources_account(request: Request) -> Account | None:
    """A level-3 account; without a session 401, below level 3 403 (the local recorder passes, as above)."""

    account = field_account(request)
    if account is not None and account.niveau < SOURCES_LEVEL and not account.sees_all:
        raise ApiError(403, "ACCES_REFUSE", "Les sources de Formation sont réservées au niveau 3 (référent).")
    return account
