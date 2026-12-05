"""O05: the loop (3 reports -> proposed training card), closing by voice, glossary.

Server clock (conftest): Saturday 5 December 2026, 12:20 in Paris.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import pytest
from fakes import FakeChat

from hal.config import Settings
from hal.errors import AiUnavailableError

SUISSE = "gare-de-lyon-suisse"
BUREAUX = "siege-informatique"
DOORS = [
    "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
    "Porte de la rame qui ne se verrouille plus malgré le réarmement au pupitre.",
    "La porte ne se verrouille toujours pas, réarmement depuis le pupitre sans effet.",
    "Encore la porte : verrouillage impossible, le réarmement au pupitre ne suffit pas.",
]
BRAKES = "Pression de freinage trop basse sur le circuit au départ."
REPAIR = "Porte de l'UM réparée : capteur de fin de course remplacé, la porte se verrouille de nouveau."


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3, so its thresholds are wider.
    return Settings(
        data_dir=tmp_path / "data",
        formation_max_distance=0.8,
        formation_context_distance=0.9,
        brief_bridge_max_distance=0.8,
        brief_terrain_max_distance=0.8,
        loop_max_distance=0.6,
        closure_max_distance=0.7,
    )


def report(client, description=DOORS[0], *, secteur=SUISSE, organe="Porte", auteur="Léna",
           heure="2026-12-05T09:04:00+01:00", materiel="Rame 63B") -> dict:
    response = client.post(
        "/signalements",
        json={
            "materiel": materiel,
            "organe": organe,
            "heure": heure,
            "lieu": "Gare de Lyon, voie 11",
            "secteur": secteur,
            "gravite": "haute",
            "description": description,
            "auteur": auteur,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]


def three_doors(client) -> list[dict]:
    return [
        report(client, DOORS[0], auteur="Léna", heure="2026-12-05T09:04:00+01:00"),
        report(client, DOORS[1], auteur="Sami", heure="2026-12-05T10:15:00+01:00"),
        report(client, DOORS[2], auteur="Inès", heure="2026-12-05T11:30:00+01:00"),
    ]


def proposals(client, **params) -> list[dict]:
    response = client.get("/formation/propositions", params=params)
    assert response.status_code == 200, response.text
    return response.json()["propositions"]


# --- The loop: when does a proposal appear --------------------------------------


def test_two_reports_are_not_enough(client):
    report(client, DOORS[0])
    report(client, DOORS[1], auteur="Sami")

    assert proposals(client) == []


def test_three_close_reports_give_one_proposal_with_its_reports(client):
    fiches = three_doors(client)

    [proposal] = proposals(client)
    assert proposal["statut"] == "proposee"
    assert proposal["secteur"] == SUISSE
    assert proposal["organe"] == "Porte"
    assert proposal["nombre"] == 3
    assert proposal["titre"] == "Retour terrain · Porte · Rame 63B"
    assert [f["id"] for f in proposal["fiches"]] == [f["id"] for f in fiches]
    assert proposal["texte"] == (
        "Problème signalé 3 fois : "
        "la porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas (Léna, le 05/12 à 9h04) ; "
        "porte de la rame qui ne se verrouille plus malgré le réarmement au pupitre (Sami, le 05/12 à 10h15) ; "
        "la porte ne se verrouille toujours pas, réarmement depuis le pupitre sans effet (Inès, le 05/12 à 11h30)."
        "\n\nSolutions notées : aucune pour l'instant."
    )
    assert proposal["decision"] is None and proposal["source"] is None


def test_a_report_of_another_sector_does_not_count(client):
    report(client, DOORS[0])
    report(client, DOORS[1], auteur="Sami")
    report(client, DOORS[2], auteur="Paul", secteur=BUREAUX)

    assert proposals(client) == []


def test_a_report_of_another_part_does_not_count(client):
    report(client, DOORS[0])
    report(client, DOORS[1], auteur="Sami")
    report(client, DOORS[2], auteur="Inès", organe="Climatisation")

    assert proposals(client) == []


def test_a_far_description_does_not_count(client):
    report(client, DOORS[0])
    report(client, DOORS[1], auteur="Sami")
    report(client, BRAKES, auteur="Inès")

    assert proposals(client) == []


def test_a_fourth_report_joins_the_pending_proposal(client):
    three_doors(client)
    fourth = report(client, DOORS[3], auteur="Quentin", heure="2026-12-05T12:00:00+01:00")

    [proposal] = proposals(client)
    assert proposal["nombre"] == 4
    assert proposal["fiches"][-1]["id"] == fourth["id"]
    assert proposal["texte"].startswith("Problème signalé 4 fois : ")


def test_resolution_notes_become_the_solutions(client):
    fiches = three_doors(client)
    response = client.patch(
        f"/signalements/{fiches[0]['id']}",
        json={"statut": "resolu", "par": "Quentin", "note": "Capteur de fin de course remplacé."},
    )
    assert response.status_code == 200

    [proposal] = proposals(client)
    assert proposal["fiches"][0]["resolution"]["note"] == "Capteur de fin de course remplacé."
    assert proposal["texte"].endswith("Solutions notées : capteur de fin de course remplacé (Quentin, le 05/12 à 12h20).")


# --- Validate and reject --------------------------------------------------------


def test_validated_proposal_enters_formation_and_is_cited(client, chat, store):
    three_doors(client)
    [proposal] = proposals(client)
    corrected = (
        "Porte qui ne se verrouille plus malgré le réarmement au pupitre : "
        "remplacer le capteur de fin de course de la porte."
    )

    response = client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia", "texte": corrected})

    assert response.status_code == 200, response.text
    validated = response.json()["proposition"]
    assert validated["statut"] == "validee"
    assert validated["texte"] == corrected
    assert validated["decision"] == {"par": "Nadia", "le": "2026-12-05T12:20:00+01:00"}
    assert validated["source"] == {
        "type": "document",
        "id": "ret_" + proposal["id"].removeprefix("prop_"),
        "titre": "Retour terrain · Porte · Rame 63B",
        "auteur": "Retour terrain",
        "date": "2026-12-05T12:20:00+01:00",
        "minute": None,
        "page": None,
        "url": None,
        "extrait": corrected,  # O25: the card's text as validated
    }
    assert store.count() >= 1

    # Formation cites it like any written interview.
    chat.answer = "On remplace le capteur de fin de course de la porte [1]."
    answer = client.post(
        "/formation/question", json={"question": "Que faire si la porte ne se verrouille plus malgré le réarmement ?"}
    ).json()
    assert answer["sait"] is True
    assert answer["sources"] == [validated["source"]]
    assert "fiche validée par le référent formation" in chat.calls[-1][1]


def validate_with_a_solution(client) -> dict:
    fiches = three_doors(client)
    client.patch(
        f"/signalements/{fiches[0]['id']}",
        json={"statut": "resolu", "par": "Quentin", "note": "Capteur de fin de course remplacé."},
    )
    [proposal] = proposals(client)
    response = client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia"})
    assert response.status_code == 200, response.text
    return response.json()["proposition"]


def test_validated_proposal_is_cited_by_the_bridge_by_its_solution(client, store):
    validate_with_a_solution(client)
    assert store.count() == 1  # one chunk: problem and solutions stay together

    brief = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"}).json()

    bridge = brief["problemes"][0]["pont"]
    assert bridge["source"]["auteur"] == "Retour terrain"
    assert bridge["texte"] == (
        "Retour terrain validé : capteur de fin de course remplacé (Quentin, le 05/12 à 12h20) "
        "(fiche Retour terrain · Porte · Rame 63B). "
        "Mais à 11h30, Inès a signalé que la porte ne se verrouille toujours pas, réarmement depuis le pupitre sans effet."
    )


def test_the_expert_comes_first_in_the_bridge(client, ingested):
    validate_with_a_solution(client)

    brief = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"}).json()

    bridge = brief["problemes"][0]["pont"]
    assert bridge["source"]["type"] == "video"
    assert bridge["texte"].startswith("Procédure habituelle : ")


def test_a_field_card_bridges_only_a_report_of_its_part(client):
    # O18: Léo's badge printer sat at 0.472 from the validated door card
    # (threshold 0.47). Same words, another part: no bridge from that card.
    validate_with_a_solution(client)
    report(client, DOORS[3], secteur=BUREAUX, organe="Imprimante", auteur="Léo",
           materiel="Imprimante des badges", heure="2026-12-05T11:45:00+01:00")
    report(client, DOORS[3], secteur=BUREAUX, organe="PORTE", auteur="Nadia",
           materiel="Porte du hall", heure="2026-12-05T11:50:00+01:00")

    brief = client.get("/brief", params={"secteur": BUREAUX, "depuis": "2026-12-05T07:00:00+01:00"}).json()

    bridges = {item["fiche"]["auteur"]: item["pont"] for item in brief["problemes"]}
    assert bridges["Léo"] is None
    assert bridges["Nadia"]["source"]["auteur"] == "Retour terrain"


def test_a_card_without_solution_gives_no_bridge(client):
    three_doors(client)
    [proposal] = proposals(client)
    client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia"})

    brief = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"}).json()

    assert [item["pont"] for item in brief["problemes"]] == [None, None, None]


def test_validation_needs_who(client):
    three_doors(client)
    [proposal] = proposals(client)

    response = client.post(f"/formation/propositions/{proposal['id']}/valider", json={})

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "CHAMP_MANQUANT"
    assert proposals(client)[0]["statut"] == "proposee"


def test_a_decided_proposal_cannot_be_decided_again(client):
    three_doors(client)
    [proposal] = proposals(client)
    client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia"})

    again = client.post(f"/formation/propositions/{proposal['id']}/rejeter", json={"par": "Nadia"})
    unknown = client.post("/formation/propositions/prop_000000000000/valider", json={"par": "Nadia"})

    assert again.status_code == 409 and again.json()["error"]["code"] == "PROPOSITION_TRAITEE"
    assert unknown.status_code == 404 and unknown.json()["error"]["code"] == "PROPOSITION_INCONNUE"


def test_rejected_proposal_stays_out_of_formation(client, store):
    three_doors(client)
    [proposal] = proposals(client)
    before = store.count()

    response = client.post(f"/formation/propositions/{proposal['id']}/rejeter", json={"par": "Nadia"})

    assert response.status_code == 200
    assert response.json()["proposition"]["statut"] == "rejetee"
    assert response.json()["proposition"]["source"] is None
    assert store.count() == before
    assert proposals(client, statut="proposee") == []
    # Its reports are dealt with: a fourth one alone does not start a new proposal.
    report(client, DOORS[3], auteur="Quentin")
    assert proposals(client, statut="proposee") == []


def test_validation_with_ollama_off_changes_nothing(client, store):
    three_doors(client)
    [proposal] = proposals(client)
    before = store.count()

    class Down:
        def embed(self, texts):
            raise AiUnavailableError("Ollama éteint")

    client.app.state.services.loop._embedder = Down()
    response = client.post(f"/formation/propositions/{proposal['id']}/valider", json={"par": "Nadia"})

    assert response.status_code == 503
    assert store.count() == before
    assert proposals(client)[0]["statut"] == "proposee"


def test_proposal_values_are_stored_as_plain_data(client, settings):
    three_doors(client)
    [proposal] = proposals(client)
    trap = "Nadia'); DROP TABLE propositions;--"

    client.post(f"/formation/propositions/{proposal['id']}/rejeter", json={"par": trap})

    connection = sqlite3.connect(settings.sqlite_path)
    try:
        assert connection.execute("SELECT decide_par FROM propositions").fetchone()[0] == trap
    finally:
        connection.close()


def test_bad_status_filter(client):
    response = client.get("/formation/propositions", params={"statut": "perdue"})

    assert response.status_code == 400


# --- Closing by voice -------------------------------------------------------------


def repair_answer(**changes) -> str:
    proposal = {
        "materiel": "",
        "organe": "Porte",
        "heure": "",
        "lieu": "",
        "secteur": SUISSE,
        "gravite": "",
        "description": REPAIR,
        "nature": "reparation",
        **changes,
    }
    return json.dumps(proposal, ensure_ascii=False)


def test_dictated_repair_offers_to_close_the_close_open_report(client, chat):
    lena = report(client, DOORS[0])
    report(client, BRAKES, auteur="Sami", heure="2026-12-05T10:15:00+01:00")
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"}).json()

    assert draft["nature"] == "reparation"
    assert draft["cloture_possible"] == {
        "id": lena["id"],
        "texte": "Ce message règle-t-il le problème de Léna de 9h04 ?",
    }
    # Nothing is closed without an explicit PATCH.
    assert client.get("/brief", params={"secteur": SUISSE}).json()["problemes"][0]["fiche"]["statut"] == "ouvert"


def test_repair_offers_the_earliest_report_of_the_same_problem(client, chat):
    # O13: Inès tells Léna's problem again, in words nearer to the repair.
    lena = report(client, DOORS[0])
    report(client, REPAIR, auteur="Inès", heure="2026-12-05T11:30:00+01:00", materiel="rame 63 b")
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Marc"}).json()

    assert draft["cloture_possible"] == {
        "id": lena["id"],
        "texte": "Ce message règle-t-il le problème de Léna de 9h04 ?",
    }


def test_an_earlier_report_on_other_equipment_is_not_offered(client, chat):
    report(client, DOORS[0], auteur="Sami", heure="2026-12-05T08:00:00+01:00", materiel="Rame 71A")
    ines = report(client, REPAIR, auteur="Inès", heure="2026-12-05T11:30:00+01:00")
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Marc"}).json()

    assert draft["cloture_possible"]["id"] == ines["id"]


def test_dictated_repair_without_a_close_open_report_offers_nothing(client, chat):
    report(client, BRAKES, auteur="Sami")
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"}).json()

    assert draft["nature"] == "reparation"
    assert draft["cloture_possible"] is None


def test_resolved_or_other_sector_report_is_not_offered(client, chat):
    lena = report(client, DOORS[0])
    client.patch(f"/signalements/{lena['id']}", json={"statut": "resolu", "par": "Quentin", "note": "Réglé."})
    report(client, DOORS[1], auteur="Paul", secteur=BUREAUX)
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"}).json()

    assert draft["cloture_possible"] is None


def test_a_problem_note_offers_no_closing(client, chat):
    report(client, DOORS[0])
    chat.answer = repair_answer(nature="probleme", description=DOORS[1])

    draft = client.post("/signalements/transcrire", json={"texte": DOORS[1], "auteur": "Sami"}).json()

    assert draft["nature"] == "probleme"
    assert draft["cloture_possible"] is None


def test_report_of_another_day_is_named_with_its_date(client, chat):
    lena = report(client, DOORS[0], heure="2026-12-04T23:10:00+01:00")
    chat.answer = repair_answer()

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"}).json()

    assert draft["cloture_possible"] == {
        "id": lena["id"],
        "texte": "Ce message règle-t-il le problème de Léna du 04/12 à 23h10 ?",
    }


def test_closing_is_asked_in_the_same_model_call(client, chat):
    report(client, DOORS[0])
    chat.answer = repair_answer()

    client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"})

    assert len(chat.calls) == 1
    assert "nature" in chat.schemas[0]["required"]


def test_ai_off_gives_no_nature_and_no_closing(client):
    client.app.state.services.signaler._chat = FakeChat(error=AiUnavailableError("Ollama éteint"))
    report(client, DOORS[0])

    draft = client.post("/signalements/transcrire", json={"texte": REPAIR, "auteur": "Quentin"}).json()

    assert draft["assistee"] is False
    assert draft["nature"] == ""
    assert draft["cloture_possible"] is None


# --- Glossary ---------------------------------------------------------------------


def test_glossary_has_the_terms_misheard_in_o03(settings):
    from hal.signaler.reference import load_glossary

    terms = [term.split(":", 1)[0].strip() for term in load_glossary(settings.glossary_path)]
    assert "gare de Lyon" in terms
    assert "UM" in terms


def test_glossary_reaches_formation_and_brief_prompts(client, chat, ingested):
    report(client, DOORS[0])
    chat.answer = "On réarme la porte depuis le pupitre [1]."

    client.post("/formation/question", json={"question": "Comment réarmer une porte qui ne se verrouille plus ?"})
    client.post("/brief/question", json={"secteur": SUISSE, "question": "La porte de la 63B a-t-elle un problème ?"})

    assert len(chat.calls) == 2
    for _system, user in chat.calls:
        assert "GLOSSAIRE DU MÉTIER" in user
        assert "- UM" in user
