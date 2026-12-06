"""O11: a photo joined to a report, read by the model, stored only at validation."""

from __future__ import annotations

import base64
import json
import shutil
import sqlite3
import subprocess
from pathlib import Path

import httpx
import pytest
from fakes import FAKE_HEIC, FAKE_JPEG, FakeChat, make_png

from hal.ai.ollama import OllamaChat
from hal.errors import AiUnavailableError, ApiError
from hal.signaler import photo as photo_module
from hal.signaler.models import NOT_GIVEN, Fiche
from hal.signaler.photo import prepare, sniff
from hal.signaler.quarantine import quarantine_unlinked_photos
from hal.signaler.store import ReportRepository

# A written note with no equipment number: the number can only come from the photo.
NOTE = "Gare de Lyon voie 11, la porte ne se verrouille plus, le réarmement depuis le pupitre ne suffit pas."
NOTE_WITH_NUMBER = "Rame 63B, gare de Lyon voie 11 : la porte ne se verrouille plus."

PHOTO_PROPOSAL = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "",
    "lieu": "Gare de Lyon, voie 11",
    "secteur": "gare-de-lyon-suisse",
    "gravite": "haute",
    "description": "La porte ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
    "nature": "probleme",
    "texte_visible": "RAME 63B",
}

CARD = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "2026-12-05T09:04:00+01:00",
    "lieu": "Gare de Lyon, voie 11",
    "secteur": "gare-de-lyon-suisse",
    "gravite": "haute",
    "description": "La porte ne se verrouille plus.",
    "auteur": "Léna",
}

PNG = make_png()
# A decodable, grey 8 x 8 JPEG (FAKE_JPEG only imitates a JPEG header).
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYyLjI4LjEwMgD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcI"
    "CAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABKAAEAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAEAEA"
    "AAAAAAAAAAAAAAAAAAAAEQEAAAAAAAAAAAAAAAAAAAAA/8AAEQgACAAIAwEiAAIRAAMRAP/aAAwDAQACEQMRAD8AAA//2Q=="
)


@pytest.fixture
def chat() -> FakeChat:
    return FakeChat(answer=json.dumps(PHOTO_PROPOSAL, ensure_ascii=False))


def draft(client, note: str = NOTE, photo: bytes | None = PNG, name: str = "porte.png"):
    files = {"photo": (name, photo, "image/png")} if photo is not None else None
    return client.post("/signalements/transcrire", data={"texte": note, "auteur": "Léna"}, files=files)


def save(client, photo: bytes | None = PNG, card: dict = CARD):
    if photo is None:
        return client.post("/signalements", json=card)
    return client.post(
        "/signalements",
        data={"fiche": json.dumps(card, ensure_ascii=False)},
        files={"photo": ("porte.png", photo, "image/png")},
    )


def sqlite_rows(settings) -> list[sqlite3.Row]:
    connection = sqlite3.connect(settings.sqlite_path)
    connection.row_factory = sqlite3.Row
    try:
        return connection.execute("SELECT id, photo FROM signalements").fetchall()
    finally:
        connection.close()


def stored_photos(settings) -> list[Path]:
    return sorted(settings.photos_dir.glob("*")) if settings.photos_dir.exists() else []


# --- The model reads the photo -------------------------------------------------


def test_photo_is_passed_to_the_model_in_the_same_call(client, chat):
    response = draft(client)

    assert response.status_code == 200
    # One single call: the card and the photo together.
    assert len(chat.calls) == 1
    assert chat.images == [[PNG]]
    system, user = chat.calls[0]
    assert "Ne décris jamais une personne" in system
    assert "texte_visible" in system
    assert "PHOTO : jointe" in user
    assert "texte_visible" in chat.schemas[0]["properties"]


def test_note_without_photo_keeps_the_old_call(client, chat):
    chat.answer = json.dumps({k: v for k, v in PHOTO_PROPOSAL.items() if k != "texte_visible"})

    response = client.post("/signalements/transcrire", json={"texte": NOTE_WITH_NUMBER, "auteur": "Léna"})

    assert response.status_code == 200
    assert chat.images == [None]
    assert "PHOTO" not in chat.calls[0][0]
    assert response.json()["lu_sur_photo"] == []
    assert response.json()["texte_photo"] == ""


