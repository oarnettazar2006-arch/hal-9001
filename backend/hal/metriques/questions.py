"""Questions asked to HAL, counted for the metrics (O23). No language model.

Every question sent to POST /formation/question or POST /brief/question is
kept in SQLite (`questions_posees`): its text, its theme, its time, the route,
the sector when the route has one, the reader's level and `sait`. No name and
no account id: the text and the level only.

The theme is found with fixed rules, the same normalization as the report
keys (hal/metriques/keys.py):

1. The parts already named in reports (`organe_cle` of `signalements`) win:
   « Comment débloquer une porte ? » -> « porte ».
2. Then the glossary terms (config/glossaire.txt), except the place and the
   train itself (« rame », « voie », « gare de Lyon »), which say where, not
   what: « Que faire avec le pantographe ? » -> « pantographe ».
3. Nothing found: « autre ». Never guessed.

Words compare without accents, case or plural (« Portes » = « porte »). A
short word of 4 letters or more also names a long term it starts
(« clim » -> « climatisation »). Among several matches of the same rank, the
first one in the question wins.

Themes are recomputed at every startup, like the report keys: a question
asked before its part was first reported gets its theme back.
"""

from __future__ import annotations

import logging
import sqlite3
from collections.abc import Iterable, Sequence
from contextlib import closing
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from hal.metriques.keys import _NOT_PLURAL, fold, label, organe_key

logger = logging.getLogger(__name__)

OTHER = "autre"
# Glossary terms that name a place or the train itself: never a theme.
NOT_THEMES = frozenset({"rame", "voie", "quai", "gare de lyon"})
# « clim » names « climatisation »: a prefix of this length or more, of a term this long or more.
PREFIX_MIN = 4
PREFIX_TERM_MIN = 8
# Themes in the metrics, most asked first.
THEME_LIMIT = 5


def _singular(word: str) -> str:
    if len(word) > 3 and word.endswith("s") and not word.endswith(_NOT_PLURAL):
        return word[:-1]
    return word


def _tokens(text: str) -> list[str]:
    return [_singular(word) for word in fold(text).split()]


@dataclass(frozen=True)
class Term:
    key: str  # theme key, as stored: « porte », « climatisation », « pantographe »
    tokens: tuple[str, ...]
    rank: int  # 0: a reported part, 1: a glossary term

    def position(self, words: Sequence[str]) -> int | None:
        """Index of the first word of this term in the question, or None."""

        size = len(self.tokens)
        for start in range(len(words) - size + 1):
            if tuple(words[start : start + size]) == self.tokens:
                return start
        if size == 1 and len(self.tokens[0]) >= PREFIX_TERM_MIN:
            for start, word in enumerate(words):
                if len(word) >= PREFIX_MIN and self.tokens[0].startswith(word):
                    return start
        return None


def glossary_words(glossary: Iterable[str]) -> list[str]:
    """« UM : unité multiple, ... » -> « UM ». Place and train words left out."""

    words = []
    for line in glossary:
        term = line.split(":", 1)[0].strip()
        if term and fold(term) not in NOT_THEMES:
            words.append(term)
    return words


def vocabulary(organes: Iterable[str], glossary: Iterable[str]) -> list[Term]:
    """The theme terms: reported parts first, then the glossary, without duplicates."""

    terms: list[Term] = []
    seen: set[str] = set()
    for rank, values in ((0, organes), (1, glossary_words(glossary))):
        for value in values:
            key = organe_key(value or "")
            tokens = tuple(_tokens(key))
            if not tokens or key in seen or fold(key) in NOT_THEMES:
                continue
            seen.add(key)
            terms.append(Term(key=key, tokens=tokens, rank=rank))
    return terms


def theme_of(question: str, terms: Sequence[Term]) -> str:
    """The theme key of a question, or « autre »."""

    words = _tokens(question)
    best: tuple[int, int, int, str] | None = None
    for term in terms:
        start = term.position(words)
        if start is None:
            continue
        candidate = (term.rank, start, -len(term.tokens), term.key)
        if best is None or candidate < best:
            best = candidate
    return best[3] if best else OTHER


def theme_label(key: str) -> str:
    return label(key) if key else label(OTHER)


_CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS questions_posees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    texte TEXT NOT NULL,
    theme_cle TEXT NOT NULL,
    heure_utc TEXT NOT NULL,
    route TEXT NOT NULL,
    secteur TEXT,
    niveau INTEGER,
    sait INTEGER NOT NULL,
    simulee INTEGER NOT NULL DEFAULT 0
)
"""
_CREATE_INDEX = "CREATE INDEX IF NOT EXISTS questions_posees_heure ON questions_posees (heure_utc)"
_INSERT = """
INSERT INTO questions_posees (texte, theme_cle, heure_utc, route, secteur, niveau, sait, simulee)
VALUES (:texte, :theme, :heure_utc, :route, :secteur, :niveau, :sait, :simulee)
"""
_SELECT_TEXTS = "SELECT id, texte FROM questions_posees"
_UPDATE_THEME = "UPDATE questions_posees SET theme_cle = ? WHERE id = ?"
_SELECT_ORGANES = "SELECT DISTINCT organe_cle FROM signalements WHERE organe_cle IS NOT NULL AND organe_cle <> ''"
# A sector's questions, plus the Formation ones (no sector: they serve every sector).
_SELECT_PERIOD = """
SELECT texte, theme_cle, sait, simulee
FROM questions_posees
WHERE (secteur = :secteur OR secteur IS NULL)
  AND julianday(heure_utc) >= julianday(:debut) AND julianday(heure_utc) < julianday(:fin)
ORDER BY julianday(heure_utc) DESC, id DESC
"""
_COUNT_SIMULATED = "SELECT COUNT(*) AS nombre FROM questions_posees WHERE simulee = 1"


class QuestionLog:
    """SQLite access to the asked questions. One short connection per call."""

    def __init__(self, path: Path, glossary: Sequence[str] = ()) -> None:
        self._path = path
        self._glossary = list(glossary)
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute(_CREATE_TABLE)
            connection.execute(_CREATE_INDEX)
            terms = self._terms(connection)
            rows = connection.execute(_SELECT_TEXTS).fetchall()
            connection.executemany(_UPDATE_THEME, [(theme_of(row["texte"], terms), row["id"]) for row in rows])

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    def _terms(self, connection: sqlite3.Connection) -> list[Term]:
        try:
            organes = [row["organe_cle"] for row in connection.execute(_SELECT_ORGANES)]
        except sqlite3.OperationalError:  # no report table yet
            organes = []
        return vocabulary(sorted(organes), self._glossary)

    def theme(self, question: str) -> str:
        with closing(self._connect()) as connection:
            return theme_of(question, self._terms(connection))

    def record(
        self,
        *,
        texte: str,
        heure_utc: str,
        route: str,
        secteur: str | None,
        niveau: int | None,
        sait: bool,
        simulee: bool = False,
    ) -> str:
        """Store one question; returns its theme key."""

        with closing(self._connect()) as connection, connection:
            theme = theme_of(texte, self._terms(connection))
            connection.execute(
                _INSERT,
                {
                    "texte": texte,
                    "theme": theme,
                    "heure_utc": heure_utc,
                    "route": route,
                    "secteur": secteur or None,
                    "niveau": niveau,
                    "sait": 1 if sait else 0,
                    "simulee": 1 if simulee else 0,
                },
            )
        return theme

    def period(self, secteur: str, debut: str, fin: str) -> list[sqlite3.Row]:
        """Questions of [debut, fin) (UTC, ISO 8601) for this sector and Formation, newest first."""

        with closing(self._connect()) as connection:
            return connection.execute(_SELECT_PERIOD, {"secteur": secteur, "debut": debut, "fin": fin}).fetchall()

    def simulated(self) -> int:
        with closing(self._connect()) as connection:
            return int(connection.execute(_COUNT_SIMULATED).fetchone()["nombre"])


def summarize(rows: Sequence[Any], limit: int = THEME_LIMIT) -> dict[str, Any]:
    """Counts of the period: total, without answer, simulated, and the most asked themes.

    `exemple` is the latest question of the theme left without answer, else
    the latest question of the theme (rows come newest first).
    """

    themes: dict[str, dict[str, Any]] = {}
    for row in rows:
        key = row["theme_cle"] or OTHER
        item = themes.setdefault(key, {"nombre": 0, "sans_reponse": 0, "exemple": row["texte"], "sans": None})
        item["nombre"] += 1
        if not row["sait"]:
            item["sans_reponse"] += 1
            if item["sans"] is None:
                item["sans"] = row["texte"]
    ordered = sorted(themes.items(), key=lambda pair: (-pair[1]["nombre"], -pair[1]["sans_reponse"], pair[0]))
    return {
        "total": len(rows),
        "sans_reponse": sum(1 for row in rows if not row["sait"]),
        "simulees": sum(1 for row in rows if row["simulee"]),
        "par_theme": [
            {
                "cle": key,
                "libelle": theme_label(key),
                "nombre": item["nombre"],
                "sans_reponse": item["sans_reponse"],
                "exemple": item["sans"] or item["exemple"],
            }
            for key, item in ordered[:limit]
        ],
    }


def keep_question(
    metrics: Any, question: str, route: str, secteur: str | None, niveau: int | None, sait: bool
) -> str | None:
    """Record a question for the metrics. A storage failure never costs the reader the answer."""

    try:
        return metrics.record_question(texte=question, route=route, secteur=secteur, niveau=niveau, sait=sait)
    except sqlite3.Error:
        logger.warning("Question non enregistrée pour les métriques (%s).", route, exc_info=True)
        return None
