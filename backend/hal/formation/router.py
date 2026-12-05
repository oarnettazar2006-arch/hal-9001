"""Route POST /formation/question (docs/API.md)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from hal.errors import ApiError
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
    return await run_in_threadpool(service.answer, question)
