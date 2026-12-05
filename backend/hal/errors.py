"""API errors in the shape of docs/API.md: {"error": {"code", "message"}}."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """An error the front can show: stable code, French message."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


class AiUnavailableError(Exception):
    """Ollama or Whisper did not answer. Mapped to 503 MODELE_INDISPONIBLE."""


def _body(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content=_body(exc.code, exc.message))

    @app.exception_handler(AiUnavailableError)
    async def _ai_error(_: Request, exc: AiUnavailableError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content=_body("MODELE_INDISPONIBLE", f"L'IA locale ne répond pas : {exc}"),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        first = exc.errors()[0] if exc.errors() else {}
        field = ".".join(str(part) for part in first.get("loc", ()) if part != "body")
        return JSONResponse(
            status_code=400,
            content=_body("REQUETE_INVALIDE", f"Requête invalide ({field or 'corps'}).".strip()),
        )
