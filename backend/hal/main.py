"""FastAPI app. Start it with: uv run --project backend hal-serve"""

from __future__ import annotations

from contextlib import asynccontextmanager
from dataclasses import dataclass
from functools import partial

from fastapi import Depends, FastAPI, Request

from hal import __version__
from collections.abc import Callable
from datetime import datetime

from hal.ai.base import ChatModel, Embedder
from hal.auth.accounts import AuthService, load_accounts
from hal.auth.router import router as auth_router
from hal.auth.sessions import SessionCodec, new_secret
from hal.auth.terrain import field_account
from hal.brief.router import router as brief_router
from hal.audio import extract_audio
from hal.brief.service import BriefService
from hal.calcul import MeteredChat, MeteredEmbedder, MeteredTranscriber, whisper_name
from hal.config import Settings, get_settings
from hal.errors import install_error_handlers
from hal.fil import FeedService
from hal.fil import router as fil_router
from hal.formation.answer import FormationService
from hal.formation.demandes import RecordingRequests
from hal.formation.loop import LoopService, ProposalRepository
from hal.formation.router import router as formation_router
from hal.formation.sources import SourcesService
from hal.formation.store import FormationStore, open_client
from hal.metriques.questions import QuestionLog
from hal.metriques.router import router as metriques_router
from hal.metriques.service import MetricsService
from hal.metriques.store import MetricsRepository
from hal.relay_guard import has_valid_key, install_relay_guard
from hal.request_size import RequestSizeLimit
from hal.signaler.reference import Reference, Sector, load_glossary, load_sectors
from hal.signaler.photo import PhotoStore
from hal.signaler.photo import prepare as prepare_photo
from hal.signaler.router import router as signaler_router
from hal.signaler.service import SignalerService
from hal.signaler.store import ReportRepository, TerrainIndex


@dataclass
class Services:
    """Everything a route needs. Tests build it with simulated adapters."""

    settings: Settings
    store: FormationStore
    embedder: Embedder
    formation: FormationService
    signaler: SignalerService
    brief: BriefService
    loop: LoopService
    metrics: MetricsService
    # Sign-in and access levels (O15). None: built from the settings at startup.
    auth: AuthService | None = None
    # Recording requests (O25). None: built on the settings' SQLite at startup.
    demandes: RecordingRequests | None = None
    # Sources of Formation and their review (O32). None: built on the store at startup.
    sources: SourcesService | None = None


def attach_sources(services: Services) -> SourcesService:
    """O32: the sources service, and the loop flags the bridge's expert source on validation."""

    if services.sources is None:
        services.sources = SourcesService(store=services.store, settings=services.settings, embedder=services.embedder)
    services.loop.bridge_sources = services.brief.bridge_sources
    services.loop.flag_for_review = services.sources.flag_for_review
    return services.sources


def make_metrics(
    settings: Settings, *, sectors: list[Sector], clock: Callable[[], datetime] | None = None
) -> MetricsService:
    """Metrics read the Signaler's SQLite only (O14): no vector, no language model.

    O23: the asked questions live in the same SQLite (`questions_posees`).
    """

    return MetricsService(
        repository=MetricsRepository(settings.sqlite_path),
        sector_ids={sector.id for sector in sectors},
        timezone=settings.timezone,
        default_days=settings.metrics_default_days,
        recurring_min=settings.metrics_recurring_min,
        recurring_limit=settings.metrics_recurring_limit,
        clock=clock,
        questions=QuestionLog(settings.sqlite_path, load_glossary(settings.glossary_path)),
    )


def build_auth(settings: Settings) -> AuthService:
    """Demo accounts of config/comptes.json; cookie signed with HAL_SESSION_SECRET or a random secret."""

    raw = settings.session_secret.get_secret_value()
    secret = raw.encode() if raw else new_secret()
    return AuthService(
        load_accounts(settings.accounts_path),
        SessionCodec(secret, ttl_seconds=int(settings.session_hours * 3600)),
        secure_cookie=settings.session_secure_cookie,
    )


def make_brief(
    settings: Settings,
    *,
    repository: ReportRepository,
    index: TerrainIndex,
    formation: FormationService,
    embedder: Embedder,
    chat: ChatModel,
    sectors: list[Sector],
    metrics: MetricsService,
    clock: Callable[[], datetime] | None = None,
) -> BriefService:
    """The brief reads the Signaler's SQLite and « terrain », and the Formation base."""

    return BriefService(
        repository=repository,
        index=index,
        formation=formation,
        embedder=embedder,
        chat=chat,
        sector_ids={sector.id for sector in sectors},
        timezone=settings.timezone,
        default_hours=settings.brief_default_hours,
        bridge_max_distance=settings.brief_bridge_max_distance,
        top_k=settings.brief_top_k,
        terrain_max_distance=settings.brief_terrain_max_distance,
        metrics=metrics,
        clock=clock,
    )


