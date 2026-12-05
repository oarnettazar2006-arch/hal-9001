"""ffmpeg: take the sound of any video or audio file, as 16 kHz mono WAV."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}


class AudioError(Exception):
    """The file could not be read as audio."""


def media_type(path: Path) -> str:
    return "video" if path.suffix.lower() in VIDEO_EXTENSIONS else "audio"


def extract_audio(source: Path, destination: Path, *, timeout_seconds: int = 900) -> Path:
    """Write the soundtrack of `source` to `destination` (WAV, mono, 16 kHz)."""

    binary = shutil.which("ffmpeg")
    if binary is None:
        raise AudioError("ffmpeg est introuvable. Installe-le (brew install ffmpeg).")
    if not source.is_file():
        raise AudioError(f"Fichier introuvable : {source}")
    destination.parent.mkdir(parents=True, exist_ok=True)
    command = [
        binary,
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-i",
        str(source),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        str(destination),
    ]
    try:
        completed = subprocess.run(command, capture_output=True, text=True, timeout=timeout_seconds, check=False)
    except subprocess.TimeoutExpired as exc:
        raise AudioError(f"ffmpeg a dépassé {timeout_seconds} s.") from exc
    if completed.returncode != 0:
        raise AudioError(f"ffmpeg a échoué : {completed.stderr.strip()[:300]}")
    if not destination.is_file() or destination.stat().st_size <= 44:
        raise AudioError("ffmpeg n'a produit aucun son (fichier sans piste audio ?).")
    return destination
