"""Written expert interviews: read .txt, .md and .pdf, then cut them into chunks.

A chunk never crosses a PDF page, so a citation always opens the right page.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path

from hal.formation.chunking import Chunk

DOCUMENT_EXTENSIONS = {".txt", ".md", ".markdown", ".pdf"}
# A chunk holding an overlap may reach 1.5 times the target size.
OVERLAP_SLACK = 1.5

_BLANK_LINE = re.compile(r"\n\s*\n")
_SENTENCE_END = re.compile(r"(?<=[.!?…])\s+")
_MD_LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")
_MD_HEADING = re.compile(r"^\s{0,3}#{1,6}\s*", flags=re.MULTILINE)
_MD_BULLET = re.compile(r"^\s*(?:[-*+]|\d+[.)])\s+", flags=re.MULTILINE)
_MD_QUOTE = re.compile(r"^\s*>\s?", flags=re.MULTILINE)
_MD_RULE = re.compile(r"^\s*(?:-{3,}|\*{3,}|_{3,})\s*$", flags=re.MULTILINE)


class DocumentError(Exception):
    """The file could not be read as a text document."""


@dataclass(frozen=True)
class Page:
    """Text of one PDF page (number from 1), or of a whole text file (number None)."""

    number: int | None
    text: str


def is_document(path: Path) -> bool:
    return path.suffix.lower() in DOCUMENT_EXTENSIONS


def clean_markdown(text: str) -> str:
    """Keep the words, drop the Markdown marks the model and the front do not need."""

    text = _MD_RULE.sub("", text)
    text = _MD_LINK.sub(r"\1", text)
    text = _MD_HEADING.sub("", text)
    text = _MD_BULLET.sub("", text)
    text = _MD_QUOTE.sub("", text)
    return text.replace("**", "").replace("__", "").replace("`", "")


def _read_text_file(path: Path) -> str:
    raw = path.read_bytes()
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("latin-1")


def read_document(path: Path) -> list[Page]:
    """Pages of text, in order. Empty pages are skipped."""

    if not path.is_file():
        raise DocumentError(f"Fichier introuvable : {path}")
    suffix = path.suffix.lower()
    if suffix not in DOCUMENT_EXTENSIONS:
        raise DocumentError(f"Format non pris en charge : {suffix} (attendu : .txt, .md ou .pdf)")

    if suffix == ".pdf":
        from pypdf import PdfReader
        from pypdf.errors import PdfReadError

        try:
            reader = PdfReader(path)
            # NFKC turns PDF ligatures back into letters ("ﬁ" -> "fi").
            pages = [
                Page(number, unicodedata.normalize("NFKC", page.extract_text() or ""))
                for number, page in enumerate(reader.pages, start=1)
            ]
        except (PdfReadError, OSError, ValueError) as exc:
            raise DocumentError(f"PDF illisible : {exc}") from exc
    else:
        text = _read_text_file(path)
        if suffix in {".md", ".markdown"}:
            text = clean_markdown(text)
        pages = [Page(None, text)]

    kept = [page for page in pages if page.text.strip()]
    if not kept:
        raise DocumentError("Aucun texte lisible dans ce document (un PDF scanné n'a pas de texte).")
    return kept


def _split_long(text: str, max_characters: int) -> list[str]:
    """Cut a paragraph longer than a chunk at sentence ends, then between words."""

    if len(text) <= max_characters:
        return [text]
    pieces: list[str] = []
    for sentence in _SENTENCE_END.split(text):
        if len(sentence) <= max_characters:
            pieces.append(sentence)
            continue
        line = ""
        for word in sentence.split():
            if line and len(line) + 1 + len(word) > max_characters:
                pieces.append(line)
                line = word
            else:
                line = f"{line} {word}".strip()
        if line:
            pieces.append(line)
    return pieces


def paragraphs(text: str) -> list[str]:
    """Paragraphs separated by a blank line, each on one line."""

    return [" ".join(block.split()) for block in _BLANK_LINE.split(text.replace("\r", "")) if block.strip()]


def chunk_document(
    pages: list[Page],
    *,
    max_characters: int,
    overlap_units: int = 1,
) -> list[Chunk]:
    """Pack whole paragraphs into chunks of about `max_characters`.

    A paragraph too long for one chunk is cut at sentence ends. The last
    piece of a chunk is repeated at the start of the next one on the same
    page (up to 1.5 times the target size), so a question keeps its answer
    and an idea cut in two is still found. A chunk never spans two pages.
    """

    chunks: list[Chunk] = []
    for page in pages:
        units = [piece for paragraph in paragraphs(page.text) for piece in _split_long(paragraph, max_characters)]
        for group in _pack_page(units, max_characters, overlap_units):
            chunks.append(Chunk(index=len(chunks), text=" ".join(group), start=0.0, end=0.0, page=page.number))
    return chunks


def _length(units: list[str]) -> int:
    return sum(len(unit) + 1 for unit in units) - 1 if units else 0


def _overlap(previous: list[str], unit: str, max_characters: int, overlap_units: int) -> list[str]:
    """The last pieces of a full chunk, repeated before `unit` at the start of the next one.

    The overlap may push a chunk a little past the target, so an interview
    question stays with its answer; never much more.
    """
    keep = previous[-overlap_units:] if overlap_units else []
    while keep and _length([*keep, unit]) > max_characters * OVERLAP_SLACK:
        keep = keep[1:]
    return keep


def _pack_page(units: list[str], max_characters: int, overlap_units: int) -> list[list[str]]:
    """The pieces of one page, grouped into chunks (R02: split out of chunk_document)."""
    groups: list[list[str]] = []
    current: list[str] = []
    for unit in units:
        if current and _length([*current, unit]) > max_characters:
            groups.append(current)
            current = [*_overlap(current, unit, max_characters, overlap_units), unit]
        else:
            current.append(unit)
    if current:
        groups.append(current)
    return groups
