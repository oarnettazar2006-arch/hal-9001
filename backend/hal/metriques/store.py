"""SQL of the metrics (O14). Read-only, on the `signalements` table.

Every figure comes from one of the constant statements below: values
(sector, bounds, marker) always travel as named parameters, never in the
SQL text. Times are compared with julianday(), so any ISO 8601 form of a
UTC time compares right.

A query covers two periods in one pass: the previous one, [avant, debut),
and the asked one, [debut, fin). CASE sums split the two.
"""

from __future__ import annotations

import sqlite3
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from hal.metriques.keys import SIMULATED_MARKER

_TOTALS = """
SELECT
  COALESCE(SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) THEN 1 ELSE 0 END), 0) AS total,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'ouvert' THEN 1 ELSE 0 END), 0) AS ouverts,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'resolu' THEN 1 ELSE 0 END), 0) AS regles,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND transcription LIKE :marque THEN 1 ELSE 0 END), 0) AS simulees,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) THEN 1 ELSE 0 END), 0) AS precedent_total,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) AND statut = 'ouvert' THEN 1 ELSE 0 END), 0) AS precedent_ouverts,
  COALESCE(SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) AND statut = 'resolu' THEN 1 ELSE 0 END), 0) AS precedent_regles
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:avant) AND julianday(heure_utc) < julianday(:fin)
"""

# One constant statement per grouping column (a column name cannot be a parameter).
_BY_ORGANE = """
SELECT organe_cle AS cle,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) THEN 1 ELSE 0 END) AS nombre,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'ouvert' THEN 1 ELSE 0 END) AS ouverts,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'resolu' THEN 1 ELSE 0 END) AS regles,
  SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) THEN 1 ELSE 0 END) AS precedent
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:avant) AND julianday(heure_utc) < julianday(:fin)
GROUP BY organe_cle
ORDER BY nombre DESC, precedent DESC, cle
"""

_BY_MATERIEL = """
SELECT materiel_cle AS cle,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) THEN 1 ELSE 0 END) AS nombre,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'ouvert' THEN 1 ELSE 0 END) AS ouverts,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'resolu' THEN 1 ELSE 0 END) AS regles,
  SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) THEN 1 ELSE 0 END) AS precedent
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:avant) AND julianday(heure_utc) < julianday(:fin)
GROUP BY materiel_cle
ORDER BY nombre DESC, precedent DESC, cle
"""

_BY_LIEU = """
SELECT lieu_cle AS cle,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) THEN 1 ELSE 0 END) AS nombre,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'ouvert' THEN 1 ELSE 0 END) AS ouverts,
  SUM(CASE WHEN julianday(heure_utc) >= julianday(:debut) AND statut = 'resolu' THEN 1 ELSE 0 END) AS regles,
  SUM(CASE WHEN julianday(heure_utc) < julianday(:debut) THEN 1 ELSE 0 END) AS precedent
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:avant) AND julianday(heure_utc) < julianday(:fin)
GROUP BY lieu_cle
ORDER BY nombre DESC, precedent DESC, cle
"""

_GROUPS = {"organe": _BY_ORGANE, "materiel": _BY_MATERIEL, "lieu": _BY_LIEU}

# The problems that come back: the same part at the same place, at least :minimum times.
_RECURRING = """
SELECT organe_cle, lieu_cle,
  COUNT(*) AS nombre,
  SUM(CASE WHEN statut = 'ouvert' THEN 1 ELSE 0 END) AS ouverts,
  COUNT(DISTINCT materiel_cle) AS materiels,
  MAX(heure_utc) AS dernier_utc
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:debut) AND julianday(heure_utc) < julianday(:fin)
GROUP BY organe_cle, lieu_cle
HAVING COUNT(*) >= :minimum
ORDER BY nombre DESC, julianday(MAX(heure_utc)) DESC, organe_cle, lieu_cle
LIMIT :limite
"""

# Time to resolve, in minutes, for the reports of a period that are resolved.
_RESOLUTION = """
SELECT COUNT(*) AS nombre,
  AVG((julianday(resolu_le_utc) - julianday(heure_utc)) * 1440.0) AS minutes
FROM signalements
WHERE secteur = :secteur AND julianday(heure_utc) >= julianday(:debut) AND julianday(heure_utc) < julianday(:fin)
  AND statut = 'resolu' AND resolu_le_utc IS NOT NULL
"""

# Simulated history already in the base, all sectors (hal-historique refuses to run twice).
_SIMULATED = "SELECT COUNT(*) AS nombre FROM signalements WHERE transcription LIKE :marque"

Grouping = Literal["organe", "materiel", "lieu"]


@dataclass(frozen=True)
class Bounds:
    """Three UTC instants (ISO 8601): previous period [avant, debut), asked one [debut, fin)."""

    secteur: str
    avant: str
    debut: str
    fin: str

    def params(self) -> dict[str, str]:
        return {"secteur": self.secteur, "avant": self.avant, "debut": self.debut, "fin": self.fin}


class MetricsRepository:
    """Read-only access to the reports table. One short connection per call."""

    def __init__(self, path: Path) -> None:
        self._path = path

    def _rows(self, sql: str, params: dict[str, Any]) -> list[sqlite3.Row]:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        with closing(connection):
            return connection.execute(sql, params).fetchall()

    def totals(self, bounds: Bounds) -> sqlite3.Row:
        return self._rows(_TOTALS, {**bounds.params(), "marque": f"{SIMULATED_MARKER}%"})[0]

    def grouped(self, bounds: Bounds, by: Grouping) -> list[sqlite3.Row]:
        return self._rows(_GROUPS[by], bounds.params())

    def recurring(self, secteur: str, debut: str, fin: str, *, minimum: int, limite: int) -> list[sqlite3.Row]:
        return self._rows(
            _RECURRING, {"secteur": secteur, "debut": debut, "fin": fin, "minimum": minimum, "limite": limite}
        )

    def simulated(self) -> int:
        return int(self._rows(_SIMULATED, {"marque": f"{SIMULATED_MARKER}%"})[0]["nombre"])

    def resolution(self, secteur: str, debut: str, fin: str) -> sqlite3.Row:
        return self._rows(_RESOLUTION, {"secteur": secteur, "debut": debut, "fin": fin})[0]
