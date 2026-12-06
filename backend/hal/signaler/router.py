"""Routes GET /secteurs, POST /signalements/transcrire, POST /signalements,
PATCH /signalements/<id>, GET /signalements/<id>/photo (docs/API.md)."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import ValidationError
from starlette.datastructures import FormData, UploadFile

from hal.audio import AudioError, AudioTooLongError
from hal.auth.accounts import Account
from hal.auth.terrain import field_account
from hal.calcul import Meter, measure
from hal.errors import ApiError
from hal.signaler.models import DraftCard, DraftResponse, FicheResponse, StatusUpdate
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


async def _read_photo(request: Request, form: FormData) -> bytes | None:
    """Read the optional `photo` field within its configured upload limit."""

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
    return bytes(data)


def _validation_message(exc: ValidationError) -> str:
    first = exc.errors()[0] if exc.errors() else {}
    field = ".".join(str(part) for part in first.get("loc", ()))
    return f"Requête invalide ({field or 'corps'})."


@router.get("/secteurs")
def sectors(request: Request) -> dict:
    return {"secteurs": [sector.model_dump() for sector in _service(request).sectors]}


@router.post("/signalements/transcrire", response_model=DraftResponse)
async def transcribe(request: Request, account: Account | None = Depends(field_account)) -> DraftResponse:
    """Voice note (multipart `audio`) or written note (JSON or multipart `texte`) -> draft card.

    Multipart may also carry a `photo` (O11), read by the model in the same
    call. Nothing is stored: the photo lives in memory for this request only.
    """

    service = _service(request)
    content_type = request.headers.get("content-type", "").lower()
    # O25: models really called and server time. The clock restarts once the
    # request is read: an upload through the tunnel is not computing time.
    with measure(request.app.state.services.settings.timezone) as meter:
        draft = await _draft(request, service, content_type, account, meter)
    return draft.model_copy(update={"calcul": meter.result()})


async def _draft(
    request: Request, service: SignalerService, content_type: str, account: Account | None, meter: Meter
) -> DraftResponse:
    photo: Photo | None = None
    if content_type.startswith("multipart/form-data"):
        async with request.form() as form:
            meter.restart()
            transcription, author, photo = await _from_form(request, service, form, account)
    elif content_type.startswith("application/json"):
        transcription, author = await _from_json(request, account, meter)
    else:
        raise ApiError(
            400,
            "REQUETE_INVALIDE",
            "Envoie une note vocale (multipart/form-data, champ audio) ou un texte (JSON, champ texte).",
        )

    if not transcription:
        raise ApiError(400, "TRANSCRIPTION_VIDE", "Aucune parole reconnue dans la note.")
    return await run_in_threadpool(service.draft, transcription, author, photo)


async def _from_form(
    request: Request, service: SignalerService, form: FormData, account: Account | None
) -> tuple[str, str, Photo | None]:
    """Text, author and photo of a multipart note (R02: split out of _draft). The form stays open."""

    upload = form.get("audio")
    texte = form.get("texte")
    if not isinstance(upload, UploadFile) and not isinstance(texte, str):
        raise ApiError(
            400,
            "REQUETE_INVALIDE",
            "Champ « audio » (fichier de la note vocale) ou « texte » (note écrite) attendu.",
        )
    author = account.nom if account else _author(form.get("auteur"))
    raw_photo = await _read_photo(request, form)
    photo = await run_in_threadpool(service.prepare_photo, raw_photo) if raw_photo is not None else None
    if isinstance(upload, UploadFile):
        transcription = await _transcribe(request, service, upload)
    else:
        transcription = str(texte).strip()
    return transcription, author, photo


async def _transcribe(request: Request, service: SignalerService, upload: UploadFile) -> str:
    """Whisper on the uploaded voice note, saved in a temporary folder removed afterwards."""

    max_bytes = request.app.state.services.settings.audio_max_bytes
    with tempfile.TemporaryDirectory(prefix="hal-upload-") as tmp:
        path = await _save_upload(upload, Path(tmp), max_bytes)
        try:
            return await run_in_threadpool(service.transcribe_file, path)
        except AudioTooLongError as exc:
            raise ApiError(
                400,
                "NOTE_TROP_LONGUE",
                f"Note trop longue : {exc.max_seconds:g} secondes au plus. Coupe-la en deux notes.",
            ) from exc
        except AudioError as exc:
            raise ApiError(400, "AUDIO_ILLISIBLE", f"Note vocale illisible : {exc}") from exc


async def _from_json(request: Request, account: Account | None, meter: Meter) -> tuple[str, str]:
    """Text and author of a written note sent as JSON."""

    try:
        raw_body = await request.body()
        meter.restart()
        body = json.loads(raw_body or b"null")
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ApiError(400, "REQUETE_INVALIDE", "Corps JSON mal formé.") from exc
    if not isinstance(body, dict):
        raise ApiError(400, "REQUETE_INVALIDE", "Objet JSON attendu : { \"texte\": \"...\", \"auteur\": \"...\" }.")
    texte = body.get("texte")
    transcription = texte.strip() if isinstance(texte, str) else ""
    author = account.nom if account else _author(body.get("auteur"))
    return transcription, author


def _parse_card(raw: str | bytes, account: Account | None) -> DraftCard:
    try:
        card = DraftCard.model_validate_json(raw)
    except ValidationError as exc:
        raise ApiError(400, "REQUETE_INVALIDE", _validation_message(exc)) from exc
    return card.model_copy(update={"auteur": account.nom}) if account is not None else card


@router.post("/signalements", response_model=FicheResponse, status_code=201)
async def create(request: Request, account: Account | None = Depends(field_account)) -> FicheResponse:
    """Store the card the agent validated or corrected.

    JSON: the card. Multipart (O11, with a photo): field `fiche` (the card as
    a JSON string) and field `photo` (the image file).
    """

    content_type = request.headers.get("content-type", "").lower()
    photo: bytes | None = None
    if content_type.startswith("multipart/form-data"):
        async with request.form() as form:
            raw = form.get("fiche")
            if not isinstance(raw, str):
                raise ApiError(400, "REQUETE_INVALIDE", "Champ « fiche » attendu : la fiche en JSON.")
            card = _parse_card(raw, account)
            if card.operation_id is None:
                _service(request).validate_card(card)
            photo = await _read_photo(request, form)
    else:
        card = _parse_card(await request.body(), account)
    report = await run_in_threadpool(_service(request).save, card, photo, account_id=account.identifiant if account else None)
    return FicheResponse(fiche=report)


@router.get("/signalements/{report_id}/photo", dependencies=[Depends(field_account)])
def photo(report_id: str, request: Request) -> FileResponse:
    """The photo joined to a validated report (O11)."""

    path = _service(request).photo_path(report_id)
    return FileResponse(
        path,
        media_type=MEDIA_TYPES.get(path.suffix.lstrip("."), "application/octet-stream"),
        headers={"cache-control": "private, no-store"},
    )


@router.patch("/signalements/{report_id}", response_model=FicheResponse)
async def set_status(report_id: str, update: StatusUpdate, request: Request, account: Account | None = Depends(field_account)) -> FicheResponse:
    """Resolve a report (who, server time, how) or open it again."""

    if account is not None:
        update = update.model_copy(update={"par": account.nom})
    report = await run_in_threadpool(_service(request).set_status, report_id, update)
    return FicheResponse(fiche=report)
