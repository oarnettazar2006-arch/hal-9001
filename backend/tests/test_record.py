"""Demo recorder (O06): scenario, placeholders, real answers written for the replay mode."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fakes import FakeChat

from hal.record import (
    DEFAULT_SCENARIO,
    ScenarioError,
    StepFailed,
    build_index,
    load_scenario,
    normalize,
    play,
    resolve,
    route_pattern,
    write_recording,
)

PROPOSAL = {
    "materiel": "Rame 63B",
    "organe": "Porte",
    "heure": "09:04",
    "lieu": "",
    "secteur": "gare-de-lyon-suisse",
    "gravite": "",
    "description": "La porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
    "nature": "probleme",
}

TODAY = "2026-12-05"


@pytest.fixture
def chat() -> FakeChat:
    return FakeChat(answer=json.dumps(PROPOSAL, ensure_ascii=False))


def scenario(tmp_path: Path, steps: list[dict]) -> Path:
    path = tmp_path / "scenario.json"
    path.write_text(json.dumps({"etapes": steps}, ensure_ascii=False), encoding="utf-8")
    return path


STEPS = [
    {"nom": "secteurs", "methode": "GET", "route": "/secteurs"},
    {
        "nom": "transcrire-lena",
        "methode": "POST",
        "route": "/signalements/transcrire",
        "audio": "lena.webm",
        "champs": {"auteur": "Léna"},
        "repli": True,
        "ministral": True,
    },
    {
        "nom": "signalement-lena",
        "methode": "POST",
        "route": "/signalements",
        "corps": {"$ref": "transcrire-lena.fiche", "$defaut": {"gravite": "haute", "lieu": "Gare de Lyon, voie 11"}},
    },
    {
        "nom": "resolu",
        "methode": "PATCH",
        "route": "/signalements/{signalement-lena.fiche.id}",
        "corps": {"statut": "resolu", "par": "Marc", "note": "Capteur nettoyé."},
    },
    {
        "nom": "brief",
        "methode": "GET",
        "route": "/brief?secteur=gare-de-lyon-suisse&depuis={today}T06:00:00%2B01:00",
    },
    {
        "nom": "brief-bis",
        "methode": "GET",
        "route": "/brief?secteur=gare-de-lyon-suisse&depuis={today}T06:00:00%2B01:00",
    },
    {
        "nom": "inconnue",
        "methode": "POST",
        "route": "/formation/question",
        "corps": {"question": "Comment remplacer un pantographe ?"},
        "repli": True,
    },
]


@pytest.fixture
def medias(tmp_path: Path) -> Path:
    folder = tmp_path / "medias"
    folder.mkdir()
    (folder / "lena.webm").write_bytes(b"\x1aE\xdf\xa3 fake webm")
    return folder


# --- Normalization -----------------------------------------------------------


def test_normalize_ignores_case_spaces_and_final_punctuation():
    assert normalize("  Comment remplacer   un PANTOGRAPHE ? ") == "comment remplacer un pantographe"
    assert normalize({"Question": "Porte ?", "n": 3, "l": ["A.", None]}) == {"Question": "porte", "n": 3, "l": ["a", None]}


def test_route_pattern_hides_generated_ids():
    assert route_pattern("/signalements/sig_3f9a1c2b7d4e") == "/signalements/[id]"
    assert route_pattern("/formation/propositions/prop_375196cd3d1c/valider") == "/formation/propositions/[id]/valider"
    assert route_pattern("/brief/question") == "/brief/question"


def test_route_pattern_ids_stay_ascii_like_the_relay():
    # S01: \w with re.ASCII, same set as the old [A-Za-z0-9_] and as \w in replay.ts.
    assert route_pattern("/formation/sources/doc_3f9a1c2b7d4e") == "/formation/sources/[id]"
    assert route_pattern("/formation/sources/vid_michel_portes") == "/formation/sources/[id]"
    assert route_pattern("/formation/sources/doc_é") == "/formation/sources/doc_é"
    assert route_pattern("/formation/sources/doc_٣") == "/formation/sources/doc_٣"
    assert route_pattern("/formation/sources/doc_") == "/formation/sources/doc_"


# --- Scenario ----------------------------------------------------------------


def test_the_shipped_scenario_follows_the_demo():
    steps = load_scenario(DEFAULT_SCENARIO)
    names = [step.nom for step in steps]

    assert len(names) == len(set(names))
    # At most 10 Ministral calls for a full recording (task O06, part 2), plus
    # one for the door answer before the loop is validated (O16, demo scenes),
    # plus two for O32 (door answer with Michel to review, then citing version 2).
    assert sum(step.ministral for step in steps) <= 13
    # O32: the scene answers of the « depot » scene are read by name, like those of O16.
    assert all(not step.indexer for step in steps if step.nom in {"formation-question-revoir", "formation-question-depot", "sources-apres"})
    # O16: the scene recordings are read by name, never matched from the index.
    scenes = {"propositions-depart", "formation-question-depart", "propositions-boucle", "brief-gare-boucle"}
    assert all(not step.indexer for step in steps if step.nom in scenes)
    # Voice notes: Léna and Inès are synthetic voices (O13, ElevenLabs), the
    # others are Giovanni's real notes (part 2; Sami's voice is in the file
    # named lena-porte-63b.m4a). Léna's is the fallback of transcrire; the
    # relay picks the others by `auteur` (O12).
    audio = {step.nom: step for step in steps if step.audio}
    assert {nom: step.audio for nom, step in audio.items()} == {
        "transcrire-lena": "lena-porte-63b-synth.m4a",
        "transcrire-sami": "lena-porte-63b.m4a",
        "transcrire-ines": "ines-porte-63b-synth.m4a",
        "transcrire-lena-gare": "lena-porte-63b-gare.m4a",
        "transcrire-leo": "leo-badges.m4a",
        "transcrire-reparation": "reparation-porte-63b.m4a",
    }
    # « Difficile tenu »: Léna's note in station noise is only transcribed,
    # never validated, and recorded apart from the index.
    noisy = audio["transcrire-lena-gare"]
    assert noisy.champs == {"auteur": "Léna"} and not noisy.indexer and not noisy.repli
    assert not any("transcrire-lena-gare" in json.dumps(step.corps) + step.route for step in steps)
    assert [nom for nom, step in audio.items() if step.repli] == ["transcrire-lena"]
    assert all(not step.indexer for nom, step in audio.items() if nom != "transcrire-lena")
    # Marc's yes closes the report offered by cloture_possible.
    closing = next(step for step in steps if step.methode == "PATCH")
    assert closing.route == "/signalements/{transcrire-reparation.cloture_possible.id}"
    # Léna, Sami, Inès (the loop) and Léo are reported.
    reports = [step.nom for step in steps if step.methode == "POST" and step.route == "/signalements"]
    assert reports == ["signalement-lena", "signalement-sami", "signalement-ines", "signalement-leo"]
    # Unknown questions fall back on a recorded « Je ne sais pas. ».
    fallbacks = {step.route for step in steps if step.repli}
    assert {"/formation/question", "/brief/question", "/signalements/transcrire"} <= fallbacks
    pantograph = next(step for step in steps if step.nom == "formation-question-inconnue")
    assert pantograph.corps == {"question": "Comment remplacer un pantographe ?"}
    assert not pantograph.ministral


@pytest.mark.parametrize(
    ("steps", "message"),
    [
        ([], "etapes"),
        ([{"nom": "A B", "methode": "GET", "route": "/secteurs"}], "nom"),
        ([{"nom": "a", "methode": "DELETE", "route": "/secteurs"}], "méthode"),
        ([{"nom": "a", "methode": "GET", "route": "secteurs"}], "route"),
        ([{"nom": "a", "methode": "GET", "route": "/x"}, {"nom": "a", "methode": "GET", "route": "/y"}], "déjà pris"),
        ([{"nom": "a", "methode": "POST", "route": "/x", "audio": "n.m4a", "corps": {}}], "pas les deux"),
    ],
)
def test_malformed_scenarios_are_refused(tmp_path, steps, message):
    with pytest.raises(ScenarioError, match=message):
        load_scenario(scenario(tmp_path, steps))


def test_placeholders_read_earlier_answers():
    results = {"lena": {"fiche": {"id": "sig_1", "gravite": "", "lieu": "Voie 11"}}, "liste": {"items": [{"id": "prop_9"}]}}

    assert resolve("/signalements/{lena.fiche.id}", results, TODAY) == "/signalements/sig_1"
    assert resolve("/p/{liste.items.0.id}/valider", results, TODAY) == "/p/prop_9/valider"
    assert resolve({"heure": "{today}T10:15:00+01:00"}, results, TODAY) == {"heure": "2026-12-05T10:15:00+01:00"}
    filled = resolve({"$ref": "lena.fiche", "$defaut": {"gravite": "haute", "lieu": "Autre"}}, results, TODAY)
    # Only the empty fields take the default; the answer itself is untouched.
    assert filled == {"id": "sig_1", "gravite": "haute", "lieu": "Voie 11"}
    assert results["lena"]["fiche"]["gravite"] == ""
    with pytest.raises(ScenarioError, match="pas encore tourné"):
        resolve("{inconnue.id}", results, TODAY)
    with pytest.raises(ScenarioError, match="absent"):
        resolve("{lena.fiche.nope}", results, TODAY)


# --- Playing and writing -------------------------------------------------------


def test_recording_writes_each_real_answer_and_the_index(client, tmp_path, medias):
    recorded = play(load_scenario(scenario(tmp_path, STEPS)), client, medias=medias, today=TODAY, log=lambda _: None)

    by_name = {item.step.nom: item for item in recorded}
    # The draft's empty fields were filled by $defaut, the rest kept as proposed.
    saved = by_name["signalement-lena"]
    assert saved.status == 201
    assert saved.sent["gravite"] == "haute" and saved.sent["materiel"] == "Rame 63B"
    card_id = saved.body["fiche"]["id"]
    assert by_name["resolu"].path == f"/signalements/{card_id}"
    assert by_name["resolu"].body["fiche"]["statut"] == "resolu"
    assert by_name["brief"].query == {"secteur": "gare-de-lyon-suisse", "depuis": "2026-12-05T06:00:00+01:00"}
    assert by_name["inconnue"].body["sait"] is False

    index, warnings = build_index(recorded, backend="http://test", scenario="scenario.json", now="2026-12-05T15:00:00+01:00")
    output = tmp_path / "replay"
    (output).mkdir()
    (output / "ancienne-etape.json").write_text("{}", encoding="utf-8")
    write_recording(output, recorded, index)

    files = sorted(path.name for path in output.glob("*.json"))
    assert files == sorted([f"{step['nom']}.json" for step in STEPS] + ["index.json"])
    record = json.loads((output / "signalement-lena.json").read_text(encoding="utf-8"))
    assert record["statut"] == 201 and record["reponse"]["fiche"]["id"] == card_id
    assert record["envoye"]["auteur"] == "Léna"

    # Same request twice: only the first is replayed.
    assert warnings == ["« brief-bis » a la même requête que « brief » : seule la première est rejouée."]
    entries = {entry["nom"]: entry for entry in json.loads((output / "index.json").read_text(encoding="utf-8"))["entrees"]}
    assert "brief-bis" not in entries
    assert entries["transcrire-lena"]["audio"] is True and entries["transcrire-lena"]["corps"] is None
    assert entries["transcrire-lena"]["champs"] == {"auteur": "léna"}
    assert entries["resolu"]["route"] == "/signalements/[id]"
    assert entries["resolu"]["corps"] == {"statut": "resolu", "par": "marc", "note": "capteur nettoyé"}
    assert entries["inconnue"]["repli"] is True
    assert entries["inconnue"]["corps"] == {"question": "comment remplacer un pantographe"}
    assert entries["brief"]["requete"]["depuis"] == "2026-12-05t06:00:00+01:00"


def test_a_failed_step_stops_the_recording(client, tmp_path):
    steps = [
        {"nom": "secteurs", "methode": "GET", "route": "/secteurs"},
        {"nom": "brief", "methode": "GET", "route": "/brief?secteur=nulle-part"},
        {"nom": "jamais", "methode": "GET", "route": "/secteurs"},
    ]
    with pytest.raises(StepFailed) as failure:
        play(load_scenario(scenario(tmp_path, steps)), client, medias=None, today=TODAY, log=lambda _: None)

    assert failure.value.step.nom == "brief"
    assert failure.value.status == 400


def test_an_audio_step_needs_the_media_folder(client, tmp_path):
    with pytest.raises(ScenarioError, match="--medias"):
        play(load_scenario(scenario(tmp_path, STEPS[1:2])), client, medias=None, today=TODAY, log=lambda _: None)
    with pytest.raises(ScenarioError, match="absent"):
        play(load_scenario(scenario(tmp_path, STEPS[1:2])), client, medias=tmp_path, today=TODAY, log=lambda _: None)


def test_unindexed_steps_are_written_but_not_replayed(client, tmp_path):
    steps = [
        {"nom": "secteurs", "methode": "GET", "route": "/secteurs"},
        {"nom": "secteurs-apres", "methode": "GET", "route": "/secteurs", "indexer": False},
    ]
    recorded = play(load_scenario(scenario(tmp_path, steps)), client, medias=None, today=TODAY, log=lambda _: None)
    index, warnings = build_index(recorded, backend="b", scenario="s", now="n")
    write_recording(tmp_path / "out", recorded, index)

    assert warnings == []
    assert [entry["nom"] for entry in index["entrees"]] == ["secteurs"]
    assert (tmp_path / "out" / "secteurs-apres.json").is_file()


# --- --only (O06 part 2) -------------------------------------------------------


def test_only_replays_one_step_and_keeps_the_rest_of_the_recording(client, tmp_path, medias):
    from hal.record import load_recorded_answers, update_recording

    steps = load_scenario(scenario(tmp_path, STEPS))
    recorded = play(steps, client, medias=medias, today=TODAY, log=lambda _: None)
    index, _ = build_index(recorded, backend="http://test", scenario="scenario.json", now="2026-12-05T15:00:00+01:00")
    output = tmp_path / "replay"
    write_recording(output, recorded, index)
    before = {path.name: path.read_text(encoding="utf-8") for path in output.glob("*.json")}

    # « resolu » needs {signalement-lena.fiche.id}: it comes from the saved answers.
    previous = load_recorded_answers(output)
    card_id = previous["signalement-lena"]["fiche"]["id"]
    only = [step for step in steps if step.nom == "resolu"]
    again = play(only, client, medias=None, today=TODAY, log=lambda _: None, results=previous)
    assert again[0].path == f"/signalements/{card_id}"
    update_recording(output, again, now="2026-12-05T15:30:00+01:00")

    after = {path.name: path.read_text(encoding="utf-8") for path in output.glob("*.json")}
    assert set(after) == set(before)
    changed = {name for name in after if after[name] != before[name]}
    assert changed <= {"resolu.json", "index.json"}
    new_index = json.loads(after["index.json"])
    assert [entry["nom"] for entry in new_index["entrees"]] == [entry["nom"] for entry in index["entrees"]]
    assert new_index["reenregistre"] == ["resolu"]
    assert new_index["enregistre_le"] == "2026-12-05T15:00:00+01:00"


def test_only_adds_a_step_missing_from_the_index(client, tmp_path):
    from hal.record import update_recording

    steps = load_scenario(scenario(tmp_path, STEPS[:1]))
    recorded = play(steps, client, medias=None, today=TODAY, log=lambda _: None)
    output = tmp_path / "replay"
    with pytest.raises(ScenarioError, match="enregistrement complet"):
        update_recording(output, recorded, now="2026-12-05T15:30:00+01:00")
    output.mkdir()
    (output / "index.json").write_text(json.dumps({"entrees": []}), encoding="utf-8")
    # O15: a step new to the scenario joins the index (« hal-record --only <new step> »).
    update_recording(output, recorded, now="2026-12-05T15:30:00+01:00")
    entries = json.loads((output / "index.json").read_text(encoding="utf-8"))["entrees"]
    assert [entry["nom"] for entry in entries] == ["secteurs"]
    assert entries[0]["niveau"] == 1


def test_only_with_an_unknown_step_writes_nothing(tmp_path, capsys):
    from hal.record import main

    code = main(["--scenario", str(scenario(tmp_path, STEPS)), "--only", "nulle-part", "--sortie", str(tmp_path / "out")])

    assert code == 1
    assert "étape inconnue : nulle-part" in capsys.readouterr().err
    assert not (tmp_path / "out").exists()