def make_loop(
    settings: Settings,
    *,
    signaler: SignalerService,
    repository: ReportRepository,
    index: TerrainIndex,
    store: FormationStore,
    embedder: Embedder,
    clock: Callable[[], datetime] | None = None,
) -> LoopService:
    """The loop reads « terrain » after each validated report and writes to « formation »."""

    loop = LoopService(
        settings=settings,
        reports=repository,
        proposals=ProposalRepository(settings.sqlite_path),
        index=index,
        store=store,
        embedder=embedder,
        clock=clock,
    )
    signaler.on_saved = loop.on_report_saved
    return loop


def build_services(settings: Settings) -> Services:
    """Real adapters: Ollama for vectors and answers, ChromaDB on disk."""

    from hal.ai.ollama import OllamaChat, OllamaEmbedder
    from hal.ai.whisper import WhisperTranscriber

    # One ChromaDB client, two separate collections: « formation » and « terrain ».
    chroma = open_client(settings.chroma_dir)
    store = FormationStore(chroma)
    # O25: each adapter records its model in the request's `calcul` when it answers.
    embedder = MeteredEmbedder(OllamaEmbedder(
        url=settings.ollama_url,
        model=settings.embed_model,
        keep_alive=settings.embed_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    ), settings.embed_model)
    chat = MeteredChat(OllamaChat(
        url=settings.ollama_url,
        model=settings.chat_model,
        temperature=settings.chat_temperature,
        max_tokens=settings.chat_max_tokens,
        context_tokens=settings.chat_context_tokens,
        image_context_tokens=settings.chat_image_context_tokens,
        keep_alive=settings.chat_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    ), settings.chat_model)
    glossary = load_glossary(settings.glossary_path)
    formation = FormationService(
        store=store,
        embedder=embedder,
        chat=chat,
        top_k=settings.formation_top_k,
        max_distance=settings.formation_max_distance,
        context_distance=settings.formation_context_distance,
        # The same glossary for Signaler, Formation and the brief question (O05).
        glossary=glossary,
    )
    # One SQLite repository and one « terrain » index, shared by Signaler and Brief.
    repository = ReportRepository(settings.sqlite_path)
    index = TerrainIndex(chroma)
    sectors = load_sectors(settings.sectors_path)
    # Whisper loads on the first voice note, or at startup with HAL_WHISPER_PRELOAD=1 (O10).
    transcriber = MeteredTranscriber(WhisperTranscriber(
        model_name=settings.whisper_notes_model,
        device=settings.whisper_device,
        compute_type=settings.whisper_compute_type,
        language=settings.whisper_language,
    ), whisper_name(settings.whisper_notes_model))
    if settings.whisper_preload:
        transcriber.preload()
    signaler = SignalerService(
        chat=chat,
        transcriber=transcriber,
        embedder=embedder,
        repository=repository,
        index=index,
        reference=Reference(sectors=sectors, glossary=glossary),
        timezone=settings.timezone,
        closure_max_distance=settings.closure_max_distance,
        closure_top_k=settings.closure_top_k,
        photos=PhotoStore(settings.photos_dir),
        # O24: voice notes and photos have their own caps; Formation has none.
        extract=partial(extract_audio, max_seconds=settings.audio_note_max_seconds),
        prepare_photo=partial(prepare_photo, max_pixels=settings.photo_max_pixels),
    )
    metrics = make_metrics(settings, sectors=sectors)
    brief = make_brief(
        settings,
        repository=repository,
        index=index,
        formation=formation,
        embedder=embedder,
        chat=chat,
        sectors=sectors,
        metrics=metrics,
    )
    loop = make_loop(settings, signaler=signaler, repository=repository, index=index, store=store, embedder=embedder)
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


def create_app(services: Services | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        current = services or build_services(get_settings())
        if current.auth is None:
            current.auth = build_auth(current.settings)
        if current.demandes is None:
            current.demandes = RecordingRequests(current.settings.sqlite_path, timezone=current.settings.timezone)
        attach_sources(current)
        app.state.services = current
        settings = current.settings
        app.state.feed = FeedService(
            ReportRepository(settings.sqlite_path),
            timezone=settings.timezone,
            default_limit=settings.feed_default_limit,
            max_limit=settings.feed_max_limit,
        )
        yield

    app = FastAPI(title="HAL 9001 · serveur local", version=__version__, lifespan=lifespan)
    install_error_handlers(app)
    app.add_middleware(RequestSizeLimit)
    # O10: with HAL_RELAY_KEY set, only the Next.js relay gets an answer.
    install_relay_guard(app)

    @app.get("/health")
    def health(request: Request) -> dict:
        current: Services = request.app.state.services
        # Open to anyone through the tunnel: without the relay key, say nothing more.
        if not has_valid_key(request):
            return {"statut": "ok"}
        return {
            "statut": "ok",
            "version": __version__,
            "ollama": current.embedder.ping(),
            "formation": {"morceaux": current.store.count()},
        }

    app.include_router(formation_router)
    app.include_router(signaler_router)
    app.include_router(brief_router, dependencies=[Depends(field_account)])
    app.include_router(metriques_router, dependencies=[Depends(field_account)])
    app.include_router(auth_router)
    app.include_router(fil_router, dependencies=[Depends(field_account)])
    return app


def serve() -> None:
    import uvicorn

    settings = get_settings()
    uvicorn.run(create_app(), host=settings.host, port=settings.port)
