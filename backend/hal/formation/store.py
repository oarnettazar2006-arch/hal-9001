"""Formation base in ChromaDB: one entry per chunk, with its provenance.

Each chunk keeps what a citation needs (and what the brief bridge, O04,
reuses): media id, public file name, start and end in seconds (videos and
audios) or page (PDF documents), author, title.

O32: each chunk also carries the status of its source (en vigueur, à revoir,
remplacée, retirée), its next review date and the reason. A status change
rewrites the metadata of the source's chunks in place: nothing is re-embedded.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import chromadb
from chromadb.config import Settings as ChromaSettings

from hal.formation.chunking import Chunk
from hal.models import Source, SourceRef, document_url, format_minute, make_excerpt, media_url

COLLECTION = "formation"
# Chunks stored before O15 have no level: they are read as level 1.
DEFAULT_LEVEL = 1
# A training card validated from field reports (O05): written by « Retour
# terrain », not by an expert, and with no file under /media.
FIELD_FEEDBACK_PREFIX = "ret_"

# O32: each source of the base has a status, kept in the metadata of its chunks.
# The search leaves out the inactive ones inside the Chroma query, like the
# level filter: their chunks never leave the base and the model never reads them.
IN_FORCE = "en_vigueur"
TO_REVIEW = "a_revoir"
REPLACED = "remplacee"
WITHDRAWN = "retiree"
STATUSES = (IN_FORCE, TO_REVIEW, REPLACED, WITHDRAWN)
INACTIVE = (REPLACED, WITHDRAWN)
DEFAULT_TIMEZONE = "Europe/Paris"


@dataclass(frozen=True)
class Lifecycle:
    """What the referent decided about a source (O32). Dates: AAAA-MM-JJ.

    Chunks stored before O32 have none of these keys: they read as in force.
    """

    statut: str = IN_FORCE
    revoir_le: str | None = None
    motif: str = ""
    remplace_par: str | None = None  # media id of the source that replaced this one
    remplace_par_titre: str = ""
    remplace: str | None = None  # media id of the source this one replaced
    remplace_titre: str = ""

    @classmethod
    def from_meta(cls, meta: dict[str, Any]) -> Lifecycle:
        statut = str(meta.get("statut") or IN_FORCE)
        return cls(
            statut=statut if statut in STATUSES else IN_FORCE,
            revoir_le=str(meta.get("revoir_le") or "") or None,
            motif=str(meta.get("motif") or ""),
            remplace_par=str(meta.get("remplace_par") or "") or None,
            remplace_par_titre=str(meta.get("remplace_par_titre") or ""),
            remplace=str(meta.get("remplace") or "") or None,
            remplace_titre=str(meta.get("remplace_titre") or ""),
        )

    def to_meta(self) -> dict[str, str]:
        # Chroma metadata cannot hold None: "" means "none".
        return {
            "statut": self.statut,
            "revoir_le": self.revoir_le or "",
            "motif": self.motif,
            "remplace_par": self.remplace_par or "",
            "remplace_par_titre": self.remplace_par_titre,
            "remplace": self.remplace or "",
            "remplace_titre": self.remplace_titre,
        }

    def review_date(self) -> date | None:
        try:
            return date.fromisoformat(self.revoir_le) if self.revoir_le else None
        except ValueError:
            return None

    def current(self, today: date) -> tuple[str, str]:
        """(status, reason) as read today: a review date already passed means « à revoir »."""

        if self.statut in INACTIVE or (self.statut == TO_REVIEW and self.motif):
            return self.statut, self.motif
        due = self.review_date()
        if due is not None and due < today:
            return TO_REVIEW, f"revue dépassée depuis le {due:%d.%m.%Y}"
        return self.statut, self.motif

    def warning(self, today: date) -> str | None:
        """The sentence shown with the source, ready to display; None when in force."""

        statut, motif = self.current(today)
        if statut == TO_REVIEW:
            return f"À revoir : {motif}" if motif else "À revoir."
        if statut == REPLACED:
            return f"Remplacée par « {self.remplace_par_titre} »." if self.remplace_par_titre else "Remplacée."
        if statut == WITHDRAWN:
            return f"Retirée : {motif}" if motif else "Retirée."
        return None


def local_today(timezone: str = DEFAULT_TIMEZONE) -> Callable[[], date]:
    """Today's date on the team's clock (Europe/Paris)."""

    zone = ZoneInfo(timezone)
    return lambda: datetime.now(zone).date()


@dataclass(frozen=True)
class MediaInfo:
    media_id: str  # e.g. vid_michel_portes
    file_name: str  # public name under frontend/public/media/
    title: str
    author: str
    media_type: str  # "video", "audio" or "document"
    date: str | None = None  # ISO 8601 recording date, if known
    # Access level (O15): 1 for everyone, 2 technicians and up, 3 referents
    # and up. The administrator reads every level.
    niveau: int = 1
    # O32: next review (AAAA-MM-JJ) and the source this one replaces, given by
    # the referent's upload. Re-ingesting a source keeps the status it had.
    revoir_le: str | None = None
    remplace: str | None = None
    remplace_titre: str = ""


@dataclass(frozen=True)
class StoredSource:
    """One source of the base as stored (O32): what its first chunk says."""

    media: MediaInfo
    lifecycle: Lifecycle
    chunks: int


@dataclass(frozen=True)
class Hit:
    """A chunk found by a vector search."""

    chunk_id: str
    text: str
    distance: float
    media_id: str
    file_name: str
    title: str
    author: str
    start: float
    end: float
    date: str | None
    media_type: str = "video"
    page: int | None = None  # PDF page from 1; None for media and plain text
    niveau: int = 1  # access level of the chunk (O15)
    # O32: status as read on the day of the search, its warning, and the source it replaced.
    statut: str = IN_FORCE
    avertissement: str | None = None
    remplace: tuple[str, str] | None = None

    @property
    def is_document(self) -> bool:
        return self.media_type == "document"

    @property
    def is_field_feedback(self) -> bool:
        return self.media_id.startswith(FIELD_FEEDBACK_PREFIX)

    def lifecycle_fields(self) -> dict[str, Any]:
        """O32: status, warning and replaced source, carried by every citation of this chunk.

        A source in force says nothing (no `statut` key): every answer of a base
        where nothing was reviewed stays exactly as before O32.
        """

        remplace = SourceRef(media_id=self.remplace[0], titre=self.remplace[1]) if self.remplace else None
        statut = None if self.statut == IN_FORCE else self.statut
        return {"statut": statut, "avertissement": self.avertissement, "remplace": remplace}

    def to_source(self, hint: str = "") -> Source:
        """The citation of this chunk. `hint` (the answer's words) picks the excerpt of a long chunk (O25)."""

        extrait = make_excerpt(self.text, hint=hint)
        if self.is_document:
            # A document has no minute; a PDF opens at the cited page.
            return Source(
                type="document",
                id=self.media_id,
                titre=self.title,
                auteur=self.author,
                date=self.date,
                minute=None,
                page=self.page,
                # A field feedback card has no file: its text is in GET /formation/propositions.
                url=document_url(self.file_name, self.page) if self.file_name else None,
                extrait=extrait,
                **self.lifecycle_fields(),
            )
        # Audio and video are both timed media: the contract calls them "video".
        return Source(
            type="video",
            id=self.media_id,
            titre=self.title,
            auteur=self.author,
            date=self.date,
            minute=format_minute(self.start),
            page=None,
            url=media_url(self.file_name, self.start),
            extrait=extrait,
            **self.lifecycle_fields(),
        )


def open_client(path: Path | None) -> Any:
    settings = ChromaSettings(anonymized_telemetry=False)
    if path is None:
        return chromadb.EphemeralClient(settings=settings)
    path.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(path), settings=settings)


