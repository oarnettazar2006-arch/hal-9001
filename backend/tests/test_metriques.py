"""Metrics of the reports (O14): exact SQL counts, no language model.

Server clock frozen on Saturday 5 December 2026, 12:20 in Paris (conftest).
Default period: the 7 days before, from Saturday 28 November 12:20.
"""

from __future__ import annotations

from datetime import UTC, datetime

import pytest

from hal.metriques import store as metrics_store
from hal.metriques.keys import SIMULATED_MARKER, lieu_key, materiel_key, organe_key
from hal.metriques.service import duration
from hal.signaler.models import Resolution

SUISSE = "gare-de-lyon-suisse"
SIEGE = "siege-informatique"


def report(
    client,
    *,
    heure: str,
    organe: str = "Porte",
    materiel: str = "Rame 63B",
    lieu: str = "Gare de Lyon, voie 11",
    secteur: str = SUISSE,
    transcription: str = "",
) -> str:
    response = client.post(
        "/signalements",
        json={
            "materiel": materiel,
            "organe": organe,
            "heure": heure,
            "lieu": lieu,
            "secteur": secteur,
            "gravite": "haute",
            "description": f"{organe} en panne sur {materiel}.",
            "auteur": "Léna",
            "transcription": transcription,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["fiche"]["id"]


def resolve(repository, report_id: str, le: str) -> None:
    """Resolution at a chosen time (PATCH would stamp the server's time)."""

    moment = datetime.fromisoformat(le)
    repository.set_status(
        report_id,
        Resolution(par="Quentin", le=le, note="Réglé."),
        resolved_utc=moment.astimezone(UTC).isoformat(),
    )


def metrics(client, **params) -> dict:
    response = client.get("/metriques", params={"secteur": SUISSE, **params})
    assert response.status_code == 200, response.text
    return response.json()


def by_key(counts: list[dict]) -> dict[str, dict]:
    return {count["cle"]: count for count in counts}


# Exact counts ------------------------------------------------------------------


def test_counts_are_exact_by_part_equipment_and_place(client, repository):
    first = report(client, heure="2026-12-01T09:00:00+01:00", lieu="Gare de Lyon, voie 11", materiel="Rame 63B")
    report(client, heure="2026-12-02T09:00:00+01:00", lieu="gare de Lyon voie 11", materiel="la 63B")
    second = report(client, heure="2026-12-03T09:00:00+01:00", lieu="voie 11", materiel="rame 63 b")
    report(client, heure="2026-12-04T09:00:00+01:00", organe="Portes", lieu="Gare de Lyon, voie 9", materiel="Rame 71A")
    report(client, heure="2026-12-04T10:00:00+01:00", organe="Freins", lieu="voie 3", materiel="Rame 71A")
    report(client, heure="2026-12-05T08:00:00+01:00", organe="frein", lieu="Voie n°3", materiel="Rame 80C")
    # Another sector: never counted here.
    report(client, heure="2026-12-04T09:00:00+01:00", secteur=SIEGE, lieu="Siège", materiel="Imprimante")
    resolve(repository, first, "2026-12-01T10:00:00+01:00")
    resolve(repository, second, "2026-12-03T12:00:00+01:00")

    body = metrics(client)

    assert (body["total"], body["ouverts"], body["regles"], body["simulees"]) == (6, 4, 2, 0)
    organes = by_key(body["par_organe"])
    assert set(organes) == {"porte", "frein"}
    assert (organes["porte"]["nombre"], organes["porte"]["ouverts"], organes["porte"]["regles"]) == (4, 2, 2)
    assert organes["porte"]["libelle"] == "Porte"
    assert organes["frein"]["nombre"] == 2
    assert body["par_organe"][0]["cle"] == "porte"  # most reported first
    materiels = by_key(body["par_materiel"])
    assert {key: item["nombre"] for key, item in materiels.items()} == {"rame 63b": 3, "rame 71a": 2, "rame 80c": 1}
    assert materiels["rame 63b"]["libelle"] == "Rame 63B"
    lieux = by_key(body["par_lieu"])
    assert {key: item["nombre"] for key, item in lieux.items()} == {"voie 11": 3, "voie 9": 1, "voie 3": 2}


def test_recurring_problems_are_the_same_part_at_the_same_place(client):
    for day in (1, 2, 3):
        report(client, heure=f"2026-12-0{day}T09:00:00+01:00", lieu="Gare de Lyon, voie 11")
    report(client, heure="2026-12-04T09:00:00+01:00", lieu="voie 9")
    report(client, heure="2026-12-04T10:00:00+01:00", organe="Freins", lieu="voie 9")

    body = metrics(client)

    assert len(body["recurrents"]) == 1  # door at track 9 and brakes at track 9: once each
    top = body["recurrents"][0]
    assert (top["organe"], top["lieu"], top["nombre"], top["ouverts"], top["materiels"]) == ("Porte", "voie 11", 3, 3, 1)
    assert top["dernier"] == "2026-12-03T09:00:00+01:00"
    assert top["texte"] == "Porte, voie 11 : 3 signalements, 3 encore ouverts."


# Period bounds and time zone ----------------------------------------------------


def test_default_period_is_the_last_seven_days_in_paris(client):
    report(client, heure="2026-11-28T12:19:00+01:00")  # one minute too early
    report(client, heure="2026-11-28T12:20:00+01:00")  # first minute of the week: counted
    report(client, heure="2026-11-28T11:20:00+00:00")  # same instant, written in UTC: counted
    report(client, heure="2026-12-05T12:19:00+01:00")  # last minute: counted
    # T03: default end (now, 12:20): the current minute counts, as for the questions (O23).
    # An explicit `jusqua` stays excluded (test_t03_demo_libre.py).
    report(client, heure="2026-12-05T12:20:00+01:00")

    body = metrics(client)

    assert body["depuis"] == "2026-11-28T12:20:00+01:00"
    assert body["jusqua"] == "2026-12-05T12:20:00+01:00"
    assert body["fuseau"] == "Europe/Paris"
    assert body["total"] == 4
    assert body["precedente"]["depuis"] == "2026-11-21T12:20:00+01:00"
    assert body["precedente"]["total"] == 1  # the 12:19 one


def test_dates_without_time_zone_are_read_in_paris(client):
    report(client, heure="2026-11-30T23:30:00+00:00")  # 00:30 on 1 December in Paris
    report(client, heure="2026-11-30T22:30:00+00:00")  # 23:30 on 30 November in Paris

    body = metrics(client, depuis="2026-12-01T00:00:00", jusqua="2026-12-02T00:00:00")

    assert body["depuis"] == "2026-12-01T00:00:00+01:00"
    assert body["total"] == 1
    assert body["precedente"]["total"] == 1


def test_a_week_across_the_time_change_runs_on_the_paris_clock(client):
    # Summer time ends on Sunday 25 October 2026, 03:00 -> 02:00.
    report(client, heure="2026-10-23T11:30:00+02:00")  # before the start
    report(client, heure="2026-10-23T12:00:00+02:00")  # start: counted

    body = metrics(client, jusqua="2026-10-30T12:00:00")

    assert body["depuis"] == "2026-10-23T12:00:00+02:00"  # same hour, summer offset
    assert body["jusqua"] == "2026-10-30T12:00:00+01:00"
    assert body["total"] == 1
    # The previous period has the same real length: 7 days and 1 hour.
    assert body["precedente"]["depuis"] == "2026-10-16T11:00:00+02:00"
    assert body["precedente"]["total"] == 1


# Comparison --------------------------------------------------------------------


def test_comparison_with_the_previous_period_of_the_same_length(client):
    report(client, heure="2026-11-25T09:00:00+01:00", organe="Freins")
    report(client, heure="2026-11-26T09:00:00+01:00", organe="Freins")
    report(client, heure="2026-11-27T09:00:00+01:00")  # one door last week
    for day in (1, 2, 3):
        report(client, heure=f"2026-12-0{day}T09:00:00+01:00")  # three doors this week

    body = metrics(client)

    assert (body["total"], body["precedente"]["total"], body["ecart"]) == (3, 3, 0)
    organes = by_key(body["par_organe"])
    assert (organes["porte"]["nombre"], organes["porte"]["precedent"], organes["porte"]["ecart"]) == (3, 1, 2)
    # Gone this week, still listed for the comparison.
    assert (organes["frein"]["nombre"], organes["frein"]["precedent"], organes["frein"]["ecart"]) == (0, 2, -2)


# Place normalization -------------------------------------------------------------


@pytest.mark.parametrize(
    ("written", "key"),
    [
        ("Gare de Lyon, voie 11", "voie 11"),
        ("gare de Lyon voie 11", "voie 11"),
        ("Voie 11", "voie 11"),
        ("voie n°11", "voie 11"),
        ("Voie numéro 11, côté Suisse", "voie 11"),
        ("voie11", "voie 11"),
        ("Gare de Lyon, quai 3B", "quai 3b"),
        ("Gare de Lyon", "gare de lyon"),
        ("  Siège, deuxième étage. ", "siège, deuxième étage"),
        ("", ""),
    ],
)
def test_place_is_normalized_without_ai(written, key):
    assert lieu_key(written) == key


def test_track_numbers_are_not_mixed_up():
    assert lieu_key("voie 1") != lieu_key("voie 11")
    assert lieu_key("Gare de Lyon, voie 11") != lieu_key("Gare de Lyon, voie 9")


@pytest.mark.parametrize(
    ("written", "key"),
    [("Rame 63B", "rame 63b"), ("la 63B", "rame 63b"), ("rame 63 b", "rame 63b"), ("Imprimante des badges", "imprimante des badges")],
)
def test_equipment_is_normalized_without_ai(written, key):
    assert materiel_key(written) == key


@pytest.mark.parametrize(("written", "key"), [("Porte", "porte"), ("Portes", "porte"), ("FREINS", "frein"), ("Châssis", "châssis")])
def test_part_is_normalized_without_ai(written, key):
    assert organe_key(written) == key


# Time to resolve ----------------------------------------------------------------


def test_mean_time_to_resolve(client, repository):
    quick = report(client, heure="2026-12-04T10:00:00+01:00")
    slow = report(client, heure="2026-12-04T09:00:00+01:00")
    report(client, heure="2026-12-04T11:00:00+01:00")  # still open: not measured
    resolve(repository, quick, "2026-12-04T10:30:00+01:00")  # 30 min
    resolve(repository, slow, "2026-12-04T11:30:00+01:00")  # 150 min

    body = metrics(client)

    assert body["resolution_moyenne"] == {"nombre": 2, "minutes": 90, "texte": "1 h 30 min"}
    assert body["precedente"]["resolution_moyenne"] == {"nombre": 0, "minutes": None, "texte": "aucun problème réglé"}


@pytest.mark.parametrize(
    ("minutes", "text"), [(45, "45 min"), (60, "1 h"), (312, "5 h 12 min"), (1440, "1 j"), (3000, "2 j 2 h")]
)
def test_duration_text(minutes, text):
    assert duration(minutes) == text


# Errors -------------------------------------------------------------------------


def test_unknown_or_missing_sector(client):
    for params in ({"secteur": "gare-du-nord"}, {}):
        response = client.get("/metriques", params=params)
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "SECTEUR_INCONNU"


def test_unreadable_or_reversed_period(client):
    unreadable = client.get("/metriques", params={"secteur": SUISSE, "depuis": "hier"})
    reversed_ = client.get(
        "/metriques", params={"secteur": SUISSE, "depuis": "2026-12-05T10:00:00", "jusqua": "2026-12-05T09:00:00"}
    )
    for response in (unreadable, reversed_):
        assert response.status_code == 400
        assert response.json()["error"]["code"] == "REQUETE_INVALIDE"


def test_empty_sector_gives_zeros(client):
    body = metrics(client)
    assert (body["total"], body["ouverts"], body["regles"], body["par_organe"], body["recurrents"]) == (0, 0, 0, [], [])


# Brief line ---------------------------------------------------------------------


def test_brief_has_a_metrics_line_ready_to_show(client, chat):
    for day in (1, 2, 3):
        report(client, heure=f"2026-12-0{day}T09:00:00+01:00", lieu="Gare de Lyon, voie 11")
    report(client, heure="2026-12-04T09:00:00+01:00", organe="Freins", lieu="voie 9")
    report(client, heure="2026-12-04T10:00:00+01:00", organe="Freins", lieu="voie 3")
    report(client, heure="2026-12-04T11:00:00+01:00", organe="Climatisation", lieu="voie 3")

    response = client.get("/brief", params={"secteur": SUISSE, "depuis": "2026-12-05T07:00:00+01:00"})

    line = response.json()["metriques"]
    assert line["texte"] == "Cette semaine sur ton secteur : 3 portes, 2 freins, 1 climatisation."
    assert line["alerte"] == "Problème qui revient : porte, voie 11, 3 fois en 7 jours."
    assert line["detail"]["total"] == 6
    # Reports of the week stay out of the brief's problems (before `depuis`).
    assert response.json()["problemes"] == []
    assert chat.calls == []  # no language model


def test_brief_line_of_a_quiet_sector(client):
    line = client.get("/brief", params={"secteur": SIEGE}).json()["metriques"]
    assert line["texte"] == "Cette semaine sur ton secteur : aucun signalement."
    assert line["alerte"] is None


# Simulated history ----------------------------------------------------------------


def test_simulated_history_is_counted_apart(client):
    for day in (1, 2, 3, 4):
        report(client, heure=f"2026-12-0{day}T09:00:00+01:00", transcription=f"{SIMULATED_MARKER} : fiche fictive.")
    report(client, heure="2026-12-05T09:00:00+01:00")  # a real report of the day

    body = metrics(client)

    assert (body["total"], body["simulees"]) == (5, 4)


# SQL ------------------------------------------------------------------------------


def test_every_statement_is_constant_and_parameterized():
    statements = [
        value
        for name, value in vars(metrics_store).items()
        if name.startswith("_") and not name.startswith("__") and isinstance(value, str)
    ]
    assert len(statements) == 7
    for statement in statements:
        assert "{" not in statement and "%" not in statement and "?" not in statement
        assert statement.lstrip().startswith("SELECT")  # read-only
        assert ":secteur" in statement or ":marque" in statement
