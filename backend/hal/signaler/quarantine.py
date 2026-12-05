"""Offline maintenance for report photos. Stop all writers, including older servers, first."""

import argparse
import sqlite3
from contextlib import closing
from pathlib import Path

from hal.signaler.photo import PhotoStore


def quarantine_unlinked_photos(database: Path, folder: Path) -> None:
    # A missing or uninitialized database cannot establish which files are unlinked.
    with closing(sqlite3.connect(f"{database.resolve().as_uri()}?mode=ro", uri=True)) as connection:
        rows = connection.execute("SELECT photo FROM signalements WHERE photo IS NOT NULL")
        linked = {row[0] for row in rows}
    PhotoStore(folder).quarantine_orphans(linked)


def main() -> None:
    from hal.config import get_settings

    parser = argparse.ArgumentParser(description="Met en quarantaine les photos sans fiche associée.")
    parser.add_argument(
        "--serveurs-arretes",
        action="store_true",
        required=True,
        help="confirme que tous les serveurs utilisant ce stockage sont arrêtés",
    )
    parser.parse_args()
    settings = get_settings()
    try:
        quarantine_unlinked_photos(settings.sqlite_path, settings.photos_dir)
    except (OSError, sqlite3.Error) as exc:
        parser.exit(1, f"Quarantaine interrompue : {exc}\n")


if __name__ == "__main__":
    main()
