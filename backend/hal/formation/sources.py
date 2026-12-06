"""Sources of the Formation base and their review (O32), for the training referent.

- Each source has a status: en vigueur, à revoir, remplacée, retirée. A review
  date already passed reads as « à revoir » (computed on reading, never stored).
- The referent changes a status (PATCH) or uploads a new written source
  (PDF, .txt or .md), which may replace an older one: the older one is then
  « remplacée » and the search never returns it again.
- A validated loop card (O05) flags the expert source its bridge cites
  for that part: « Retour terrain validé le 06.12 : 3 signalements ».

The status lives in the metadata of the source's chunks in ChromaDB
(store.py): changing it never re-embeds anything.

Upload: the type is read in the content, never in the name; the file is saved
under a random name in the data folder; no path comes from the client.
Video and audio are refused (415): they go through hal-ingest on the Mac.
"""

from __future__ import annotations

import logging
import secrets
from datetime import date
from typing import Literal

from pydantic import BaseModel

from hal.ai.base import Embedder
from hal.config import Settings
from hal.errors import ApiError
from hal.formation.documents import DocumentError
from hal.formation.ingest import ingest_document
from hal.formation.store import (
    FIELD_FEEDBACK_PREFIX,
    IN_FORCE,
    INACTIVE,
    REPLACED,
    TO_REVIEW,
    WITHDRAWN,
    FormationStore,
    Lifecycle,
    MediaInfo,
    StoredSource,
)
from hal.models import SourceRef, SourceStatus

log = logging.getLogger(__name__)

MIB = 1024 * 1024
# Vercel cuts a request body at 4.5 MB: the file stays under 4 MiB, fields included.
SOURCE_MAX_BYTES = 4 * MIB
TITLE_MAX = 200
AUTHOR_MAX = 120
REASON_MAX = 300
# Statuses the referent may set by hand. « remplacee » comes only from an upload.
SETTABLE = (IN_FORCE, TO_REVIEW, WITHDRAWN)
SOURCES_FOLDER = "sources"

# Signatures of video and audio containers (first bytes), refused with 415.
_MEDIA_MAGIC = (
    b"\x1a\x45\xdf\xa3",  # Matroska, WebM
    b"OggS",
    b"fLaC",
    b"ID3",  # MP3 with tags
    b"RIFF",  # WAV, AVI
    b"FORM",  # AIFF
    b"caff",  # Core Audio
    b".snd",
    b"FLV",
    b"\x00\x00\x01\xba",  # MPEG program stream
    b"\x00\x00\x01\xb3",  # MPEG video
    b"\x30\x26\xb2\x75",  # ASF, WMA, WMV
)
_PDF_MAGIC = b"%PDF-"
_TEXT_CONTROLS = {"\t", "\n", "\r", "\f"}


# Contract shapes (docs/API.md, « Sources de Formation ») ------------------------


class SourceFormation(BaseModel):
    """One source of the Formation base, as the referent sees it."""

    media_id: str
    titre: str
    auteur: str
    # As in Source: "video" for video and audio, "document" for written sources.
    type: Literal["video", "document"]
    date: str | None
    niveau: int
    # Status as read today: « a_revoir » also when revoir_le is already passed.
    statut: SourceStatus
    revoir_le: str | None
    motif: str | None
    remplace_par: SourceRef | None
    # The source this one replaced (an upload with « remplace »), else null.
    remplace: SourceRef | None
    # The sentence ready to display, as on a cited source; null when in force.
    avertissement: str | None


class SourcesResponse(BaseModel):
    sources: list[SourceFormation]
    a_revoir: int


class SourceResponse(BaseModel):
    source: SourceFormation


class DepositResponse(BaseModel):
    source: SourceFormation
    # The source replaced by this upload, now « remplacee », else null.
    remplacee: SourceFormation | None = None


class SourceUpdate(BaseModel):
    statut: str | None = None
    motif: str | None = None
    revoir_le: str | None = None


# Checks ----------------------------------------------------------------------


def parse_day(value: str | None, field: str) -> date | None:
    """AAAA-MM-JJ (a full ISO time is cut to its day), years 2000 to 2100 (O29), else 400."""

    text = (value or "").strip()
    if not text:
        return None
    try:
        day = date.fromisoformat(text[:10])
    except ValueError:
        raise ApiError(400, "REQUETE_INVALIDE", f"{field} illisible : AAAA-MM-JJ attendu.") from None
    if not 2000 <= day.year <= 2100:
        raise ApiError(400, "REQUETE_INVALIDE", f"{field} hors des années 2000 à 2100.")
    return day


