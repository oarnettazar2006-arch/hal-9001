"""Recording requests (O25): HAL asks the expert for what it does not know.

The metrics (O23) count the questions left without an answer, by theme
(« pantographe : 3 questions, 3 sans réponse »). A referent turns a theme into
a request « à enregistrer » with the expert: one request per theme, kept in
the same SQLite as the reports and the questions. No language model.

- the theme must be a key of the question log (`questions_posees.theme_cle`),
  as given by `metriques.questions.par_theme[].cle`;
- `exemple` is the latest question of the theme left without an answer,
  else the latest question of the theme;
- asking again for the same theme gives back the existing request.
"""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4
from zoneinfo import ZoneInfo

from pydantic import BaseModel

from hal.errors import ApiError
from hal.metriques.keys import organe_key
from hal.metriques.questions import theme_label

STATUS = "a_enregistrer"

_CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS demandes_enregistrement (
    id TEXT PRIMARY KEY,
    theme_cle TEXT NOT NULL UNIQUE,
    libelle TEXT NOT NULL,
    exemple TEXT NOT NULL,
    statut TEXT NOT NULL,
    creee TEXT NOT NULL
)
"""
# Unanswered first (sait = 0), then the latest.
_SELECT_EXAMPLE = """
SELECT texte FROM questions_posees
WHERE theme_cle = ?
ORDER BY sait ASC, julianday(heure_utc) DESC, id DESC
LIMIT 1
"""
_INSERT = """
INSERT OR IGNORE INTO demandes_enregistrement (id, theme_cle, libelle, exemple, statut, creee)
VALUES (:id, :theme, :libelle, :exemple, :statut, :creee)
"""
_SELECT_ONE = "SELECT * FROM demandes_enregistrement WHERE theme_cle = ?"
_SELECT_ALL = "SELECT * FROM demandes_enregistrement ORDER BY creee DESC, rowid DESC"


class Demande(BaseModel):
    """A theme to record with the expert."""

    id: str  # dem_3f9a1c2b7d4e
    theme: str  # key of metriques.questions.par_theme, e.g. « pantographe »
    libelle: str  # « Pantographe »
    exemple: str  # latest question of the theme left without an answer
    statut: Literal["a_enregistrer"]
    creee: str  # server time, ISO 8601 Europe/Paris


class DemandeIn(BaseModel):
    theme: str | None = None


class DemandesResponse(BaseModel):
    demandes: list[Demande]


class RecordingRequests:
    """SQLite access to the recording requests. One short connection per call."""

    def __init__(self, path: Path, *, timezone: str, clock: Callable[[], datetime] | None = None) -> None:
        self._path = path
        self._zone = ZoneInfo(timezone)
        self._clock = clock or (lambda: datetime.now(UTC))
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute(_CREATE_TABLE)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    @staticmethod
    def _demande(row: sqlite3.Row) -> Demande:
        return Demande(
            id=row["id"], theme=row["theme_cle"], libelle=row["libelle"], exemple=row["exemple"], statut=row["statut"], creee=row["creee"]
        )

    def create(self, theme: str | None) -> tuple[Demande, bool]:
        """The request of this theme, and True if it was created now (False: it existed)."""

        raw = (theme or "").strip()
        if not raw:
            raise ApiError(400, "CHAMP_MANQUANT", "Champ à remplir : theme.")
        key = organe_key(raw)  # « Pantographes » -> « pantographe », as the question log stores it
        with closing(self._connect()) as connection, connection:
            try:
                example = connection.execute(_SELECT_EXAMPLE, (key,)).fetchone()
            except sqlite3.OperationalError:  # no question log yet
                example = None
            if example is None:
                raise ApiError(
                    400, "THEME_INCONNU", f"Thème inconnu : {raw}. Prends une clé de metriques.questions.par_theme."
                )
            existing = connection.execute(_SELECT_ONE, (key,)).fetchone()
            if existing is not None:
                return self._demande(existing), False
            moment = self._clock().astimezone(self._zone).replace(second=0, microsecond=0)
            cursor = connection.execute(
                _INSERT,
                {
                    "id": f"dem_{uuid4().hex[:12]}",
                    "theme": key,
                    "libelle": theme_label(key),
                    "exemple": example["texte"],
                    "statut": STATUS,
                    "creee": moment.isoformat(),
                },
            )
            created = cursor.rowcount == 1  # 0: another request for this theme won the race
            row = connection.execute(_SELECT_ONE, (key,)).fetchone()
        return self._demande(row), created

    def list(self) -> list[Demande]:
        """Every request, the latest first."""

        with closing(self._connect()) as connection:
            return [self._demande(row) for row in connection.execute(_SELECT_ALL)]
