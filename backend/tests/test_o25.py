"""O25: `calcul` (local models really called), `extrait` (cited words), recording requests."""

from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path

import pytest
from fakes import FakeChat

from hal.config import Settings
from hal.formation.answer import cite
from hal.formation.store import Hit
from hal.models import EXCERPT_MAX, make_excerpt

SUISSE = "gare-de-lyon-suisse"
DOOR = "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas."
PROPOSAL = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "09:04",
    "lieu": "Gare de Lyon, voie 11",
    "secteur": SUISSE,
    "gravite": "haute",
    "description": DOOR,
    "nature": "probleme",
}
UNKNOWN_QUESTION = "Comment remplacer un pantographe ?"


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3: the same wide thresholds as test_brief.py.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
    )


def check_calcul(body: dict, modeles: list[str]) -> dict:
    calcul = body["calcul"]
    assert calcul["local"] is True
    assert calcul["ia_externe"] is False
    assert calcul["modeles"] == modeles
    assert isinstance(calcul["duree_ms"], int) and calcul["duree_ms"] >= 0
    # Server time, Paris, ISO 8601 to the second.
    moment = datetime.fromisoformat(calcul["mesure"])
    assert moment.utcoffset() is not None and re.search(r"\+0[12]:00$", calcul["mesure"])
    return calcul


