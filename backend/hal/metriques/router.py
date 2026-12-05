"""Route GET /metriques (O14, docs/API.md)."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool

from hal.metriques.models import MetriquesResponse
from hal.metriques.service import MetricsService

router = APIRouter(prefix="/metriques", tags=["metriques"])


def _service(request: Request) -> MetricsService:
    return request.app.state.services.metrics


@router.get("", response_model=MetriquesResponse)
async def metriques(
    request: Request, secteur: str | None = None, depuis: str | None = None, jusqua: str | None = None
) -> MetriquesResponse:
    """Exact counts of the sector's reports over [depuis, jusqua) (default: the last 7 days)."""

    return await run_in_threadpool(_service(request).metrics, secteur, depuis, jusqua)
