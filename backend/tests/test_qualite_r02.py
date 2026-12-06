"""R02 · Regis roadmap, backend side: same answers, safer or simpler code.

Each test pins the behaviour of one fix. They pass on the fixed code; the ones
marked "before" passed on 2ec0000 too (pure refactors).
"""

from __future__ import annotations

import ast
import asyncio
import inspect
import random
import re
import struct
import threading
import time
from pathlib import Path
from tempfile import SpooledTemporaryFile
from types import SimpleNamespace

from fastapi.routing import APIRoute

from hal import request_size
from hal.brief.service import source_kind
from hal.calcul import MeteredEmbedder, measure
from hal.formation import answer as answer_module
from hal.formation.answer import keep_cited_sentences
from hal.main import create_app
from hal.metriques.service import still_open
from hal.signaler import photo
from hal.signaler import service as signaler_service
from hal.signaler.reference import load_glossary, load_sectors, whisper_prompt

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


# --- (6) Cognitive complexity: split functions give the same results -------------------

def _jpeg_size_before(data: bytes) -> tuple[int, int] | None:  # NOSONAR (oracle: the former code, kept as is)
    """photo._jpeg_size as it was on 2ec0000, kept here as the oracle."""

    position = 2
    while position + 4 <= len(data):
        if data[position] != 0xFF:
            return None
        marker = data[position + 1]
        if marker == 0xFF:
            position += 1
            continue
        position += 2
        if marker in photo._JPEG_STANDALONE:
            continue
        if marker in (0xD9, 0xDA):
            return None
        if position + 2 > len(data):
            return None
        (length,) = struct.unpack(">H", data[position : position + 2])
        if length < 2:
            return None
        if marker in photo._JPEG_SOF:
            if position + 7 > len(data):
                return None
            height, width = struct.unpack(">HH", data[position + 3 : position + 7])
            return width, height
        position += length
    return None


def _jpeg(width: int, height: int) -> bytes:
    app0 = b"\xff\xe0" + struct.pack(">H", 16) + b"JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
    sof = b"\xff\xc0" + struct.pack(">HBHHB", 11, 8, height, width, 1) + b"\x01\x11\x00"
    return b"\xff\xd8" + app0 + b"\xff\xff" + b"\xff\xd0" + sof + b"\xff\xda\x00\x02"


def test_jpeg_size_same_as_before_on_cut_and_mutated_headers() -> None:
    rng = random.Random(2026)
    samples = [_jpeg(4000, 3000), _jpeg(1, 1), _jpeg(65535, 65535), b"\xff\xd8\xff\xd9", b"\xff\xd8\xff\xda\x00\x02"]
    cases = 0
    for sample in samples:
        for cut in range(len(sample) + 1):
            assert photo._jpeg_size(sample[:cut]) == _jpeg_size_before(sample[:cut])
            cases += 1
        for _ in range(3000):
            mutated = bytearray(sample)
            for _ in range(rng.randint(1, 4)):
                mutated[rng.randrange(2, len(mutated))] = rng.choice([0x00, 0x01, 0x02, 0xC0, 0xC4, 0xD9, 0xDA, 0xFF, rng.randrange(256)])
            assert photo._jpeg_size(bytes(mutated)) == _jpeg_size_before(bytes(mutated))
            cases += 1
    assert photo._jpeg_size(_jpeg(4000, 3000)) == (4000, 3000)
    assert cases > 15000


# --- (7) main.py: the metered embedder is an Embedder for type checkers too ---------------

class _Inner:
    def __init__(self, answer: bool) -> None:
        self.answer = answer
        self.pings = 0

    def embed(self, texts: list[str]) -> list[list[float]]:
        return [[1.0] for _ in texts]

    def ping(self) -> bool:
        self.pings += 1
        return self.answer


def test_metered_embedder_declares_ping_and_passes_it_through_unrecorded() -> None:
    assert "ping" in MeteredEmbedder.__dict__  # Embedder protocol: embed and ping, both declared
    for answer in (True, False):
        inner = _Inner(answer)
        with measure("Europe/Paris") as meter:
            assert MeteredEmbedder(inner, "nomic").ping() is answer
        assert inner.pings == 1
        assert meter.modeles == []  # a health check is not computing
    with measure("Europe/Paris") as meter:
        assert MeteredEmbedder(_Inner(True), "nomic").embed(["a", "b"]) == [[1.0], [1.0]]
    assert meter.modeles == ["nomic"]


