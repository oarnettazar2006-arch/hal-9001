"""R02 · Regis roadmap, backend side: same answers, safer or simpler code.

Each test pins the behaviour of one fix. They pass on the fixed code; the ones
marked "before" passed on 2ec0000 too (pure refactors).
"""

from __future__ import annotations

import ast
from pathlib import Path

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
