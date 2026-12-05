# backend · serveur Python local de HAL 9001

FastAPI, faster-whisper, Ollama (`bge-m3`, `ministral-3:14b`), ChromaDB. Tout tourne sur la machine : aucune donnée ne sort.
Contrat des routes : `docs/API.md` (mêmes chemins, sans le préfixe `/api`).

## Prérequis

- `uv` et Python 3.12 (`uv python install 3.12`).
- `ffmpeg` (`brew install ffmpeg`).
- Ollama lancé, avec `ollama pull bge-m3` et `ollama pull ministral-3:14b`.

## Commandes (depuis la racine du dépôt)

| But | Commande |
|---|---|
| Installer | `uv --directory backend sync` |
| Démarrer le serveur (http://127.0.0.1:8000) | `uv run --project backend hal-serve` |
| Ajouter une vidéo ou un audio à la base Formation | `uv run --project backend hal-ingest <fichier> --auteur Michel --titre "Michel · portes"` |
| Voir les morceaux proches d'une question et leur distance | `uv run --project backend hal-chercher "Comment réarmer une porte ?"` |
| Tests (sans Ollama ni Whisper) | `uv --directory backend run pytest` |

La vidéo doit aussi être copiée dans `frontend/public/media/` : les sources pointent vers `/media/<fichier>#t=<secondes>`.

## Où vivent les données

`backend/data/` (ignoré par Git) : `chroma/` pour la base de vecteurs, `transcriptions/` pour les transcriptions datées en JSON.

## Réglages

Variables `HAL_*` lues au démarrage (liste complète : `hal/config.py`). Les plus utiles :

- `HAL_FORMATION_MAX_DISTANCE` (0.42) : au-dessus, pas de source fiable, donc « Je ne sais pas. » sans appeler le modèle.
- `HAL_FORMATION_CONTEXT_DISTANCE` (0.55) : extraits voisins lus par le modèle quand une source fiable existe.
- `HAL_CHAT_KEEP_ALIVE` (30s) : Ministral quitte la mémoire 30 s après sa réponse.
- `HAL_WHISPER_MODEL` (small).
