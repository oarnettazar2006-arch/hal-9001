"""Photo joined to a report (O11): check, convert, shrink for the model, store.

- Accepted: JPEG and PNG, read from their first bytes (the declared type and
  the file name are ignored). HEIC (iPhone) is converted to JPEG by macOS
  `sips`, called with an argument list, never through a shell.
- 10 MB at most. An empty, unknown or broken file is refused: PHOTO_ILLISIBLE.
- The model gets a copy shrunk to 1024 px (fewer image tokens, same
  inscriptions). The stored photo is the agent's photo, as sent (HEIC
  converted).
- A draft photo lives in a temporary folder and is deleted with it. A photo is
  only written to `backend/data/photos/` when the agent validates the report.
"""

from __future__ import annotations

import hashlib
import logging
import re
import shutil
import subprocess
import tempfile
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from hal.errors import ApiError

log = logging.getLogger(__name__)

PHOTO_FIELD = "photo"
MODEL_MAX_SIDE = 1024
_SIPS_TIMEOUT_SECONDS = 60

_JPEG = b"\xff\xd8\xff"
_PNG = b"\x89PNG\r\n\x1a\n"
# ISO base media file: bytes 4-8 are "ftyp", then the major brand.
_HEIC_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1"}

MEDIA_TYPES = {"jpg": "image/jpeg", "png": "image/png"}


@dataclass(frozen=True)
class Photo:
    """A checked photo: JPEG or PNG bytes, and the copy the model reads."""

    data: bytes
    extension: str  # "jpg" or "png"
    model_data: bytes
    source_digest: str | None = None  # Hash of the upload, before HEIC conversion.

    @property
    def media_type(self) -> str:
        return MEDIA_TYPES[self.extension]


def unreadable(message: str) -> ApiError:
    return ApiError(400, "PHOTO_ILLISIBLE", message)


def sniff(data: bytes) -> str | None:
    """"jpg", "png", "heic" from the first bytes, else None."""

    # No end-of-file check: some phones append data after a JPEG's end marker.
    if data.startswith(_JPEG) and len(data) > 128:
        return "jpg"
    if data.startswith(_PNG) and data[12:16] == b"IHDR":
        return "png"
    if data[4:8] == b"ftyp" and data[8:12] in _HEIC_BRANDS:
        return "heic"
    return None


def _sips(arguments: list[str]) -> None:
    """Run macOS sips with an argument list: no shell, no string to inject into."""

    executable = shutil.which("sips")
    if executable is None:
        raise unreadable("Photo HEIC : la conversion demande macOS (sips). Envoie un JPEG ou un PNG.")
    try:
        subprocess.run(
            [executable, *arguments],
            check=True,
            capture_output=True,
            timeout=_SIPS_TIMEOUT_SECONDS,
        )
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
        raise unreadable("Photo illisible : la conversion a échoué.") from exc


def sips_to_jpeg(source: Path, destination: Path) -> Path:
    """HEIC -> JPEG with macOS sips."""

    _sips(["-s", "format", "jpeg", str(source), "--out", str(destination)])
    return destination


def shrink_photo(source: Path, destination: Path, max_side: int) -> Path:
    """Decode and resize with sips on macOS or the project's FFmpeg elsewhere."""

    if shutil.which("sips"):
        _sips(["-Z", str(max_side), str(source), "--out", str(destination)])
    else:
        binary = shutil.which("ffmpeg")
        if not binary:
            raise unreadable("Aucun décodeur de photo disponible sur le serveur.")
        # Use an image demuxer for the checked type. Limit decoded dimensions
        # before allocating the frame and fail on decoding errors.
        image_format = "mjpeg" if source.suffix == ".jpg" else "png_pipe"
        scale = f"scale='min(iw,{max_side})':'min(ih,{max_side})':force_original_aspect_ratio=decrease"
        try:
            subprocess.run(
                [binary, "-nostdin", "-v", "error", "-xerror", "-err_detect", "explode",
                 "-f", image_format, "-max_pixels", "50000000", "-i", str(source),
                 "-vf", scale, "-frames:v", "1", "-update", "1", str(destination)],
                timeout=_SIPS_TIMEOUT_SECONDS, check=True, capture_output=True,
            )
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            raise unreadable("Photo illisible : le décodage a échoué.") from exc
    if not destination.is_file() or destination.stat().st_size == 0:
        raise unreadable("Photo illisible : aucune image décodée.")
    return destination


