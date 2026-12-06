"""Where an answer was computed (O25): the field `calcul` of three routes.

POST /formation/question, POST /brief/question and POST /signalements/transcrire
say which local models really worked for this answer, and how long the server
took. Nothing is guessed:

- each AI adapter is wrapped once at startup (`metered`); a call that
  returns records its model name in the meter of the current request;
- the meter lives in a context variable: FastAPI's thread pool copies the
  context, so the same meter object collects the calls made in the worker
  thread;
- a failed call (Ollama off) records nothing: it computed nothing.

« Je ne sais pas. » without calling Ministral therefore lists `bge-m3` only.
No external AI exists in this server: `local` is always true and
`ia_externe` always false. The request may still travel through Vercel and
the tunnel in direct mode: the claim is about the AI, not about the network.
"""

from __future__ import annotations

import time
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel


class Calcul(BaseModel):
    """`calcul` of an answer: local models really called, server time spent."""

    local: Literal[True] = True
    ia_externe: Literal[False] = False
    modeles: list[str]  # in order of first call, e.g. ["bge-m3", "ministral-3:14b"]
    duree_ms: int  # measured on the server, from the request read to the answer ready
    mesure: str  # when the answer was ready, ISO 8601 Europe/Paris


class Meter:
    """Models called during one request, and the time since `restart()`."""

    def __init__(self, timezone: str) -> None:
        self._zone = ZoneInfo(timezone)
        self.modeles: list[str] = []
        self._start = time.perf_counter()

    def restart(self) -> None:
        """Start the clock again: the upload is read, the computing begins."""

        self._start = time.perf_counter()

    def used(self, model: str) -> None:
        if model and model not in self.modeles:
            self.modeles.append(model)

    def result(self) -> Calcul:
        elapsed = time.perf_counter() - self._start
        now = datetime.now(UTC).astimezone(self._zone)
        return Calcul(
            modeles=list(self.modeles),
            duree_ms=max(0, round(elapsed * 1000)),
            mesure=now.isoformat(timespec="seconds"),
        )


_current: ContextVar[Meter | None] = ContextVar("hal_calcul", default=None)


@contextmanager
def measure(timezone: str) -> Iterator[Meter]:
    """Meter of the current request. Calls made inside, in any thread of the pool, are recorded."""

    meter = Meter(timezone)
    token = _current.set(meter)
    try:
        yield meter
    finally:
        _current.reset(token)


def used(model: str) -> None:
    """Record a model that just answered. No meter (CLI, ingestion): nothing happens."""

    meter = _current.get()
    if meter is not None:
        meter.used(model)


# Adapters ----------------------------------------------------------------------
# Wrappers keep the adapter's interface. Other attributes (ping, preload) pass through.


class _Metered:
    def __init__(self, inner: Any, model: str) -> None:
        self._inner = inner
        self.model = model

    def __getattr__(self, name: str) -> Any:
        return getattr(self._inner, name)


class MeteredEmbedder(_Metered):
    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors = self._inner.embed(texts)
        used(self.model)
        return vectors

    def ping(self) -> bool:
        # R02: written out (was reached through __getattr__) so the wrapper is an
        # Embedder for type checkers too. A health check is not computing: not recorded.
        return self._inner.ping()


class MeteredChat(_Metered):
    def chat(self, system: str, user: str, **options: Any) -> str:
        # Options (json_schema, images) go through exactly as the service sent them.
        answer = self._inner.chat(system, user, **options)
        used(self.model)
        return answer


class MeteredTranscriber(_Metered):
    def transcribe(self, audio_path: Path, *, prompt: str | None = None) -> list:
        segments = self._inner.transcribe(audio_path, prompt=prompt)
        used(self.model)
        return segments


def whisper_name(model: str) -> str:
    """« small » -> « whisper-small » (faster-whisper, on the Mac)."""

    return model if model.startswith("whisper") else f"whisper-{model}"
