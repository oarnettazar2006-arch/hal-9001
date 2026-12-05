"""Server settings, read from HAL_* environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """All tunable values in one place. Defaults match the demo Mac."""

    model_config = SettingsConfigDict(env_prefix="HAL_", extra="ignore")

    # Storage: everything lives in backend/data/, ignored by Git.
    data_dir: Path = BACKEND_DIR / "data"

    # Local server: listen on this machine only.
    host: str = "127.0.0.1"
    port: int = 8000

    # Ollama (local language model and embeddings).
    ollama_url: str = "http://127.0.0.1:11434"
    embed_model: str = "bge-m3"
    chat_model: str = "ministral-3:14b"
    chat_temperature: float = Field(default=0.1, ge=0, le=1)
    chat_max_tokens: int = Field(default=350, gt=0)
    chat_context_tokens: int = Field(default=4096, gt=0)
    # Short keep_alive: the 14B model leaves memory soon after answering.
    chat_keep_alive: str = "30s"
    embed_keep_alive: str = "5m"
    ollama_timeout_seconds: float = Field(default=180, gt=0)

    # Transcription (faster-whisper).
    whisper_model: str = "small"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"
    whisper_language: str = "fr"

    # Chunking: a chunk is about 20 seconds of speech, so a citation lands
    # close to the sentence that answers.
    chunk_max_characters: int = Field(default=300, gt=0)
    chunk_max_gap_seconds: float = Field(default=4.0, gt=0)
    chunk_overlap_segments: int = Field(default=1, ge=0)

    # Retrieval: cosine distance (0 = same meaning, 2 = opposite).
    # If the best chunk is above max_distance, there is no reliable source:
    # « Je ne sais pas. » without calling the model. Measured with bge-m3 on
    # the simulated test video: on-topic questions 0.31-0.41, off-topic ones
    # 0.44-0.71. Re-check on real videos with hal-chercher.
    # Once a reliable source exists, the model also reads the other chunks
    # under context_distance: the rest of a sentence cut between two chunks.
    formation_top_k: int = Field(default=4, gt=0)
    formation_max_distance: float = Field(default=0.42, gt=0, le=2)
    formation_context_distance: float = Field(default=0.55, gt=0, le=2)

    # Signaler: fictional sectors and the optional business glossary, both
    # read once at startup from backend/config/.
    sectors_path: Path = BACKEND_DIR / "config" / "secteurs.json"
    glossary_path: Path = BACKEND_DIR / "config" / "glossaire.txt"
    timezone: str = "Europe/Paris"
    # A browser voice note is a few hundred kB; refuse anything absurd.
    audio_max_bytes: int = Field(default=25 * 1024 * 1024, gt=0)

    @property
    def chroma_dir(self) -> Path:
        return self.data_dir / "chroma"

    @property
    def transcripts_dir(self) -> Path:
        return self.data_dir / "transcriptions"

    @property
    def sqlite_path(self) -> Path:
        return self.data_dir / "hal.sqlite3"


@lru_cache
def get_settings() -> Settings:
    return Settings()