# --- (8) Nested conditional expressions became small functions, same texts -------------

def test_source_kind_same_labels() -> None:
    def hit(feedback: bool, document: bool) -> SimpleNamespace:
        return SimpleNamespace(is_field_feedback=feedback, is_document=document)

    # Former: "Fiche validée" if feedback else "Interview écrite" if document else "Vidéo".
    assert source_kind(hit(True, True)) == "Fiche validée"
    assert source_kind(hit(True, False)) == "Fiche validée"
    assert source_kind(hit(False, True)) == "Interview écrite"
    assert source_kind(hit(False, False)) == "Vidéo"


def test_still_open_same_texts() -> None:
    # Texts of the former nested conditional, written out.
    expected = {None: "", 0: "", 1: ", 1 encore ouvert", 2: ", 2 encore ouverts", 7: ", 7 encore ouverts"}
    for ouverts, text in expected.items():
        assert still_open(ouverts) == text


# --- (9) Regular expressions without non-linear backtracking, same matches --------------

# The former patterns, kept as oracles. NOSONAR: test only, on short random texts.
_SPACED_BEFORE = re.compile(r"\s*\[(\d+)\]")  # NOSONAR
_AFTER_STOP_BEFORE = re.compile(r"([.!?]+)((?:\s*\[\d+\])+)")  # NOSONAR
_SPLIT_BEFORE = re.compile(r"\s*[,;]\s*")  # NOSONAR
_HOUR_BEFORE = re.compile(r"^\s*(\d{1,2})\s*[:h]\s*(\d{2})?\s*$", flags=re.IGNORECASE)  # NOSONAR
_ALPHABET = [" ", " ", "\t", "\n", " ", "[", "]", "[", "]", "1", "2", "09", "٣", ",", ";", ".", ".", "!", "?",
             "h", "H", ":", "a", "é"]
_TOKENS = ["[1]", "[2]", "[12]", "[٣]", " [3]", "  [4]", "\n[5]", "[1, 2]", "[1;2]", "[ 1 ,2 ]", "[1,,2]", "[x]", "[", "]",
           ".", "..", "!", "?", "?!", " ", "  ", "\n", " ", "porte", "9", "h", ":", "05", ","]


def _random_texts(seed: int, count: int) -> list[str]:
    rng = random.Random(seed)
    texts = ["", "9h", " 9 h 05 ", "23:59\n", "La porte [1]. Puis [2, 3] ! Et [4 ;5]", "a  [1] [x] [2]", "  [1]",
             "chaleur. [1] [2] Puis.. [3]x", "Fin ?! [1]", "[1, 2 ; 3]", "[ 1,2 ]", "[1,,2]", "[1 2,3]"]
    texts += ["".join(rng.choice(_ALPHABET) for _ in range(rng.randint(0, 28))) for _ in range(count)]
    # Built from whole tokens too, so that most texts hold real markers and stops.
    texts += ["".join(rng.choice(_TOKENS) for _ in range(rng.randint(1, 12))) for _ in range(count)]
    return texts


def _rewrite(match: re.Match[str]) -> str:
    # Like cite(): an unknown marker is dropped, a known one renumbered with a space.
    return "" if match.group(1).endswith("2") else f" [{int(match.group(1)) + 1}]"


def _ungroup_before(match: re.Match[str]) -> str:
    return "".join(f"[{n}]" for n in _SPLIT_BEFORE.split(match.group(1)))


def test_scanners_give_the_same_text_as_the_former_patterns() -> None:
    for text in _random_texts(9, 30000):
        assert answer_module._replace_markers(text, _rewrite) == _SPACED_BEFORE.sub(_rewrite, text), text
        assert answer_module._markers_before_stops(text) == _AFTER_STOP_BEFORE.sub(r"\2\1", text), text
        grouped = answer_module._GROUPED_CITATION
        assert grouped.sub(answer_module._ungroup, text) == grouped.sub(_ungroup_before, text), text
        now, before = signaler_service._HOUR.match(text), _HOUR_BEFORE.match(text)
        assert (now and now.groups()) == (before and before.groups()), text


