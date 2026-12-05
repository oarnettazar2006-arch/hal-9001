from __future__ import annotations

from pathlib import Path

import pytest
from fakes import MICHEL_SEGMENTS, FakeChat, FakeEmbedder, FakeTranscriber, fake_extract
from fastapi.testclient import TestClient

from hal.config import Settings
from hal.formation.answer import FormationService
from hal.formation.ingest import ingest_media
from hal.formation.store import FormationStore, MediaInfo, open_client
from hal.main import Services, create_app

MICHEL = MediaInfo(
    media_id="vid_michel_portes",
    file_name="michel-portes.mp4",
    title="Michel · portes",
    author="Michel",
    media_type="video",
)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    # The fake embedder is coarser than bge-m3, so its thresholds are wider.
    return Settings(data_dir=tmp_path / "data", formation_max_distance=0.8, formation_context_distance=0.9)


@pytest.fixture
def store(settings: Settings) -> FormationStore:
    return FormationStore(open_client(settings.chroma_dir))


@pytest.fixture
def embedder() -> FakeEmbedder:
    return FakeEmbedder()


@pytest.fixture
def chat() -> FakeChat:
    return FakeChat()


@pytest.fixture
def ingested(settings: Settings, store: FormationStore, embedder: FakeEmbedder):
    return ingest_media(
        Path("michel-portes.mp4"),
        MICHEL,
        settings=settings,
        transcriber=FakeTranscriber(MICHEL_SEGMENTS),
        embedder=embedder,
        store=store,
        extract=fake_extract,
    )


@pytest.fixture
def services(settings: Settings, store: FormationStore, embedder: FakeEmbedder, chat: FakeChat) -> Services:
    formation = FormationService(
        store=store,
        embedder=embedder,
        chat=chat,
        top_k=settings.formation_top_k,
        max_distance=settings.formation_max_distance,
        context_distance=settings.formation_context_distance,
    )
    return Services(settings=settings, store=store, embedder=embedder, formation=formation)


@pytest.fixture
def client(services: Services):
    with TestClient(create_app(services)) as test_client:
        yield test_client
