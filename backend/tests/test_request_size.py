"""Whole-request limits apply before either JSON or multipart parsing."""

import asyncio
from tempfile import SpooledTemporaryFile
from types import SimpleNamespace

import pytest

from hal import request_size


def run_request(monkeypatch, *, path, content_type, chunks, declared=None):
    # Small test budgets exercise a real rollover to disk at the multipart boundary.
    monkeypatch.setattr(request_size, "MIB", 8)
    spools = []

    def tracked_spool(**kwargs):
        spool = SpooledTemporaryFile(**kwargs)
        spools.append(spool)
        return spool

    monkeypatch.setattr(request_size, "SpooledTemporaryFile", tracked_spool)
    received = []
    responses = []
    headers = [(b"content-type", content_type.encode())]
    if declared is not None:
        headers.append((b"content-length", str(declared).encode()))
    settings = SimpleNamespace(photo_max_bytes=4, audio_max_bytes=8)
    scope = {
        "type": "http", "method": "POST", "path": path, "headers": headers,
        "app": SimpleNamespace(state=SimpleNamespace(services=SimpleNamespace(settings=settings))),
    }

    async def receive():
        if chunks[0] is None:
            chunks.pop(0)
            return {"type": "http.disconnect"}
        body = chunks.pop(0)
        return {"type": "http.request", "body": body, "more_body": bool(chunks)}

    async def consume(scope, receive, send):
        while True:
            message = await receive()
            received.append(message["body"])
            if not message["more_body"]:
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})

    async def send(message):
        responses.append(message)

    asyncio.run(request_size.RequestSizeLimit(consume)(scope, receive, send))
    assert all(spool.closed for spool in spools)
    return (responses[0]["status"] if responses else None), b"".join(received)


@pytest.mark.parametrize(("path", "content_type", "limit"), [
    ("/signalements", "multipart/form-data; boundary=test", 12),
    ("/signalements/transcrire", "multipart/form-data; boundary=test", 20),
    ("/signalements/transcrire", "application/json", 8),
    ("/auth/connexion", "multipart/form-data", 8),
])
def test_complete_bodies_at_limit_and_announced_overflow(monkeypatch, path, content_type, limit):
    args = {"path": path, "content_type": content_type}
    assert run_request(monkeypatch, **args, chunks=[b"a" * limit]) == (200, b"a" * limit)
    chunks = [b"never consumed"]
    assert run_request(monkeypatch, **args, chunks=chunks, declared=limit + 1) == (413, b"")
    assert chunks == [b"never consumed"]


@pytest.mark.parametrize("declared", [None, 1])
def test_chunked_body_rejected_before_parser_and_later_chunks_unread(monkeypatch, declared):
    chunks = [b"a" * 10, b"abc", b"remaining"]
    assert run_request(monkeypatch, path="/signalements", content_type="multipart/form-data",
                       chunks=chunks, declared=declared) == (413, b"")
    assert chunks == [b"remaining"]


def test_disconnected_upload_closes_spool_without_reaching_parser(monkeypatch):
    assert run_request(monkeypatch, path="/signalements", content_type="multipart/form-data",
                       chunks=[b"123456789", None]) == (None, b"")
