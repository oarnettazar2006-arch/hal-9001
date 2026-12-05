"""Live feed for the big screen (O10, docs/API.md): GET /fil?depuis=&limite=

The latest validated reports of every sector, newest first. A juror speaks
into the phone, the agent validates the card, and the big screen polls this
route (every 5 s at most) to show it. Reads the Signaler's SQLite only: no
vector, no language model.
"""

from __future__ import annotations

from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from hal.errors import ApiError
from hal.heures import in_range
from hal.signaler.models import Fiche
from hal.signaler.store import ReportRepository


class FilResponse(BaseModel):
    """`depuis`: the start asked for, in Paris time (null: no start). `fiches`: newest first."""

    depuis: str | None
    maintenant: str
    fiches: list[Fiche]


class FeedService:
    def __init__(
        self,
        repository: ReportRepository,
        *,
        timezone: str,
        default_limit: int,
        max_limit: int,
        clock=None,
    ) -> None:
        self._repository = repository
        self._zone = ZoneInfo(timezone)
        self._default_limit = default_limit
        self._max_limit = max_limit
        self._clock = clock or (lambda: datetime.now(UTC))

    def _since(self, depuis: str | None) -> datetime | None:
        if not depuis or not depuis.strip():
            return None
        try:
            moment = datetime.fromisoformat(depuis.strip())
            # O29: outside 2000-2100, the conversion to Paris time overflowed (500).
            if not in_range(moment):
                raise ValueError("depuis hors de 2000-2100")
        except ValueError as exc:
            raise ApiError(
                400, "REQUETE_INVALIDE", "depuis invalide : format ISO 8601 attendu (2026-12-06T09:00:00+01:00)."
            ) from exc
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=self._zone)
        return moment.astimezone(self._zone).replace(microsecond=0)

    def _limit(self, limite: int | None) -> int:
        if limite is None:
            return min(self._default_limit, self._max_limit)
        if limite < 1:
            raise ApiError(400, "REQUETE_INVALIDE", "limite invalide : un entier de 1 ou plus est attendu.")
        return min(limite, self._max_limit)

    def feed(self, depuis: str | None, limite: int | None) -> FilResponse:
        start = self._since(depuis)
        since_utc = start.astimezone(UTC).isoformat() if start else None
        fiches = self._repository.list_recent(since_utc, self._limit(limite))
        now = self._clock().astimezone(self._zone).replace(microsecond=0)
        return FilResponse(depuis=start.isoformat() if start else None, maintenant=now.isoformat(), fiches=fiches)


router = APIRouter(prefix="/fil", tags=["fil"])


@router.get("", response_model=FilResponse)
async def fil(request: Request, depuis: str | None = None, limite: int | None = None) -> FilResponse:
    """Latest reports of every sector, newest first (default: the 20 latest)."""

    service: FeedService = request.app.state.feed
    return await run_in_threadpool(service.feed, depuis, limite)
