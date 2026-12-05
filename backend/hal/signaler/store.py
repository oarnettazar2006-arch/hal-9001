"""Where validated reports live.

- SQLite (`backend/data/hal.sqlite3`): the report itself, the source of truth.
  Every query is a constant string with `?` placeholders: values never touch
  the SQL text, so an apostrophe (« porte de l'UM ») or an injection attempt
  is stored as plain data.
- ChromaDB, collection « terrain »: the description as a bge-m3 vector, for
  the brief bridge (O04). Separate from « formation » (the experts' videos).
"""

from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from hal.signaler.models import Fiche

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
    cree_le TEXT NOT NULL
)
"""
_CREATE_INDEX = "CREATE INDEX IF NOT EXISTS signalements_secteur_heure ON signalements (secteur, heure_utc)"
_INSERT = """
INSERT INTO signalements (
    id, materiel, organe, heure, heure_utc, lieu, secteur, gravite,
    description, statut, auteur, transcription, cree_le
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
"""
_SELECT_ONE = "SELECT * FROM signalements WHERE id = ?"
_SELECT_SECTOR = "SELECT * FROM signalements WHERE secteur = ? AND heure_utc >= ? ORDER BY heure_utc"
_DELETE_ONE = "DELETE FROM signalements WHERE id = ?"
_COUNT = "SELECT COUNT(*) FROM signalements"


def _to_fiche(row: sqlite3.Row) -> Fiche:
    return Fiche.model_validate({key: row[key] for key in row.keys() if key not in ("heure_utc", "cree_le")})


class ReportRepository:
    """SQLite access. One short connection per call: safe from FastAPI's threads."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute(_CREATE_TABLE)
            connection.execute(_CREATE_INDEX)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    def insert(self, fiche: Fiche, *, heure_utc: str, created_at: str) -> None:
        values = {**fiche.model_dump(), "heure_utc": heure_utc, "cree_le": created_at}
        with closing(self._connect()) as connection, connection:
            connection.execute(_INSERT, tuple(values[column] for column in _COLUMNS))

    def get(self, report_id: str) -> Fiche | None:
        with closing(self._connect()) as connection:
            row = connection.execute(_SELECT_ONE, (report_id,)).fetchone()
        return _to_fiche(row) if row else None

    def list_sector(self, sector: str, since_utc: str) -> list[Fiche]:
        """Reports of a sector from `since_utc` (ISO 8601, UTC), oldest first. For O04."""

        with closing(self._connect()) as connection:
            rows = connection.execute(_SELECT_SECTOR, (sector, since_utc)).fetchall()
        return [_to_fiche(row) for row in rows]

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

    def get_metadata(self, report_id: str) -> dict[str, Any] | None:
        result = self._collection.get(ids=[report_id], include=["metadatas"])
        metadatas = result.get("metadatas") or []
        return dict(metadatas[0]) if metadatas else None

    def search(self, vector: list[float], top_k: int, *, sector: str | None = None) -> list[TerrainHit]:
        """Nearest reports first (cosine distance), optionally in one sector. For O04."""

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
