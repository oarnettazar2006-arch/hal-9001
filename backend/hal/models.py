"""Shapes shared by several routes, copied from docs/API.md (types communs)."""

from __future__ import annotations

from typing import Literal
from urllib.parse import quote

from pydantic import BaseModel

UNKNOWN_ANSWER = "Je ne sais pas."


class Source(BaseModel):
    """Where a piece of information comes from. A click opens `url`."""

    type: Literal["signalement", "video", "document"]
    id: str
    titre: str
    auteur: str
    date: str | None = None
    minute: str | None = None
    page: int | None = None
    url: str | None = None


class Answer(BaseModel):
    """Answer of a free question. `sait` is false when no source is reliable."""

    reponse: str
    sources: list[Source]
    sait: bool

    @classmethod
    def unknown(cls) -> Answer:
        return cls(reponse=UNKNOWN_ANSWER, sources=[], sait=False)


def format_minute(seconds: float) -> str:
    """12:34 style timestamp, or 1:02:03 past one hour."""

    total = max(0, int(seconds))
    hours, rest = divmod(total, 3600)
    minutes, secs = divmod(rest, 60)
    if hours:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def media_url(file_name: str, seconds: float) -> str:
    """Public URL of a demo media at a given second, served by Next.js."""

    return f"/media/{quote(file_name)}#t={max(0, int(seconds))}"


def document_url(file_name: str, page: int | None) -> str:
    """Public URL of a demo document, at a given page for a PDF."""

    url = f"/media/{quote(file_name)}"
    return f"{url}#page={page}" if page else url
