"""Signaler: draft from a note, then the validated report stored in SQLite and ChromaDB."""

from __future__ import annotations

import json
import sqlite3

import pytest
from fakes import FakeChat

from hal.errors import AiUnavailableError
from hal.formation.store import FormationStore
from hal.signaler.models import Proposal
from hal.signaler.service import grounded

NOTE = "Il est 9h04, gare de Lyon voie 11, rame 63B : la porte de l'UM ne se verrouille plus, le réarmement depuis le pupitre ne suffit pas."

PROPOSAL = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "09:04",
    "lieu": "Gare de Lyon, voie 11",
    "secteur": "gare-de-lyon-suisse",
    "gravite": "haute",
    "description": "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
    "nature": "probleme",
}

VALID_CARD = {
    **{key: value for key, value in PROPOSAL.items() if key != "nature"},
    "heure": "2026-12-05T09:04:00+01:00",
    "statut": "ouvert",
    "auteur": "Léna",
    "transcription": NOTE,
}


@pytest.fixture
def chat() -> FakeChat:
    return FakeChat(answer=json.dumps(PROPOSAL, ensure_ascii=False))


def rows(settings) -> list[sqlite3.Row]:
    connection = sqlite3.connect(settings.sqlite_path)
    connection.row_factory = sqlite3.Row
    try:
        return connection.execute("SELECT * FROM signalements").fetchall()
    finally:
        connection.close()


# --- GET /secteurs -----------------------------------------------------------


def test_sectors_come_from_the_config_file(client):
    response = client.get("/secteurs")

    assert response.status_code == 200
    assert {"id": "gare-de-lyon-suisse", "nom": "Gare de Lyon · trains vers la Suisse"} in response.json()["secteurs"]


# --- POST /signalements/transcrire ------------------------------------------


def test_written_note_gives_a_full_draft(client, chat):
    response = client.post("/signalements/transcrire", json={"texte": NOTE, "auteur": "Léna"})

    assert response.status_code == 200
    body = response.json()
    assert body["transcription"] == NOTE
    assert body["assistee"] is True
    fiche = body["fiche"]
    assert "id" not in fiche
    assert fiche["statut"] == "ouvert"
    assert fiche["auteur"] == "Léna"
    assert fiche["materiel"] == "Rame 63B"
    assert fiche["secteur"] == "gare-de-lyon-suisse"
    # 09:04 said in the note, today in Paris.
    assert fiche["heure"] == "2026-12-05T09:04:00+01:00"
    # Ministral was asked for strict JSON with the Pydantic schema, and saw sectors and glossary.
    assert chat.schemas == [Proposal.model_json_schema()]
    system, user = chat.calls[0]
    assert "gare-de-lyon-suisse" in user and "réarmement" in user
    assert NOTE in user


