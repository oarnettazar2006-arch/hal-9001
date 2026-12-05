"""Simulated history for the metrics demo (O14).

Usage (from the repository root, backend server STOPPED: ChromaDB on disk is
opened by one process at a time):

    uv run --project backend hal-historique

Each card of backend/config/historique-simule.json goes through the real
route POST /signalements (inside this process): same checks, SQLite, and a
bge-m3 vector in « terrain ». No call to Ministral: that route never asks it.
Its transcription starts with « Historique simulé (O14) »: GET /metriques
counts it in `simulees`. That marker is information on the card only: no
other code treats it apart. The loop (O05) sees these reports like any
other, so the history doors are different faults (stuck open, torn seal,
cracked glass, broken button, rubbing), measured with bge-m3 above the loop
threshold (0.40) from the demo's door reports: .vca-tmp/explications/O14.md.

A resolved card gets its resolution at its own past time, written by the
report store (PATCH would stamp the current time and put it in today's
brief). Everything happens before 6:00 today: the brief of the day does not
change.

Refuses to run twice on the same base.
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from hal.config import BACKEND_DIR, Settings, get_settings
from hal.metriques.keys import SIMULATED_MARKER
from hal.signaler.models import Resolution

DEFAULT_HISTORY = BACKEND_DIR / "config" / "historique-simule.json"
TRANSCRIPTION = f"{SIMULATED_MARKER} : fiche fictive pour la démo des métriques, aucune note dictée."
# Nothing simulated after this hour today: the brief of the day starts at 6:00.
DAY_START = time(6, 0)


class HistoryError(Exception):
    """The history file is malformed, or the base already has a history."""


@dataclass(frozen=True)
class Entry:
    card: dict[str, Any]
    heure: datetime
    resolution: Resolution | None


def _moment(today: date, day: Any, hour: Any, zone: ZoneInfo, where: str) -> datetime:
    if not isinstance(day, int) or day > -1:
        raise HistoryError(f"{where} : « jour » est un entier négatif (-1 = hier).")
    try:
        clock = time.fromisoformat(str(hour))
    except ValueError as exc:
        raise HistoryError(f"{where} : « heure » au format HH:MM.") from exc
    return datetime.combine(today + timedelta(days=day), clock, tzinfo=zone)


def load_history(path: Path, today: date, timezone: str) -> list[Entry]:
    """The cards of the file, dated from `today` (Europe/Paris)."""

    zone = ZoneInfo(timezone)
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise HistoryError(f"Historique illisible : {path} ({exc})") from exc
    items = raw.get("fiches") if isinstance(raw, dict) else None
    if not isinstance(items, list) or not items:
        raise HistoryError("L'historique doit avoir une liste « fiches » non vide.")

    limit = datetime.combine(today, DAY_START, tzinfo=zone)
    entries = []
    for position, item in enumerate(items, start=1):
        where = f"Fiche {position}"
        heure = _moment(today, item.get("jour"), item.get("heure"), zone, where)
        resolution = None
        if item.get("resolu"):
            solved = item["resolu"]
            le = _moment(today, solved.get("jour"), solved.get("heure"), zone, f"{where}, résolution")
            if le < heure:
                raise HistoryError(f"{where} : résolue avant d'être signalée.")
            resolution = Resolution(par=str(solved.get("par", "")), le=le.isoformat(), note=str(solved.get("note", "")))
            if not resolution.par or not resolution.note:
                raise HistoryError(f"{where} : une résolution a « par » et « note ».")
        if max(heure, datetime.fromisoformat(resolution.le) if resolution else heure) >= limit:
            raise HistoryError(f"{where} : tout doit se passer avant {DAY_START:%Hh%M} aujourd'hui.")
        card = {
            key: item.get(key, "")
            for key in ("materiel", "organe", "lieu", "secteur", "gravite", "description", "auteur")
        }
        card.update(heure=heure.isoformat(), transcription=TRANSCRIPTION)
        entries.append(Entry(card=card, heure=heure, resolution=resolution))
    return entries


def fill(client: Any, services: Any, entries: list[Entry], log=print) -> list[str]:
    """POST /signalements for each card, then the past resolutions. Returns the ids."""

    if services.metrics.simulated_count() > 0:
        raise HistoryError("Cette base a déjà un historique simulé : rien n'est ajouté.")
    repository = services.signaler.repository
    index = services.signaler.index
    ids = []
    for position, entry in enumerate(entries, start=1):
        response = client.post("/signalements", json=entry.card)
        if response.status_code != 201:
            raise HistoryError(f"Fiche {position} refusée ({response.status_code}) : {response.text[:300]}")
        report_id = response.json()["fiche"]["id"]
        ids.append(report_id)
        if entry.resolution is not None:
            moment = datetime.fromisoformat(entry.resolution.le)
            repository.set_status(report_id, entry.resolution, resolved_utc=moment.astimezone(UTC).isoformat())
            fiche = repository.get(report_id)
            if fiche is not None:
                index.set_status(fiche)
        state = f"réglée {entry.resolution.le[:16]}" if entry.resolution else "ouverte"
        card = entry.card
        log(f"{position:>2}/{len(entries)} {report_id} {card['heure'][:16]} {card['organe']} · {card['lieu']} ({state})")
    return ids


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-historique",
        description="Remplit la base avec un historique fictif d'une semaine (démo des métriques). Serveur arrêté.",
    )
    parser.add_argument("--fichier", type=Path, default=DEFAULT_HISTORY, help="historique JSON (défaut : backend/config/historique-simule.json)")
    parser.add_argument("--aujourdhui", help="date de référence AAAA-MM-JJ (défaut : aujourd'hui à Paris)")
    args = parser.parse_args(argv)

    from fastapi.testclient import TestClient

    from hal.main import build_services, create_app

    settings: Settings = get_settings()
    zone = ZoneInfo(settings.timezone)
    today = date.fromisoformat(args.aujourdhui) if args.aujourdhui else datetime.now(zone).date()
    try:
        entries = load_history(args.fichier, today, settings.timezone)
    except HistoryError as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 1

    print(f"Base : {settings.data_dir} · {len(entries)} fiches simulées, avant {DAY_START:%Hh%M} le {today:%d/%m}")
    services = build_services(settings)
    with TestClient(create_app(services)) as client:
        proposals_before = len(client.get("/formation/propositions").json()["propositions"])
        try:
            fill(client, services, entries)
        except HistoryError as exc:
            print(f"Erreur : {exc}", file=sys.stderr)
            return 1
        for sector in sorted({entry.card["secteur"] for entry in entries}):
            line = services.metrics.brief_line(sector)
            print(f"{sector} : {line.texte}" + (f" {line.alerte}" if line.alerte else ""))
        # The loop sees these cards like any other: say if it grouped some.
        created = len(client.get("/formation/propositions").json()["propositions"]) - proposals_before
        if created:
            print(
                f"Attention : la boucle a créé {created} proposition(s) avec l'historique. "
                "Rends ces pannes plus différentes, puis refais la base.",
                file=sys.stderr,
            )
            return 2
        print("Boucle : aucune proposition créée par l'historique.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
