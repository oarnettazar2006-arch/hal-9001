"""Ingestion into the Formation base, in the same "formation" collection.

- video or audio -> dated transcript -> chunks -> bge-m3 vectors -> ChromaDB;
- written interview (.txt, .md, .pdf) -> text by page -> chunks -> vectors -> ChromaDB.

Command line (from the repository root):
    uv run --project backend hal-ingest <file> --auteur Michel --titre "Michel · portes"
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
import time
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from hal.ai.base import Embedder, Segment, Transcriber
from hal.audio import AudioError, extract_audio, media_type
from hal.config import Settings, get_settings
from hal.errors import AiUnavailableError
from hal.formation.chunking import Chunk, chunk_segments
from hal.formation.documents import DocumentError, Page, chunk_document, is_document, read_document
from hal.formation.store import FormationStore, MediaInfo, open_client
from hal.models import format_minute
from hal.signaler.reference import load_glossary, whisper_prompt

Log = Callable[[str], None]


@dataclass(frozen=True)
class IngestResult:
    media: MediaInfo
    segments: list[Segment]
    chunks: list[Chunk]
    dimension: int
    transcript_path: Path
    stored: int
    total_in_base: int


def slugify(text: str) -> str:
    folded = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", folded.lower()).strip("_") or "media"


def source_type(path: Path) -> str:
    """Kind of source: document (written interview), video or audio."""

    return "document" if is_document(path) else media_type(path)


def default_media_id(path: Path) -> str:
    prefix = {"video": "vid", "audio": "aud", "document": "doc"}[source_type(path)]
    return f"{prefix}_{slugify(path.stem)}"


def save_transcript(directory: Path, media: MediaInfo, segments: list[Segment], model: str) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{media.media_id}.json"
    payload = {
        "media_id": media.media_id,
        "fichier": media.file_name,
        "titre": media.title,
        "auteur": media.author,
        "date": media.date,
        "modele": model,
        "segments": [{"debut": round(s.start, 2), "fin": round(s.end, 2), "texte": s.text} for s in segments],
    }
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def ingest_media(
    source: Path,
    media: MediaInfo,
    *,
    settings: Settings,
    transcriber: Transcriber,
    embedder: Embedder,
    store: FormationStore,
    extract: Callable[[Path, Path], Path] = extract_audio,
    glossary: str | None = None,
    log: Log = lambda _message: None,
) -> IngestResult:
    """Run the five steps and replace this media's chunks in the base."""

    with tempfile.TemporaryDirectory(prefix="hal-audio-") as tmp:
        started = time.monotonic()
        wav = extract(source, Path(tmp) / "audio.wav")
        log(f"1/5 Audio extrait (ffmpeg, 16 kHz mono) en {time.monotonic() - started:.1f} s")

        started = time.monotonic()
        segments = transcriber.transcribe(wav, prompt=glossary)
    duration = segments[-1].end if segments else 0.0
    log(
        f"2/5 Transcription : {len(segments)} segments datés, {format_minute(duration)} de parole, "
        f"en {time.monotonic() - started:.1f} s"
    )
    for segment in segments[:6]:
        log(f"      [{format_minute(segment.start)} -> {format_minute(segment.end)}] {segment.text}")
    if len(segments) > 6:
        log(f"      ... ({len(segments) - 6} autres)")
    transcript_path = save_transcript(settings.transcripts_dir, media, segments, settings.whisper_ingest_model)

    chunks = chunk_segments(
        segments,
        max_characters=settings.chunk_max_characters,
        max_gap_seconds=settings.chunk_max_gap_seconds,
        overlap_segments=settings.chunk_overlap_segments,
    )
    log(f"3/5 Morceaux : {len(chunks)} (au plus {settings.chunk_max_characters} caractères)")
    for chunk in chunks[:3]:
        log(f"      #{chunk.index} [{format_minute(chunk.start)} -> {format_minute(chunk.end)}] {chunk.text[:90]}")

    started = time.monotonic()
    vectors = embedder.embed([chunk.text for chunk in chunks]) if chunks else []
    dimension = len(vectors[0]) if vectors else 0
    log(f"4/5 Vecteurs : {len(vectors)} x {dimension} ({settings.embed_model}) en {time.monotonic() - started:.1f} s")

    stored = store.replace_media(media, chunks, vectors)
    total = store.count()
    log(f"5/5 ChromaDB : {stored} morceaux rangés pour {media.media_id}, {total} au total dans la base")

    return IngestResult(
        media=media,
        segments=segments,
        chunks=chunks,
        dimension=dimension,
        transcript_path=transcript_path,
        stored=stored,
        total_in_base=total,
    )


@dataclass(frozen=True)
class DocumentIngestResult:
    media: MediaInfo
    pages: int
    characters: int
    chunks: list[Chunk]
    dimension: int
    stored: int
    total_in_base: int


def ingest_document(
    source: Path,
    media: MediaInfo,
    *,
    settings: Settings,
    embedder: Embedder,
    store: FormationStore,
    log: Log = lambda _message: None,
) -> DocumentIngestResult:
    """Read a written interview, then replace its chunks in the base (4 steps)."""

    started = time.monotonic()
    pages = read_document(source)
    characters = sum(len(page.text) for page in pages)
    kind = "PDF, pypdf" if source.suffix.lower() == ".pdf" else "texte"
    log(f"1/4 Texte lu ({kind}) : {len(pages)} page(s), {characters} caractères, en {time.monotonic() - started:.1f} s")
    return ingest_pages(pages, media, settings=settings, embedder=embedder, store=store, log=log)


