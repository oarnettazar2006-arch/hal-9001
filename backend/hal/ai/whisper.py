"""faster-whisper adapter. The model loads on first use, then stays in memory."""

from __future__ import annotations

import threading
import wave
from pathlib import Path
from typing import Any

from hal.ai.base import Segment
from hal.errors import AiUnavailableError


def read_wav(path: Path) -> Any:
    """Read the 16 kHz mono 16-bit WAV made by ffmpeg as float32 samples.

    Passing samples skips faster-whisper's own decoder (PyAV), whose API
    changes between versions; ffmpeg has already done the conversion.
    """

    import numpy as np

    with wave.open(str(path), "rb") as reader:
        if reader.getnchannels() != 1 or reader.getframerate() != 16000 or reader.getsampwidth() != 2:
            raise ValueError("expected a 16 kHz mono 16-bit WAV (see hal.audio.extract_audio)")
        frames = reader.readframes(reader.getnframes())
    return np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0


class WhisperTranscriber:
    def __init__(self, *, model_name: str, device: str, compute_type: str, language: str) -> None:
        self._model_name = model_name
        self._device = device
        self._compute_type = compute_type
        self._language = language
        self._model: Any = None
        self._lock = threading.Lock()

    def _load(self) -> Any:
        with self._lock:
            if self._model is None:
                try:
                    from faster_whisper import WhisperModel
                except ImportError as exc:  # pragma: no cover - dependency is declared
                    raise AiUnavailableError("faster-whisper n'est pas installé (uv sync).") from exc
                self._model = WhisperModel(
                    self._model_name,
                    device=self._device,
                    compute_type=self._compute_type,
                )
            return self._model

    def preload(self) -> None:
        """Load the model now (O10, direct mode): the jury's first note waits for no load."""

        self._load()

    def transcribe(self, audio_path: Path, *, prompt: str | None = None) -> list[Segment]:
        model = self._load()
        segments, _info = model.transcribe(
            read_wav(audio_path),
            language=self._language,
            beam_size=5,
            vad_filter=True,
            # Word timings make each segment start on its first spoken word,
            # not in the silence before it: citations open at the right second.
            word_timestamps=True,
            initial_prompt=prompt,
        )
        result: list[Segment] = []
        for segment in segments:
            text = segment.text.strip()
            if text:
                result.append(Segment(start=float(segment.start), end=float(segment.end), text=text))
        return result
