"""The loop from the field to Formation (O05).

A problem reported 3 times (distinct reports, same sector, same part, close
descriptions in the « terrain » collection) becomes a training card proposed
to the training referent. No language model: the text is a fill-in-the-blanks
sentence built from the agents' own words and the resolution notes.

Validated, the card enters the « formation » collection as a document by
« Retour terrain »: Formation and the brief bridge can then cite it.

- SQLite (same file as the reports): tables `propositions` and
  `proposition_signalements`. Constant statements with `?` placeholders only.
- A report belongs to one proposal at most. Reports of a validated or
  rejected proposal no longer count: that problem has been dealt with.
"""

from __future__ import annotations

import logging
import secrets
import sqlite3
from collections.abc import Callable
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel

from hal.ai.base import Embedder
from hal.brief.service import _clause
from hal.config import Settings
from hal.errors import ApiError
from hal.formation.documents import Page
from hal.formation.ingest import ingest_pages
from hal.formation.store import FIELD_FEEDBACK_PREFIX, FormationStore, MediaInfo
from hal.models import Source, make_excerpt
from hal.signaler.models import Fiche
from hal.signaler.service import _fold
from hal.signaler.store import ReportRepository, TerrainIndex

log = logging.getLogger(__name__)

FIELD_FEEDBACK_AUTHOR = "Retour terrain"

StatutProposition = Literal["proposee", "validee", "rejetee"]

_CREATE_PROPOSALS = """
CREATE TABLE IF NOT EXISTS propositions (
    id TEXT PRIMARY KEY,
    secteur TEXT NOT NULL,
    organe TEXT NOT NULL,
    statut TEXT NOT NULL,
    creee_le TEXT NOT NULL,
    decide_par TEXT,
    decide_le TEXT,
    titre TEXT,
    texte TEXT,
    media_id TEXT
)
"""
_CREATE_LINKS = """
CREATE TABLE IF NOT EXISTS proposition_signalements (
    proposition_id TEXT NOT NULL,
    signalement_id TEXT NOT NULL UNIQUE,
    ajoute_le TEXT NOT NULL,
    PRIMARY KEY (proposition_id, signalement_id)
)
"""
_INSERT_PROPOSAL = "INSERT INTO propositions (id, secteur, organe, statut, creee_le) VALUES (?, ?, ?, 'proposee', ?)"
_INSERT_LINK = (
    "INSERT OR IGNORE INTO proposition_signalements (proposition_id, signalement_id, ajoute_le) VALUES (?, ?, ?)"
)
_SELECT_PROPOSAL = "SELECT * FROM propositions WHERE id = ?"
_SELECT_PROPOSALS = "SELECT * FROM propositions ORDER BY creee_le DESC, id"
_SELECT_LINKS = (
    "SELECT signalement_id FROM proposition_signalements WHERE proposition_id = ? ORDER BY ajoute_le, signalement_id"
)
_SELECT_OWNER = (
    "SELECT p.id, p.statut FROM proposition_signalements AS l "
    "JOIN propositions AS p ON p.id = l.proposition_id WHERE l.signalement_id = ?"
)
_DECIDE = (
    "UPDATE propositions SET statut = ?, decide_par = ?, decide_le = ?, titre = ?, texte = ?, media_id = ? "
    "WHERE id = ? AND statut = 'proposee'"
)


# Contract shapes (docs/API.md) -------------------------------------------------


class Decision(BaseModel):
    """Who validated or rejected the proposal, at what server time."""

    par: str
    le: str


class Proposition(BaseModel):
    id: str
    statut: StatutProposition
    secteur: str
    organe: str
    titre: str
    texte: str
    nombre: int
    creee_le: str
    fiches: list[Fiche]
    decision: Decision | None = None
    # The Formation source once validated (type "document", author « Retour terrain »).
    source: Source | None = None


class PropositionsResponse(BaseModel):
    propositions: list[Proposition]