def ingest_pages(
    pages: list[Page],
    media: MediaInfo,
    *,
    settings: Settings,
    embedder: Embedder,
    store: FormationStore,
    log: Log = lambda _message: None,
    max_characters: int | None = None,
) -> DocumentIngestResult:
    """Chunk text already read, then replace its chunks in the base.

    Shared by written interviews and by training cards validated from the
    field (O05): both are documents of the « formation » collection. A card
    passes its own length as `max_characters`: one chunk, so the problem and
    its solutions stay together and take a single place among the results.
    """

    characters = sum(len(page.text) for page in pages)
    size = max_characters or settings.chunk_max_characters
    chunks = chunk_document(pages, max_characters=size, overlap_units=1)
    log(f"2/4 Morceaux : {len(chunks)} (paragraphes, au plus {size} caractères)")
    for chunk in chunks[:3]:
        place = f"p. {chunk.page}" if chunk.page else "texte"
        log(f"      #{chunk.index} [{place}] {chunk.text[:90]}")

    started = time.monotonic()
    vectors = embedder.embed([chunk.text for chunk in chunks]) if chunks else []
    dimension = len(vectors[0]) if vectors else 0
    log(f"3/4 Vecteurs : {len(vectors)} x {dimension} ({settings.embed_model}) en {time.monotonic() - started:.1f} s")

    stored = store.replace_media(media, chunks, vectors)
    total = store.count()
    log(f"4/4 ChromaDB : {stored} morceaux rangés pour {media.media_id}, {total} au total dans la base")

    return DocumentIngestResult(
        media=media,
        pages=len(pages),
        characters=characters,
        chunks=chunks,
        dimension=dimension,
        stored=stored,
        total_in_base=total,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-ingest",
        description="Ajoute une vidéo, un audio ou une interview écrite (.txt, .md, .pdf) à la base Formation.",
    )
    parser.add_argument("fichier", type=Path, help="vidéo, audio ou document à ingérer")
    parser.add_argument("--auteur", required=True, help="qui parle ou qui répond, par exemple Michel")
    parser.add_argument("--titre", help="titre affiché dans les sources (par défaut : nom du fichier)")
    parser.add_argument("--id", dest="media_id", help="identifiant (par défaut : vid_, aud_ ou doc_<nom du fichier>)")
    parser.add_argument(
        "--nom-public",
        help="nom du fichier dans frontend/public/media/ (par défaut : le même nom)",
    )
    parser.add_argument("--date", help="date d'enregistrement ou d'écriture ISO 8601, si connue")
    parser.add_argument(
        "--niveau",
        type=int,
        choices=(1, 2, 3),
        default=1,
        help="niveau d'accès (O15) : 1 tout le monde (défaut), 2 technicien et plus, 3 référent et plus ; l'admin voit tout",
    )
    parser.add_argument(
        "--glossaire",
        help="mots du métier, pour aider la transcription (par défaut : les termes de backend/config/glossaire.txt)",
    )
    args = parser.parse_args(argv)

    source: Path = args.fichier.expanduser().resolve()
    settings = get_settings()
    if args.glossaire is None:
        # Same Whisper prompt as Signaler. Measured on Michel's real door video
        # (O06 part 2): without it, « pupitre » came out as « pépisseur ».
        args.glossaire = whisper_prompt(load_glossary(settings.glossary_path))
    media = MediaInfo(
        media_id=args.media_id or default_media_id(source),
        # O15: a document above level 1 gets no public link by default.
        # frontend/public/media/ is readable by anyone, whatever their level.
        file_name=args.nom_public or (source.name if args.niveau == 1 or not is_document(source) else ""),
        title=args.titre or source.stem,
        author=args.auteur,
        media_type=source_type(source),
        date=args.date,
        niveau=args.niveau,
    )

    # Imported here so --help stays fast.
    from hal.ai.ollama import OllamaEmbedder

    embedder = OllamaEmbedder(
        url=settings.ollama_url,
        model=settings.embed_model,
        keep_alive=settings.embed_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    )
    print(f"Ingestion de {source.name} -> {media.media_id} ({media.title}, {media.author}, niveau {media.niveau})")
    print(f"Base : {settings.chroma_dir}")

    if media.media_type == "document":
        try:
            ingest_document(
                source,
                media,
                settings=settings,
                embedder=embedder,
                store=FormationStore(open_client(settings.chroma_dir)),
                log=print,
            )
        except (DocumentError, AiUnavailableError) as exc:
            print(f"Erreur : {exc}", file=sys.stderr)
            return 1
        anchor = "#page=<n>" if source.suffix.lower() == ".pdf" else ""
        if not media.file_name:
            print("Pas de lien public : la source s'affiche sans lien (niveau au-dessus de 1).")
            return 0
        print(f"Lien d'une source : /media/{media.file_name}{anchor} (copie le fichier dans frontend/public/media/)")
        return 0

    from hal.ai.whisper import WhisperTranscriber

    try:
        result = ingest_media(
            source,
            media,
            settings=settings,
            transcriber=WhisperTranscriber(
                model_name=settings.whisper_ingest_model,
                device=settings.whisper_device,
                compute_type=settings.whisper_compute_type,
                language=settings.whisper_language,
            ),
            embedder=embedder,
            store=FormationStore(open_client(settings.chroma_dir)),
            glossary=args.glossaire,
            log=print,
        )
    except (AudioError, AiUnavailableError) as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 1
    print(f"Transcription datée : {result.transcript_path}")
    print(f"Lien d'une source : /media/{media.file_name}#t=<secondes> (copie le fichier dans frontend/public/media/)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
