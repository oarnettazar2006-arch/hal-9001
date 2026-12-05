"""Routes POST /auth/connexion, POST /auth/deconnexion, GET /auth/moi (O15)."""

from __future__ import annotations

from fastapi import APIRouter, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from hal.auth.accounts import AuthService, SessionResponse, session_response
from hal.auth.sessions import COOKIE_NAME

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginIn(BaseModel):
    identifiant: str | None = None
    mot_de_passe: str | None = None


def _auth(request: Request) -> AuthService:
    return request.app.state.services.auth


def _set_cookie(response: Response, request: Request, value: str, max_age: int) -> None:
    auth = _auth(request)
    response.set_cookie(
        COOKIE_NAME,
        value,
        max_age=max_age,
        path="/",
        httponly=True,
        samesite="lax",
        secure=auth.cookie_secure(request),
    )


@router.post("/connexion", response_model=SessionResponse)
async def login(body: LoginIn, request: Request, response: Response) -> SessionResponse:
    auth = _auth(request)
    # scrypt takes ~50 ms of CPU: keep the event loop free.
    account = await run_in_threadpool(auth.login, body.identifiant, body.mot_de_passe)
    _set_cookie(response, request, auth.codec.create(account.identifiant), auth.codec.ttl_seconds)
    return session_response(account)


@router.post("/deconnexion", response_model=SessionResponse)
async def logout(request: Request, response: Response) -> SessionResponse:
    _set_cookie(response, request, "", 0)
    return session_response(None)


@router.get("/moi", response_model=SessionResponse)
async def me(request: Request) -> SessionResponse | JSONResponse:
    auth = _auth(request)
    token = request.cookies.get(COOKIE_NAME)
    account = auth.account_from_token(token)
    if token and account is None:
        # Forged, altered, expired, or an account removed since: say it and clear it.
        # Every other route treats such a cookie as no session (level 1).
        refused = JSONResponse(
            status_code=401,
            content={"error": {"code": "SESSION_INVALIDE", "message": "Session invalide ou expirée : reconnecte-toi."}},
        )
        _set_cookie(refused, request, "", 0)
        return refused
    return session_response(account)
