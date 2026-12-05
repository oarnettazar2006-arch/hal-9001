"""Where validated reports live.

- SQLite (`backend/data/hal.sqlite3`): the report itself, the source of truth.
  Every query is a constant string with `?` placeholders: values never touch
  the SQL text, so an apostrophe (« porte de l'UM ») or an injection attempt
  is stored as plain data.
- ChromaDB, collection « terrain »: the description as a bge-m3 vector, for
  the brief (O04). Separate from « formation » (the experts' videos). Its
  metadata follows the status: a resolved report says so there too.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from hal.errors import ApiError
from hal.metriques.keys import lieu_key, materiel_key, organe_key
from hal.signaler.models import PHOTO_URL, Fiche, Resolution

TERRAIN_COLLECTION = "terrain"

_COLUMNS = (
    "id",
    "materiel",
    "organe",
    "heure",
    "heure_utc",
    "lieu",
    "secteur",
    "gravite",
    "description",
    "statut",
    "auteur",
    "transcription",
    "cree_le",
)

# Added by O04. NULL while the report is open. A database created by O03
# gets them at startup (ALTER TABLE ADD COLUMN), with its rows kept.
_RESOLUTION_COLUMNS = ("resolu_par", "resolu_le", "resolu_le_utc", "resolution_note")
# Added by O11: file name of the photo in backend/data/photos/, NULL without photo.
_PHOTO_COLUMN = "photo"
# Added by O14: counting keys (hal/metriques/keys.py), recomputed at startup.
_KEY_COLUMNS = ("organe_cle", "materiel_cle", "lieu_cle")
_HIDDEN_COLUMNS = {"heure_utc", "cree_le", _PHOTO_COLUMN, *_RESOLUTION_COLUMNS, *_KEY_COLUMNS}

_CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS signalements (
    id TEXT PRIMARY KEY,
    materiel TEXT NOT NULL,
    organe TEXT NOT NULL,
    heure TEXT NOT NULL,
    heure_utc TEXT NOT NULL,
    lieu TEXT NOT NULL,
    secteur TEXT NOT NULL,
    gravite TEXT NOT NULL,
    description TEXT NOT NULL,
    statut TEXT NOT NULL,
    auteur TEXT NOT NULL,
    transcription TEXT NOT NULL,
    cree_le TEXT NOT NULL,
    resolu_par TEXT,
    resolu_le TEXT,
    resolu_le_utc TEXT,
    resolution_note TEXT,
    photo TEXT,
    organe_cle TEXT,
    materiel_cle TEXT,
    lieu_cle TEXT
)
"""
_CREATE_INDEX = "CREATE INDEX IF NOT EXISTS signalements_secteur_heure ON signalements (secteur, heure_utc)"
_INSERT = """
INSERT INTO signalements (
    id, materiel, organe, heure, heure_utc, lieu, secteur, gravite,
    description, statut, auteur, transcription, cree_le, photo,
    organe_cle, materiel_cle, lieu_cle
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
"""
_SELECT_ONE = "SELECT * FROM signalements WHERE id = ?"
_SELECT_SECTOR = "SELECT * FROM signalements WHERE secteur = ? AND heure_utc >= ? ORDER BY heure_utc"
_SELECT_RESOLVED = (
    "SELECT * FROM signalements WHERE secteur = ? AND statut = 'resolu' AND resolu_le_utc >= ? ORDER BY resolu_le_utc"
)
# Live feed (O10): newest first, all sectors, with or without a start.
_SELECT_RECENT = "SELECT * FROM signalements ORDER BY heure_utc DESC, cree_le DESC, id LIMIT ?"
_SELECT_RECENT_SINCE = (
    "SELECT * FROM signalements WHERE heure_utc >= ? ORDER BY heure_utc DESC, cree_le DESC, id LIMIT ?"
)
_UPDATE_STATUS = (
    "UPDATE signalements SET statut = ?, resolu_par = ?, resolu_le = ?, resolu_le_utc = ?, resolution_note = ? "
    "WHERE id = ?"
)
_TABLE_INFO = "PRAGMA table_info(signalements)"
# One constant statement per column: no SQL text is ever built by formatting
# (CybeDefend opengrep rule python-sql-string-format, CWE-89).
_ADD_COLUMN = {
    "resolu_par": "ALTER TABLE signalements ADD COLUMN resolu_par TEXT",
    "resolu_le": "ALTER TABLE signalements ADD COLUMN resolu_le TEXT",
    "resolu_le_utc": "ALTER TABLE signalements ADD COLUMN resolu_le_utc TEXT",
    "resolution_note": "ALTER TABLE signalements ADD COLUMN resolution_note TEXT",
    "photo": "ALTER TABLE signalements ADD COLUMN photo TEXT",
    "organe_cle": "ALTER TABLE signalements ADD COLUMN organe_cle TEXT",
    "materiel_cle": "ALTER TABLE signalements ADD COLUMN materiel_cle TEXT",
    "lieu_cle": "ALTER TABLE signalements ADD COLUMN lieu_cle TEXT",
}
_SELECT_KEY_SOURCES = "SELECT id, organe, materiel, lieu FROM signalements"
_UPDATE_KEYS = "UPDATE signalements SET organe_cle = ?, materiel_cle = ?, lieu_cle = ? WHERE id = ?"
_SELECT_PHOTO = "SELECT photo FROM signalements WHERE id = ?"
_DELETE_ONE = "DELETE FROM signalements WHERE id = ?"
_COUNT = "SELECT COUNT(*) FROM signalements"

