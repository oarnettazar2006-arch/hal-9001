"""O24: duration cap of voice notes, pixel cap of photos, both checked before heavy work.

Caps are lowered in these tests: small generated files, no binary in Git.
"""

from __future__ import annotations

import inspect
import shutil
import struct
import subprocess
from functools import partial
from pathlib import Path

import pytest
from fakes import make_png

from hal.audio import AudioTooLongError, extract_audio, wav_seconds
from hal.config import Settings
from hal.errors import ApiError
from hal.formation import ingest
from hal.signaler import photo as photo_module
from hal.signaler.photo import prepare

FFMPEG = shutil.which("ffmpeg")
SIPS = shutil.which("sips")


def tone(path: Path, seconds: float) -> Path:
    """A real sine tone of `seconds`, written by ffmpeg."""

    subprocess.run(
        [FFMPEG, "-loglevel", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}", str(path)],
        check=True,
    )
    return path


def never(*_args):
    raise AssertionError("must not be called: the cap is checked first")


# --- Voice notes ------------------------------------------------------------------------


def test_defaults_are_120_seconds_and_50_million_pixels():
    settings = Settings()
    assert settings.audio_note_max_seconds == 120
    assert settings.photo_max_pixels == 50_000_000


def test_formation_media_have_no_duration_cap():
    # hal-ingest extracts with the plain function: no max_seconds.
    assert inspect.signature(ingest.ingest_media).parameters["extract"].default is extract_audio
    assert inspect.signature(extract_audio).parameters["max_seconds"].default is None


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
def test_note_under_the_cap_passes(tmp_path):
    wav = extract_audio(tone(tmp_path / "note.wav", 1.5), tmp_path / "out.wav", max_seconds=2)
    assert 1.4 < wav_seconds(wav) < 1.6


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
@pytest.mark.parametrize("extension", ["wav", "mp3"])
def test_note_just_over_the_cap_is_refused(tmp_path, extension):
    with pytest.raises(AudioTooLongError) as error:
        extract_audio(tone(tmp_path / f"note.{extension}", 2.5), tmp_path / "out.wav", max_seconds=2)
    assert error.value.max_seconds == 2
    assert not (tmp_path / "out.wav").exists()


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
def test_ffmpeg_stops_just_past_the_cap(tmp_path, monkeypatch):
    """A long file is not decoded to its end: -t cuts the work at the cap plus 1 s."""

    seen: dict = {}
    run = subprocess.run

    def spy(command, **kwargs):
        seen["command"] = command
        return run(command, **kwargs)

    monkeypatch.setattr("hal.audio.subprocess.run", spy)
    with pytest.raises(AudioTooLongError):
        extract_audio(tone(tmp_path / "long.wav", 30), tmp_path / "out.wav", max_seconds=2)
    command = seen["command"]
    assert command[command.index("-t") + 1] == "3"


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
def test_duration_is_measured_on_the_sound_not_on_the_metadata(tmp_path):
    """A streaming WAV announces no length (sizes 0xFFFFFFFF): the decoded sound counts."""

    source = tone(tmp_path / "note.wav", 3)
    data = bytearray(source.read_bytes())
    data[4:8] = b"\xff\xff\xff\xff"
    data_chunk = data.index(b"data")
    data[data_chunk + 4 : data_chunk + 8] = b"\xff\xff\xff\xff"
    lying = tmp_path / "lying.wav"
    lying.write_bytes(bytes(data))

    with pytest.raises(AudioTooLongError):
        extract_audio(lying, tmp_path / "out.wav", max_seconds=2)


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
def test_route_answers_note_trop_longue(client, signaler, tmp_path):
    signaler._extract = partial(extract_audio, max_seconds=2)

    short = tone(tmp_path / "court.wav", 1.5).read_bytes()
    response = client.post("/signalements/transcrire", files={"audio": ("n.wav", short, "audio/wav")}, data={"auteur": "Léna"})
    assert response.status_code == 200

    long = tone(tmp_path / "long.wav", 2.5).read_bytes()
    response = client.post("/signalements/transcrire", files={"audio": ("n.wav", long, "audio/wav")}, data={"auteur": "Léna"})
    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "NOTE_TROP_LONGUE"
    assert error["message"].startswith("Note trop longue : 2 secondes au plus.")


# --- Photos -----------------------------------------------------------------------------


def png_header(width: int, height: int) -> bytes:
    """A PNG signature and IHDR only: announces a size, holds no pixel."""

    body = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", len(body)) + b"IHDR" + body + b"\x00" * 4


def jpeg_header(width: int, height: int) -> bytes:
    """SOI, an APP1 segment, then a baseline SOF0 with the given size: no pixel."""

    app1 = b"\xff\xe1" + struct.pack(">H", 8) + b"Exif\x00\x00"
    sof0 = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, height, width, 1) + b"\x01\x11\x00"
    return b"\xff\xd8" + app1 + sof0 + b"\x00" * 200 + b"\xff\xd9"


