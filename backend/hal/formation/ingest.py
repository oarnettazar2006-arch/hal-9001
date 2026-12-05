"""Ingestion: video or audio -> dated transcript -> chunks -> bge-m3 vectors -> ChromaDB.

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
from hal.formation.store import FormationStore, MediaInfo, open_client
from hal.models import format_minute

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


def default_media_id(path: Path) -> str:
    prefix = "vid" if media_type(path) == "video" else "aud"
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
    transcript_path = save_transcript(settings.transcripts_dir, media, segments, settings.whisper_model)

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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-ingest",
        description="Ajoute une vidéo ou un audio d'expert à la base Formation.",
    )
    parser.add_argument("fichier", type=Path, help="vidéo ou audio à ingérer")
    parser.add_argument("--auteur", required=True, help="qui parle, par exemple Michel")
    parser.add_argument("--titre", help="titre affiché dans les sources (par défaut : nom du fichier)")
    parser.add_argument("--id", dest="media_id", help="identifiant (par défaut : vid_<nom du fichier>)")
    parser.add_argument(
        "--nom-public",
        help="nom du fichier dans frontend/public/media/ (par défaut : le même nom)",
    )
    parser.add_argument("--date", help="date d'enregistrement ISO 8601, si connue")
    parser.add_argument("--glossaire", help="mots du métier, pour aider la transcription")
    args = parser.parse_args(argv)

    source: Path = args.fichier.expanduser().resolve()
    settings = get_settings()
    media = MediaInfo(
        media_id=args.media_id or default_media_id(source),
        file_name=args.nom_public or source.name,
        title=args.titre or source.stem,
        author=args.auteur,
        media_type=media_type(source),
        date=args.date,
    )

    # Imported here so --help stays fast.
    from hal.ai.ollama import OllamaEmbedder
    from hal.ai.whisper import WhisperTranscriber

    print(f"Ingestion de {source.name} -> {media.media_id} ({media.title}, {media.author})")
    print(f"Base : {settings.chroma_dir}")
    try:
        result = ingest_media(
            source,
            media,
            settings=settings,
            transcriber=WhisperTranscriber(
                model_name=settings.whisper_model,
                device=settings.whisper_device,
                compute_type=settings.whisper_compute_type,
                language=settings.whisper_language,
            ),
            embedder=OllamaEmbedder(
                url=settings.ollama_url,
                model=settings.embed_model,
                keep_alive=settings.embed_keep_alive,
                timeout=settings.ollama_timeout_seconds,
            ),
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
