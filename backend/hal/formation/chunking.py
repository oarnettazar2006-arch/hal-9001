"""Group dated transcript segments into chunks of about 20 seconds."""

from __future__ import annotations

from dataclasses import dataclass

from hal.ai.base import Segment


@dataclass(frozen=True)
class Chunk:
    """A piece of a video (start and end in seconds) or of a document (page)."""

    index: int
    text: str
    start: float
    end: float
    page: int | None = None  # PDF page from 1; None for media and plain text


def chunk_segments(
    segments: list[Segment],
    *,
    max_characters: int,
    max_gap_seconds: float,
    overlap_segments: int = 0,
) -> list[Chunk]:
    """Join consecutive segments until the text is too long or speech pauses.

    A chunk starts at its first segment and ends at its last one, so a
    citation always points to the moment the words are spoken. The last
    `overlap_segments` of a chunk are repeated at the start of the next one,
    except after a long pause, so an idea cut in two is still found.
    """

    ordered = sorted((s for s in segments if s.text.strip()), key=lambda s: (s.start, s.end))
    chunks: list[Chunk] = []
    current: list[Segment] = []

    def flush() -> None:
        chunks.append(
            Chunk(
                index=len(chunks),
                text=" ".join(s.text.strip() for s in current),
                start=current[0].start,
                end=current[-1].end,
            )
        )

    for segment in ordered:
        if not current:
            current = [segment]
            continue
        gap = segment.start - current[-1].end
        candidate_length = sum(len(s.text) + 1 for s in current) + len(segment.text)
        if gap <= max_gap_seconds and candidate_length <= max_characters:
            current.append(segment)
            continue
        flush()
        keep = current[-overlap_segments:] if overlap_segments and gap <= max_gap_seconds else []
        # Never let the overlap alone make the next chunk too long.
        while keep and sum(len(s.text) + 1 for s in keep) + len(segment.text) > max_characters:
            keep = keep[1:]
        current = [*keep, segment]

    if current:
        flush()
    return chunks