def one_year_later(day: date) -> date:
    """The default next review: the same day, 12 months later (29 February: the 28th)."""

    try:
        return day.replace(year=day.year + 1)
    except ValueError:
        return day.replace(year=day.year + 1, day=28)


def sniff(data: bytes, client_name: str) -> str:
    """The suffix of an uploaded written source, read in its content: .pdf, .md or .txt.

    The client's file name only tells Markdown from plain text; it is never used
    for a path. Video, audio and anything else: 415.
    """

    if not data:
        raise ApiError(400, "DOCUMENT_ILLISIBLE", "Le fichier est vide.")
    head = data[:1024]
    if _PDF_MAGIC in head:
        return ".pdf"
    if head[4:8] == b"ftyp" or head.startswith(_MEDIA_MAGIC) or (
        len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0
    ):
        raise ApiError(
            415,
            "FORMAT_REFUSE",
            "Vidéo et audio ne passent pas par ce dépôt : ils s'ajoutent sur le Mac, par hal-ingest.",
        )
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ApiError(415, "FORMAT_REFUSE", "Format refusé : PDF, .txt ou .md seulement.") from None
    if any(ord(char) < 32 and char not in _TEXT_CONTROLS for char in text):
        raise ApiError(415, "FORMAT_REFUSE", "Format refusé : PDF, .txt ou .md seulement.")
    return ".md" if client_name.lower().endswith((".md", ".markdown")) else ".txt"


def _required(value: object, field: str, limit: int) -> str:
    text = value.strip() if isinstance(value, str) else ""
    if not text:
        raise ApiError(400, "CHAMP_MANQUANT", f"Champ à remplir : {field}.")
    if len(text) > limit:
        raise ApiError(400, "REQUETE_INVALIDE", f"{field} : {limit} caractères au plus.")
    return text


def _reason(value: str | None) -> str:
    text = " ".join((value or "").split())
    if len(text) > REASON_MAX:
        raise ApiError(400, "REQUETE_INVALIDE", f"motif : {REASON_MAX} caractères au plus.")
    return text


def _level(value: object) -> int:
    text = value.strip() if isinstance(value, str) else ""
    if not text:
        return 1
    if text not in {"1", "2", "3"}:
        raise ApiError(400, "REQUETE_INVALIDE", "niveau : 1, 2 ou 3.")
    return int(text)


# Service -------------------------------------------------------------------