class PropositionResponse(BaseModel):
    proposition: Proposition


class ValidationIn(BaseModel):
    par: str | None = None
    texte: str | None = None


class RejectionIn(BaseModel):
    par: str | None = None


# SQLite ------------------------------------------------------------------------


class ProposalRepository:
    """Proposals and their reports, in the reports' SQLite file."""

    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection, connection:
            connection.execute(_CREATE_PROPOSALS)
            connection.execute(_CREATE_LINKS)

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self._path)
        connection.row_factory = sqlite3.Row
        return connection

    def create(self, proposal_id: str, sector: str, organe: str, report_ids: list[str], created_at: str) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute(_INSERT_PROPOSAL, (proposal_id, sector, organe, created_at))
            for report_id in report_ids:
                connection.execute(_INSERT_LINK, (proposal_id, report_id, created_at))

    def add_report(self, proposal_id: str, report_id: str, added_at: str) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute(_INSERT_LINK, (proposal_id, report_id, added_at))

    def get(self, proposal_id: str) -> sqlite3.Row | None:
        with closing(self._connect()) as connection:
            return connection.execute(_SELECT_PROPOSAL, (proposal_id,)).fetchone()

    def all(self) -> list[sqlite3.Row]:
        with closing(self._connect()) as connection:
            return connection.execute(_SELECT_PROPOSALS).fetchall()

    def report_ids(self, proposal_id: str) -> list[str]:
        with closing(self._connect()) as connection:
            return [row[0] for row in connection.execute(_SELECT_LINKS, (proposal_id,))]

    def owner(self, report_id: str) -> tuple[str, str] | None:
        """(proposal id, status) of the proposal holding this report, if any."""

        with closing(self._connect()) as connection:
            row = connection.execute(_SELECT_OWNER, (report_id,)).fetchone()
        return (row["id"], row["statut"]) if row else None

    def decide(
        self,
        proposal_id: str,
        status: StatutProposition,
        *,
        by: str,
        at: str,
        title: str,
        text: str,
        media_id: str | None,
    ) -> bool:
        """Record the decision. False if the proposal was no longer pending."""

        with closing(self._connect()) as connection, connection:
            cursor = connection.execute(_DECIDE, (status, by, at, title, text, media_id, proposal_id))
            return cursor.rowcount == 1


# Logic -------------------------------------------------------------------------


