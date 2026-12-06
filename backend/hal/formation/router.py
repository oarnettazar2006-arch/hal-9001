"""Routes POST /formation/question, the proposals of the loop and the sources (docs/API.md)."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException

from hal.auth.accounts import Account, max_level
from hal.calcul import measure
from hal.auth.terrain import field_account, referent_account, sources_account
from hal.errors import ApiError
from hal.formation.demandes import Demande, DemandeIn, DemandesResponse, RecordingRequests
from hal.formation.loop import LoopService, PropositionResponse, PropositionsResponse, RejectionIn, ValidationIn
from hal.formation.sources import (
    SOURCE_MAX_BYTES,
    DepositResponse,
    SourceResponse,
    SourcesResponse,
    SourcesService,
    SourceUpdate,
)
from hal.metriques.questions import keep_question
from hal.models import Answer, check_question_length

router = APIRouter(prefix="/formation", tags=["formation"])


class QuestionIn(BaseModel):
    question: str | None = None


@router.post("/question")
async def ask(body: QuestionIn, request: Request) -> Answer:
    question = (body.question or "").strip()
    if not question:
        raise ApiError(400, "QUESTION_VIDE", "La question est vide.")
    check_question_length(question)
    services = request.app.state.services
    service = services.formation
    # Embeddings and the model are blocking calls: keep the event loop free.
    # O15: only the chunks at or below the reader's level (session cookie).
    level = max_level(request)
    # O25: the models really called and the server time, given with the answer.
    with measure(services.settings.timezone) as meter:
        answer = await run_in_threadpool(lambda: service.answer(question, max_level=level))
    answer = answer.model_copy(update={"calcul": meter.result()})
    # O23: counted in GET /metriques (text, theme, level, sait; no account id).
    await run_in_threadpool(
        keep_question, request.app.state.services.metrics, question, "/formation/question", None, level, answer.sait
    )
    return answer


# Recording requests (O25): a theme left without answers, to record with the expert.


def _requests(request: Request) -> RecordingRequests:
    return request.app.state.services.demandes


@router.get("/demandes", dependencies=[Depends(field_account)])
async def recording_requests(request: Request) -> DemandesResponse:
    """Every theme asked for, the latest first."""

    items = await run_in_threadpool(_requests(request).list)
    return DemandesResponse(demandes=items)


@router.post("/demandes", dependencies=[Depends(field_account)])
async def request_recording(body: DemandeIn, request: Request, response: Response) -> Demande:
    """201 with the new request; 200 with the existing one when the theme was already asked for."""

    item, created = await run_in_threadpool(_requests(request).create, body.theme)
    response.status_code = 201 if created else 200
    return item


# The loop (O05): proposals made from field reports, for the training referent.


def _loop(request: Request) -> LoopService:
    return request.app.state.services.loop


@router.get("/propositions", dependencies=[Depends(field_account)])
async def proposals(request: Request, statut: str | None = None) -> PropositionsResponse:
    """Pending proposals first, then the decided ones, each with its reports."""

    items = await run_in_threadpool(_loop(request).list, statut)
    return PropositionsResponse(propositions=items)


@router.post("/propositions/{proposal_id}/valider")
async def validate(
    proposal_id: str, body: ValidationIn, request: Request, account: Annotated[Account | None, Depends(referent_account)]
) -> PropositionResponse:
    """The referent validates (text corrected if sent): the card enters Formation."""

    if account is not None:
        body = body.model_copy(update={"par": account.nom})
    item = await run_in_threadpool(_loop(request).validate, proposal_id, body)
    return PropositionResponse(proposition=item)


@router.post("/propositions/{proposal_id}/rejeter")
async def reject(
    proposal_id: str,
    request: Request,
    body: RejectionIn | None = None,
    *,
    # Keyword-only: a dependency in Annotated has no default, and stays after `body`.
    account: Annotated[Account | None, Depends(referent_account)],
) -> PropositionResponse:
    """The referent sets the proposal aside: nothing enters Formation."""

    body = body or RejectionIn()
    if account is not None:
        body = body.model_copy(update={"par": account.nom})
    item = await run_in_threadpool(_loop(request).reject, proposal_id, body)
    return PropositionResponse(proposition=item)


# Sources of Formation and their review (O32): level 3 only (referent, admin).

_READ_SIZE = 1024 * 1024


def _sources(request: Request) -> SourcesService:
    return request.app.state.services.sources


@router.get("/sources", dependencies=[Depends(sources_account)])
async def sources(request: Request) -> SourcesResponse:
    """Every source, the ones to review first, with `a_revoir` counted."""

    return await run_in_threadpool(_sources(request).list)


@router.patch("/sources/{media_id}", dependencies=[Depends(sources_account)])
async def update_source(media_id: str, body: SourceUpdate, request: Request) -> SourceResponse:
    """The referent sets en_vigueur, a_revoir or retiree, with an optional reason and review date."""

    item = await run_in_threadpool(_sources(request).update, media_id, body)
    return SourceResponse(source=item)


async def _read_source_file(upload: UploadFile) -> bytes:
    data = bytearray()
    while chunk := await upload.read(_READ_SIZE):
        data += chunk
        if len(data) > SOURCE_MAX_BYTES:
            raise ApiError(413, "FICHIER_TROP_LOURD", f"Fichier trop lourd : {SOURCE_MAX_BYTES // (1024 * 1024)} Mo au plus.")
    return bytes(data)


@router.post("/sources", status_code=201, dependencies=[Depends(sources_account)])
async def deposit_source(request: Request) -> DepositResponse:
    """multipart: fichier (PDF, .txt, .md), titre, auteur, date, niveau, revoir_le, remplace."""

    if request.headers.get("content-type", "").partition(";")[0].strip().lower() != "multipart/form-data":
        raise ApiError(400, "REQUETE_INVALIDE", "Envoi attendu en multipart/form-data, avec le champ fichier.")
    try:
        async with request.form(max_files=1, max_fields=10) as form:
            upload = form.get("fichier")
            if not isinstance(upload, UploadFile):
                raise ApiError(400, "CHAMP_MANQUANT", "Champ à remplir : fichier.")
            data = await _read_source_file(upload)
            return await run_in_threadpool(
                lambda: _sources(request).deposit(
                    data,
                    upload.filename or "",
                    titre=form.get("titre"),
                    auteur=form.get("auteur"),
                    date_text=form.get("date"),
                    niveau=form.get("niveau"),
                    revoir_le=form.get("revoir_le"),
                    remplace=form.get("remplace"),
                )
            )
    except HTTPException as exc:
        # Starlette refuses a malformed form (too many files or fields) with a bare 400.
        raise ApiError(400, "REQUETE_INVALIDE", "Formulaire illisible : un seul fichier, et les champs prévus.") from exc
