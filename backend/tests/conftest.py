from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from fakes import (
    LENA_SEGMENTS,
    MICHEL_SEGMENTS,
    FakeChat,
    FakeEmbedder,
    FakeHeicConverter,
    FakeTranscriber,
    fake_extract,
    no_shrink,
)
from fastapi.testclient import TestClient

from hal.calcul import MeteredChat, MeteredEmbedder, MeteredTranscriber, whisper_name
from hal.config import Settings
from hal.formation.answer import FormationService
from hal.formation.ingest import ingest_media
from hal.formation.store import FormationStore, MediaInfo, open_client
from hal.main import Services, create_app, make_brief, make_loop, make_metrics
from hal.signaler.photo import PhotoStore, prepare
from hal.signaler.reference import Reference, load_glossary, load_sectors
from hal.signaler.service import SignalerService
from hal.signaler.store import ReportRepository, TerrainIndex

# Fixed server clock: Saturday 5 December 2026, 12:20 in Paris (11:20 UTC).
NOW = datetime(2026, 12, 5, 11, 20, tzinfo=UTC)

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
def chroma(settings: Settings) -> Any:
    return open_client(settings.chroma_dir)


@pytest.fixture
def store(chroma: Any) -> FormationStore:
    return FormationStore(chroma)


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
def transcriber() -> FakeTranscriber:
    return FakeTranscriber(LENA_SEGMENTS)


@pytest.fixture
def repository(settings: Settings) -> ReportRepository:
    return ReportRepository(settings.sqlite_path)


@pytest.fixture
def terrain(chroma: Any) -> TerrainIndex:
    return TerrainIndex(chroma)


@pytest.fixture
def heic_converter() -> FakeHeicConverter:
    return FakeHeicConverter()


@pytest.fixture
def signaler(
    heic_converter: FakeHeicConverter,
    settings: Settings,
    chat: FakeChat,
    transcriber: FakeTranscriber,
    embedder: FakeEmbedder,
    repository: ReportRepository,
    terrain: TerrainIndex,
) -> SignalerService:
    # The real configuration files: the tests check what the demo ships.
    # O25: metered like in production (hal.main.build_services); the fakes keep their call lists.
    return SignalerService(
        chat=MeteredChat(chat, settings.chat_model),
        transcriber=MeteredTranscriber(transcriber, whisper_name(settings.whisper_notes_model)),
        embedder=MeteredEmbedder(embedder, settings.embed_model),
        repository=repository,
        index=terrain,
        reference=Reference(sectors=load_sectors(settings.sectors_path), glossary=load_glossary(settings.glossary_path)),
        timezone=settings.timezone,
        extract=fake_extract,
        clock=lambda: NOW,
        closure_max_distance=settings.closure_max_distance,
        closure_top_k=settings.closure_top_k,
        photos=PhotoStore(settings.photos_dir),
        # No sips in tests (CI runs on Linux): HEIC goes through a fake converter.
        prepare_photo=lambda data: prepare(
            data, convert_heic=heic_converter, shrink=no_shrink, measure_heic=lambda _path: (8, 8)
        ),
    )


@pytest.fixture
def services(
    settings: Settings,
    store: FormationStore,
    embedder: FakeEmbedder,
    chat: FakeChat,
    signaler: SignalerService,
    repository: ReportRepository,
    terrain: TerrainIndex,
) -> Services:
    # O25: metered like in production; `embedder` and `chat` fixtures keep their call lists.
    embedder = MeteredEmbedder(embedder, settings.embed_model)
    chat = MeteredChat(chat, settings.chat_model)
    formation = FormationService(
        store=store,
        embedder=embedder,
        chat=chat,
        top_k=settings.formation_top_k,
        max_distance=settings.formation_max_distance,
        context_distance=settings.formation_context_distance,
        glossary=load_glossary(settings.glossary_path),
    )
    metrics = make_metrics(settings, sectors=signaler.sectors, clock=lambda: NOW)
    brief = make_brief(
        settings,
        repository=repository,
        index=terrain,
        formation=formation,
        embedder=embedder,
        chat=chat,
        sectors=signaler.sectors,
        metrics=metrics,
        clock=lambda: NOW,
    )
    loop = make_loop(
        settings,
        signaler=signaler,
        repository=repository,
        index=terrain,
        store=store,
        embedder=embedder,
        clock=lambda: NOW,
    )
    return Services(
        settings=settings,
        store=store,
        embedder=embedder,
        formation=formation,
        signaler=signaler,
        brief=brief,
        loop=loop,
        metrics=metrics,
    )


@pytest.fixture
def client(services: Services):
    with TestClient(create_app(services), client=("127.0.0.1", 50000)) as test_client:
        yield test_client