class LoopService:
    def __init__(
        self,
        *,
        settings: Settings,
        reports: ReportRepository,
        proposals: ProposalRepository,
        index: TerrainIndex,
        store: FormationStore,
        embedder: Embedder,
        clock: Callable[[], datetime] | None = None,
    ) -> None:
        self._settings = settings
        self._reports = reports
        self._proposals = proposals
        self._index = index
        self._store = store
        self._embedder = embedder
        self._zone = ZoneInfo(settings.timezone)
        self._min_reports = settings.loop_min_reports
        self._max_distance = settings.loop_max_distance
        self._top_k = settings.loop_top_k
        self._clock = clock or (lambda: datetime.now(UTC))
        # O32, set at startup (main.py): the expert sources the brief bridge cites
        # for these reports, and how to flag them « à revoir ». None: nothing flagged.
        self.bridge_sources: Callable[[list[Fiche]], list[str]] | None = None
        self.flag_for_review: Callable[[list[str], str], list[str]] | None = None

    def now(self) -> datetime:
        return self._clock().astimezone(self._zone).replace(second=0, microsecond=0)

    def _local(self, iso: str) -> datetime:
        moment = datetime.fromisoformat(iso)
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=self._zone)
        return moment.astimezone(self._zone)

    def _stamp(self, iso: str) -> str:
        """« le 05/12 à 9h04 »: absolute, since a validated card stays."""

        moment = self._local(iso)
        return f"le {moment:%d/%m} à {moment.hour}h{moment.minute:02d}"

    # Detection, after each validated report ----------------------------------

    def on_report_saved(self, fiche: Fiche, vector: list[float]) -> str | None:
        """Group the new report with close ones. Returns the proposal id, if any."""

        hits = self._index.search(vector, self._top_k, sector=fiche.secteur)
        part = _fold(fiche.organe)
        close = [
            hit.report_id
            for hit in hits
            if hit.distance <= self._max_distance and _fold(str(hit.metadata.get("organe", ""))) == part
        ]
        if fiche.id not in close:
            close.insert(0, fiche.id)

        owners = {report_id: self._proposals.owner(report_id) for report_id in close}
        # A pending proposal on the same problem grows by one report.
        for report_id in close:
            owner = owners[report_id]
            if owner and owner[1] == "proposee":
                if owners[fiche.id] is None:
                    self._proposals.add_report(owner[0], fiche.id, self.now().isoformat())
                return owner[0]

        free = [report_id for report_id in close if owners[report_id] is None]
        reports = [r for r in (self._reports.get(report_id) for report_id in free) if r and r.secteur == fiche.secteur]
        if fiche.id not in {r.id for r in reports} or len(reports) < self._min_reports:
            return None
        proposal_id = f"prop_{secrets.token_hex(6)}"
        self._proposals.create(proposal_id, fiche.secteur, fiche.organe, [r.id for r in reports], self.now().isoformat())
        log.info("Proposal %s created from %d reports (%s)", proposal_id, len(reports), fiche.organe)
        return proposal_id

    # Text, without a language model -------------------------------------------

    def _fiches(self, proposal_id: str) -> list[Fiche]:
        fiches = [f for f in (self._reports.get(i) for i in self._proposals.report_ids(proposal_id)) if f]
        return sorted(fiches, key=lambda f: self._local(f.heure))

    @staticmethod
    def title(organe: str, fiches: list[Fiche]) -> str:
        """« Retour terrain · Porte · Rame 63B », the material only if shared by all."""

        materials = {_fold(f.materiel) for f in fiches}
        parts = [FIELD_FEEDBACK_AUTHOR, organe]
        if len(materials) == 1 and fiches[0].materiel:
            parts.append(fiches[0].materiel)
        return " · ".join(parts)

    def text(self, fiches: list[Fiche]) -> str:
        """« Problème signalé 3 fois : … Solutions notées : … », the agents' words as said."""

        problems = " ; ".join(f"{_clause(f.description)} ({f.auteur}, {self._stamp(f.heure)})" for f in fiches)
        solutions = " ; ".join(
            f"{_clause(f.resolution.note)} ({f.resolution.par}, {self._stamp(f.resolution.le)})"
            for f in fiches
            if f.resolution is not None
        )
        solutions = solutions or "aucune pour l'instant"
        return f"Problème signalé {len(fiches)} fois : {problems}.\n\nSolutions notées : {solutions}."

    def _to_model(self, row) -> Proposition:
        fiches = self._fiches(row["id"])
        decision = Decision(par=row["decide_par"] or "", le=row["decide_le"]) if row["decide_le"] else None
        pending = row["statut"] == "proposee"
        source = None
        if row["statut"] == "validee" and row["media_id"]:
            source = Source(
                type="document",
                id=row["media_id"],
                titre=row["titre"],
                auteur=FIELD_FEEDBACK_AUTHOR,
                date=row["decide_le"],
                minute=None,
                page=None,
                url=None,
                # O25: the card's own text, as it entered Formation.
                extrait=make_excerpt(row["texte"]),
            )
        return Proposition(
            id=row["id"],
            statut=row["statut"],
            secteur=row["secteur"],
            organe=row["organe"],
            # A pending proposal follows its reports (a later resolution note
            # shows up); a decided one keeps the text it was decided on.
            titre=self.title(row["organe"], fiches) if pending or not row["titre"] else row["titre"],
            texte=self.text(fiches) if pending or not row["texte"] else row["texte"],
            nombre=len(fiches),
            creee_le=row["creee_le"],
            fiches=fiches,
            decision=decision,
            source=source,
        )

    # Routes --------------------------------------------------------------------

    def list(self, status: str | None = None) -> list[Proposition]:
        if status not in (None, "", "proposee", "validee", "rejetee"):
            raise ApiError(400, "REQUETE_INVALIDE", "statut invalide : proposee, validee ou rejetee.")
        rows = [row for row in self._proposals.all() if not status or row["statut"] == status]
        # Pending ones first (the referent's to-do list), then most recent first.
        rows.sort(key=lambda row: row["statut"] != "proposee")
        return [self._to_model(row) for row in rows]

    def _pending(self, proposal_id: str):
        row = self._proposals.get(proposal_id)
        if row is None:
            raise ApiError(404, "PROPOSITION_INCONNUE", f"Proposition inconnue : {proposal_id}.")
        if row["statut"] != "proposee":
            raise ApiError(409, "PROPOSITION_TRAITEE", f"Proposition déjà traitée ({row['statut']}).")
        return row

    def validate(self, proposal_id: str, body: ValidationIn) -> Proposition:
        """Store the card in the « formation » collection, then record the decision."""

        row = self._pending(proposal_id)
        by = (body.par or "").strip()
        if not by:
            raise ApiError(400, "CHAMP_MANQUANT", "Champ à remplir : par.")
        fiches = self._fiches(proposal_id)
        title = self.title(row["organe"], fiches)
        text = (body.texte or "").strip() or self.text(fiches)
        # O32: the expert sources the bridge cites for this part, found before the
        # card enters Formation (the bridge then still cites the expert, not the card).
        to_review = self.bridge_sources(fiches) if self.bridge_sources else []
        now = self.now().isoformat()
        media = MediaInfo(
            media_id=FIELD_FEEDBACK_PREFIX + proposal_id.removeprefix("prop_"),
            file_name="",
            title=title,
            author=FIELD_FEEDBACK_AUTHOR,
            media_type="document",
            date=now,
            # O15: a field feedback card is for everyone, trainees included.
            niveau=1,
        )
        # Vectors first: if Ollama is off, nothing changes and the referent retries.
        ingest_pages(
            [Page(None, text)],
            media,
            settings=self._settings,
            embedder=self._embedder,
            store=self._store,
            max_characters=max(len(text), self._settings.chunk_max_characters),
        )
        try:
            decided = self._proposals.decide(
                proposal_id, "validee", by=by, at=now, title=title, text=text, media_id=media.media_id
            )
        except Exception:
            self._store.replace_media(media, [], [])
            raise
        if not decided:  # decided by someone else meanwhile
            self._store.replace_media(media, [], [])
            raise ApiError(409, "PROPOSITION_TRAITEE", "Proposition déjà traitée.")
        if to_review and self.flag_for_review:
            self.flag_for_review(to_review, self.review_reason(len(fiches)))
        return self._to_model(self._proposals.get(proposal_id))

    def review_reason(self, count: int) -> str:
        """O32: « Retour terrain validé le 06.12 : 3 signalements », the reason of a source to review."""

        return f"Retour terrain validé le {self.now():%d.%m} : {count} signalement{'s' if count > 1 else ''}"

    def reject(self, proposal_id: str, body: RejectionIn) -> Proposition:
        row = self._pending(proposal_id)
        fiches = self._fiches(proposal_id)
        decided = self._proposals.decide(
            proposal_id,
            "rejetee",
            by=(body.par or "").strip(),
            at=self.now().isoformat(),
            title=self.title(row["organe"], fiches),
            text=self.text(fiches),
            media_id=None,
        )
        if not decided:
            raise ApiError(409, "PROPOSITION_TRAITEE", "Proposition déjà traitée.")
        return self._to_model(self._proposals.get(proposal_id))
