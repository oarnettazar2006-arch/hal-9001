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


def answer_only(body: dict) -> dict:
    """The answer without its `calcul` (O25), after checking that part of the contract."""

    calcul = body.get("calcul")
    assert calcul is not None, "calcul attendu (O25)"
    assert calcul["local"] is True and calcul["ia_externe"] is False
    assert isinstance(calcul["duree_ms"], int) and calcul["duree_ms"] >= 0
    return {key: value for key, value in body.items() if key != "calcul"}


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
                slot = int(hashlib.md5(stem.encode(), usedforsecurity=False).hexdigest(), 16) % self.dimension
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
        self.images: list[list[bytes] | None] = []

    def chat(
        self,
        system: str,
        user: str,
        *,
        json_schema: dict | None = None,
        images: list[bytes] | None = None,
    ) -> str:
        self.calls.append((system, user))
        self.schemas.append(json_schema)
        self.images.append(images)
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


def make_pdf(pages: list[list[str]]) -> bytes:
    """A tiny real PDF with one text line per string: no binary file in Git.

    Latin-1 text (accents included) in Helvetica, WinAnsi encoding. An empty
    string leaves a blank line.
    """

    def escape(line: str) -> bytes:
        raw = line.encode("latin-1")
        return raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")

    objects: list[bytes] = []
    page_ids = [4 + 2 * n for n in range(len(pages))]
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    kids = b" ".join(b"%d 0 R" % pid for pid in page_ids)
    objects.append(b"<< /Type /Pages /Kids [%s] /Count %d >>" % (kids, len(pages)))
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    for page_id, lines in zip(page_ids, pages, strict=True):
        text = b" T* ".join(b"(" + escape(line) + b") Tj" for line in lines)
        stream = b"BT /F1 11 Tf 14 TL 50 800 Td " + text + b" ET"
        objects.append(
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            b"/Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>" % (page_id + 1)
        )
        objects.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")

    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % offset for offset in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)
    return bytes(out)


# Michel's simulated written interview (fictional expert): doors on page 1,
# brakes on page 2, so a citation must land on the right page.
MICHEL_PDF_PAGES = [
    [
        "Interview écrite simulée de Michel, expert fictif.",
        "",
        "Question : une porte ne se verrouille plus, que faire ?",
        "Réponse : on réarme la porte depuis le pupitre du conducteur.",
    ],
    [
        "Question : que vérifier sur les freins avant le départ ?",
        "Réponse : on contrôle la pression du circuit de freinage avant chaque départ.",
    ],
]


# --- Photos (O11) -------------------------------------------------------------


def make_png(width: int = 4, height: int = 3) -> bytes:
    """A real, tiny RGB PNG: no binary file in Git."""

    import struct
    import zlib

    def chunk(kind: bytes, body: bytes) -> bytes:
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    rows = b"".join(b"\x00" + b"\x80\x80\x80" * width for _ in range(height))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


# Start of a JPEG (SOI + JFIF header + an 8 x 8 frame header), padded:
# enough for the server's checks, not decodable.
FAKE_JPEG = (
    b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    + b"\xff\xc0\x00\x0b\x08\x00\x08\x00\x08\x01\x01\x11\x00"
    + b"\x00" * 200
    + b"\xff\xd9"
)
# Start of an iPhone HEIC file: ISO box "ftyp", brand "heic".
FAKE_HEIC = b"\x00\x00\x00\x18ftypheic\x00\x00\x00\x00mif1heic" + b"\x00" * 64


class FakeHeicConverter:
    """Stands in for macOS sips: records the call, writes a JPEG."""

    def __init__(self) -> None:
        self.calls: list[tuple[Path, Path]] = []

    def __call__(self, source: Path, destination: Path) -> Path:
        self.calls.append((source, destination))
        destination.write_bytes(FAKE_JPEG)
        return destination


def no_shrink(source: Path, destination: Path, max_side: int) -> None:
    """Tests never call sips: the model reads the photo as sent."""
