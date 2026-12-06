"""R02 · Regis roadmap, backend side: same answers, safer or simpler code.

Each test pins the behaviour of one fix. They pass on the fixed code; the ones
marked "before" passed on 2ec0000 too (pure refactors).
"""

from __future__ import annotations

import ast
import asyncio
import threading
from pathlib import Path
from tempfile import SpooledTemporaryFile
from types import SimpleNamespace

from hal import request_size

HAL = Path(__file__).resolve().parents[1] / "hal"


# --- (1) chromadb: the 4 advisories target the Chroma HTTP server, never started here ---

def _calls(tree: ast.AST) -> list[ast.Call]:
    return [node for node in ast.walk(tree) if isinstance(node, ast.Call)]


def test_chroma_is_only_used_embedded_without_its_own_model() -> None:
    """CVE-2026-45829/45830/45831/45833 need Chroma's HTTP server (/api/v2, RBAC,
    trust_remote_code). HAL opens the embedded client only, and never lets Chroma
    load a model: every collection is created with embedding_function=None."""
    clients: set[str] = set()
    collections = 0
    for file in HAL.rglob("*.py"):
        source = file.read_text(encoding="utf-8")
        assert "trust_remote_code" not in source, file
        for call in _calls(ast.parse(source)):
            func = call.func
            if isinstance(func, ast.Attribute) and isinstance(func.value, ast.Name) and func.value.id == "chromadb":
                clients.add(func.attr)
            if isinstance(func, ast.Attribute) and func.attr in {"get_or_create_collection", "create_collection"}:
                collections += 1
                keywords = {kw.arg: kw.value for kw in call.keywords}
                assert isinstance(keywords.get("embedding_function"), ast.Constant), file
                assert keywords["embedding_function"].value is None, file
    assert clients == {"EphemeralClient", "PersistentClient"}
    assert collections >= 3


# --- (5) request_size: the spool is opened and closed off the event loop ----------------

def _spooled_request(monkeypatch, chunks: list[bytes]) -> tuple[int | None, bytes, dict]:
    monkeypatch.setattr(request_size, "MIB", 8)
    seen: dict = {"spools": []}

    class TrackedSpool(SpooledTemporaryFile):
        def __init__(self, **kwargs) -> None:
            seen["opened_in"] = threading.get_ident()
            super().__init__(**kwargs)
            seen["spools"].append(self)

        def close(self) -> None:
            seen["closed_in"] = threading.get_ident()
            super().close()

    monkeypatch.setattr(request_size, "SpooledTemporaryFile", TrackedSpool)
    settings = SimpleNamespace(photo_max_bytes=64, audio_max_bytes=64)
    scope = {
        "type": "http", "method": "POST", "path": "/signalements",
        "headers": [(b"content-type", b"multipart/form-data; boundary=x")],
        "app": SimpleNamespace(state=SimpleNamespace(services=SimpleNamespace(settings=settings))),
    }
    received: list[bytes] = []
    responses: list[dict] = []

    async def receive() -> dict:
        body = chunks.pop(0)
        return {"type": "http.request", "body": body, "more_body": bool(chunks)}

    async def app(scope, receive, send) -> None:
        while True:
            message = await receive()
            received.append(message["body"])
            if not message["more_body"]:
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})

    async def send(message: dict) -> None:
        responses.append(message)

    async def main() -> None:
        seen["loop"] = threading.get_ident()
        await request_size.RequestSizeLimit(app)(scope, receive, send)

    asyncio.run(main())
    status = responses[0]["status"] if responses else None
    return status, b"".join(received), seen


def test_spool_opened_in_a_worker_thread_and_closed_on_success(monkeypatch) -> None:
    # 30 bytes with MIB = 8: the spool rolls over to a real file on disk.
    status, body, seen = _spooled_request(monkeypatch, [b"a" * 10, b"b" * 10, b"c" * 10])
    assert (status, body) == (200, b"a" * 10 + b"b" * 10 + b"c" * 10)
    assert seen["opened_in"] != seen["loop"]
    assert seen["closed_in"] != seen["loop"]
    assert all(spool.closed for spool in seen["spools"])


def test_spool_closed_when_the_body_is_too_large(monkeypatch) -> None:
    status, body, seen = _spooled_request(monkeypatch, [b"a" * 60, b"b" * 60])
    assert (status, body) == (413, b"")
    assert all(spool.closed for spool in seen["spools"])
