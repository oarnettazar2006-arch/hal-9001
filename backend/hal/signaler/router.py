"""Routes GET /secteurs, POST /signalements/transcrire, POST /signalements (docs/API.md)."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from hal.audio import AudioError
from hal.errors import ApiError
from hal.signaler.models import DraftResponse, FicheBase, FicheResponse, StatusUpdate
from hal.signaler.service import SignalerService

router = APIRouter(tags=["signaler"])

# ffmpeg reads the content, not the name: the suffix only helps it guess faster.
AUDIO_SUFFIXES = {".webm", ".ogg", ".opus", ".wav", ".m4a", ".mp4", ".mp3", ".aac", ".flac", ".caf"}
_READ_SIZE = 1024 * 1024


def _service(request: Request) -> SignalerService:
    return request.app.state.services.signaler


def _author(value: object) -> str:
    author = value.strip() if isinstance(value, str) else ""
    if not author:
        raise ApiError(400, "CHAMP_MANQUANT", "Champ à remplir : auteur.")
    return author


async def _save_upload(upload: UploadFile, folder: Path, max_bytes: int) -> Path:
    suffix = Path(upload.filename or "").suffix.lower()
    target = folder / f"note{suffix if suffix in AUDIO_SUFFIXES else '.bin'}"
    size = 0
    with target.open("wb") as handle:
        while chunk := await upload.read(_READ_SIZE):
            size += len(chunk)
            if size > max_bytes:
                raise ApiError(400, "AUDIO_ILLISIBLE", f"Note vocale trop lourde (plus de {max_bytes // (1024 * 1024)} Mo).")
            handle.write(chunk)
    if size == 0:
        raise ApiError(400, "AUDIO_ILLISIBLE", "La note vocale est vide.")
    return target


@router.get("/secteurs")
def sectors(request: Request) -> dict:
    return {"secteurs": [sector.model_dump() for sector in _service(request).sectors]}


@router.post("/signalements/transcrire", response_model=DraftResponse)
async def transcribe(request: Request) -> DraftResponse:
    """Voice note (multipart `audio`) or written note (JSON `texte`) -> draft card."""

    service = _service(request)
    content_type = request.headers.get("content-type", "").lower()

    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        upload = form.get("audio")
        if not isinstance(upload, UploadFile):
            raise ApiError(400, "REQUETE_INVALIDE", "Champ « audio » attendu (fichier de la note vocale).")
        author = _author(form.get("auteur"))
        max_bytes = request.app.state.services.settings.audio_max_bytes
        with tempfile.TemporaryDirectory(prefix="hal-upload-") as tmp:
            path = await _save_upload(upload, Path(tmp), max_bytes)
            try:
                transcription = await run_in_threadpool(service.transcribe_file, path)
            except AudioError as exc:
                raise ApiError(400, "AUDIO_ILLISIBLE", f"Note vocale illisible : {exc}") from exc
    elif content_type.startswith("application/json"):
        try:
            body = json.loads(await request.body() or b"null")
        except (json.JSONDecodeError, UnicodeDecodeError) as exc:
            raise ApiError(400, "REQUETE_INVALIDE", "Corps JSON mal formé.") from exc
        if not isinstance(body, dict):
            raise ApiError(400, "REQUETE_INVALIDE", "Objet JSON attendu : { \"texte\": \"...\", \"auteur\": \"...\" }.")
        texte = body.get("texte")
        transcription = texte.strip() if isinstance(texte, str) else ""
        author = _author(body.get("auteur"))
    else:
        raise ApiError(
            400,
            "REQUETE_INVALIDE",
            "Envoie une note vocale (multipart/form-data, champ audio) ou un texte (JSON, champ texte).",
        )

    if not transcription:
        raise ApiError(400, "TRANSCRIPTION_VIDE", "Aucune parole reconnue dans la note.")
    card, assisted = await run_in_threadpool(service.draft, transcription, author)
    return DraftResponse(transcription=transcription, fiche=card, assistee=assisted)


@router.post("/signalements", response_model=FicheResponse, status_code=201)
async def create(card: FicheBase, request: Request) -> FicheResponse:
    """Store the card the agent validated or corrected."""

    report = await run_in_threadpool(_service(request).save, card)
    return FicheResponse(fiche=report)


@router.patch("/signalements/{report_id}", response_model=FicheResponse)
async def set_status(report_id: str, update: StatusUpdate, request: Request) -> FicheResponse:
    """Resolve a report (who, server time, how) or open it again."""

    report = await run_in_threadpool(_service(request).set_status, report_id, update)
    return FicheResponse(fiche=report)
