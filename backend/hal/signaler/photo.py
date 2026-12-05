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

import logging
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


def sips_shrink(source: Path, destination: Path, max_side: int) -> Path | None:
    """A copy whose longest side is at most `max_side`, or None without sips."""

    if shutil.which("sips") is None:
        return None
    _sips(["-Z", str(max_side), str(source), "--out", str(destination)])
    return destination


Converter = Callable[[Path, Path], Path]
Shrinker = Callable[[Path, Path, int], Path | None]


def prepare(
    data: bytes,
    *,
    convert_heic: Converter = sips_to_jpeg,
    shrink: Shrinker = sips_shrink,
) -> Photo:
    """Check a received photo, convert HEIC, and make the model's copy."""

    kind = sniff(data)
    if kind is None:
        raise unreadable("Photo illisible : JPEG, PNG ou HEIC attendu.")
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
        # On the Mac, sips decodes the image to shrink it: a broken file fails
        # here with PHOTO_ILLISIBLE. Without sips (Linux CI) only the first
        # bytes are checked.
        small = shrink(original, folder / f"modele.{kind}", MODEL_MAX_SIDE)
        model_data = small.read_bytes() if small is not None and small.exists() else data
    return Photo(data=data, extension=kind, model_data=model_data)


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

    def count(self) -> int:
        return sum(1 for _ in self._folder.glob("*")) if self._folder.exists() else 0
