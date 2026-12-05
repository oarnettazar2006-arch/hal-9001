"""FastAPI app. Start it with: uv run --project backend hal-serve"""

from __future__ import annotations

from contextlib import asynccontextmanager
from dataclasses import dataclass

from fastapi import FastAPI, Request

from hal import __version__
from hal.ai.base import Embedder
from hal.config import Settings, get_settings
from hal.errors import install_error_handlers
from hal.formation.answer import FormationService
from hal.formation.router import router as formation_router
from hal.formation.store import FormationStore, open_client


@dataclass
class Services:
    """Everything a route needs. Tests build it with simulated adapters."""

    settings: Settings
    store: FormationStore
    embedder: Embedder
    formation: FormationService


def build_services(settings: Settings) -> Services:
    """Real adapters: Ollama for vectors and answers, ChromaDB on disk."""

    from hal.ai.ollama import OllamaChat, OllamaEmbedder

    store = FormationStore(open_client(settings.chroma_dir))
    embedder = OllamaEmbedder(
        url=settings.ollama_url,
        model=settings.embed_model,
        keep_alive=settings.embed_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    )
    chat = OllamaChat(
        url=settings.ollama_url,
        model=settings.chat_model,
        temperature=settings.chat_temperature,
        max_tokens=settings.chat_max_tokens,
        context_tokens=settings.chat_context_tokens,
        keep_alive=settings.chat_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    )
    formation = FormationService(
        store=store,
        embedder=embedder,
        chat=chat,
        top_k=settings.formation_top_k,
        max_distance=settings.formation_max_distance,
        context_distance=settings.formation_context_distance,
    )
    return Services(settings=settings, store=store, embedder=embedder, formation=formation)


def create_app(services: Services | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.services = services or build_services(get_settings())
        yield

    app = FastAPI(title="HAL 9001 · serveur local", version=__version__, lifespan=lifespan)
    install_error_handlers(app)

    @app.get("/health")
    def health(request: Request) -> dict:
        current: Services = request.app.state.services
        return {
            "statut": "ok",
            "version": __version__,
            "ollama": current.embedder.ping(),
            "formation": {"morceaux": current.store.count()},
        }

    app.include_router(formation_router)
    return app


def serve() -> None:
    import uvicorn

    settings = get_settings()
    uvicorn.run(create_app(), host=settings.host, port=settings.port)