def test_number_read_on_the_photo_only_is_flagged(client):
    body = draft(client).json()

    assert body["assistee"] is True
    assert body["fiche"]["materiel"] == "Rame 63B"
    # Not in the note: the agent must confirm it on screen.
    assert body["lu_sur_photo"] == ["materiel"]
    assert body["texte_photo"] == "RAME 63B"


def test_number_said_in_the_note_is_not_flagged(client):
    body = draft(client, note=NOTE_WITH_NUMBER).json()

    assert body["fiche"]["materiel"] == "Rame 63B"
    assert body["lu_sur_photo"] == []


def test_invented_number_is_refused(client, chat):
    # Neither in the note nor among the inscriptions read on the photo.
    chat.answer = json.dumps({**PHOTO_PROPOSAL, "materiel": "Rame 72C", "lieu": "Voie 14"}, ensure_ascii=False)

    body = draft(client).json()

    assert body["fiche"]["materiel"] == NOT_GIVEN
    assert body["fiche"]["lieu"] == ""
    assert body["lu_sur_photo"] == []


def test_part_seen_on_the_photo_only_is_flagged(client, chat):
    chat.answer = json.dumps({**PHOTO_PROPOSAL, "organe": "Marchepied"}, ensure_ascii=False)

    body = draft(client).json()

    assert body["fiche"]["organe"] == "Marchepied"
    assert body["lu_sur_photo"] == ["materiel", "organe"]


def test_part_with_an_invented_number_is_refused(client, chat):
    chat.answer = json.dumps({**PHOTO_PROPOSAL, "organe": "Porte 72C"}, ensure_ascii=False)

    body = draft(client).json()

    assert body["fiche"]["organe"] == NOT_GIVEN
    assert body["lu_sur_photo"] == ["materiel"]


def test_place_read_on_the_photo_only_is_flagged_even_without_number(client, chat):
    chat.answer = json.dumps(
        {**PHOTO_PROPOSAL, "lieu": "Atelier Sud", "texte_visible": "RAME 63B ATELIER SUD"}, ensure_ascii=False
    )

    body = draft(client, note="La porte est bloquée.").json()

    assert body["fiche"]["lieu"] == "Atelier Sud"
    assert body["lu_sur_photo"] == ["lieu", "materiel"]


def test_ai_off_with_a_photo_still_gives_a_card(client, chat):
    chat.error = AiUnavailableError("Ollama éteint")

    body = draft(client).json()

    assert body["assistee"] is False
    assert body["fiche"]["description"] == NOTE
    assert body["lu_sur_photo"] == []


def test_voice_note_takes_a_photo_too(client, chat, transcriber):
    response = client.post(
        "/signalements/transcrire",
        data={"auteur": "Léna"},
        files={"audio": ("note.webm", b"webm", "audio/webm"), "photo": ("porte.png", PNG, "image/png")},
    )

    assert response.status_code == 200
    assert len(transcriber.calls) == 1
    assert chat.images == [[PNG]]


# --- Never stored before validation ----------------------------------------------


def test_draft_with_a_photo_is_never_stored(client, settings, terrain):
    assert draft(client).status_code == 200

    assert stored_photos(settings) == []
    assert sqlite_rows(settings) == []
    assert terrain.count() == 0


# --- Stored and served after validation ------------------------------------------


def test_validated_photo_is_stored_linked_and_served(client, settings):
    response = save(client)

    assert response.status_code == 201
    fiche = response.json()["fiche"]
    assert fiche["photo_url"] == f"/api/signalements/{fiche['id']}/photo"
    # One file, named after the report, linked in SQLite.
    assert [path.name for path in stored_photos(settings)] == [f"{fiche['id']}.png"]
    assert [tuple(row) for row in sqlite_rows(settings)] == [(fiche["id"], f"{fiche['id']}.png")]

    served = client.get(f"/signalements/{fiche['id']}/photo")
    assert served.status_code == 200
    assert served.headers["content-type"] == "image/png"
    assert served.content == PNG


