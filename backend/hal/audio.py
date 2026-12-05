"""ffmpeg: take the sound of any video or audio file, as 16 kHz mono WAV."""

from __future__ import annotations

import shutil
import subprocess
import wave
from pathlib import Path

VIDEO_EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}


class AudioError(Exception):
    """The file could not be read as audio."""


class AudioTooLongError(AudioError):
    """The sound lasts longer than the allowed maximum (voice notes, O24)."""

    def __init__(self, max_seconds: float) -> None:
        self.max_seconds = max_seconds
        super().__init__(f"plus de {max_seconds:g} s de son.")


# ffmpeg writes a little past the limit, so a note right at the limit passes
# and a longer one is seen as longer.
_OVERRUN_SECONDS = 1.0


def wav_seconds(path: Path) -> float:
    """Duration of a WAV written by ffmpeg, from its sample count."""

    with wave.open(str(path), "rb") as sound:
        return sound.getnframes() / sound.getframerate()


def media_type(path: Path) -> str:
    return "video" if path.suffix.lower() in VIDEO_EXTENSIONS else "audio"


def extract_audio(
    source: Path,
    destination: Path,
    *,
    timeout_seconds: int = 900,
    max_seconds: float | None = None,
) -> Path:
    """Write the soundtrack of `source` to `destination` (WAV, mono, 16 kHz).

    With `max_seconds` (voice notes), ffmpeg stops writing just past the
    limit (`-t`): a long or looping file costs at most that much decoding.
    The length is measured on the decoded sound, never read from the file's
    own metadata, which a sender controls. Above the limit: AudioTooLongError.
    Formation (videos, long audio) calls without a limit.
    """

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
        # A regular file on stdin stays seekable with fd: (unlike pipe:0).
        # No input protocol may open a second file or a network resource.
        "-protocol_whitelist",
        "fd",
        "-i",
        "fd:",
        "-vn",
        *(["-t", f"{max_seconds + _OVERRUN_SECONDS:g}"] if max_seconds is not None else []),
        "-ac",
        "1",
        "-ar",
        "16000",
        "-c:a",
        "pcm_s16le",
        str(destination),
    ]
    try:
        with source.open("rb") as audio:
            completed = subprocess.run(
                command, stdin=audio, capture_output=True, text=True, timeout=timeout_seconds, check=False
            )
    except OSError as exc:
        raise AudioError(f"Impossible de lire le fichier avec ffmpeg : {exc}") from exc
    except subprocess.TimeoutExpired as exc:
        raise AudioError(f"ffmpeg a dépassé {timeout_seconds} s.") from exc
    if completed.returncode != 0:
        raise AudioError(f"ffmpeg a échoué : {completed.stderr.strip()[:300]}")
    if not destination.is_file() or destination.stat().st_size <= 44:
        raise AudioError("ffmpeg n'a produit aucun son (fichier sans piste audio ?).")
    if max_seconds is not None:
        try:
            seconds = wav_seconds(destination)
        except (wave.Error, EOFError, ZeroDivisionError) as exc:
            raise AudioError("ffmpeg a produit un son illisible.") from exc
        if seconds > max_seconds:
            destination.unlink(missing_ok=True)
            raise AudioTooLongError(max_seconds)
    return destination
