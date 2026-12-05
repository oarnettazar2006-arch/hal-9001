"""Small interfaces so tests can swap the real AI for simulated adapters."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class Segment:
    """One dated piece of transcript, in seconds from the start of the media."""

    start: float
    end: float
    text: str


class Transcriber(Protocol):
    def transcribe(self, audio_path: Path, *, prompt: str | None = None) -> list[Segment]:
        """Turn a 16 kHz mono WAV into dated segments."""
        ...


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]:
        """Return one vector per text, in the same order."""
        ...

    def ping(self) -> bool:
        """True if the embedding service answers."""
        ...


class ChatModel(Protocol):
    def chat(
        self,
        system: str,
        user: str,
        *,
        json_schema: dict | None = None,
        images: list[bytes] | None = None,
    ) -> str:
        """Return the model's answer to one system + user message pair.

        With `json_schema`, the model must answer with JSON matching it.
        With `images` (JPEG or PNG bytes), the model reads them with the user
        message, in the same call (O11).
        """
        ...