def report(client, description: str = DOOR) -> dict:
    response = client.post(
        "/signalements",
        json={
            "materiel": "Rame 63B", "organe": "Porte", "heure": "2026-12-05T09:04:00+01:00",
            "lieu": "Gare de Lyon, voie 11", "secteur": SUISSE, "gravite": "haute",
            "description": description, "auteur": "Léna",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


# calcul -------------------------------------------------------------------------


def test_formation_answer_lists_bge_m3_then_ministral(client, ingested, chat):
    response = client.post("/formation/question", json={"question": "Comment contrôler la pression des freins ?"})

    assert response.status_code == 200
    check_calcul(response.json(), ["bge-m3", "ministral-3:14b"])
    assert len(chat.calls) == 1


def test_i_do_not_know_without_ministral_lists_bge_m3_only(client, ingested, chat):
    response = client.post("/formation/question", json={"question": UNKNOWN_QUESTION})

    body = response.json()
    assert body["reponse"] == "Je ne sais pas."
    check_calcul(body, ["bge-m3"])
    assert chat.calls == []


def test_brief_question_lists_the_models_really_called(client, ingested, chat):
    report(client)
    chat.answer = "Léna a signalé que le réarmement ne suffit pas [1]."

    known = client.post("/brief/question", json={"secteur": SUISSE, "question": "La porte de la 63B se verrouille-t-elle ?"})
    check_calcul(known.json(), ["bge-m3", "ministral-3:14b"])

    unknown = client.post("/brief/question", json={"secteur": SUISSE, "question": "Quel temps fera-t-il demain à Genève ?"})
    assert unknown.json()["reponse"] == "Je ne sais pas."
    check_calcul(unknown.json(), ["bge-m3"])


def test_transcribe_text_calls_ministral_only(client, chat):
    chat.answer = json.dumps(PROPOSAL, ensure_ascii=False)

    response = client.post("/signalements/transcrire", json={"texte": DOOR, "auteur": "Léna"})

    assert response.status_code == 200
    check_calcul(response.json(), ["ministral-3:14b"])


def test_transcribe_voice_note_with_a_repair_calls_whisper_ministral_and_bge_m3(client, chat):
    report(client)
    chat.answer = json.dumps({**PROPOSAL, "nature": "reparation", "description": "Porte de la 63B réparée : capteur nettoyé."})

    response = client.post(
        "/signalements/transcrire",
        files={"audio": ("note.webm", b"\x1aE\xdf\xa3 fake webm", "audio/webm")},
        data={"auteur": "Marc"},
    )

    assert response.status_code == 200, response.text
    check_calcul(response.json(), ["whisper-small", "ministral-3:14b", "bge-m3"])


def test_a_failed_call_is_not_listed(client, chat):
    from hal.errors import AiUnavailableError

    chat.error = AiUnavailableError("Ollama injoignable")

    response = client.post("/signalements/transcrire", json={"texte": DOOR, "auteur": "Léna"})

    assert response.json()["assistee"] is False
    check_calcul(response.json(), [])


# extrait ------------------------------------------------------------------------


def test_source_carries_the_cited_transcript(client, ingested, chat):
    chat.answer = "On réarme la porte depuis le pupitre [1]."

    source = client.post("/formation/question", json={"question": "Comment réarmer une porte ?"}).json()["sources"][0]

    assert source["minute"] == "00:00"
    assert source["extrait"].startswith("Bonjour, je suis Michel, je vous montre les portes des rames.")
    assert "on réarme la porte depuis le pupitre du conducteur" in source["extrait"]
    assert len(source["extrait"]) <= EXCERPT_MAX


def test_bridge_source_starts_at_the_experts_sentence(client, ingested):
    report(client)

    problem = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"}).json()["problemes"][0]

    assert problem["source"]["extrait"] == DOOR
    extrait = problem["pont"]["source"]["extrait"]
    # The excerpt is the transcript from the sentence the bridge quotes, cut with « … » before it.
    assert extrait.startswith("…Quand une porte ne se verrouille plus, on réarme la porte depuis le pupitre du conducteur.")
    assert "quand une porte ne se verrouille plus, on réarme la porte depuis le pupitre" in problem["pont"]["texte"]


def test_excerpt_is_cut_between_words_at_280_characters():
    text = " ".join(f"mot{i}" for i in range(200))

    extrait = make_excerpt(text)

    assert len(extrait) <= EXCERPT_MAX
    assert extrait.endswith("…") and not extrait.endswith(" …")
    assert text.startswith(extrait[:-1])  # the exact words, nothing rewritten


def test_long_text_shows_the_window_the_answer_cites():
    card = (
        "Problème signalé 3 fois : la porte de l'UM ne se verrouille plus (Léna, le 05/12 à 9h04) ; "
        "porte de la rame 63B bloquée, elle ne se verrouille pas même après réarmement au pupitre (Sami, le 05/12 à 10h15) ; "
        "encore la porte de la 63B : verrouillage impossible, le réarmement ne change rien (Inès, le 05/12 à 11h30). "
        "Solutions notées : capteur de fin de course nettoyé, la porte se verrouille (Marc, le 05/12 à 14h10)."
    )

    extrait = make_excerpt(card, hint="On nettoie le capteur de fin de course de la porte.")

    assert "capteur de fin de course nettoyé" in extrait
    assert extrait.startswith("…")
    assert make_excerpt(card).startswith("Problème signalé 3 fois")


def test_two_chunks_of_one_pdf_page_stay_one_source():
    def chunk(index: int, text: str) -> Hit:
        return Hit(
            chunk_id=f"doc:{index}", text=text, distance=0.1, media_id="doc_michel", file_name="michel.pdf",
            title="Michel · interview", author="Michel", start=0, end=0, date=None, media_type="document", page=2,
        )

    answer = cite("On graisse le rail [1]. On serre la vis [2].", [chunk(0, "Graisser le rail."), chunk(1, "Serrer la vis.")])

    assert answer.reponse == "On graisse le rail [1]. On serre la vis [1]."
    assert len(answer.sources) == 1
    assert answer.sources[0].extrait == "Graisser le rail."


# Recording requests ----------------------------------------------------------------


def test_a_theme_without_answers_becomes_a_recording_request(client, ingested, chat):
    for question in ("Pantographe abaissé : qui appeler ?", UNKNOWN_QUESTION):
        assert client.post("/formation/question", json={"question": question}).json()["sait"] is False

    created = client.post("/formation/demandes", json={"theme": "pantographe"})

    assert created.status_code == 201, created.text
    demande = created.json()
    assert demande["id"].startswith("dem_")
    assert demande["theme"] == "pantographe"
    assert demande["libelle"] == "Pantographe"
    assert demande["exemple"] == UNKNOWN_QUESTION  # the latest one left without an answer
    assert demande["statut"] == "a_enregistrer"
    assert datetime.fromisoformat(demande["creee"]).utcoffset() is not None

    again = client.post("/formation/demandes", json={"theme": "Pantographes"})
    assert again.status_code == 200
    assert again.json() == demande

    listing = client.get("/formation/demandes")
    assert listing.status_code == 200
    assert listing.json() == {"demandes": [demande]}


def test_unknown_or_missing_theme_is_refused(client, ingested):
    client.post("/formation/question", json={"question": UNKNOWN_QUESTION})

    unknown = client.post("/formation/demandes", json={"theme": "hublot"})
    assert unknown.status_code == 400
    assert unknown.json()["error"]["code"] == "THEME_INCONNU"

    missing = client.post("/formation/demandes", json={})
    assert missing.status_code == 400
    assert missing.json()["error"]["code"] == "CHAMP_MANQUANT"

    assert client.get("/formation/demandes").json() == {"demandes": []}


def test_example_falls_back_to_the_latest_question_when_all_were_answered(client, ingested, chat):
    report(client)  # « porte » becomes a reported part: the theme of door questions
    chat.answer = "On réarme la porte depuis le pupitre [1]."
    assert client.post("/formation/question", json={"question": "Comment réarmer une porte ?"}).json()["sait"] is True

    demande = client.post("/formation/demandes", json={"theme": "porte"}).json()

    assert demande["exemple"] == "Comment réarmer une porte ?"


def test_recording_requests_need_a_team_account_through_the_relay(client):
    # The Next.js relay always sends x-forwarded-proto: no session, no field data (PR #42).
    headers = {"x-forwarded-proto": "https"}

    for response in (
        client.get("/formation/demandes", headers=headers),
        client.post("/formation/demandes", json={"theme": "porte"}, headers=headers),
    ):
        assert response.status_code == 401
        assert response.json()["error"]["code"] == "CONNEXION_REQUISE"


def test_chat_fixture_is_untouched_by_metering(chat):
    # The services get metered wrappers; the fixture keeps recording its own calls.
    assert isinstance(chat, FakeChat)
