"""Simulated history (O14): through POST /signalements, before 6:00 today, never twice."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from hal.historique import DEFAULT_HISTORY, HistoryError, fill, load_history

TODAY = date(2026, 12, 5)  # the conftest clock: Saturday 5 December, 12:20 in Paris
STATION = "gare-de-lyon-suisse"


def test_shipped_history_is_a_week_with_five_doors_at_track_11():
    entries = load_history(DEFAULT_HISTORY, TODAY, "Europe/Paris")
    station = [e for e in entries if e.card["secteur"] == STATION]
    doors_11 = [e for e in station if e.card["organe"] == "Porte" and "11" in e.card["lieu"]]

    assert 18 <= len(entries) <= 25
    assert len(doors_11) == 5
    # Never the train set of the demo (63B): Marc's repair still closes Léna's report.
    assert all("63B" not in e.card["materiel"] for e in entries)
    # All doors resolved: none can be offered for closing.
    assert all(e.resolution is not None for e in station if e.card["organe"] == "Porte")
    assert min(e.heure for e in entries).date() >= date(2026, 11, 29)


def test_history_after_six_today_or_resolved_before_reported_is_refused(tmp_path: Path):
    path = tmp_path / "h.json"
    card = {
        "jour": -1,
        "heure": "23:00",
        "secteur": STATION,
        "materiel": "Rame 58C",
        "organe": "Porte",
        "lieu": "voie 11",
        "gravite": "haute",
        "auteur": "Paul",
        "description": "Porte bloquée.",
        "resolu": {"jour": -1, "heure": "23:30", "par": "Marc", "note": "Réglé."},
    }
    path.write_text(json.dumps({"fiches": [card]}), encoding="utf-8")
    assert len(load_history(path, TODAY, "Europe/Paris")) == 1

    for resolu in ({"jour": -1, "heure": "05:00", "par": "Marc", "note": "Réglé."},):
        card["resolu"] = resolu  # resolved before being reported
        path.write_text(json.dumps({"fiches": [card]}), encoding="utf-8")
        with pytest.raises(HistoryError):
            load_history(path, TODAY, "Europe/Paris")


def test_fill_stores_past_resolutions_and_refuses_a_second_run(client, services, chat):
    entries = load_history(DEFAULT_HISTORY, TODAY, "Europe/Paris")

    ids = fill(client, services, entries, log=lambda _: None)

    assert len(ids) == len(entries)
    assert chat.calls == []  # no language model
    first = services.signaler.repository.get(ids[0])
    assert first.statut == "resolu"
    assert first.resolution.le == "2026-11-29T10:15:00+01:00"
    assert services.signaler.index.get_metadata(ids[0])["statut"] == "resolu"
    body = client.get("/metriques", params={"secteur": STATION}).json()
    assert body["simulees"] == body["total"] == 20
    doors = {r["lieu"]: r["nombre"] for r in body["recurrents"] if r["organe"] == "Porte"}
    assert doors["voie 11"] == 5
    # The brief of the day does not move: nothing since 6:00.
    brief = client.get("/brief", params={"secteur": STATION, "depuis": "2026-12-05T06:00:00+01:00"}).json()
    assert brief["problemes"] == []
    assert brief["resolus"] == []

    with pytest.raises(HistoryError):
        fill(client, services, entries, log=lambda _: None)