def test_brief_cards_carry_the_photo_url(client):
    with_photo = save(client).json()["fiche"]
    without = save(client, photo=None, card={**CARD, "description": "Le marchepied grince."}).json()["fiche"]

    brief = client.get("/brief", params={"secteur": "gare-de-lyon-suisse", "depuis": "2026-12-05T07:00:00+01:00"})

    urls = {item["fiche"]["id"]: item["fiche"]["photo_url"] for item in brief.json()["problemes"]}
    assert urls == {with_photo["id"]: with_photo["photo_url"], without["id"]: None}


def test_report_without_photo_and_unknown_report(client):
    fiche = save(client, photo=None).json()["fiche"]

    assert fiche["photo_url"] is None
    missing = client.get(f"/signalements/{fiche['id']}/photo")
    unknown = client.get("/signalements/sig_000000000000/photo")
    assert (missing.status_code, missing.json()["error"]["code"]) == (404, "PHOTO_ABSENTE")
    assert (unknown.status_code, unknown.json()["error"]["code"]) == (404, "SIGNALEMENT_INCONNU")


def test_a_photo_url_sent_by_the_front_is_ignored(client):
    fiche = save(client, photo=None, card={**CARD, "photo_url": "https://ailleurs.example/x.png"}).json()["fiche"]

    assert fiche["photo_url"] is None


def test_failed_vector_store_removes_the_photo(client, settings, terrain, monkeypatch):
    def broken(*args, **kwargs):
        raise RuntimeError("ChromaDB en panne")

    monkeypatch.setattr(terrain, "add", broken)
    with pytest.raises(RuntimeError):
        save(client)

    assert stored_photos(settings) == []
    assert sqlite_rows(settings) == []


def test_offline_quarantine_moves_only_unlinked_files(tmp_path):
    database = tmp_path / "reports.db"
    repository = ReportRepository(database)
    folder = tmp_path / "photos"
    folder.mkdir()
    kept, missing = "sig_ab1234567890", "sig_cd1234567890"
    for report_id in (kept, missing):
        fiche = Fiche(id=report_id, **CARD)
        repository.insert(fiche, heure_utc=fiche.heure, created_at=fiche.heure, photo=f"{report_id}.png")
    (folder / f"{kept}.png").write_bytes(PNG)
    orphan = folder / "sig_001122334455.jpg"
    orphan.write_bytes(JPEG)
    (folder / "notes.txt").write_text("keep")

    for _ in range(2):
        quarantine_unlinked_photos(database, folder)

    assert repository.photo(missing) == f"{missing}.png"
    assert repository.get(kept).photo_url
    assert (folder / f"{kept}.png").read_bytes() == PNG
    assert (folder / "notes.txt").is_file()
    assert not orphan.exists()
    recovered, = (folder.parent / "photos-orphaned").glob("*.jpg")
    assert recovered.read_bytes() == JPEG


def test_offline_quarantine_requires_an_existing_database(tmp_path):
    database = tmp_path / "absent.db"
    folder = tmp_path / "photos"
    folder.mkdir()
    pending = folder / "sig_001122334455.png"
    pending.write_bytes(PNG)

    with pytest.raises(sqlite3.OperationalError):
        quarantine_unlinked_photos(database, folder)
    assert not database.exists()
    assert pending.read_bytes() == PNG


@pytest.mark.parametrize("storage_state", ["absent", "empty", "inaccessible"])
def test_photo_link_recovers_when_storage_returns(request, repository, settings, monkeypatch, storage_state):
    fiche = Fiche(id="sig_ab1234567890", **CARD)
    folder = settings.photos_dir
    name = f"{fiche.id}.png"
    repository.insert(fiche, heure_utc=fiche.heure, created_at=fiche.heure, photo=name)
    photo_url = f"/signalements/{fiche.id}/photo"
    if storage_state != "absent":
        folder.mkdir()

    with monkeypatch.context() as scope:
        if storage_state == "inaccessible":
            original_iterdir = Path.iterdir

            def iterdir(path):
                if path == folder:
                    raise PermissionError("photo directory unavailable")
                return original_iterdir(path)

            scope.setattr(Path, "iterdir", iterdir)
        client = request.getfixturevalue("client")
    assert client.get(photo_url).status_code == 404
    folder.mkdir(exist_ok=True)
    (folder / name).write_bytes(PNG)
    response = client.get(photo_url)
    assert response.status_code == 200
    assert response.content == PNG


