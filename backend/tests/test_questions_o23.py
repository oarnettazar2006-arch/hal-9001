"""O23: questions asked to HAL, kept in SQLite and counted in GET /metriques."""

from __future__ import annotations

import sqlite3
from datetime import date

from hal.historique import DEFAULT_HISTORY, HistoryError, fill, load_history, load_questions
from hal.metriques.questions import OTHER, QuestionLog, summarize, theme_of, vocabulary

import pytest

TODAY = date(2026, 12, 5)  # the conftest clock: Saturday 5 December, 12:20 in Paris
STATION = "gare-de-lyon-suisse"
GLOSSARY = ["rame", "porte", "voie", "gare de Lyon", "UM : unité multiple", "verrouillage", "pantographe : capte le courant"]


def terms(organes=("porte", "climatisation", "frein", "éclairage")):
    return vocabulary(organes, GLOSSARY)


# --- Theme, without AI -----------------------------------------------------------


@pytest.mark.parametrize(
    ("question", "theme"),
    [
        ("Comment débloquer une porte qui ne se verrouille plus ?", "porte"),
        ("Les PORTES de la 63B ne ferment pas", "porte"),  # case and plural
        ("La clim souffle chaud, que vérifier ?", "climatisation"),  # « clim » starts « climatisation »
        ("Quelle pression à l'essai des freins ?", "frein"),
        ("L'eclairage du vestibule grésille", "éclairage"),  # without accent, key keeps it
        ("Comment abaisser le pantographe à la main ?", "pantographe"),  # glossary term
        ("Le verrouillage de l'UM est-il automatique ?", "verrouillage"),  # first glossary term in the question
        ("Quel est le menu de la cantine ?", OTHER),
        ("Quelle rame part de la voie 11 gare de Lyon ?", OTHER),  # place and train are not themes
    ],
)
def test_theme_comes_from_reported_parts_then_glossary_else_other(question, theme):
    assert theme_of(question, terms()) == theme


def test_a_reported_part_wins_over_a_glossary_word_said_first():
    assert theme_of("Le verrouillage de la porte est cassé", terms()) == "porte"


def test_short_words_do_not_match_by_prefix():
    # « fre » is too short to name « frein »; « por » does not name « porte ».
    assert theme_of("fre por", terms()) == OTHER


# --- Recording through the routes ----------------------------------------------------


def rows(settings):
    connection = sqlite3.connect(settings.sqlite_path)
    connection.row_factory = sqlite3.Row
    try:
        return [dict(row) for row in connection.execute("SELECT * FROM questions_posees ORDER BY id")]
    finally:
        connection.close()


def test_formation_and_brief_questions_are_kept_without_any_account_id(client, ingested, chat, settings):
    chat.answer = "On contrôle la pression du circuit avant chaque départ [1]."
    client.post("/formation/question", json={"question": "Comment contrôler la pression des freins ?"})
    client.post("/brief/question", json={"secteur": STATION, "question": "Quel est le menu de la cantine ce soir ?"})

    kept = rows(settings)

    assert [(r["texte"], r["route"], r["secteur"], r["niveau"], r["sait"], r["simulee"]) for r in kept] == [
        ("Comment contrôler la pression des freins ?", "/formation/question", None, 1, 1, 0),
        ("Quel est le menu de la cantine ce soir ?", "/brief/question", STATION, 1, 0, 0),
    ]
    assert kept[1]["theme_cle"] == OTHER
    assert kept[0]["heure_utc"] == "2026-12-05T11:20:00+00:00"  # the clock of the metrics
    # Text, theme, time, route, sector, level, sait: nothing that names the reader.
    assert set(kept[0]) == {"id", "texte", "theme_cle", "heure_utc", "route", "secteur", "niveau", "sait", "simulee"}


def test_refused_questions_are_not_kept(client, settings):
    client.post("/formation/question", json={"question": "   "})
    client.post("/brief/question", json={"secteur": "lune", "question": "Quoi de neuf ?"})

    assert rows(settings) == []


def test_a_storage_failure_never_costs_the_answer(client, ingested, services, monkeypatch):
    def broken(**_):
        raise sqlite3.OperationalError("disk I/O error")

    monkeypatch.setattr(services.metrics, "record_question", broken)

    response = client.post("/formation/question", json={"question": "Quelle est la recette de la tarte ?"})

    assert response.status_code == 200
    assert response.json()["sait"] is False


# --- GET /metriques: the `questions` field ----------------------------------------------


def test_metrics_count_the_sector_and_formation_questions_of_the_period(client, ingested, services):
    client.post("/formation/question", json={"question": "Quelle est la recette de la tarte aux pommes ?"})
    client.post("/brief/question", json={"secteur": STATION, "question": "Quel est le menu de la cantine ce soir ?"})
    client.post("/brief/question", json={"secteur": "siege-informatique", "question": "Le wifi marche ?"})

    station = client.get("/metriques", params={"secteur": STATION}).json()["questions"]
    siege = client.get("/metriques", params={"secteur": "siege-informatique"}).json()["questions"]
    later = client.get(
        "/metriques", params={"secteur": STATION, "depuis": "2026-12-06T00:00:00+01:00", "jusqua": "2026-12-07T00:00:00+01:00"}
    ).json()["questions"]

    assert station["total"] == 2  # its brief question and the Formation one, not the Siège's
    assert station["sans_reponse"] == 2
    assert station["simulees"] == 0
    assert station["par_theme"] == [
        {"cle": OTHER, "libelle": "Autre", "nombre": 2, "sans_reponse": 2, "exemple": "Quel est le menu de la cantine ce soir ?"}
    ]
    assert siege["total"] == 2
    assert later == {"total": 0, "sans_reponse": 0, "simulees": 0, "par_theme": []}