Converter = Callable[[Path, Path], Path]
Shrinker = Callable[[Path, Path, int], Path | None]


def prepare(
    data: bytes,
    *,
    convert_heic: Converter = sips_to_jpeg,
    shrink: Shrinker = shrink_photo,
) -> Photo:
    """Check a received photo, convert HEIC, and make the model's copy."""

    kind = sniff(data)
    if kind is None:
        raise unreadable("Photo illisible : JPEG, PNG ou HEIC attendu.")
    source_digest = hashlib.sha256(data).hexdigest()
    with tempfile.TemporaryDirectory(prefix="hal-photo-") as tmp:
        folder = Path(tmp)
        if kind == "heic":
            source = folder / "photo.heic"
            source.write_bytes(data)
            data = convert_heic(source, folder / "photo.jpg").read_bytes()
            kind = sniff(data)
            if kind != "jpg":
                raise unreadable("Photo illisible : la conversion HEIC n'a pas donné un JPEG.")
        original = folder / f"original.{kind}"
        original.write_bytes(data)
        small = shrink(original, folder / f"modele.{kind}", MODEL_MAX_SIDE)
        model_data = small.read_bytes() if small is not None and small.exists() else data
    return Photo(data=data, extension=kind, model_data=model_data, source_digest=source_digest)


class PhotoStore:
    """Validated photos, one file per report: backend/data/photos/<id>.<jpg|png>."""

    def __init__(self, folder: Path) -> None:
        self._folder = folder

    def path(self, report_id: str, extension: str) -> Path:
        if extension not in MEDIA_TYPES or not report_id.replace("_", "").isalnum():
            raise ValueError("invalid photo name")
        return self._folder / f"{report_id}.{extension}"

    def save(self, report_id: str, photo: Photo) -> str:
        """Write the photo; returns its file name, kept in SQLite."""

        self._folder.mkdir(parents=True, exist_ok=True)
        target = self.path(report_id, photo.extension)
        try:
            target.write_bytes(photo.data)
        except OSError:
            # Disk full or similar: no half-written photo left behind.
            target.unlink(missing_ok=True)
            raise
        return target.name

    def find(self, file_name: str) -> Path | None:
        """The stored file, only if it is a direct child of the photos folder."""

        candidate = (self._folder / file_name).resolve()
        if candidate.parent != self._folder.resolve() or not candidate.is_file():
            return None
        return candidate

    def delete(self, file_name: str) -> None:
        path = self.find(file_name)
        if path is not None:
            path.unlink(missing_ok=True)

    def quarantine_orphans(self, linked: set[str]) -> None:
        """Keep unlinked, server-named files for recovery outside the serving directory."""

        quarantine = self._folder.parent / "photos-orphaned"
        for path in self._folder.iterdir():
            if path.name in linked or not re.fullmatch(r"sig_[0-9a-f]{12}\.(jpg|png)", path.name):
                continue
            if not path.is_file() or path.is_symlink():
                continue
            quarantine.mkdir(exist_ok=True)
            # Reserve a unique destination; never overwrite a previously recovered copy.
            with tempfile.NamedTemporaryFile(
                dir=quarantine, prefix=path.stem + "-", suffix=path.suffix, delete=False,
            ) as reserved:
                dest = Path(reserved.name)
            try:
                path.replace(dest)
            except OSError:
                dest.unlink(missing_ok=True)
                raise

    def count(self) -> int:
        return sum(1 for _ in self._folder.glob("*")) if self._folder.exists() else 0