def test_startup_preserves_an_older_writers_photo_before_its_insert(request, repository, settings):
    fiche = Fiche(id="sig_1234567890ab", **CARD)
    photos = photo_module.PhotoStore(settings.photos_dir)
    # Older versions write the file before acquiring any SQLite lock.
    name = photos.save(fiche.id, prepare(PNG, shrink=lambda *_: None))
    client = request.getfixturevalue("client")
    photo_url = f"/signalements/{fiche.id}/photo"
    assert client.get(photo_url).status_code == 404

    repository.insert(fiche, heure_utc=fiche.heure, created_at=fiche.heure, photo=name)
    response = client.get(photo_url)
    assert response.status_code == 200
    assert response.content == PNG


def test_incomplete_card_with_a_photo_stores_nothing(client, settings, signaler, monkeypatch):
    monkeypatch.setattr(signaler, "prepare_photo", lambda data: pytest.fail("decoded an invalid card's photo"))
    response = save(client, card={**CARD, "gravite": ""})

    assert (response.status_code, response.json()["error"]["code"]) == (400, "CHAMP_MANQUANT")
    assert stored_photos(settings) == []


def test_multipart_card_must_be_json(client):
    response = client.post("/signalements", data={"fiche": "pas du json"}, files={"photo": ("p.png", PNG, "image/png")})

    assert (response.status_code, response.json()["error"]["code"]) == (400, "REQUETE_INVALIDE")


# --- Refused files -----------------------------------------------------------------


def test_too_big_photo_is_refused(client, chat, settings):
    too_big = PNG + b"\x00" * settings.photo_max_bytes

    drafted = draft(client, photo=too_big)
    saved = save(client, photo=too_big)

    for response in (drafted, saved):
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "PHOTO_ILLISIBLE"
        assert "10 Mo" in response.json()["error"]["message"]
    assert chat.calls == []
    assert stored_photos(settings) == []
    assert sqlite_rows(settings) == []


@pytest.mark.parametrize("content", [b"pas une image", b"", b"GIF89a" + b"\x00" * 300, PNG[:12]])
def test_unreadable_photo_is_refused(client, chat, settings, content):
    drafted = draft(client, photo=content)
    saved = save(client, photo=content)

    for response in (drafted, saved):
        assert (response.status_code, response.json()["error"]["code"]) == (400, "PHOTO_ILLISIBLE")
    assert chat.calls == []
    assert sqlite_rows(settings) == []


def test_type_comes_from_the_content_not_the_name(client, settings):
    # A JPEG named .png, sent as image/png: stored and served as a JPEG.
    fiche = client.post(
        "/signalements",
        data={"fiche": json.dumps(CARD)},
        files={"photo": ("porte.png", JPEG, "image/png")},
    ).json()["fiche"]

    served = client.get(f"/signalements/{fiche['id']}/photo")
    assert served.headers["content-type"] == "image/jpeg"
    assert served.content == JPEG


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="FFmpeg integration")
def test_without_sips_the_image_is_decoded_and_corrupt_data_is_refused(monkeypatch):
    which = shutil.which
    monkeypatch.setattr(photo_module.shutil, "which", lambda name: None if name == "sips" else which(name))
    for photo in (PNG, JPEG):
        checked = prepare(photo)
        assert checked.data == photo
        assert sniff(checked.model_data) == checked.extension
    # A JPEG start with no frame header (refused before decoding since O24), a cut PNG.
    no_frame_jpeg = FAKE_JPEG[:20] + b"\x00" * 200 + b"\xff\xd9"
    for photo in (no_frame_jpeg, PNG[:35]):
        with pytest.raises(ApiError) as error:
            prepare(photo)
        assert error.value.code == "PHOTO_ILLISIBLE"


