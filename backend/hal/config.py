"""Server settings, read from HAL_* environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr, field_validator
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
    # Context of a call with a photo (O11): the 1024 px copy costs about a
    # thousand tokens on top of the prompt.
    chat_image_context_tokens: int = Field(default=8192, gt=0)
    # Short keep_alive: the 14B model leaves memory soon after answering.
    chat_keep_alive: str = "30s"
    embed_keep_alive: str = "5m"
    ollama_timeout_seconds: float = Field(default=180, gt=0)

    # Transcription (faster-whisper), two models (O13, Oscar's choice at 15h18).
    # Field notes (POST /signalements/transcrire): small, the agent waits for
    # it. Measured on the demo Mac, CPU int8: Léna's note in station noise
    # (19.5 s) in 3.0 s with small, 16-18 s with large-v3 (+10 s to load);
    # same words on the demo notes.
    # Ingestion (hal-ingest, videos and audio): large-v3, run once before the
    # demo. small heard « pépisseur » for « pupitre » in Michel's video.
    whisper_notes_model: str = "small"
    whisper_ingest_model: str = "large-v3"
    whisper_device: str = "cpu"
    whisper_compute_type: str = "int8"
    whisper_language: str = "fr"
    # O10: load the notes model at startup instead of at the first voice note
    # (backend/bin/mode-direct.sh sets HAL_WHISPER_PRELOAD=1 for the final).
    whisper_preload: bool = False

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
    # J24, version B: « Peut-être périmé » computed by the local model, off by
    # default (HAL_FORMATION_PERIME=1). After a cited answer, the resolved field
    # notes whose description is under formation_perime_max_distance from the
    # question go to one Ministral call in JSON (about 10 s more). 0.58: the
    # same reach as a free question of the brief (brief_terrain_max_distance).
    formation_perime: bool = False
    formation_perime_top_k: int = Field(default=4, gt=0)
    formation_perime_max_distance: float = Field(default=0.58, gt=0, le=2)

    # Brief (O04). Without `depuis`, the brief covers the last 12 hours: one
    # shift. The bridge needs the best Formation chunk under
    # brief_bridge_max_distance from the report's description. A description
    # is a statement, so it sits farther from a chunk than a question does.
    # Measured with bge-m3 on the simulated video: door reports 0.41-0.45,
    # brakes 0.29, office reports (printer, wifi) 0.50-0.56.
    # Re-measured on Giovanni's real files (O06 part 2): Léna and Sami 0.289
    # to the door video at 00:10, Inès 0.378 (00:18), Léo's printer 0.509
    # (no bridge, kept at 0.47).
    # O18, on the O14 demo base (bge-m3, nearest expert chunk): Léna 0.352,
    # Sami 0.313, Inès 0.337 (door video 00:10); history: brakes pressure
    # 0.368 (brake video), air conditioning 0.405 (interview page 2). Wrong
    # topics: coupler cover 0.437 (door video), wiper 0.454, lighting 0.460,
    # Léo's printer 0.519, « Slack ne fonctionne pas » 0.581. 0.47 let 3
    # wrong history bridges through and left Léo 0.049 away: 0.42, the
    # middle of 0.405 and 0.437. Léo's 0.472 from the validated door card is
    # handled by the part rule (a card bridges only a report of its part).
    # A free question about the day also reads the sector's reports whose
    # description is under brief_terrain_max_distance from the question.
    # Real files (O06 part 2): « Qu'est-ce qui s'est passé aujourd'hui sur les
    # portes ? » to the 3 door reports 0.517-0.547 (0.50 found none, so
    # « Je ne sais pas. »); « Quel temps fera-t-il demain à Genève ? » 0.651.
    brief_default_hours: float = Field(default=12, gt=0)
    brief_bridge_max_distance: float = Field(default=0.42, gt=0, le=2)
    brief_top_k: int = Field(default=4, gt=0)
    brief_terrain_max_distance: float = Field(default=0.58, gt=0, le=2)

    # Loop (O05): a problem reported loop_min_reports times (distinct
    # reports, same sector, same part, descriptions under loop_max_distance
    # from the new one in « terrain ») becomes a proposed training card.
    # Measured with bge-m3: 4 wordings of the door problem 0.15-0.38 from
    # each other; brakes, air conditioning, printer 0.43-0.57.
    loop_min_reports: int = Field(default=3, ge=2)
    loop_max_distance: float = Field(default=0.4, gt=0, le=2)
    loop_top_k: int = Field(default=20, gt=0)

    # Closing by voice (O05): a repair note proposes to close the nearest open
    # report of its sector under closure_max_distance. Nothing is closed
    # without an explicit PATCH. Measured with bge-m3: door repair to door
    # reports 0.28-0.39, to brakes 0.48; brakes repair to brakes 0.34, but to
    # air conditioning 0.37: the nearest report wins, the margin is small.
    # Since O13, among open reports under the threshold on the same equipment
    # and part as the nearest one, the earliest is offered (Léna 0.392 before
    # Inès 0.347 on the synthetic demo notes; Sami, other train, 0.451).
    closure_max_distance: float = Field(default=0.42, gt=0, le=2)
    closure_top_k: int = Field(default=5, gt=0)

    # Metrics (O14): exact SQL counts, no language model. Default period:
    # the last metrics_default_days days (Paris clock). A part named at least
    # metrics_recurring_min times at one place is a recurring problem.
    metrics_default_days: float = Field(default=7, gt=0)
    metrics_recurring_min: int = Field(default=2, ge=2)
    metrics_recurring_limit: int = Field(default=5, gt=0)

    # Signaler: fictional sectors and the optional business glossary, both
    # read once at startup from backend/config/.
    sectors_path: Path = BACKEND_DIR / "config" / "secteurs.json"
    glossary_path: Path = BACKEND_DIR / "config" / "glossaire.txt"
    timezone: str = "Europe/Paris"
    # A browser voice note is a few hundred kB; refuse anything absurd.
    audio_max_bytes: int = Field(default=25 * 1024 * 1024, gt=0)
    # Photo joined to a report (O11): a phone photo is 2 to 5 MB.
    photo_max_bytes: int = Field(default=10 * 1024 * 1024, gt=0)
    # O24: a voice note longer than this is refused (NOTE_TROP_LONGUE),
    # measured on the sound ffmpeg decodes. A field note lasts 10 to 40 s;
    # a very long one would hold Whisper on the demo Mac. Formation videos
    # and audio (hal-ingest) have no limit.
    audio_note_max_seconds: float = Field(default=120, gt=0)
    # O24: a photo above this many pixels is refused (PHOTO_TROP_GRANDE),
    # read from its header before sips or FFmpeg decode it.
    photo_max_pixels: int = Field(default=50_000_000, gt=0)

    # Sign-in and access levels (O15). Fictional demo accounts with scrypt
    # hashes; their passwords are never in Git. The session cookie is signed
    # with HAL_SESSION_SECRET; empty: a random secret at each start (sessions
    # end with the server). Give the same value to the Next.js relay so the
    # replay mode reads the same cookies.
    accounts_path: Path = BACKEND_DIR / "config" / "comptes.json"
    session_secret: SecretStr = SecretStr("")
    session_hours: float = Field(default=12, gt=0)
    # Secure flag of the session cookie (O19). Empty: automatic, Secure when the
    # request came over HTTPS (x-forwarded-proto: https, as on Vercel); 1: always;
    # 0: never. On http://localhost the automatic mode leaves it off.
    session_secure_cookie: bool | None = None

    # Shared relay key (O10, direct mode for the final). Set: every request
    # must carry it in the x-hal-relay-key header, else 401 RELAIS_REFUSE;
    # GET /health without it only says {"statut": "ok"}. Empty: no check
    # (local work, tests). The Next.js relay reads the same HAL_RELAY_KEY.
    relay_key: SecretStr = SecretStr("")

    # Live feed for the big screen (O10): GET /fil returns at most this many
    # reports, newest first, all sectors.
    feed_default_limit: int = Field(default=20, gt=0)
    feed_max_limit: int = Field(default=100, gt=0)

    @field_validator("session_secure_cookie", mode="before")
    @classmethod
    def _empty_means_auto(cls, value: object) -> object:
        return None if isinstance(value, str) and not value.strip() else value

    @property
    def chroma_dir(self) -> Path:
        return self.data_dir / "chroma"

    @property
    def transcripts_dir(self) -> Path:
        return self.data_dir / "transcriptions"

    @property
    def photos_dir(self) -> Path:
        return self.data_dir / "photos"

    @property
    def sqlite_path(self) -> Path:
        return self.data_dir / "hal.sqlite3"


@lru_cache
def get_settings() -> Settings:
    return Settings()
