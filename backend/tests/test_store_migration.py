"""Report store: an O03 database gets the O04 columns, with constant SQL only (O07)."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from hal.signaler import store
from hal.signaler.store import ReportRepository

# The table as O03 created it, before the resolution columns.
O03_TABLE = """
CREATE TABLE signalements (
    id TEXT PRIMARY KEY, materiel TEXT NOT NULL, organe TEXT NOT NULL, heure TEXT NOT NULL,
    heure_utc TEXT NOT NULL, lieu TEXT NOT NULL, secteur TEXT NOT NULL, gravite TEXT NOT NULL,
    description TEXT NOT NULL, statut TEXT NOT NULL, auteur TEXT NOT NULL,
    transcription TEXT NOT NULL, cree_le TEXT NOT NULL
)
"""
O03_ROW = (
    "sig_o03",
    "Rame 63B",
    "Porte",
    "2026-12-05T09:04:00+01:00",
    "2026-12-05T08:04:00+00:00",
    "Gare de Lyon, voie 11",
    "gare-de-lyon-suisse",
    "haute",
    "La porte de l'UM ne se verrouille plus.",
    "ouvert",
    "Léna",
    "",
    "2026-12-05T08:05:00+00:00",
)


def _columns(path: Path) -> list[str]:
    with sqlite3.connect(path) as connection:
        return [row[1] for row in connection.execute("PRAGMA table_info(signalements)")]


def test_o03_database_gets_resolution_columns_and_keeps_rows(tmp_path: Path):
    path = tmp_path / "hal.sqlite3"
    with sqlite3.connect(path) as connection:
        connection.execute(O03_TABLE)
        connection.execute("INSERT INTO signalements VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", O03_ROW)

    repository = ReportRepository(path)

    # O04 resolution columns, the O11 photo column, then the O14 counting keys.
    assert _columns(path)[-8:] == [
        "resolu_par",
        "resolu_le",
        "resolu_le_utc",
        "resolution_note",
        "photo",
        "organe_cle",
        "materiel_cle",
        "lieu_cle",
    ]
    fiche = repository.get("sig_o03")
    assert fiche is not None
    assert fiche.description == "La porte de l'UM ne se verrouille plus."
    assert fiche.photo_url is None
    # Opening it again adds nothing twice.
    ReportRepository(path)
    assert len(_columns(path)) == 21
    # The old row got its counting keys at startup (O14).
    with sqlite3.connect(path) as connection:
        keys = connection.execute("SELECT organe_cle, materiel_cle, lieu_cle FROM signalements").fetchone()
    assert keys == ("porte", "rame 63b", "voie 11")


def test_migration_statements_are_constant():
    assert set(store._ADD_COLUMN) == {*store._RESOLUTION_COLUMNS, store._PHOTO_COLUMN, *store._KEY_COLUMNS}
    for name, statement in store._ADD_COLUMN.items():
        assert statement == f"ALTER TABLE signalements ADD COLUMN {name} TEXT"
        assert "{" not in statement
