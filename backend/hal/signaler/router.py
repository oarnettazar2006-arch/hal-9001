"""Routes GET /secteurs, POST /signalements/transcrire, POST /signalements,
PATCH /signalements/<id>, GET /signalements/<id>/photo (docs/API.md)."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.datastructures import FormData, UploadFile

from hal.audio import AudioError
from hal.errors import ApiError
from hal.signaler.models import DraftResponse, FicheBase, FicheResponse, StatusUpdate
from hal.signaler.photo import MEDIA_TYPES, PHOTO_FIELD, Photo, unreadable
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


async def _read_photo(request: Request, form: FormData) -> Photo | None:
    """The optional `photo` field (O11): checked, HEIC converted, 10 MB at most."""

    upload = form.get(PHOTO_FIELD)
    if upload is None or (isinstance(upload, str) and not upload):
        return None
    if not isinstance(upload, UploadFile):
        raise unreadable("Champ « photo » : un fichier image est attendu.")
    max_bytes = request.app.state.services.settings.photo_max_bytes
    data = bytearray()
    while chunk := await upload.read(_READ_SIZE):
        data += chunk
        if len(data) > max_bytes:
            raise unreadable(f"Photo trop lourde (plus de {max_bytes // (1024 * 1024)} Mo).")
    if not data:
        raise unreadable("La photo est vide.")
    return await run_in_threadpool(_service(request).prepare_photo, bytes(data))


def _validation_message(exc: ValidationError) -> str:
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(part) for part in first.get("loc", ()))
    return f"Requête invalide ({field or 'corps'})."


@router.get("/secteurs")
def sectors(request: Request) -> dict:
    return {"secteurs": [sector.model_dump() for sector in _service(request).sectors]}


@router.post("/signalements/transcrire", response_model=DraftResponse)
async def transcribe(request: Request) -> DraftResponse:
    """Voice note (multipart `audio`) or written note (JSON or multipart `texte`) -> draft card.

    Multipart may also carry a `photo` (O11), read by the model in the same
    call. Nothing is stored: the photo lives in memory for this request only.
    """

    service = _service(request)
    content_type = request.headers.get("content-type", "").lower()
    photo: Photo | None = None

    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        upload = form.get("audio")
        texte = form.get("texte")
        if not isinstance(upload, UploadFile) and not isinstance(texte, str):
            raise ApiError(
                400,
                "REQUETE_INVALIDE",
                "Champ « audio » (fichier de la note vocale) ou « texte » (note écrite) attendu.",
            )
        author = _author(form.get("auteur"))
        # Photo checked before the slow transcription: a bad file fails fast.
        photo = await _read_photo(request, form)
        if isinstance(upload, UploadFile):
            max_bytes = request.app.state.services.settings.audio_max_bytes
            with tempfile.TemporaryDirectory(prefix="hal-upload-") as tmp:
                path = await _save_upload(upload, Path(tmp), max_bytes)
                try:
                    transcription = await run_in_threadpool(service.transcribe_file, path)
                except AudioError as exc:
                    raise ApiError(400, "AUDIO_ILLISIBLE", f"Note vocale illisible : {exc}") from exc
        else:
            transcription = str(texte).strip()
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
    return await run_in_threadpool(service.draft, transcription, author, photo)


@router.post("/signalements", response_model=FicheResponse, status_code=201)
async def create(request: Request) -> FicheResponse:
    """Store the card the agent validated or corrected.

    JSON: the card. Multipart (O11, with a photo): field `fiche` (the card as
    a JSON string) and field `photo` (the image file).
    """

    content_type = request.headers.get("content-type", "").lower()
    photo: Photo | None = None
    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        raw = form.get("fiche")
        if not isinstance(raw, str):
            raise ApiError(400, "REQUETE_INVALIDE", "Champ « fiche » attendu : la fiche en JSON.")
        photo = await _read_photo(request, form)
    else:
        raw = (await request.body()).decode("utf-8", errors="replace")
    try:
        card = FicheBase.model_validate_json(raw or "null")
    except ValidationError as exc:
        raise ApiError(400, "REQUETE_INVALIDE", _validation_message(exc)) from exc

    report = await run_in_threadpool(_service(request).save, card, photo)
    return FicheResponse(fiche=report)


@router.get("/signalements/{report_id}/photo")
def photo(report_id: str, request: Request) -> FileResponse:
    """The photo joined to a validated report (O11)."""

    path = _service(request).photo_path(report_id)
    return FileResponse(
        path,
        media_type=MEDIA_TYPES.get(path.suffix.lstrip("."), "application/octet-stream"),
        headers={"cache-control": "private, max-age=3600"},
    )


@router.patch("/signalements/{report_id}", response_model=FicheResponse)
async def set_status(report_id: str, update: StatusUpdate, request: Request) -> FicheResponse:
    """Resolve a report (who, server time, how) or open it again."""

    report = await run_in_threadpool(_service(request).set_status, report_id, update)
    return FicheResponse(fiche=report)
