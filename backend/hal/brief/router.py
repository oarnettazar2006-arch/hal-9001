"""Routes GET /brief and POST /brief/question (docs/API.md v1.3)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool

from hal.auth.accounts import max_level
from hal.brief.models import BriefQuestionIn, BriefResponse
from hal.brief.service import BriefService
from hal.calcul import measure
from hal.errors import ApiError
from hal.metriques.questions import keep_question
from hal.models import Answer, check_question_length

router = APIRouter(prefix="/brief", tags=["brief"])


def _service(request: Request) -> BriefService:
    return request.app.state.services.brief


@router.get("", response_model=BriefResponse)
async def brief(request: Request, secteur: str | None = None, depuis: str | None = None) -> BriefResponse:
    """Open problems of the sector since `depuis` (default: 12 hours ago), and what was resolved."""

    # O15: the bridge cites only Formation chunks at or below the reader's level.
    return await run_in_threadpool(_service(request).brief, secteur, depuis, max_level(request))


@router.post("/question", response_model=Answer)
async def ask(body: BriefQuestionIn, request: Request) -> Answer:
    question = (body.question or "").strip()
    if not question:
        raise ApiError(400, "QUESTION_VIDE", "La question est vide.")
    check_question_length(question)
    level = max_level(request)
    # O25: the models really called and the server time, given with the answer.
    with measure(request.app.state.services.settings.timezone) as meter:
        answer = await run_in_threadpool(_service(request).answer, body.secteur, question, level)
    answer = answer.model_copy(update={"calcul": meter.result()})
    # O23: counted in GET /metriques (the sector was checked by the answer).
    sector = (body.secteur or "").strip() or None
    await run_in_threadpool(
        keep_question, request.app.state.services.metrics, question, "/brief/question", sector, level, answer.sait
    )
    return answer
