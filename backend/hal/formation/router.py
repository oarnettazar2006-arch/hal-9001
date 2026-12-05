"""Routes POST /formation/question and the proposals of the loop (docs/API.md)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from hal.auth.accounts import Account, max_level
from hal.auth.terrain import field_account, referent_account
from hal.errors import ApiError
from hal.formation.loop import LoopService, PropositionResponse, PropositionsResponse, RejectionIn, ValidationIn
from hal.metriques.questions import keep_question
from hal.models import Answer

router = APIRouter(prefix="/formation", tags=["formation"])


class QuestionIn(BaseModel):
    question: str | None = None


@router.post("/question", response_model=Answer)
async def ask(body: QuestionIn, request: Request) -> Answer:
    question = (body.question or "").strip()
    if not question:
        raise ApiError(400, "QUESTION_VIDE", "La question est vide.")
    service = request.app.state.services.formation
    # Embeddings and the model are blocking calls: keep the event loop free.
    # O15: only the chunks at or below the reader's level (session cookie).
    level = max_level(request)
    answer = await run_in_threadpool(lambda: service.answer(question, max_level=level))
    # O23: counted in GET /metriques (text, theme, level, sait; no account id).
    await run_in_threadpool(
        keep_question, request.app.state.services.metrics, question, "/formation/question", None, level, answer.sait
    )
    return answer


# The loop (O05): proposals made from field reports, for the training referent.


def _loop(request: Request) -> LoopService:
    return request.app.state.services.loop


@router.get("/propositions", response_model=PropositionsResponse, dependencies=[Depends(field_account)])
async def proposals(request: Request, statut: str | None = None) -> PropositionsResponse:
    """Pending proposals first, then the decided ones, each with its reports."""

    items = await run_in_threadpool(_loop(request).list, statut)
    return PropositionsResponse(propositions=items)


@router.post("/propositions/{proposal_id}/valider", response_model=PropositionResponse)
async def validate(proposal_id: str, body: ValidationIn, request: Request, account: Account | None = Depends(referent_account)) -> PropositionResponse:
    """The referent validates (text corrected if sent): the card enters Formation."""

    if account is not None:
        body = body.model_copy(update={"par": account.nom})
    item = await run_in_threadpool(_loop(request).validate, proposal_id, body)
    return PropositionResponse(proposition=item)


@router.post("/propositions/{proposal_id}/rejeter", response_model=PropositionResponse)
async def reject(proposal_id: str, request: Request, body: RejectionIn | None = None, account: Account | None = Depends(referent_account)) -> PropositionResponse:
    """The referent sets the proposal aside: nothing enters Formation."""

    body = body or RejectionIn()
    if account is not None:
        body = body.model_copy(update={"par": account.nom})
    item = await run_in_threadpool(_loop(request).reject, proposal_id, body)
    return PropositionResponse(proposition=item)