def test_summary_keeps_five_themes_most_asked_first_with_an_unanswered_example():
    def row(texte, theme, sait, simulee=0):
        return {"texte": texte, "theme_cle": theme, "sait": sait, "simulee": simulee}

    newest_first = [
        row("porte 3", "porte", 1),
        row("panto 2", "pantographe", 0, 1),
        row("porte 2", "porte", 0),
        row("clim 1", "climatisation", 1),
        row("panto 1", "pantographe", 0, 1),
        row("porte 1", "porte", 1),
        row("clim 2", "climatisation", 1),
        *[row(f"{key} 1", key, 1) for key in ("frein", "attelage", "wifi")],
    ]

    summary = summarize(newest_first)

    assert (summary["total"], summary["sans_reponse"], summary["simulees"]) == (10, 3, 2)
    assert [(t["cle"], t["nombre"], t["sans_reponse"]) for t in summary["par_theme"]] == [
        ("porte", 3, 1),
        ("pantographe", 2, 2),  # same count as clim: more without answer comes first
        ("climatisation", 2, 0),
        ("attelage", 1, 0),
        ("frein", 1, 0),
    ]
    assert summary["par_theme"][0]["exemple"] == "porte 2"  # the latest one left without answer
    assert summary["par_theme"][2]["exemple"] == "clim 1"  # none without answer: the latest one


def test_themes_follow_the_reported_parts_at_startup(settings, repository):
    log = QuestionLog(settings.sqlite_path, [])
    log.record(texte="Le pupitre clignote", heure_utc="2026-12-05T10:00:00+00:00", route="/formation/question", secteur=None, niveau=None, sait=False)
    assert log.period(STATION, "2026-12-05T00:00:00+00:00", "2026-12-06T00:00:00+00:00")[0]["theme_cle"] == OTHER
    with sqlite3.connect(settings.sqlite_path) as connection:
        connection.execute(
            "INSERT INTO signalements (id, materiel, organe, heure, heure_utc, lieu, secteur, gravite, description, statut, auteur, transcription, cree_le, organe_cle) "
            "VALUES ('s1', 'Rame 1A', 'Pupitre', 'x', 'x', 'voie 1', ?, 'basse', 'd', 'ouvert', 'a', 't', 'x', 'pupitre')",
            (STATION,),
        )
    connection.close()

    again = QuestionLog(settings.sqlite_path, [])

    assert again.period(STATION, "2026-12-05T00:00:00+00:00", "2026-12-06T00:00:00+00:00")[0]["theme_cle"] == "pupitre"


# --- Simulated history (hal-historique) -------------------------------------------------


def test_shipped_questions_match_the_demo_and_stay_before_six_today():
    questions = load_questions(DEFAULT_HISTORY, TODAY, "Europe/Paris")

    assert 10 <= len(questions) <= 20
    pantographe = [q for q in questions if "pantographe" in q.texte.lower()]
    assert pantographe and not any(q.sait for q in pantographe)  # no expert explained it yet
    assert any("porte" in q.texte.lower() and "11" in q.texte for q in questions)
    assert any("clim" in q.texte.lower() for q in questions)


def test_history_adds_simulated_questions_counted_in_simulees(client, services):
    entries = load_history(DEFAULT_HISTORY, TODAY, "Europe/Paris")
    questions = load_questions(DEFAULT_HISTORY, TODAY, "Europe/Paris")

    fill(client, services, entries, log=lambda _: None, questions=questions)
    body = client.get("/metriques", params={"secteur": STATION}).json()["questions"]

    station = [q for q in questions if q.secteur in (None, STATION)]
    assert body["total"] == body["simulees"] == len(station)
    assert body["sans_reponse"] == sum(1 for q in station if not q.sait)
    themes = {t["cle"]: t for t in body["par_theme"]}
    assert themes["porte"]["nombre"] == body["par_theme"][0]["nombre"]  # doors: the most asked
    assert themes["pantographe"]["sans_reponse"] == themes["pantographe"]["nombre"] == 3
    assert "climatisation" in themes  # « clim » and « climatisation » counted together
    assert len(body["par_theme"]) <= 5

    with pytest.raises(HistoryError):
        fill(client, services, entries, log=lambda _: None, questions=questions)


def test_history_on_a_base_with_the_o14_reports_adds_only_the_questions(client, services):
    entries = load_history(DEFAULT_HISTORY, TODAY, "Europe/Paris")
    questions = load_questions(DEFAULT_HISTORY, TODAY, "Europe/Paris")
    fill(client, services, entries, log=lambda _: None)  # O14 base: reports, no question
    reports = services.metrics.simulated_count()

    ids = fill(client, services, entries, log=lambda _: None, questions=questions)

    assert ids == []
    assert services.metrics.simulated_count() == reports
    assert services.metrics.questions.simulated() == len(questions)
