"""Show the nearest chunks and their distance, without the language model.

Used to check the threshold after ingesting real videos:
    uv run --project backend hal-chercher "Comment réarmer une porte ?"
"""

from __future__ import annotations

import argparse
import sys

from hal.config import get_settings
from hal.errors import AiUnavailableError
from hal.formation.store import FormationStore, open_client
from hal.models import format_minute


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="hal-chercher",
        description="Affiche les morceaux les plus proches d'une question, avec leur distance.",
    )
    parser.add_argument("question")
    parser.add_argument("-n", type=int, default=5, help="nombre de morceaux affichés")
    args = parser.parse_args(argv)

    from hal.ai.ollama import OllamaEmbedder

    settings = get_settings()
    store = FormationStore(open_client(settings.chroma_dir))
    embedder = OllamaEmbedder(
        url=settings.ollama_url,
        model=settings.embed_model,
        keep_alive=settings.embed_keep_alive,
        timeout=settings.ollama_timeout_seconds,
    )
    try:
        [vector] = embedder.embed([args.question])
    except AiUnavailableError as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 1

    threshold = settings.formation_max_distance
    context = settings.formation_context_distance
    print(
        f"Seuils : source fiable <= {threshold}, contexte lu par le modèle <= {context}. "
        f"Base : {store.count()} morceaux."
    )
    hits = store.search(vector, args.n)
    reliable = bool(hits) and hits[0].distance <= threshold
    for hit in hits:
        if hit.distance <= threshold:
            verdict = "source"
        elif reliable and hit.distance <= context:
            verdict = "contexte"
        else:
            verdict = "rejeté"
        if hit.is_document:
            place = f"p. {hit.page}" if hit.page else "texte"
        else:
            place = f"{format_minute(hit.start)}-{format_minute(hit.end)}"
        print(f"{hit.distance:.3f} {verdict:8} {hit.media_id} {place} {hit.text[:80]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