def _media_of(meta: dict[str, Any]) -> MediaInfo:
    return MediaInfo(
        media_id=str(meta["media_id"]),
        file_name=str(meta.get("fichier", "")),
        title=str(meta.get("titre", "")),
        author=str(meta.get("auteur", "")),
        media_type=str(meta.get("media_type", "video")),
        date=str(meta.get("date") or "") or None,
        niveau=int(meta.get("niveau", DEFAULT_LEVEL)),
    )


class FormationStore:
    def __init__(
        self, client: Any, collection: str = COLLECTION, *, today: Callable[[], date] | None = None
    ) -> None:
        # Vectors come from Ollama, so Chroma must not load its own model.
        self._collection = client.get_or_create_collection(
            collection,
            metadata={"hnsw:space": "cosine"},
            embedding_function=None,
        )
        # O32: « à revoir » is computed on reading, against today's date in Paris.
        self.today = today or local_today()
        # Chroma rejects an update above this size; C01: every bulk metadata update is sliced to it.
        self._max_batch = max(1, int(client.get_max_batch_size()))
        self._backfill()

    def _update_in_batches(self, ids: list[str], metadatas: list[dict[str, Any]]) -> None:
        for start in range(0, len(ids), self._max_batch):
            end = start + self._max_batch
            self._collection.update(ids=ids[start:end], metadatas=metadatas[start:end])

    def _backfill(self) -> None:
        """A base made before O15 or O32 gets `niveau: 1` and `statut: en_vigueur`, at startup.

        Both filters run inside the Chroma query (`where`): a chunk with no
        level would be invisible to everyone but the administrator, and a
        chunk with no status would be invisible to everyone. Metadata only:
        no vector is computed again.
        """

        if self._collection.count() == 0:
            return
        existing = self._collection.get(include=["metadatas"])
        ids, metas = [], []
        for chunk_id, meta in zip(existing["ids"], existing["metadatas"], strict=True):
            meta = meta or {}
            missing: dict[str, Any] = {}
            if "niveau" not in meta:
                missing["niveau"] = DEFAULT_LEVEL
            if "statut" not in meta:
                missing.update(Lifecycle().to_meta())
            if missing:
                ids.append(chunk_id)
                metas.append({**meta, **missing})
        if ids:
            self._update_in_batches(ids, metas)

    def count(self) -> int:
        return self._collection.count()

    def replace_media(self, media: MediaInfo, chunks: list[Chunk], vectors: list[list[float]]) -> int:
        """Remove the media's old chunks, then store the new ones. Returns the count.

        O32: a source ingested again keeps the status it had; a new one is in force.
        """

        if media.niveau not in (1, 2, 3):
            raise ValueError("niveau : 1, 2 ou 3")
        if len(chunks) != len(vectors):
            raise ValueError("one vector per chunk is required")
        previous = self.lifecycle(media.media_id)
        lifecycle = Lifecycle(
            statut=previous.statut if previous else IN_FORCE,
            revoir_le=media.revoir_le or (previous.revoir_le if previous else None),
            motif=previous.motif if previous else "",
            remplace_par=previous.remplace_par if previous else None,
            remplace_par_titre=previous.remplace_par_titre if previous else "",
            remplace=media.remplace or (previous.remplace if previous else None),
            remplace_titre=media.remplace_titre or (previous.remplace_titre if previous else ""),
        )
        self._collection.delete(where={"media_id": media.media_id})
        if not chunks:
            return 0
        self._collection.upsert(
            ids=[f"{media.media_id}:{chunk.index:04d}" for chunk in chunks],
            embeddings=vectors,
            documents=[chunk.text for chunk in chunks],
            metadatas=[
                {
                    "media_id": media.media_id,
                    "fichier": media.file_name,
                    "titre": media.title,
                    "auteur": media.author,
                    "media_type": media.media_type,
                    "date": media.date or "",
                    "debut": float(chunk.start),
                    "fin": float(chunk.end),
                    "index": chunk.index,
                    # Chroma metadata cannot hold None: 0 means "no page".
                    "page": chunk.page or 0,
                    "niveau": media.niveau,
                    **lifecycle.to_meta(),
                }
                for chunk in chunks
            ],
        )
        return len(chunks)

    # Sources and their status (O32) ------------------------------------------

    def sources(self) -> list[StoredSource]:
        """Every source of the base, once each, with the status of its chunks."""

        if self.count() == 0:
            return []
        existing = self._collection.get(include=["metadatas"])
        found: dict[str, tuple[dict[str, Any], int]] = {}
        for meta in existing["metadatas"]:
            meta = meta or {}
            media_id = str(meta.get("media_id", ""))
            if not media_id:
                continue
            first, count = found.get(media_id, (meta, 0))
            found[media_id] = (first, count + 1)
        return [
            StoredSource(media=_media_of(meta), lifecycle=Lifecycle.from_meta(meta), chunks=count)
            for meta, count in found.values()
        ]

    def source(self, media_id: str) -> StoredSource | None:
        existing = self._collection.get(where={"media_id": media_id}, include=["metadatas"])
        metas = [meta for meta in existing["metadatas"] if meta]
        if not metas:
            return None
        return StoredSource(media=_media_of(metas[0]), lifecycle=Lifecycle.from_meta(metas[0]), chunks=len(metas))

    def lifecycle(self, media_id: str) -> Lifecycle | None:
        stored = self.source(media_id)
        return stored.lifecycle if stored else None

    def set_lifecycle(self, media_id: str, lifecycle: Lifecycle) -> bool:
        """Write the status of every chunk of this source, in place. False if the source is unknown."""

        existing = self._collection.get(where={"media_id": media_id}, include=["metadatas"])
        if not existing["ids"]:
            return False
        self._update_in_batches(
            existing["ids"],
            [{**(meta or {}), **lifecycle.to_meta()} for meta in existing["metadatas"]],
        )
        return True

    # Search --------------------------------------------------------------------

    def search(self, vector: list[float], top_k: int, *, max_level: int | None = None) -> list[Hit]:
        """Nearest chunks first. Distance is cosine: lower means closer.

        `max_level` (O15): only chunks at or below this level, filtered by
        Chroma inside the query itself, so a higher chunk never leaves the
        base. None: every level (administrator, hal-chercher).
        O32: a replaced or withdrawn source is never returned, for anyone,
        by the same filter inside the query.
        """

        total = self.count()
        if total == 0:
            return []
        active: dict[str, Any] = {"statut": {"$nin": list(INACTIVE)}}
        query: dict[str, Any] = {
            "query_embeddings": [vector],
            "n_results": min(top_k, total),
            "include": ["documents", "metadatas", "distances"],
            "where": active if max_level is None else {"$and": [{"niveau": {"$lte": int(max_level)}}, active]},
        }
        result = self._collection.query(**query)
        today = self.today()
        hits: list[Hit] = []
        for chunk_id, text, meta, distance in zip(
            result["ids"][0],
            result["documents"][0],
            result["metadatas"][0],
            result["distances"][0],
            strict=True,
        ):
            lifecycle = Lifecycle.from_meta(meta)
            hits.append(
                Hit(
                    chunk_id=chunk_id,
                    text=text or "",
                    distance=float(distance),
                    media_id=str(meta["media_id"]),
                    file_name=str(meta["fichier"]),
                    title=str(meta["titre"]),
                    author=str(meta["auteur"]),
                    start=float(meta["debut"]),
                    end=float(meta["fin"]),
                    date=str(meta["date"]) or None,
                    media_type=str(meta.get("media_type", "video")),
                    page=int(meta.get("page") or 0) or None,
                    niveau=int(meta.get("niveau", DEFAULT_LEVEL)),
                    statut=lifecycle.current(today)[0],
                    avertissement=lifecycle.warning(today),
                    remplace=(lifecycle.remplace, lifecycle.remplace_titre) if lifecycle.remplace else None,
                )
            )
        return hits