def test_scanners_stay_fast_on_long_runs() -> None:
    long_spaces = " " * 200_000
    start = time.perf_counter()
    assert signaler_service._HOUR.match("9h" + long_spaces + "x") is None
    assert answer_module._replace_markers(long_spaces + "x", _rewrite) == long_spaces + "x"
    assert answer_module._markers_before_stops("." * 200_000 + "x") == "." * 200_000 + "x"
    assert answer_module._markers_before_stops("a" + "." * 100_000 + " [1]") == "a [1]" + "." * 100_000
    assert time.perf_counter() - start < 1.0


def test_signaler_reads_sectors_and_glossary_from_one_reference(signaler, settings) -> None:
    """(11) SignalerService takes 13 parameters besides self (Sonar S107: 13 at most), not 14:
    sectors and glossary come in one Reference."""
    sectors = load_sectors(settings.sectors_path)
    glossary = load_glossary(settings.glossary_path)
    assert signaler.sectors == sectors
    assert signaler._whisper_prompt == whisper_prompt(glossary)
    parameters = inspect.signature(signaler_service.SignalerService.__init__).parameters
    assert len(parameters) - 1 == 13
    assert "reference" in parameters and "sectors" not in parameters and "glossary" not in parameters


# --- (13, 14) FastAPI: response models from the return annotation, Annotated dependencies ---

_EXPECTED_ROUTES = {
    "POST /auth/connexion": ("SessionResponse", []),
    "POST /auth/deconnexion": ("SessionResponse", []),
    "GET /auth/moi": ("SessionResponse", []),
    "GET /fil": ("FilResponse", []),
    "GET /brief": ("BriefResponse", []),
    "POST /brief/question": ("Answer", []),
    "GET /metriques": ("MetriquesResponse", []),
    "POST /formation/question": ("Answer", []),
    "GET /formation/demandes": ("DemandesResponse", ["field_account"]),
    "POST /formation/demandes": ("Demande", ["field_account"]),
    "GET /formation/propositions": ("PropositionsResponse", ["field_account"]),
    "POST /formation/propositions/{proposal_id}/valider": ("PropositionResponse", ["referent_account"]),
    "POST /formation/propositions/{proposal_id}/rejeter": ("PropositionResponse", ["referent_account"]),
    "POST /signalements/transcrire": ("DraftResponse", ["field_account"]),
    "POST /signalements": ("FicheResponse", ["field_account"]),
    "PATCH /signalements/{report_id}": ("FicheResponse", ["field_account"]),
}


def _api_routes(items):
    for item in items:
        if isinstance(item, APIRoute):
            yield item
        elif hasattr(item, "original_router"):
            yield from _api_routes(item.original_router.routes)


def test_routes_keep_their_response_model_and_dependencies() -> None:
    """Same response model (now read from the return annotation) and same dependencies as on 2ec0000."""
    found = {}
    for route in _api_routes(create_app().routes):
        for method in route.methods:
            dependencies = sorted(dep.call.__name__ for dep in route.dependant.dependencies)
            found[f"{method} {route.path}"] = (getattr(route.response_model, "__name__", None), dependencies)
    for key, expected in _EXPECTED_ROUTES.items():
        assert found[key] == expected, key
    assert found["POST /signalements"] == ("FicheResponse", ["field_account"])


def test_account_dependencies_are_annotated_without_default() -> None:
    """(14) Depends() moved into Annotated[...]: no Depends left as a default value."""
    from hal.formation import router as formation_router
    from hal.signaler import router as signaler_router

    for function in (formation_router.validate, formation_router.reject, signaler_router.transcribe,
                     signaler_router.create, signaler_router.set_status):
        account = inspect.signature(function).parameters["account"]
        assert account.default is inspect.Parameter.empty, function.__name__
        assert "Annotated[" in str(account.annotation), function.__name__


def test_answer_pipeline_unchanged_on_markers() -> None:
    text = "La porte se bloque. [1, 2] Réarmer le disjoncteur  [3]. Phrase sans source. Je ne sais pas [1]."
    assert keep_cited_sentences(text, valid=3) == "La porte se bloque [1][2]. Réarmer le disjoncteur  [3]."
