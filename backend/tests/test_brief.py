"""Brief: open problems since the handover, resolved ones apart, the bridge, the free question.

Server clock (conftest): Saturday 5 December 2026, 12:20 in Paris.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from fakes import FakeChat, answer_only

from hal.config import Settings
from hal.brief.service import _blocks, _sentences
from hal.errors import AiUnavailableError
from hal.formation.ingest import ingest_document
from hal.formation.store import Hit, MediaInfo
from hal.signaler.store import ReportRepository

SUISSE = "gare-de-lyon-suisse"
DOOR = "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas."
BRAKES = "Pression de freinage trop basse sur le circuit au départ."
OFF_TOPIC = "L'imprimante du deuxième étage n'imprime plus les badges."


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3, so its thresholds are wider.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
    )


def report(client, *, heure="2026-12-05T09:04:00+01:00", secteur=SUISSE, gravite="haute", description=DOOR,
           auteur="Léna", materiel="Rame 63B", organe="Porte") -> dict:
    response = client.post(
        "/signalements",
        json={
            "materiel": materiel,
            "organe": organe,
            "heure": heure,
            "lieu": "Gare de Lyon, voie 11",
            "secteur": secteur,
            "gravite": gravite,
            "description": description,
            "auteur": auteur,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


def brief(client, secteur=SUISSE, depuis: str | None = "2026-12-05T07:00:00+01:00") -> dict:
    params = {"secteur": secteur}
    if depuis is not None:
        params["depuis"] = depuis
    response = client.get("/brief", params=params)
    assert response.status_code == 200, response.text
    return response.json()


def resolve(client, report_id: str, par="Quentin", note="Capteur de fin de course remplacé.") -> dict:
    response = client.patch(f"/signalements/{report_id}", json={"statut": "resolu", "par": par, "note": note})
    assert response.status_code == 200, response.text
    return response.json()["fiche"]


def ids(items: list[dict]) -> list[str]:
    return [item["fiche"]["id"] for item in items]


# --- GET /brief : which reports ---------------------------------------------


def test_report_of_the_sector_after_handover_is_kept_with_its_source(client):
    kept = report(client)

    result = brief(client)

    assert result["secteur"] == SUISSE
    assert result["depuis"] == "2026-12-05T07:00:00+01:00"
    assert ids(result["problemes"]) == [kept["id"]]
    assert result["problemes"][0]["source"] == {
        "type": "signalement",
        "id": kept["id"],
        "titre": "Léna, 9h04",
        "auteur": "Léna",
        "date": "2026-12-05T09:04:00+01:00",
        "minute": None,
        "page": None,
        "url": None,
        # O25: the report's own words.
        "extrait": "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
    }
    assert result["resolus"] == []


def test_other_sector_and_older_report_are_excluded(client):
    kept = report(client, heure="2026-12-05T09:04:00+01:00")
    report(client, heure="2026-12-05T10:00:00+01:00", secteur="gare-de-lyon-sud-est")
    report(client, heure="2026-12-05T06:30:00+01:00")  # before Quentin's handover at 7:00

    assert ids(brief(client)["problemes"]) == [kept["id"]]


def test_default_period_is_the_last_twelve_hours(client):
    report(client, heure="2026-12-04T23:00:00+01:00")  # 13h20 before 12:20
    kept = report(client, heure="2026-12-05T01:00:00+01:00")

    result = brief(client, depuis=None)

    assert result["depuis"] == "2026-12-05T00:20:00+01:00"
    assert ids(result["problemes"]) == [kept["id"]]


def test_sorted_by_gravity_then_most_recent(client):
    low = report(client, heure="2026-12-05T11:00:00+01:00", gravite="basse")
    high_early = report(client, heure="2026-12-05T08:00:00+01:00", gravite="haute")
    medium = report(client, heure="2026-12-05T09:00:00+01:00", gravite="moyenne")
    high_late = report(client, heure="2026-12-05T10:00:00+01:00", gravite="haute")

    assert ids(brief(client)["problemes"]) == [high_late["id"], high_early["id"], medium["id"], low["id"]]


def test_unknown_sector_and_bad_since_are_refused(client):
    unknown = client.get("/brief", params={"secteur": "lune"})
    missing = client.get("/brief")
    bad_since = client.get("/brief", params={"secteur": SUISSE, "depuis": "hier soir"})

    assert unknown.status_code == 400 and unknown.json()["error"]["code"] == "SECTEUR_INCONNU"
    assert missing.status_code == 400 and missing.json()["error"]["code"] == "SECTEUR_INCONNU"
    assert bad_since.status_code == 400 and bad_since.json()["error"]["code"] == "REQUETE_INVALIDE"


def test_office_sector_exists(client):
    sectors = client.get("/secteurs").json()["secteurs"]

    assert {"id": "siege-informatique", "nom": "Siège · informatique et bureaux"} in sectors


# --- Resolved reports ---------------------------------------------------------


def test_resolved_report_leaves_problems_and_enters_resolved(client):
    door = report(client)

    resolved = resolve(client, door["id"])
    result = brief(client)

    assert resolved["statut"] == "resolu"
    # Who, the server's time (12:20 in Paris), how.
    assert resolved["resolution"] == {
        "par": "Quentin",
        "le": "2026-12-05T12:20:00+01:00",
        "note": "Capteur de fin de course remplacé.",
    }
    assert result["problemes"] == []
    assert ids(result["resolus"]) == [door["id"]]
    item = result["resolus"][0]
    assert item["texte"] == (
        "Réglé à 12h20 par Quentin : capteur de fin de course remplacé. Signalé à 9h04 par Léna."
    )
    # Never presented as a current danger: no bridge, no « Mais … a signalé ».
    assert "pont" not in item
    assert "Mais" not in item["texte"]


def test_report_from_before_the_period_resolved_during_it_is_listed(client):
    old = report(client, heure="2026-12-04T22:00:00+01:00")
    resolve(client, old["id"])

    result = brief(client)

    assert result["problemes"] == []
    assert ids(result["resolus"]) == [old["id"]]
    assert result["resolus"][0]["texte"].endswith("Signalé hier à 22h00 par Léna.")


def test_reopened_report_is_a_problem_again(client):
    door = report(client)
    resolve(client, door["id"])

    response = client.patch(f"/signalements/{door['id']}", json={"statut": "ouvert"})
    result = brief(client)

    assert response.status_code == 200
    assert response.json()["fiche"]["statut"] == "ouvert"
    assert response.json()["fiche"]["resolution"] is None
    assert ids(result["problemes"]) == [door["id"]]
    assert result["resolus"] == []


def test_status_is_stored_in_sqlite_and_terrain_as_plain_data(client, settings, terrain):
    door = report(client)
    note = "Porte de l'UM réglée'); DROP TABLE signalements;--"

    resolve(client, door["id"], par="Quentin", note=note)

    connection = sqlite3.connect(settings.sqlite_path)
    try:
        row = connection.execute(
            "SELECT statut, resolu_par, resolution_note, resolu_le, resolu_le_utc FROM signalements WHERE id = ?",
            (door["id"],),
        ).fetchone()
    finally:
        connection.close()
    assert row == ("resolu", "Quentin", note, "2026-12-05T12:20:00+01:00", "2026-12-05T11:20:00+00:00")
    metadata = terrain.get_metadata(door["id"])
    assert metadata["statut"] == "resolu"
    assert metadata["resolu_par"] == "Quentin"

    client.patch(f"/signalements/{door['id']}", json={"statut": "ouvert"})
    assert terrain.get_metadata(door["id"])["statut"] == "ouvert"
    assert terrain.get_metadata(door["id"])["resolu_par"] == ""


def test_status_errors(client):
    door = report(client)

    unknown = client.patch("/signalements/sig_000000000000", json={"statut": "resolu", "par": "Q", "note": "ok"})
    no_who = client.patch(f"/signalements/{door['id']}", json={"statut": "resolu", "note": "ok"})
    bad_status = client.patch(f"/signalements/{door['id']}", json={"statut": "reparé"})

    assert unknown.status_code == 404 and unknown.json()["error"]["code"] == "SIGNALEMENT_INCONNU"
    assert no_who.status_code == 400 and no_who.json()["error"]["code"] == "CHAMP_MANQUANT"
    assert "par" in no_who.json()["error"]["message"]
    assert bad_status.status_code == 400 and bad_status.json()["error"]["code"] == "REQUETE_INVALIDE"
    assert brief(client)["problemes"][0]["fiche"]["statut"] == "ouvert"


def test_a_new_report_is_always_open(client):
    created = client.post(
        "/signalements",
        json={
            "materiel": "Rame 63B", "organe": "Porte", "heure": "2026-12-05T09:04:00+01:00",
            "secteur": SUISSE, "gravite": "haute", "description": DOOR, "auteur": "Léna", "statut": "resolu",
        },
    ).json()["fiche"]

    assert created["statut"] == "ouvert"
    assert created["resolution"] is None


def test_o03_database_gets_the_new_columns_and_keeps_its_rows(tmp_path):
    path = tmp_path / "old.sqlite3"
    connection = sqlite3.connect(path)
    connection.execute(
        "CREATE TABLE signalements (id TEXT PRIMARY KEY, materiel TEXT NOT NULL, organe TEXT NOT NULL, "
        "heure TEXT NOT NULL, heure_utc TEXT NOT NULL, lieu TEXT NOT NULL, secteur TEXT NOT NULL, "
        "gravite TEXT NOT NULL, description TEXT NOT NULL, statut TEXT NOT NULL, auteur TEXT NOT NULL, "
        "transcription TEXT NOT NULL, cree_le TEXT NOT NULL)"
    )
    connection.execute(
        "INSERT INTO signalements VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ("sig_old", "Rame 63B", "Porte", "2026-12-05T09:04:00+01:00", "2026-12-05T08:04:00+00:00", "",
         SUISSE, "haute", DOOR, "ouvert", "Léna", "", "2026-12-05T09:05:00+01:00"),
    )
    connection.commit()
    connection.close()

    repository = ReportRepository(path)

    old = repository.get("sig_old")
    assert old is not None and old.resolution is None
    assert [f.id for f in repository.list_sector(SUISSE, "2026-12-05T06:00:00+00:00")] == ["sig_old"]


# --- The bridge -----------------------------------------------------------------


def test_bridge_to_the_door_procedure(client, ingested):
    door = report(client)

    pont = brief(client)["problemes"][0]["pont"]

    assert pont["source"]["type"] == "video"
    assert pont["source"]["id"] == "vid_michel_portes"
    assert pont["source"]["minute"] == "00:00"
    assert pont["source"]["url"] == "/media/michel-portes.mp4#t=0"
    # Fill-in-the-blanks text: the expert's sentence, then the agent's words.
    assert pont["texte"] == (
        "Procédure habituelle : quand une porte ne se verrouille plus, on réarme la porte depuis le pupitre "
        "du conducteur (vidéo de Michel, 00:00). Mais à 9h04, Léna a signalé que la porte de l'UM ne se "
        "verrouille plus. Le réarmement depuis le pupitre ne suffit pas."
    )
    assert door["id"] in ids(brief(client)["problemes"])


def test_bridge_to_the_brakes_procedure(client, ingested):
    report(client, description=BRAKES, organe="Freins", auteur="Sami", heure="2026-12-05T10:15:00+01:00")

    pont = brief(client)["problemes"][0]["pont"]

    assert pont["source"]["minute"] == "00:40"
    assert pont["source"]["url"] == "/media/michel-portes.mp4#t=40"
    assert pont["texte"].startswith("Procédure habituelle : ")
    assert "(vidéo de Michel, 00:40). Mais à 10h15, Sami a signalé que pression de freinage" in pont["texte"]


def test_sentence_cut_between_two_chunks_comes_back_whole():
    def chunk(start: float, text: str) -> Hit:
        return Hit(f"vid:{start}", text, 0.3, "vid", "v.mp4", "V", "Michel", start, start + 15, None)

    first = chunk(0, "Bonjour, je suis Michel. Quand la porte bloque, on appuie sur le bouton de")
    second = chunk(11, "on appuie sur le bouton de réarmement trois secondes. Puis on vérifie le voyant.")

    [block] = _blocks([second, first])
    sentences = [(hit.start, text) for hit, text in _sentences(block)]

    assert sentences == [
        (0, "Bonjour, je suis Michel."),
        (0, "Quand la porte bloque, on appuie sur le bouton de réarmement trois secondes."),
        (11, "Puis on vérifie le voyant."),
    ]


def test_bridge_to_a_written_interview(client, tmp_path, settings, store, embedder):
    path = tmp_path / "michel-interview.txt"
    path.write_text(
        "Climatisation : on relance le disjoncteur du groupe.\n\n"
        "Quand une porte ne se verrouille plus, on réarme la porte depuis le pupitre du conducteur.",
        encoding="utf-8",
    )
    media = MediaInfo(media_id="doc_michel_interview", file_name=path.name, title="Michel · interview écrite",
                      author="Michel", media_type="document")
    ingest_document(path, media, settings=settings, embedder=embedder, store=store)
    report(client)

    pont = brief(client)["problemes"][0]["pont"]

    assert pont["source"]["type"] == "document"
    assert pont["source"]["minute"] is None
    assert pont["source"]["url"] == "/media/michel-interview.txt"
    assert "(interview de Michel). Mais à 9h04, Léna a signalé que" in pont["texte"]


def test_off_topic_report_has_no_bridge(client, ingested):
    report(client, secteur="siege-informatique", description=OFF_TOPIC, materiel="Imprimante", organe="Badges",
           gravite="basse")

    result = brief(client, secteur="siege-informatique")

    assert len(result["problemes"]) == 1
    assert result["problemes"][0]["pont"] is None


def test_no_bridge_without_formation_base(client):
    report(client)

    assert brief(client)["problemes"][0]["pont"] is None


def test_brief_works_with_ministral_down(client, ingested, chat):
    report(client)
    chat.error = AiUnavailableError("Ollama éteint")

    result = brief(client)

    assert result["problemes"][0]["pont"] is not None
    assert chat.calls == []  # the brief never wakes the language model


def test_brief_still_comes_back_when_embeddings_are_down(client, ingested, embedder, monkeypatch):
    report(client)

    def down(texts):
        raise AiUnavailableError("bge-m3 éteint")

    monkeypatch.setattr(embedder, "embed", down)
    result = brief(client)

    assert len(result["problemes"]) == 1
    assert result["problemes"][0]["pont"] is None


# --- POST /brief/question --------------------------------------------------------


def test_question_cites_the_report_and_the_video(client, ingested, chat):
    door = report(client)
    chat.answer = "Léna a signalé ce matin que le réarmement ne suffit pas [1]. Michel réarme depuis le pupitre [2]."

    response = client.post(
        "/brief/question",
        json={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00",
              "question": "La porte ne se verrouille plus, le réarmement depuis le pupitre suffit-il ?"},
    )

    body = response.json()
    assert response.status_code == 200
    assert body["sait"] is True
    assert [source["type"] for source in body["sources"]] == ["signalement", "video"]
    assert body["sources"][0]["id"] == door["id"]
    assert body["sources"][1]["id"] == "vid_michel_portes"
    [(system, user)] = chat.calls
    assert "RÉSOLU" in system  # the rule is in the prompt
    assert "OUVERT, problème en cours" in user


def test_question_tells_the_model_a_report_is_resolved(client, ingested, chat):
    door = report(client)
    resolve(client, door["id"])

    client.post("/brief/question", json={"secteur": SUISSE, "question": "La porte de l'UM se verrouille-t-elle ?"})

    [(_, user)] = chat.calls
    assert "RÉSOLU à 12h20 par Quentin : capteur de fin de course remplacé" in user
    assert "OUVERT" not in user


def test_question_reads_only_its_sector(client, chat):
    report(client, secteur="gare-de-lyon-sud-est")

    response = client.post("/brief/question", json={"secteur": SUISSE, "question": "La porte se verrouille-t-elle ?"})

    assert answer_only(response.json()) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert chat.calls == []


def test_question_without_reliable_source_does_not_call_ministral(client, ingested, chat):
    report(client)

    response = client.post(
        "/brief/question", json={"secteur": SUISSE, "question": "Quel est le menu de la cantine ce soir ?"}
    )

    assert answer_only(response.json()) == {"reponse": "Je ne sais pas.", "sources": [], "sait": False}
    assert chat.calls == []


def test_question_errors(client):
    empty = client.post("/brief/question", json={"secteur": SUISSE, "question": "  "})
    unknown = client.post("/brief/question", json={"secteur": "lune", "question": "Quoi de neuf ?"})

    assert empty.status_code == 400 and empty.json()["error"]["code"] == "QUESTION_VIDE"
    assert unknown.status_code == 400 and unknown.json()["error"]["code"] == "SECTEUR_INCONNU"


def test_question_with_ministral_down_is_a_503(client, ingested):
    report(client)
    client.app.state.services.brief._chat = FakeChat(error=AiUnavailableError("Ollama éteint"))

    response = client.post("/brief/question", json={"secteur": SUISSE, "question": "La porte se verrouille-t-elle ?"})

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "MODELE_INDISPONIBLE"
