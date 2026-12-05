"""Routes GET /brief and POST /brief/question (docs/API.md v1.3)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool

from hal.brief.models import BriefQuestionIn, BriefResponse
from hal.brief.service import BriefService
from hal.errors import ApiError
from hal.models import Answer

router = APIRouter(prefix="/brief", tags=["brief"])


def _service(request: Request) -> BriefService:
    return request.app.state.services.brief


@router.get("", response_model=BriefResponse)
async def brief(request: Request, secteur: str | None = None, depuis: str | None = None) -> BriefResponse:
    """Open problems of the sector since `depuis` (default: 12 hours ago), and what was resolved."""

    return await run_in_threadpool(_service(request).brief, secteur, depuis)


@router.post("/question", response_model=Answer)
async def ask(body: BriefQuestionIn, request: Request) -> Answer:
    question = (body.question or "").strip()
    if not question:
        raise ApiError(400, "QUESTION_VIDE", "La question est vide.")
    return await run_in_threadpool(_service(request).answer, body.secteur, question)