# --- HEIC (iPhone) -------------------------------------------------------------------


def test_heic_is_converted_to_jpeg_before_the_model(client, chat, heic_converter):
    response = draft(client, photo=FAKE_HEIC, name="IMG_0001.HEIC")

    assert response.status_code == 200
    assert len(heic_converter.calls) == 1
    assert chat.images == [[FAKE_JPEG]]


def test_sips_gets_an_argument_list_without_shell(monkeypatch, tmp_path):
    seen: dict = {}

    def fake_run(arguments, **kwargs):
        seen["arguments"] = arguments
        seen["kwargs"] = kwargs
        Path(arguments[-1]).write_bytes(FAKE_JPEG)
        return subprocess.CompletedProcess(arguments, 0)

    monkeypatch.setattr(photo_module.shutil, "which", lambda name: "/usr/bin/sips")
    monkeypatch.setattr(photo_module.subprocess, "run", fake_run)

    result = prepare(FAKE_HEIC, shrink=lambda *args: None, measure_heic=lambda _path: (8, 8))

    assert result.extension == "jpg"
    assert isinstance(seen["arguments"], list)
    assert seen["arguments"][:4] == ["/usr/bin/sips", "-s", "format", "jpeg"]
    assert seen["kwargs"].get("shell") in (None, False)


def test_photo_sips_cannot_decode_is_refused():
    def broken_shrink(source, destination, max_side):
        raise photo_module.unreadable("Photo illisible : la conversion a échoué.")

    with pytest.raises(ApiError) as error:
        prepare(FAKE_JPEG, shrink=broken_shrink)

    assert error.value.code == "PHOTO_ILLISIBLE"


def test_failed_photo_write_leaves_no_partial_file(tmp_path, monkeypatch):
    store = photo_module.PhotoStore(tmp_path / "photos")
    photo = prepare(PNG, shrink=lambda *args: None)
    original = Path.write_bytes

    def half_write(self, data):
        original(self, data[:10])
        raise OSError("disque plein")

    monkeypatch.setattr(Path, "write_bytes", half_write)
    with pytest.raises(OSError):
        store.save("sig_0123456789ab", photo)

    assert list((tmp_path / "photos").glob("*")) == []


def test_heic_without_sips_is_refused(monkeypatch):
    monkeypatch.setattr(photo_module.shutil, "which", lambda name: None)

    with pytest.raises(ApiError) as error:
        prepare(FAKE_HEIC)

    assert error.value.code == "PHOTO_ILLISIBLE"


def test_sniff_reads_the_first_bytes():
    assert sniff(PNG) == "png"
    assert sniff(FAKE_JPEG) == "jpg"
    assert sniff(FAKE_HEIC) == "heic"
    assert sniff(b"%PDF-1.4" + b"\x00" * 200) is None


# --- Ollama adapter -------------------------------------------------------------------


def test_ollama_sends_the_photo_in_base64_with_a_larger_context():
    seen: dict = {}

    def handler(request):
        seen.update(json.loads(request.content))
        return httpx.Response(200, json={"message": {"content": "{}"}})

    chat = OllamaChat(
        url="",
        model="ministral-3:14b",
        temperature=0.1,
        max_tokens=350,
        context_tokens=4096,
        image_context_tokens=8192,
        keep_alive="30s",
        timeout=1,
        client=httpx.Client(base_url="http://ollama.test", transport=httpx.MockTransport(handler)),
    )

    chat.chat("système", "note", images=[PNG])

    user = seen["messages"][1]
    assert user["images"] == [base64.b64encode(PNG).decode("ascii")]
    assert seen["options"]["num_ctx"] == 8192
    assert seen["keep_alive"] == "30s"

    chat.chat("système", "note")
    assert "images" not in seen["messages"][1]
    assert seen["options"]["num_ctx"] == 4096