_CREATE_OPERATIONS = """
CREATE TABLE IF NOT EXISTS signalement_operations (
    owner TEXT NOT NULL, operation_id TEXT NOT NULL, fingerprint TEXT NOT NULL, receipt TEXT NOT NULL,
    report_id TEXT NOT NULL REFERENCES signalements(id) ON DELETE CASCADE,
    PRIMARY KEY (owner, operation_id)
)
"""
_SELECT_OPERATION = """
SELECT fingerprint, receipt FROM signalement_operations WHERE owner = ? AND operation_id = ?
"""
_INSERT_OPERATION = """
INSERT INTO signalement_operations (owner, operation_id, fingerprint, report_id, receipt) VALUES (?, ?, ?, ?, ?)
"""


@dataclass(frozen=True)
class CreateOperation:
    owner: str
    key: str
    fingerprint: str

    def previous(self, connection: sqlite3.Connection) -> Fiche | None:
        row = connection.execute(_SELECT_OPERATION, (self.owner, self.key)).fetchone()
        if row is None:
            return None
        if row["fingerprint"] != self.fingerprint:
            raise ApiError(409, "OPERATION_EN_CONFLIT", "Ce brouillon a déjà servi à enregistrer une autre version de la fiche.")
        return Fiche.model_validate_json(row["receipt"])


def _to_fiche(row: sqlite3.Row) -> Fiche:
    data: dict[str, Any] = {key: row[key] for key in row.keys() if key not in _HIDDEN_COLUMNS}
    if row["statut"] == "resolu" and row["resolu_le"]:
        data["resolution"] = Resolution(
            par=row["resolu_par"] or "", le=row["resolu_le"], note=row["resolution_note"] or ""
        )
    if row["photo"]:
        data["photo_url"] = PHOTO_URL.format(id=row["id"])
    return Fiche.model_validate(data)


class ReportRepository:
    """SQLite access. One short connection per call: safe from FastAPI's threads."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute(_CREATE_TABLE)
            connection.execute(_CREATE_OPERATIONS)
            present = {row["name"] for row in connection.execute(_TABLE_INFO)}
            for name in (*_RESOLUTION_COLUMNS, _PHOTO_COLUMN, *_KEY_COLUMNS):
                if name not in present:
                    connection.execute(_ADD_COLUMN[name])
            connection.execute(_CREATE_INDEX)
            # Counting keys follow the current rules, also for older rows.
            rows = connection.execute(_SELECT_KEY_SOURCES).fetchall()
            connection.executemany(
                _UPDATE_KEYS,
                [(organe_key(r["organe"]), materiel_key(r["materiel"]), lieu_key(r["lieu"]), r["id"]) for r in rows],
            )

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def previous_creation(self, operation: CreateOperation) -> Fiche | None:
        with closing(self._connect()) as connection:
            return operation.previous(connection)

    def insert(
        self, fiche: Fiche, *, heure_utc: str, created_at: str, photo: str | None = None,
        operation: CreateOperation | None = None, before_commit: Callable[[], None] | None = None,
        undo_storage: Callable[[], None] | None = None,
    ) -> Fiche | None:
        """Return the original receipt on a retry. Only the creator writes the file and vector."""
        values = {
            **fiche.model_dump(exclude={"resolution", "photo_url"}),
            "heure_utc": heure_utc,
            "cree_le": created_at,
        }
        with closing(self._connect()) as connection, connection:
            if operation is not None:
                connection.execute("BEGIN IMMEDIATE")
                previous = operation.previous(connection)
                if previous is not None:
                    return previous
            keys = (organe_key(fiche.organe), materiel_key(fiche.materiel), lieu_key(fiche.lieu))
            connection.execute(_INSERT, (*(values[column] for column in _COLUMNS), photo, *keys))
            if operation is not None:
                connection.execute(_INSERT_OPERATION, (operation.owner, operation.key, operation.fingerprint, fiche.id, fiche.model_dump_json()))
            try:
                if before_commit is not None:
                    before_commit()
                connection.commit()
            except Exception:
                # Undo external writes before a waiting creator can retry the same ID.
                if undo_storage is not None:
                    undo_storage()
                raise
        return None

    def photo(self, report_id: str) -> str | None:
        """File name of the report's photo in backend/data/photos/, or None."""

        with closing(self._connect()) as connection:
            row = connection.execute(_SELECT_PHOTO, (report_id,)).fetchone()
        return row["photo"] if row else None

    def get(self, report_id: str) -> Fiche | None:
        with closing(self._connect()) as connection:
            row = connection.execute(_SELECT_ONE, (report_id,)).fetchone()
        return _to_fiche(row) if row else None

    def list_sector(self, sector: str, since_utc: str) -> list[Fiche]:
        """Reports of a sector from `since_utc` (ISO 8601, UTC), oldest first."""

        with closing(self._connect()) as connection:
            rows = connection.execute(_SELECT_SECTOR, (sector, since_utc)).fetchall()
        return [_to_fiche(row) for row in rows]

    def list_resolved(self, sector: str, since_utc: str) -> list[Fiche]:
        """Reports of a sector resolved from `since_utc`, whenever they were reported."""

        with closing(self._connect()) as connection:
            rows = connection.execute(_SELECT_RESOLVED, (sector, since_utc)).fetchall()
        return [_to_fiche(row) for row in rows]

    def list_recent(self, since_utc: str | None, limit: int) -> list[Fiche]:
        """The `limit` latest reports of every sector, newest first (O10, live feed)."""

        with closing(self._connect()) as connection:
            if since_utc is None:
                rows = connection.execute(_SELECT_RECENT, (limit,)).fetchall()
            else:
                rows = connection.execute(_SELECT_RECENT_SINCE, (since_utc, limit)).fetchall()
        return [_to_fiche(row) for row in rows]

    def set_status(self, report_id: str, resolution: Resolution | None, *, resolved_utc: str | None = None) -> None:
        """Mark resolved (who, when, how), or open again with the resolution cleared."""

        if resolution is None:
            values = ("ouvert", None, None, None, None, report_id)
        else:
            values = ("resolu", resolution.par, resolution.le, resolved_utc, resolution.note, report_id)
        with closing(self._connect()) as connection, connection:
            connection.execute(_UPDATE_STATUS, values)

    def delete(self, report_id: str) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute(_DELETE_ONE, (report_id,))

    def count(self) -> int:
        with closing(self._connect()) as connection:
            return int(connection.execute(_COUNT).fetchone()[0])


