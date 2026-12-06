"""Bound incoming writes before FastAPI parses JSON or opens multipart files."""

from __future__ import annotations

from tempfile import SpooledTemporaryFile
from typing import TYPE_CHECKING

from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers, UploadFile
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

if TYPE_CHECKING:
    from hal.config import Settings

MIB = 1024 * 1024
# O32: same value as SOURCE_MAX_BYTES in hal.formation.sources (a written source, 4 MiB at most).
SOURCE_UPLOAD_BYTES = 4 * MIB


def _limit(path: str, content_type: str, settings: Settings) -> int:
    if content_type.partition(";")[0].strip().lower() == "multipart/form-data":
        if path == "/signalements/transcrire":
            return MIB + settings.photo_max_bytes + settings.audio_max_bytes
        if path == "/signalements":
            return MIB + settings.photo_max_bytes
        if path == "/formation/sources":
            return MIB + SOURCE_UPLOAD_BYTES
    return MIB


class RequestSizeLimit:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in {"POST", "PATCH", "PUT", "DELETE"}:
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        limit = _limit(scope["path"], headers.get("content-type", ""), scope["app"].state.services.settings)
        too_large = JSONResponse(
            {"error": {"code": "REQUETE_TROP_LOURDE", "message": "La requête dépasse la taille autorisée."}},
            status_code=413,
        )
        declared = headers.get("content-length", "").lstrip("0")
        if declared.isascii() and declared.isdecimal() and (
            len(declared) > len(str(limit)) or int(declared) > limit
        ):
            await too_large(scope, receive, send)
            return

        # Spool large accepted bodies to disk. Any rejection or disconnect exits
        # before multipart parsing and closes the spool in the finally block.
        # R02: the spool is opened in a worker thread, and UploadFile writes, reads and
        # closes it there once it lives on disk: no file call blocks the event loop.
        upload = UploadFile(file=await run_in_threadpool(SpooledTemporaryFile, max_size=MIB))
        try:
            size = 0
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                chunk = message.get("body", b"")
                size += len(chunk)
                if size > limit:
                    await too_large(scope, receive, send)
                    return
                await upload.write(chunk)
                if not message.get("more_body", False):
                    break
            await upload.seek(0)
            remaining = size
            complete = False

            async def buffered_receive() -> Message:
                nonlocal remaining, complete
                if complete:
                    return await receive()
                chunk = await upload.read(min(MIB, remaining))
                remaining -= len(chunk)
                complete = remaining == 0
                return {"type": "http.request", "body": chunk, "more_body": not complete}

            await self.app(scope, buffered_receive, send)
        finally:
            await upload.close()
