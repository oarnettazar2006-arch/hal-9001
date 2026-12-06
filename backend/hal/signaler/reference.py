"""Reference data read once at startup: sectors and the business glossary."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

from pydantic import BaseModel


class Sector(BaseModel):
    id: str
    nom: str


@dataclass(frozen=True)
class Reference:
    """The line's reference files, passed together to the Signaler (R02: one parameter, not two)."""

    sectors: list[Sector]
    glossary: list[str]


def load_sectors(path: Path) -> list[Sector]:
    """Read backend/config/secteurs.json. A missing or broken file stops the server."""

    data = json.loads(path.read_text(encoding="utf-8"))
    sectors = [Sector.model_validate(item) for item in data["secteurs"]]
    if not sectors:
        raise ValueError(f"{path} ne contient aucun secteur.")
    return sectors


def load_glossary(path: Path) -> list[str]:
    """Read the optional glossary: one term per line, # starts a comment."""

    if not path.is_file():
        return []
    terms = []
    for line in path.read_text(encoding="utf-8").splitlines():
        term = line.strip()
        if term and not term.startswith("#"):
            terms.append(term)
    return terms


def whisper_prompt(terms: list[str]) -> str | None:
    """Whisper's initial_prompt: the terms only, as a short French sentence.

    Whisper reads the prompt as text said just before the audio, so it
    favours these spellings. Definitions are left out: they would be noise.
    """

    words = [term.split(":", 1)[0].strip() for term in terms]
    words = [word for word in words if word]
    if not words:
        return None
    return "Vocabulaire de maintenance ferroviaire : " + ", ".join(words) + "."


def glossary_block(terms: list[str]) -> str:
    """The glossary for a Ministral prompt (Signaler, Formation, brief question)."""

    lines = "\n".join(f"- {term}" for term in terms)
    return f"GLOSSAIRE DU MÉTIER (pour comprendre le jargon, jamais une source à citer) :\n{lines}"
