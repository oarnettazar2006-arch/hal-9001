"""Formation base in ChromaDB: one entry per chunk, with its provenance.

Each chunk keeps what a citation needs (and what the brief bridge, O04,
reuses): media id, public file name, start and end in seconds (videos and
audios) or page (PDF documents), author, title.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import chromadb
from chromadb.config import Settings as ChromaSettings

from hal.formation.chunking import Chunk
from hal.models import Source, document_url, format_minute, make_excerpt, media_url

COLLECTION = "formation"
# Chunks stored before O15 have no level: they are read as level 1.
DEFAULT_LEVEL = 1
# A training card validated from field reports (O05): written by « Retour
# terrain », not by an expert, and with no file under /media.
FIELD_FEEDBACK_PREFIX = "ret_"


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

    @property
    def is_document(self) -> bool:
        return self.media_type == "document"

    @property
    def is_field_feedback(self) -> bool:
        return self.media_id.startswith(FIELD_FEEDBACK_PREFIX)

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
        )


def open_client(path: Path | None) -> Any:
    settings = ChromaSettings(anonymized_telemetry=False)
    if path is None:
        return chromadb.EphemeralClient(settings=settings)
    path.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(path), settings=settings)


class FormationStore:
    def __init__(self, client: Any, collection: str = COLLECTION) -> None:
        # Vectors come from Ollama, so Chroma must not load its own model.
        self._collection = client.get_or_create_collection(
            collection,
            metadata={"hnsw:space": "cosine"},
            embedding_function=None,
        )
        self._backfill_levels()

    def _backfill_levels(self) -> None:
        """A base made before O15 gets `niveau: 1` on every chunk, at startup.

        The level filter runs inside the Chroma query (`where`): a chunk with
        no level would be invisible to everyone but the administrator.
        """

        if self._collection.count() == 0:
            return
        existing = self._collection.get(include=["metadatas"])
        ids, metas = [], []
        for chunk_id, meta in zip(existing["ids"], existing["metadatas"], strict=True):
            if "niveau" not in (meta or {}):
                ids.append(chunk_id)
                metas.append({**(meta or {}), "niveau": DEFAULT_LEVEL})
        if ids:
            self._collection.update(ids=ids, metadatas=metas)

    def count(self) -> int:
        return self._collection.count()

    def replace_media(self, media: MediaInfo, chunks: list[Chunk], vectors: list[list[float]]) -> int:
        """Remove the media's old chunks, then store the new ones. Returns the count."""

        if media.niveau not in (1, 2, 3):
            raise ValueError("niveau : 1, 2 ou 3")
        if len(chunks) != len(vectors):
            raise ValueError("one vector per chunk is required")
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
                }
                for chunk in chunks
            ],
        )
        return len(chunks)

    def search(self, vector: list[float], top_k: int, *, max_level: int | None = None) -> list[Hit]:
        """Nearest chunks first. Distance is cosine: lower means closer.

        `max_level` (O15): only chunks at or below this level, filtered by
        Chroma inside the query itself, so a higher chunk never leaves the
        base. None: every level (administrator, hal-chercher).
        """

        total = self.count()
        if total == 0:
            return []
        query: dict[str, Any] = {
            "query_embeddings": [vector],
            "n_results": min(top_k, total),
            "include": ["documents", "metadatas", "distances"],
        }
        if max_level is not None:
            query["where"] = {"niveau": {"$lte": int(max_level)}}
        result = self._collection.query(**query)
        hits: list[Hit] = []
        for chunk_id, text, meta, distance in zip(
            result["ids"][0],
            result["documents"][0],
            result["metadatas"][0],
            result["distances"][0],
            strict=True,
        ):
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
                )
            )
        return hits
