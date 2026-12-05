"""Simulated AI adapters: tests run without Ollama, Whisper or ffmpeg."""

from __future__ import annotations

import hashlib
import math
import re
import unicodedata
from pathlib import Path

from hal.ai.base import Segment

_STOPWORDS = {
    "les", "des", "une", "est", "pour", "que", "qui", "sur", "par", "dans", "avec", "pas",
    "plus", "on", "la", "le", "de", "du", "et", "en", "un", "il", "elle", "ne", "se", "ce",
    "comment", "quelle", "quel", "quand", "avant", "chaque", "faut", "faire", "vous", "je",
}


def _words(text: str) -> list[str]:
    folded = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return [w for w in re.findall(r"[a-z0-9]+", folded) if len(w) >= 3 and w not in _STOPWORDS]


class FakeEmbedder:
    """Bag of words hashed into 64 dimensions: shared words mean close vectors."""

    def __init__(self, dimension: int = 64) -> None:
        self.dimension = dimension
        self.calls: list[list[str]] = []

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        vectors = []
        for text in texts:
            vector = [0.0] * self.dimension
            for word in _words(text):
                # Stem lightly so "porte"/"portes" and "frein"/"freinage" match.
                stem = word[:5]
                slot = int(hashlib.md5(stem.encode()).hexdigest(), 16) % self.dimension
                vector[slot] += 1.0
            norm = math.sqrt(sum(v * v for v in vector)) or 1.0
            vectors.append([v / norm for v in vector] if any(vector) else [1.0 / math.sqrt(self.dimension)] * self.dimension)
        return vectors

    def ping(self) -> bool:
        return True


class FakeChat:
    """Returns a scripted answer and records every call.

    `error` makes every call fail, as when Ollama is switched off.
    """

    def __init__(self, answer: str = "On réarme la porte depuis le pupitre [1].", error: Exception | None = None) -> None:
        self.answer = answer
        self.error = error
        self.calls: list[tuple[str, str]] = []
        self.schemas: list[dict | None] = []

    def chat(self, system: str, user: str, *, json_schema: dict | None = None) -> str:
        self.calls.append((system, user))
        self.schemas.append(json_schema)
        if self.error is not None:
            raise self.error
        return self.answer


class FakeTranscriber:
    def __init__(self, segments: list[Segment]) -> None:
        self.segments = segments
        self.calls: list[Path] = []
        self.prompts: list[str | None] = []

    def transcribe(self, audio_path: Path, *, prompt: str | None = None) -> list[Segment]:
        self.calls.append(audio_path)
        self.prompts.append(prompt)
        return list(self.segments)


def fake_extract(source: Path, destination: Path) -> Path:
    destination.write_bytes(b"RIFF fake wav")
    return destination


MICHEL_SEGMENTS = [
    Segment(0.0, 6.0, "Bonjour, je suis Michel, je vous montre les portes des rames."),
    Segment(6.0, 14.0, "Quand une porte ne se verrouille plus, on réarme la porte depuis le pupitre du conducteur."),
    Segment(14.0, 22.0, "Si le réarmement ne suffit pas, on vérifie le capteur de fin de course de la porte."),
    # Long pause: the brakes topic starts a new chunk at 0:40.
    Segment(40.0, 48.0, "Pour les freins, on contrôle la pression du circuit de freinage avant chaque départ."),
    Segment(48.0, 55.0, "Une pression trop basse sur le freinage interdit le départ du train."),
]


# Léna's voice note in the demo (fictional person, simulated note).
LENA_SEGMENTS = [
    Segment(0.0, 7.5, "Bonjour, c'est Léna, il est 9h04, je suis gare de Lyon voie 11 sur la rame 63B."),
    Segment(7.5, 15.0, "La porte de l'UM ne se verrouille plus, le réarmement depuis le pupitre ne suffit pas."),
]