@dataclass(frozen=True)
class TerrainHit:
    report_id: str
    description: str
    distance: float
    metadata: dict[str, Any]


class TerrainIndex:
    """ChromaDB collection « terrain »: one vector per report description."""

    def __init__(self, client: Any, collection: str = TERRAIN_COLLECTION) -> None:
        self._collection = client.get_or_create_collection(
            collection,
            metadata={"hnsw:space": "cosine"},
            embedding_function=None,
        )

    def add(self, fiche: Fiche, vector: list[float]) -> None:
        self._collection.upsert(
            ids=[fiche.id],
            embeddings=[vector],
            documents=[fiche.description],
            metadatas=[
                {
                    "id": fiche.id,
                    "secteur": fiche.secteur,
                    "heure": fiche.heure,
                    "auteur": fiche.auteur,
                    "gravite": fiche.gravite,
                    "statut": fiche.statut,
                    "materiel": fiche.materiel,
                    "organe": fiche.organe,
                }
            ],
        )

    def set_status(self, fiche: Fiche) -> None:
        """Copy the report's status and resolution into its vector's metadata."""

        metadata = self.get_metadata(fiche.id)
        if metadata is None:
            return
        resolution = fiche.resolution
        metadata.update(
            statut=fiche.statut,
            resolu_par=resolution.par if resolution else "",
            resolu_le=resolution.le if resolution else "",
        )
        self._collection.update(ids=[fiche.id], metadatas=[metadata])

    def remove(self, report_id: str) -> None:
        self._collection.delete(ids=[report_id])

    def get_metadata(self, report_id: str) -> dict[str, Any] | None:
        result = self._collection.get(ids=[report_id], include=["metadatas"])
        metadatas = result.get("metadatas") or []
        return dict(metadatas[0]) if metadatas else None

    def search(self, vector: list[float], top_k: int, *, sector: str | None = None) -> list[TerrainHit]:
        """Nearest reports first (cosine distance), optionally in one sector."""

        total = self.count()
        if total == 0:
            return []
        result = self._collection.query(
            query_embeddings=[vector],
            n_results=min(top_k, total),
            where={"secteur": sector} if sector else None,
            include=["documents", "metadatas", "distances"],
        )
        return [
            TerrainHit(report_id=report_id, description=text or "", distance=float(distance), metadata=dict(meta))
            for report_id, text, meta, distance in zip(
                result["ids"][0], result["documents"][0], result["metadatas"][0], result["distances"][0], strict=True
            )
        ]

    def count(self) -> int:
        return self._collection.count()