class SourcesService:
    def __init__(self, *, store: FormationStore, settings: Settings, embedder: Embedder) -> None:
        self._store = store
        self._settings = settings
        self._embedder = embedder
        self._folder = settings.data_dir / SOURCES_FOLDER

    def today(self) -> date:
        return self._store.today()

    def _view(self, stored: StoredSource, today: date) -> SourceFormation:
        media, life = stored.media, stored.lifecycle
        statut, motif = life.current(today)
        return SourceFormation(
            media_id=media.media_id,
            titre=media.title,
            auteur=media.author,
            type="document" if media.media_type == "document" else "video",
            date=media.date,
            niveau=media.niveau,
            statut=statut,
            revoir_le=life.revoir_le,
            motif=motif or None,
            remplace_par=SourceRef(media_id=life.remplace_par, titre=life.remplace_par_titre)
            if life.remplace_par
            else None,
            remplace=SourceRef(media_id=life.remplace, titre=life.remplace_titre) if life.remplace else None,
            avertissement=life.warning(today),
        )

    def _stored(self, media_id: str) -> StoredSource:
        stored = self._store.source(media_id)
        if stored is None:
            raise ApiError(404, "SOURCE_INCONNUE", f"Source inconnue : {media_id}.")
        return stored

    # GET /formation/sources ------------------------------------------------

    def list(self) -> SourcesResponse:
        """To review first, then in force, replaced, withdrawn; by title inside each."""

        today = self.today()
        views = [self._view(stored, today) for stored in self._store.sources()]
        order = {TO_REVIEW: 0, IN_FORCE: 1, REPLACED: 2, WITHDRAWN: 3}
        views.sort(key=lambda view: (order[view.statut], view.titre.lower(), view.media_id))
        return SourcesResponse(sources=views, a_revoir=sum(view.statut == TO_REVIEW for view in views))

    # PATCH /formation/sources/<media_id> -------------------------------------

    def update(self, media_id: str, body: SourceUpdate) -> SourceFormation:
        statut = (body.statut or "").strip()
        if not statut:
            raise ApiError(400, "CHAMP_MANQUANT", "Champ à remplir : statut.")
        if statut not in SETTABLE:
            hint = " « remplacee » vient d'un dépôt avec « remplace »." if statut == REPLACED else ""
            raise ApiError(400, "REQUETE_INVALIDE", f"statut : en_vigueur, a_revoir ou retiree.{hint}")
        stored = self._stored(media_id)
        life = stored.lifecycle
        today = self.today()
        review = parse_day(body.revoir_le, "revoir_le")
        if review is None and statut == IN_FORCE:
            # Back in force means reviewed today: a passed review date moves one year on.
            due = life.review_date()
            review = due if due is not None and due >= today else one_year_later(today)
        updated = Lifecycle(
            statut=statut,
            revoir_le=review.isoformat() if review else life.revoir_le,
            motif=_reason(body.motif),
            # Only an upload replaces; any status set by hand ends a replacement.
            remplace_par=None,
            remplace_par_titre="",
            remplace=life.remplace,
            remplace_titre=life.remplace_titre,
        )
        self._store.set_lifecycle(media_id, updated)
        return self._view(self._stored(media_id), today)

    # A validated loop card (O05) -------------------------------------------

    def flag_for_review(self, media_ids: list[str], motif: str) -> list[str]:
        """These sources go « à revoir » with this reason. Inactive ones and field cards are left alone."""

        flagged: list[str] = []
        for media_id in dict.fromkeys(media_ids):
            if media_id.startswith(FIELD_FEEDBACK_PREFIX):
                continue
            life = self._store.lifecycle(media_id)
            if life is None or life.statut in INACTIVE:
                continue
            self._store.set_lifecycle(
                media_id,
                Lifecycle(
                    statut=TO_REVIEW,
                    revoir_le=life.revoir_le,
                    motif=motif,
                    remplace=life.remplace,
                    remplace_titre=life.remplace_titre,
                ),
            )
            flagged.append(media_id)
        if flagged:
            log.info("Sources flagged for review (%s): %s", motif, ", ".join(flagged))
        return flagged

    # POST /formation/sources -------------------------------------------------

    def deposit(
        self,
        data: bytes,
        client_name: str,
        *,
        titre: object,
        auteur: object,
        date_text: object,
        niveau: object,
        revoir_le: object,
        remplace: object,
    ) -> DepositResponse:
        """Index an uploaded written source; the source it replaces becomes « remplacee »."""

        title = _required(titre, "titre", TITLE_MAX)
        author = _required(auteur, "auteur", AUTHOR_MAX)
        level = _level(niveau)
        today = self.today()
        written = parse_day(date_text if isinstance(date_text, str) else None, "date") or today
        review = parse_day(revoir_le if isinstance(revoir_le, str) else None, "revoir_le") or one_year_later(today)
        replaced_id = remplace.strip() if isinstance(remplace, str) else ""
        replaced = self._stored(replaced_id) if replaced_id else None
        suffix = sniff(data, client_name)

        media = MediaInfo(
            media_id=f"doc_{secrets.token_hex(6)}",
            # No public link: the file stays in the data folder, never under /media.
            file_name="",
            title=title,
            author=author,
            media_type="document",
            date=written.isoformat(),
            niveau=level,
            revoir_le=review.isoformat(),
            remplace=replaced.media.media_id if replaced else None,
            remplace_titre=replaced.media.title if replaced else "",
        )
        self._folder.mkdir(parents=True, exist_ok=True)
        path = self._folder / f"{secrets.token_hex(16)}{suffix}"
        path.write_bytes(data)
        try:
            # Vectors first: if Ollama is off, nothing changes and the referent retries.
            ingest_document(path, media, settings=self._settings, embedder=self._embedder, store=self._store)
        except DocumentError as exc:
            path.unlink(missing_ok=True)
            raise ApiError(400, "DOCUMENT_ILLISIBLE", str(exc)) from exc
        except Exception:
            path.unlink(missing_ok=True)
            raise
        before = None
        if replaced is not None:
            old = replaced.lifecycle
            self._store.set_lifecycle(
                replaced.media.media_id,
                Lifecycle(
                    statut=REPLACED,
                    revoir_le=old.revoir_le,
                    motif="",
                    remplace_par=media.media_id,
                    remplace_par_titre=title,
                    remplace=old.remplace,
                    remplace_titre=old.remplace_titre,
                ),
            )
            before = self._view(self._stored(replaced.media.media_id), today)
        log.info("Source %s uploaded (niveau %d, file %s)", media.media_id, level, path.name)
        return DepositResponse(source=self._view(self._stored(media.media_id), today), remplacee=before)
