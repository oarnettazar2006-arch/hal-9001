# Écho · architecture et preuves pour le jury

## De l’interface aux données

```mermaid
flowchart LR
  A["Navigateur"] --> B["Next.js · relais /api"]
  B -->|"Direct"| C["FastAPI"]
  B -->|"Rejoué"| D["Réponses enregistrées et état de démo"]
  C --> E["SQLite · fiches et décisions"]
  C --> F["ChromaDB · index terrain et formation"]
  C --> G["FFmpeg, Whisper et Ollama"]
```

| Parcours | Traitement | Code |
|---|---|---|
| Informer | Une note texte ou vocale devient une fiche proposée. Pour la voix, FFmpeg prépare le fichier et Whisper transcrit. Après validation humaine, l’application enregistre la fiche dans SQLite et indexe sa description côté terrain. | [Routeur](../backend/hal/signaler/router.py) · [Service](../backend/hal/signaler/service.py) |
| Relève | Le brief regroupe les fiches du secteur et de la période. Il affiche les incidents avec leur provenance et suggère un extrait Formation pertinent lorsqu’il en trouve un. | [Relais Next](../frontend/app/api/brief/route.ts) · [Service du brief](../backend/hal/brief/service.py) |
| Formation | Le serveur découpe les documents et les transcriptions horodatées. `bge-m3` produit les vecteurs stockés dans ChromaDB. À la question, le serveur recherche les passages autorisés et suffisamment proches. `ministral-3:14b` rédige à partir des passages retenus. Le serveur écarte les phrases sans référence valide. | [Ingestion](../backend/hal/formation/ingest.py) · [Réponse et citations](../backend/hal/formation/answer.py) |
| Retour terrain | Des signalements proches peuvent donner lieu à une proposition de formation. Le référent décide de la publier. | [Boucle de formation](../backend/hal/formation/loop.py) |
| Gestion des sources | Une source à revoir peut être citée avec un avertissement. La recherche écarte les sources remplacées ou retirées. Un référent de niveau 3 peut vérifier et publier un dépôt PDF, TXT ou Markdown. | [Serveur et relais, PR #70](https://github.com/oarnettazar2006-arch/hal-9001/pull/70) · [Interface, PR #67](https://github.com/oarnettazar2006-arch/hal-9001/pull/67) |

Si aucun extrait ne franchit le seuil de recherche, Formation répond « Je ne sais pas » avant l’appel à Ministral. Une citation permet de vérifier la réponse en ouvrant l’extrait, sa page ou son repère vidéo. Les tests métier peuvent injecter des adaptateurs simulés à la place des modèles.

[Lancement du backend](../backend/README.md) · [Contrat HTTP](API.md) · [Assemblage FastAPI](../backend/hal/main.py) · [Relais direct](../frontend/app/api/_lib/relay.ts) · [Rejeu](../frontend/app/api/_lib/replay.ts)

## RTK · intégration de développement

RTK signifie **Rust Token Killer**. Oscar a utilisé RTK 1.3.0 autour de pytest pour réduire la sortie du terminal lue par l’assistant de développement. `uv` prépare l’environnement Python, RTK lance pytest et filtre le texte affiché. L’équipe l’a appelé explicitement, sans hook RTK ni télémétrie pour l’essai O07. La CI appelle directement pytest. Giovanni a aussi essayé `rtk init --codex` sur une copie du kit. Cette commande y a ajouté un hook `PreToolUse` dans `.codex/hooks.json`, avec `rtk hook codex`, et une référence à `RTK.md` dans `AGENTS.md`. L’essai backend mesuré utilise l’appel explicite.

Depuis la racine du dépôt, avec RTK et l’environnement Python installés :

```bash
uv --directory backend run pytest tests/test_models.py
uv --directory backend run rtk pytest tests/test_models.py
```

Pour comparer, garde le même commit, les mêmes tests et les mêmes options. Capture la sortie standard et les erreurs avec la même méthode, vérifie les codes de sortie, puis calcule `100 × (octets bruts − octets filtrés) / octets bruts`. En diagnostic, relance pytest directement pour lire la sortie complète.

| Essai documenté | Code de sortie | Sortie brute → filtrée | Réduction |
|---|---|---|---|
| O07, 58 tests verts | 0 → 0 | 989 → 27 octets | 97,26 % |
| O07, échec volontaire | 1 → 1 | 2 115 → 401 octets | 81,04 % |
| O17, 273 tests verts | Suite verte | 1 867 → 28 octets | 98,50 % |

Dans l’essai en échec, le nom du test et l’assertion restent visibles. Le rapport `rtk gain --history` d’O07 utilisait une référence interne différente. La mesure ci-dessus compare les sorties capturées. Elle décrit le volume de texte de pytest, avec un protocole et un nombre de tests précis.

> « On a branché Rust Token Killer sur la commande pytest pendant le développement. Sur 58 tests verts, l’assistant a reçu 27 octets de sortie au lieu de 989. »

[Mesure O07 et test en échec](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7437855221) · [Mesure O17](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7440863096) · [CI](../.github/workflows/ci.yml) · [Documentation RTK](https://github.com/rtk-ai/rtk/blob/develop/docs/usage/FEATURES.md)

## Qualité et périmètre des preuves

- **Tests du backend et du relais.** La PR O32 documente 487 tests Python, 56 tests Node, Ruff et le build réussis sur cette version. Les résultats portent sur le code testé dans cette PR. [Preuve O32](https://github.com/oarnettazar2006-arch/hal-9001/pull/70)
- **Audit local.** O07 documente une alerte de scan statique, une correction couverte par un test de migration et le résultat du second scan sur son périmètre. [Preuve O07](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7437855221)
- **Valeur métier.** Le scénario est fictif. En pilote, on mesurerait le temps de préparation de la relève et la proportion d’incidents ouverts retrouvés par l’équipe suivante.

[Démo](DEMO.md) · [Questions du jury](../QUESTIONS-JURY.md)
