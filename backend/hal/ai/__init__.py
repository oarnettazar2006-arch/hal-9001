"""Adapters to the local AI: Whisper (speech to text), Ollama (embeddings, chat)."""

from hal.ai.base import ChatModel, Embedder, Segment, Transcriber

__all__ = ["ChatModel", "Embedder", "Segment", "Transcriber"]