@pytest.mark.parametrize("make", [make_png, jpeg_header])
def test_photo_under_the_cap_passes(make):
    data = make(10, 10)
    photo = prepare(data, shrink=lambda *_: None, max_pixels=100)
    assert photo.data == data


@pytest.mark.parametrize("make", [make_png, png_header, jpeg_header])
def test_photo_just_over_the_cap_is_refused_before_any_decoding(make):
    with pytest.raises(ApiError) as error:
        prepare(make(10, 11), shrink=never, convert_heic=never, max_pixels=100)
    assert error.value.code == "PHOTO_TROP_GRANDE"
    assert error.value.status == 400
    assert error.value.message.startswith("Photo trop grande : 100 pixels au plus.")


@pytest.mark.parametrize("make", [png_header, jpeg_header])
def test_small_file_announcing_a_huge_image_is_refused_with_the_default_cap(make):
    data = make(60_000, 60_000)
    assert len(data) < 300
    with pytest.raises(ApiError) as error:
        prepare(data, shrink=never)
    assert error.value.code == "PHOTO_TROP_GRANDE"
    assert "50 millions de pixels" in error.value.message


def test_jpeg_without_frame_header_is_unreadable():
    data = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00" + b"\xff\xda" + b"\x00" * 200
    with pytest.raises(ApiError) as error:
        prepare(data, shrink=never)
    assert error.value.code == "PHOTO_ILLISIBLE"


@pytest.mark.skipif(FFMPEG is None, reason="ffmpeg absent")
def test_real_jpeg_size_is_read_from_its_header(tmp_path):
    path = tmp_path / "gris.jpg"
    subprocess.run(
        [FFMPEG, "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=12x9", "-frames:v", "1", str(path)],
        check=True,
    )
    data = path.read_bytes()
    assert photo_module.header_size(data, "jpg") == (12, 9)
    assert prepare(data, shrink=lambda *_: None, max_pixels=108).extension == "jpg"
    with pytest.raises(ApiError) as error:
        prepare(data, shrink=never, max_pixels=107)
    assert error.value.code == "PHOTO_TROP_GRANDE"


def heic(tmp_path: Path, width: int, height: int) -> bytes:
    png = tmp_path / f"{width}x{height}.png"
    png.write_bytes(make_png(width, height))
    out = tmp_path / f"{width}x{height}.heic"
    completed = subprocess.run([SIPS, "-s", "format", "heic", str(png), "--out", str(out)], capture_output=True, check=False)
    if completed.returncode != 0 or not out.is_file():
        pytest.skip("this sips cannot write HEIC")
    return out.read_bytes()


@pytest.mark.skipif(SIPS is None, reason="sips absent (macOS only)")
def test_heic_under_the_cap_passes(tmp_path):
    photo = prepare(heic(tmp_path, 10, 10), shrink=lambda *_: None, max_pixels=100)
    assert photo.extension == "jpg"
    assert photo_module.header_size(photo.data, "jpg") == (10, 10)


@pytest.mark.skipif(SIPS is None, reason="sips absent (macOS only)")
def test_heic_just_over_the_cap_is_refused_before_conversion(tmp_path):
    with pytest.raises(ApiError) as error:
        prepare(heic(tmp_path, 10, 11), convert_heic=never, shrink=never, max_pixels=100)
    assert error.value.code == "PHOTO_TROP_GRANDE"


def test_heic_size_is_read_with_sips_get_without_shell(monkeypatch, tmp_path):
    seen: dict = {}

    def fake_run(arguments, **kwargs):
        seen["arguments"] = arguments
        seen["kwargs"] = kwargs
        return subprocess.CompletedProcess(arguments, 0, stdout=f"{arguments[-1]}\n  pixelWidth: 8064\n  pixelHeight: 6048\n")

    monkeypatch.setattr(photo_module.shutil, "which", lambda name: "/usr/bin/sips")
    monkeypatch.setattr(photo_module.subprocess, "run", fake_run)

    assert photo_module.sips_size(tmp_path / "photo.heic") == (8064, 6048)
    assert seen["arguments"][:5] == ["/usr/bin/sips", "-g", "pixelWidth", "-g", "pixelHeight"]
    assert seen["kwargs"].get("shell") in (None, False)


def test_route_answers_photo_trop_grande(client, signaler):
    signaler.prepare_photo = partial(prepare, shrink=never, max_pixels=100)
    response = client.post(
        "/signalements/transcrire",
        data={"texte": "Porte bloquée voie 11.", "auteur": "Léna"},
        files={"photo": ("porte.png", make_png(10, 11), "image/png")},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "PHOTO_TROP_GRANDE"


def test_services_wire_both_caps(tmp_path):
    from hal.main import build_services

    services = build_services(Settings(data_dir=tmp_path, audio_note_max_seconds=90, photo_max_pixels=1234))
    assert services.signaler._extract.keywords == {"max_seconds": 90}
    assert services.signaler.prepare_photo.keywords == {"max_pixels": 1234}
