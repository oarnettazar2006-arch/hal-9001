"""hal-demo-reset (O10): put a copy of the demo base in the « depart » scene.

Run it on a FRESH COPY of the saved demo base (.vca-tmp/demo-data-o14/),
server stopped, with HAL_DATA_DIR pointing to the copy. backend/bin/mode-direct.sh
does it before each start. Never on the saved base itself.

The « depart » scene of O16 (docs/API.md, « Scènes de démo »):
- Léna's door report (9h04) is open again, without resolution;
- Sami (10h15) and Inès (11h30) stay open;
- one pending proposal « Retour terrain · Porte » holds these 3 reports,
  with no solution yet (same id as the replay recordings, prop_6aa6a21362d1).

Dates move to the demo day (default: today in Paris), hours kept: the brief
of « today from 06:00 » and the 7-day metrics read the same reports on
Sunday as on Saturday. No language model, no vector computed.
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
import sys
from contextlib import closing
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from hal.config import Settings, get_settings
from hal.formation.loop import ProposalRepository
from hal.formation.store import open_client
from hal.signaler.store import TERRAIN_COLLECTION, ReportRepository, TerrainIndex

# The three door reports of the demo base (O14), the proposal of the replay recordings (O16).
LENA_ID = "sig_ca80d05b1110"
SAMI_ID = "sig_7921fcb5cc84"
INES_ID = "sig_5b6f78a576f7"
PROPOSAL_ID = "prop_6aa6a21362d1"
DOOR_REPORTS = (LENA_ID, SAMI_ID, INES_ID)

# Constant statements only (no SQL built by formatting, CWE-89).
_SELECT_REPORT_DATES = "SELECT id, heure, heure_utc, cree_le, resolu_le, resolu_le_utc FROM signalements"
_UPDATE_REPORT_DATES = (
    "UPDATE signalements SET heure = ?, heure_utc = ?, cree_le = ?, resolu_le = ?, resolu_le_utc = ? WHERE id = ?"
)
_DELETE_LINKS = "DELETE FROM proposition_signalements"
_DELETE_PROPOSALS = "DELETE FROM propositions"
_LIST_TABLES = "SELECT name FROM sqlite_master WHERE type = 'table'"
# T03, blank start: every field table, children first. The Formation base
# (Chroma « formation », transcripts) is not in SQLite and stays.
_BLANK_DELETES = {
    "proposition_signalements": "DELETE FROM proposition_signalements",
    "propositions": "DELETE FROM propositions",
    "signalement_operations": "DELETE FROM signalement_operations",
    "demandes_enregistrement": "DELETE FROM demandes_enregistrement",
    "questions_posees": "DELETE FROM questions_posees",
    "signalements": "DELETE FROM signalements",
}


class ResetError(Exception):
    """The base is not the demo base: nothing sensible to do."""


def _shift(value: str | None, days: int) -> str | None:
    if not value:
        return value
    return (datetime.fromisoformat(value) + timedelta(days=days)).isoformat()


def _connect(path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    return connection


def shift_days(settings: Settings, days: int, client: Any) -> int:
    """Move every report date by `days` (SQLite and « terrain » metadata). Returns the count."""

    if days == 0:
        return 0
    with closing(_connect(settings.sqlite_path)) as connection, connection:
        rows = connection.execute(_SELECT_REPORT_DATES).fetchall()
        connection.executemany(
            _UPDATE_REPORT_DATES,
            [
                (
                    _shift(r["heure"], days),
                    _shift(r["heure_utc"], days),
                    _shift(r["cree_le"], days),
                    _shift(r["resolu_le"], days),
                    _shift(r["resolu_le_utc"], days),
                    r["id"],
                )
                for r in rows
            ],
        )
    collection = client.get_or_create_collection(
        TERRAIN_COLLECTION, metadata={"hnsw:space": "cosine"}, embedding_function=None
    )
    stored = collection.get(include=["metadatas"])
    ids = stored.get("ids") or []
    metadatas = [dict(m) for m in (stored.get("metadatas") or [])]
    for metadata in metadatas:
        for key in ("heure", "resolu_le"):
            if metadata.get(key):
                metadata[key] = _shift(str(metadata[key]), days)
    if ids:
        collection.update(ids=ids, metadatas=metadatas)
    return len(rows)


def reset_to_start(settings: Settings, *, demo_day: date) -> dict[str, Any]:
    """Apply the « depart » scene to the base of `settings`. Returns what was done."""

    if not settings.sqlite_path.is_file():
        raise ResetError(f"Base absente : {settings.sqlite_path}.")
    reports = ReportRepository(settings.sqlite_path)
    lena = reports.get(LENA_ID)
    missing = [report_id for report_id in DOOR_REPORTS if reports.get(report_id) is None]
    if lena is None or missing:
        raise ResetError(f"Ce n'est pas la base de démo d'O14 : fiches absentes {', '.join(missing)}.")

    zone = ZoneInfo(settings.timezone)
    days = (demo_day - datetime.fromisoformat(lena.heure).astimezone(zone).date()).days
    client = open_client(settings.chroma_dir)
    shifted = shift_days(settings, days, client)

    # Léna open again: SQLite (source of truth) and the « terrain » metadata.
    reports.set_status(LENA_ID, None)
    TerrainIndex(client).set_status(reports.get(LENA_ID))

    # One pending proposal with the 3 door reports, created when Inès's card was saved.
    proposals = ProposalRepository(settings.sqlite_path)
    with closing(_connect(settings.sqlite_path)) as connection, connection:
        connection.execute(_DELETE_LINKS)
        connection.execute(_DELETE_PROPOSALS)
    ines = reports.get(INES_ID)
    proposals.create(PROPOSAL_ID, ines.secteur, ines.organe, list(DOOR_REPORTS), ines.heure)

    opened = [f for f in (reports.get(i) for i in DOOR_REPORTS) if f and f.statut == "ouvert"]
    return {"jours": days, "fiches_decalees": shifted, "portes_ouvertes": len(opened), "proposition": PROPOSAL_ID}


def reset_blank(settings: Settings) -> dict[str, Any]:
    """T03, free demo: no field data at all, the Formation base kept.

    Empties reports, proposals, recording requests, logged questions and the
    « terrain » vectors, and removes stored photos. Michel's videos and
    documents (Chroma « formation », transcripts) stay: a note about a door
    still gets its bridge. No language model, no vector computed.
    """

    if not settings.sqlite_path.is_file():
        raise ResetError(f"Base absente : {settings.sqlite_path}.")
    emptied: dict[str, int] = {}
    with closing(_connect(settings.sqlite_path)) as connection, connection:
        tables = {row["name"] for row in connection.execute(_LIST_TABLES)}
        for table, statement in _BLANK_DELETES.items():
            if table in tables:
                emptied[table] = connection.execute(statement).rowcount
    client = open_client(settings.chroma_dir)
    collection = client.get_or_create_collection(
        TERRAIN_COLLECTION, metadata={"hnsw:space": "cosine"}, embedding_function=None
    )
    vectors = collection.get(include=[]).get("ids") or []
    if vectors:
        collection.delete(ids=list(vectors))
    if settings.photos_dir.is_dir():
        shutil.rmtree(settings.photos_dir)
    return {
        "fiches": emptied.get("signalements", 0),
        "questions": emptied.get("questions_posees", 0),
        "vecteurs": len(vectors),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-demo-reset",
        description="Remet une COPIE de la base de démo dans l'état de la scène « depart » (serveur arrêté).",
    )
    parser.add_argument("--jour", help="jour de la démo, AAAA-MM-JJ (défaut : aujourd'hui, heure de Paris)")
    parser.add_argument(
        "--vierge",
        action="store_true",
        help="démo libre (T03) : aucune fiche, aucune question, aucune proposition ; la Formation reste",
    )
    args = parser.parse_args(argv)

    settings = get_settings()
    if args.vierge:
        try:
            blank = reset_blank(settings)
        except ResetError as exc:
            print(f"Erreur : {exc}", file=sys.stderr)
            return 1
        print(
            f"Base vierge : {blank['fiches']} fiches, {blank['questions']} questions et "
            f"{blank['vecteurs']} vecteurs de terrain retirés. Formation gardée."
        )
        return 0
    zone = ZoneInfo(settings.timezone)
    try:
        demo_day = date.fromisoformat(args.jour) if args.jour else datetime.now(zone).date()
        done = reset_to_start(settings, demo_day=demo_day)
    except (ResetError, ValueError) as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 1
    print(
        f"Scène « depart » : {done['portes_ouvertes']} fiches porte ouvertes (Léna, Sami, Inès), "
        f"proposition {done['proposition']} en attente, dates décalées de {done['jours']} jour(s) "
        f"({done['fiches_decalees']} fiches)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
