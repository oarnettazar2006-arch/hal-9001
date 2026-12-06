"""Shapes shared by several routes, copied from docs/API.md (types communs)."""

from __future__ import annotations

import re
import unicodedata
from typing import Any, Literal
from urllib.parse import quote

from pydantic import BaseModel, SerializerFunctionWrapHandler, model_serializer

from hal.calcul import Calcul
from hal.errors import ApiError

UNKNOWN_ANSWER = "Je ne sais pas."
# O29: a Formation or brief question is this long at most, in characters. Without
# an account, Formation is open to everyone (O27, option B), and the question is
# kept for the metrics (O23): its text can become a theme's example.
QUESTION_MAX_CHARS = 500


def check_question_length(question: str) -> None:
    """400 QUESTION_TROP_LONGUE above the cap: before any model call, never kept."""

    if len(question) > QUESTION_MAX_CHARS:
        raise ApiError(
            400, "QUESTION_TROP_LONGUE", f"Question trop longue : {QUESTION_MAX_CHARS} caractères au plus. Raccourcis-la."
        )
# O25: the cited passage shown with a source, so the jury can check the citation.
EXCERPT_MAX = 280
ELLIPSIS = "…"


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
    # O25: the exact words of the cited passage (transcript at that minute, text
    # of the PDF page, description of the report), EXCERPT_MAX characters at most.
    # « … » marks where the passage was cut. None: no text to show.
    extrait: str | None = None

    def place(self) -> Source:
        """The same source without its excerpt: two chunks of one PDF page are one place."""

        return self.model_copy(update={"extrait": None})


class MaybeStale(BaseModel):
    """J23: a newer field note that contradicts a step of the cited expert source.

    `source` is the field note (type "signalement"), `constat` the sentence that
    contradicts the expert. Shown under the answer as « Peut-être périmé ».
    """

    source: Source
    constat: str


class Answer(BaseModel):
    """Answer of a free question. `sait` is false when no source is reliable."""

    reponse: str
    sources: list[Source]
    sait: bool
    # O25: local models really called and server time; set by the route.
    calcul: Calcul | None = None
    # J23, optional: no detection runs yet (roadmap); only the demo replay sets it.
    peut_etre_perime: MaybeStale | None = None

    @model_serializer(mode="wrap")
    def _drop_missing_alert(self, handler: SerializerFunctionWrapHandler) -> dict[str, Any]:
        # J23: without an alert, the field is left out, so the contract of every
        # other answer stays byte for byte the same.
        data = handler(self)
        if data.get("peut_etre_perime") is None:
            data.pop("peut_etre_perime", None)
        return data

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


# Excerpts (O25) -------------------------------------------------------------------

_SENTENCE_START = re.compile(r"(?<=[.!?…])\s+")
_HINT_WORD_MIN = 4


def _words(text: str) -> set[str]:
    bare = unicodedata.normalize("NFD", text.lower())
    bare = "".join(char for char in bare if not unicodedata.combining(char))
    return {word for word in re.findall(r"[a-z0-9]+", bare) if len(word) >= _HINT_WORD_MIN}


def _cut(text: str, start: int, limit: int) -> str:
    """The text from `start`, `limit` characters at most, cut between words with « … »."""

    prefix = ELLIPSIS if start > 0 else ""
    piece = text[start:].strip()
    if len(prefix) + len(piece) <= limit:
        return prefix + piece
    room = limit - len(prefix) - len(ELLIPSIS)
    head = piece[: room + 1]
    head = head[: head.rfind(" ")] if " " in head else piece[:room]
    return prefix + head[:room].rstrip(" ,;:") + ELLIPSIS


def _best_start(text: str, hint: str, limit: int) -> int:
    """The sentence start whose window shares the most words with `hint` (no model).

    Ties go to the earliest sentence: the excerpt then reads from the start.
    """

    wanted = _words(hint)
    if not wanted:
        return 0
    starts = [0, *(match.end() for match in _SENTENCE_START.finditer(text))]
    return max(starts, key=lambda start: (len(wanted & _words(text[start : start + limit])), -start))


def make_excerpt(text: str | None, *, hint: str = "", start_at: str | None = None, limit: int = EXCERPT_MAX) -> str | None:
    """The exact words of a cited passage, `limit` characters at most.

    - `start_at`: the passage starts at these words when the text holds them
      (the expert's sentence of the brief bridge);
    - `hint`: for a text too long to show whole, the window of sentences that
      shares the most words with the answer that cites it;
    - otherwise the start of the text.
    Only spaces are touched (runs of spaces become one); « … » marks a cut.
    """

    clean = re.sub(r"\s+", " ", text or "").strip()
    if not clean:
        return None
    start = 0
    focus = re.sub(r"\s+", " ", start_at or "").strip()
    if focus and focus in clean:
        start = clean.index(focus)
    elif hint and len(clean) > limit:
        start = _best_start(clean, hint, limit)
    return _cut(clean, start, limit)
