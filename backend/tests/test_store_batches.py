"""C01: startup backfill and status writes are sliced to the Chroma client's batch limit."""

from __future__ import annotations

from typing import Any

from hal.formation.store import COLLECTION, FormationStore, Lifecycle


class SmallBatchClient:
    """The real client, with a tiny batch limit, and a record of every update size."""

    def __init__(self, client: Any, limit: int) -> None:
        self._client = client
        self._limit = limit
        self.sizes: list[int] = []

    def get_max_batch_size(self) -> int:
        return self._limit

    def get_or_create_collection(self, *args: Any, **kwargs: Any) -> Any:
        collection = self._client.get_or_create_collection(*args, **kwargs)
        sizes, limit = self.sizes, self._limit
        real_update = collection.update

        def update(*, ids: list[str], metadatas: list[dict[str, Any]]) -> None:
            assert len(ids) <= limit, "Chroma would reject this update"
            sizes.append(len(ids))
            real_update(ids=ids, metadatas=metadatas)

        collection.update = update
        return collection


def _seed_pre_o32(chroma: Any, count: int) -> None:
    collection = chroma.get_or_create_collection(COLLECTION, metadata={"hnsw:space": "cosine"}, embedding_function=None)
    collection.add(
        ids=[f"c{i}" for i in range(count)],
        embeddings=[[1.0, 0.0, 0.0]] * count,
        metadatas=[{"media_id": "vid_old", "niveau": 1} for _ in range(count)],
    )


def test_backfill_of_a_large_old_base_goes_by_batches(chroma):
    _seed_pre_o32(chroma, 7)
    client = SmallBatchClient(chroma, 3)

    store = FormationStore(client)

    assert client.sizes == [3, 3, 1]
    assert store.set_lifecycle("vid_old", Lifecycle()) is True
    assert client.sizes[3:] == [3, 3, 1]
    metas = store._collection.get(include=["metadatas"])["metadatas"]
    assert all(meta["statut"] == "en_vigueur" for meta in metas)
