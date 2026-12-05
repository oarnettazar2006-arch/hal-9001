"""Ollama adapters over its local HTTP API (no data leaves the machine)."""

from __future__ import annotations

import base64
import re

import httpx

from hal.errors import AiUnavailableError

_THINK_BLOCK = re.compile(r"<think>.*?</think>", flags=re.DOTALL | re.IGNORECASE)
_EMBED_BATCH = 32


def _post(client: httpx.Client, path: str, payload: dict, model: str) -> dict:
    try:
        response = client.post(path, json=payload)
    except httpx.HTTPError as exc:
        raise AiUnavailableError(f"Ollama injoignable ({exc.__class__.__name__}). Lance « ollama serve ».") from exc
    if response.status_code == 404:
        raise AiUnavailableError(f"modèle {model} absent. Lance « ollama pull {model} ».")
    if response.status_code >= 400:
        raise AiUnavailableError(f"Ollama a répondu {response.status_code} : {response.text[:200]}")
    return response.json()


class OllamaEmbedder:
    """Vectors from bge-m3 (multilingual, 1024 dimensions)."""

    def __init__(
        self,
        *,
        url: str,
        model: str,
        keep_alive: str,
        timeout: float,
        client: httpx.Client | None = None,
    ) -> None:
        self._model = model
        self._keep_alive = keep_alive
        self._client = client or httpx.Client(base_url=url, timeout=timeout)

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for start in range(0, len(texts), _EMBED_BATCH):
            batch = texts[start : start + _EMBED_BATCH]
            data = _post(
                self._client,
                "/api/embed",
                {"model": self._model, "input": batch, "keep_alive": self._keep_alive},
                self._model,
            )
            batch_vectors = data.get("embeddings") or []
            if len(batch_vectors) != len(batch):
                raise AiUnavailableError("Ollama a renvoyé un nombre de vecteurs inattendu.")
            vectors.extend(batch_vectors)
        return vectors

    def ping(self) -> bool:
        try:
            return self._client.get("/api/version", timeout=1.0).status_code == 200
        except httpx.HTTPError:
            return False


class OllamaChat:
    """Answers from ministral-3:14b, low temperature, short keep_alive."""

    def __init__(
        self,
        *,
        url: str,
        model: str,
        temperature: float,
        max_tokens: int,
        context_tokens: int,
        keep_alive: str,
        timeout: float,
        image_context_tokens: int | None = None,
        client: httpx.Client | None = None,
    ) -> None:
        self._model = model
        # A photo costs about a thousand tokens: a call with one gets a larger context.
        self._image_context_tokens = max(image_context_tokens or context_tokens, context_tokens)
        self._options = {
            "temperature": temperature,
            "num_predict": max_tokens,
            "num_ctx": context_tokens,
        }
        self._keep_alive = keep_alive
        self._client = client or httpx.Client(base_url=url, timeout=timeout)

    def chat(
        self,
        system: str,
        user: str,
        *,
        json_schema: dict | None = None,
        images: list[bytes] | None = None,
    ) -> str:
        user_message: dict = {"role": "user", "content": user}
        options = dict(self._options)
        if images:
            # Ollama reads base64 images next to the text: one call, local only.
            user_message["images"] = [base64.b64encode(image).decode("ascii") for image in images]
            options["num_ctx"] = self._image_context_tokens
        payload: dict = {
            "model": self._model,
            "messages": [{"role": "system", "content": system}, user_message],
            "stream": False,
            "keep_alive": self._keep_alive,
            "options": options,
        }
        if json_schema is not None:
            # Ollama structured output: decoding is constrained to this schema.
            payload["format"] = json_schema
        data = _post(self._client, "/api/chat", payload, self._model)
        content = (data.get("message") or {}).get("content")
        if not isinstance(content, str):
            raise AiUnavailableError("Ollama a renvoyé une réponse sans texte.")
        return _THINK_BLOCK.sub("", content).strip()