def test_voice_note_goes_through_ffmpeg_and_whisper(client, transcriber):
    response = client.post(
        "/signalements/transcrire",
        files={"audio": ("note.webm", b"\x1aE\xdf\xa3 fake webm", "audio/webm")},
        data={"auteur": "Léna"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["transcription"].startswith("Bonjour, c'est Léna")
    assert "porte de l'UM" in body["transcription"]
    assert body["fiche"]["materiel"] == "Rame 63B"
    # Whisper received the glossary as initial_prompt.
    assert transcriber.prompts[0] is not None and "pupitre" in transcriber.prompts[0]


def test_draft_is_never_stored(client, settings, terrain):
    client.post("/signalements/transcrire", json={"texte": NOTE, "auteur": "Léna"})
    client.post("/signalements/transcrire", files={"audio": ("n.wav", b"RIFF", "audio/wav")}, data={"auteur": "Léna"})

    assert rows(settings) == []
    assert terrain.count() == 0


def test_time_not_said_is_server_time(client, chat):
    chat.answer = json.dumps({**PROPOSAL, "heure": ""})

    fiche = client.post("/signalements/transcrire", json={"texte": "La porte de la rame 63B est bloquée.", "auteur": "Léna"}).json()["fiche"]

    assert fiche["heure"] == "2026-12-05T12:20:00+01:00"


def test_unknown_values_stay_empty(client, chat):
    # The model invents a train number and a sector: both are dropped.
    chat.answer = json.dumps({**PROPOSAL, "materiel": "Rame 99Z", "lieu": "Voie 4", "secteur": "lyon-part-dieu"})

    fiche = client.post(
        "/signalements/transcrire", json={"texte": "Une porte ne se verrouille plus.", "auteur": "Léna"}
    ).json()["fiche"]

    assert fiche["materiel"] == ""
    assert fiche["lieu"] == ""
    assert fiche["secteur"] == ""


def test_ollama_off_still_returns_a_card(client, chat):
    chat.error = AiUnavailableError("Ollama injoignable")

    response = client.post("/signalements/transcrire", json={"texte": NOTE, "auteur": "Léna"})

    assert response.status_code == 200
    body = response.json()
    assert body["assistee"] is False
    fiche = body["fiche"]
    assert fiche["description"] == NOTE
    assert fiche["auteur"] == "Léna"
    assert fiche["statut"] == "ouvert"
    for field in ("materiel", "organe", "lieu", "secteur", "gravite"):
        assert fiche[field] == ""


def test_invalid_model_json_falls_back(client, chat):
    chat.answer = '{"materiel": "Rame 63B", "couleur": "rouge"}'

    body = client.post("/signalements/transcrire", json={"texte": NOTE, "auteur": "Léna"}).json()

    assert body["assistee"] is False
    assert body["fiche"]["description"] == NOTE


def test_empty_note_is_refused(client, transcriber):
    assert client.post("/signalements/transcrire", json={"texte": "  ", "auteur": "Léna"}).json()["error"]["code"] == "TRANSCRIPTION_VIDE"
    transcriber.segments = []
    response = client.post("/signalements/transcrire", files={"audio": ("n.wav", b"RIFF", "audio/wav")}, data={"auteur": "Léna"})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "TRANSCRIPTION_VIDE"


def test_transcribe_errors(client):
    no_author = client.post("/signalements/transcrire", json={"texte": NOTE})
    assert no_author.json()["error"]["code"] == "CHAMP_MANQUANT"
    empty_audio = client.post("/signalements/transcrire", files={"audio": ("n.webm", b"", "audio/webm")}, data={"auteur": "Léna"})
    assert empty_audio.json()["error"]["code"] == "AUDIO_ILLISIBLE"
    bad_json = client.post("/signalements/transcrire", content=b"{oops", headers={"content-type": "application/json"})
    assert bad_json.status_code == 400
    assert bad_json.json()["error"]["code"] == "REQUETE_INVALIDE"
    plain = client.post("/signalements/transcrire", content=b"hello", headers={"content-type": "text/plain"})
    assert plain.json()["error"]["code"] == "REQUETE_INVALIDE"


def test_unreadable_audio(client, signaler):
    from hal.audio import AudioError

    def broken(source, destination):
        raise AudioError("pas de piste audio")

    signaler._extract = broken
    response = client.post("/signalements/transcrire", files={"audio": ("n.mp3", b"junk", "audio/mpeg")}, data={"auteur": "Léna"})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "AUDIO_ILLISIBLE"


def test_whisper_down_is_503(client, transcriber):
    def down(*_args, **_kwargs):
        raise AiUnavailableError("faster-whisper absent")

    transcriber.transcribe = down
    response = client.post("/signalements/transcrire", files={"audio": ("n.wav", b"RIFF", "audio/wav")}, data={"auteur": "Léna"})

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODELE_INDISPONIBLE"


# --- POST /signalements -----------------------------------------------------


def test_validated_card_is_stored_with_its_vector(client, settings, terrain, store: FormationStore):
    response = client.post("/signalements", json=VALID_CARD)

    assert response.status_code == 201
    fiche = response.json()["fiche"]
    assert fiche["id"].startswith("sig_")
    [row] = rows(settings)
    assert row["id"] == fiche["id"]
    assert row["description"] == VALID_CARD["description"]
    meta = terrain.get_metadata(fiche["id"])
    assert meta is not None
    assert {k: meta[k] for k in ("id", "secteur", "heure", "auteur", "gravite", "statut")} == {
        "id": fiche["id"],
        "secteur": "gare-de-lyon-suisse",
        "heure": "2026-12-05T09:04:00+01:00",
        "auteur": "Léna",
        "gravite": "haute",
        "statut": "ouvert",
    }
    # « terrain » is its own collection: the Formation base is untouched.
    assert terrain.count() == 1
    assert store.count() == 0


def test_corrected_field_is_the_value_kept(client, settings, terrain):
    draft = client.post("/signalements/transcrire", json={"texte": NOTE, "auteur": "Léna"}).json()["fiche"]
    assert draft["gravite"] == "haute"
    corrected = {**draft, "gravite": "moyenne", "materiel": "Rame 63A"}

    fiche = client.post("/signalements", json=corrected).json()["fiche"]

    assert fiche["gravite"] == "moyenne"
    assert fiche["materiel"] == "Rame 63A"
    [row] = rows(settings)
    assert row["gravite"] == "moyenne"
    assert row["materiel"] == "Rame 63A"
    assert terrain.get_metadata(fiche["id"])["gravite"] == "moyenne"


@pytest.mark.parametrize(
    "description",
    [
        "La porte de l'UM ne se verrouille plus.",
        "Robert'); DROP TABLE signalements;--",
        'Guillemets "doubles" et point-virgule ; aussi',
    ],
)
def test_quotes_are_plain_data(client, settings, description):
    response = client.post("/signalements", json={**VALID_CARD, "description": description})

    assert response.status_code == 201
    [row] = rows(settings)
    assert row["description"] == description


def test_incomplete_card_is_refused(client, settings, terrain):
    response = client.post("/signalements", json={**VALID_CARD, "materiel": "", "gravite": ""})

    assert response.status_code == 400
    error = response.json()["error"]
    assert error["code"] == "CHAMP_MANQUANT"
    assert "materiel" in error["message"] and "gravite" in error["message"]
    assert rows(settings) == []
    assert terrain.count() == 0


def test_unknown_sector_and_bad_values(client):
    assert client.post("/signalements", json={**VALID_CARD, "secteur": "mars"}).json()["error"]["code"] == "SECTEUR_INCONNU"
    assert client.post("/signalements", json={**VALID_CARD, "heure": "ce matin"}).json()["error"]["code"] == "REQUETE_INVALIDE"
    assert client.post("/signalements", json={**VALID_CARD, "gravite": "critique"}).json()["error"]["code"] == "REQUETE_INVALIDE"


def test_naive_time_is_read_in_paris(client):
    fiche = client.post("/signalements", json={**VALID_CARD, "heure": "2026-12-05T09:04"}).json()["fiche"]

    assert fiche["heure"] == "2026-12-05T09:04:00+01:00"


def test_ollama_off_at_save_stores_nothing(client, settings, embedder, terrain):
    def down(_texts):
        raise AiUnavailableError("Ollama injoignable")

    embedder.embed = down
    response = client.post("/signalements", json=VALID_CARD)

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODELE_INDISPONIBLE"
    assert rows(settings) == []
    assert terrain.count() == 0


def test_repository_lists_a_sector_since_a_time(client, repository):
    client.post("/signalements", json=VALID_CARD)
    client.post("/signalements", json={**VALID_CARD, "secteur": "gare-de-lyon-sud-est"})

    listed = repository.list_sector("gare-de-lyon-suisse", "2026-12-05T06:00:00+00:00")
    assert [fiche.secteur for fiche in listed] == ["gare-de-lyon-suisse"]
    assert repository.list_sector("gare-de-lyon-suisse", "2026-12-05T09:00:00+00:00") == []


def test_terrain_search_filters_by_sector(client, embedder, terrain):
    client.post("/signalements", json=VALID_CARD)
    [vector] = embedder.embed(["porte verrouille réarmement"])

    assert [hit.metadata["secteur"] for hit in terrain.search(vector, 3, sector="gare-de-lyon-suisse")] == ["gare-de-lyon-suisse"]
    assert terrain.search(vector, 3, sector="gare-de-lyon-sud-est") == []


# --- Helpers ----------------------------------------------------------------


def test_grounded_numbers_must_be_heard():
    assert grounded("Rame 63B", "sur la rame 63 B")
    assert grounded("Porte", "rien")
    assert not grounded("Rame 99Z", "sur la rame 63B")
