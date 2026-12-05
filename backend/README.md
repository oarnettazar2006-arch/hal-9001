# backend · serveur Python local de HAL 9001

FastAPI, faster-whisper, Ollama (`bge-m3`, `ministral-3:14b`), ChromaDB. Tout tourne sur la machine : aucune donnée ne sort.
Contrat des routes : `docs/API.md` (mêmes chemins, sans le préfixe `/api`).

## Prérequis

- `uv` et Python 3.12 (`uv python install 3.12`).
- FFmpeg 6.0 ou ultérieur (`brew install ffmpeg`). La conversion lit un seul fichier audio ou vidéo autonome.
- Ollama lancé, avec `ollama pull bge-m3` et `ollama pull ministral-3:14b`.

## Commandes (depuis la racine du dépôt)

| But | Commande |
|---|---|
| Installer | `uv --directory backend sync` |
| Démarrer le serveur (http://127.0.0.1:8000) | `uv run --project backend hal-serve` |
| Ajouter une vidéo ou un audio à la base Formation | `uv run --project backend hal-ingest <fichier> --auteur Michel --titre "Michel · portes"` |
| Voir les morceaux proches d'une question et leur distance | `uv run --project backend hal-chercher "Comment réarmer une porte ?"` |
| Enregistrer la démo pour le mode rejoué (serveur lancé) | `uv run --project backend hal-record --medias <dossier des notes audio>` (scénario : `config/demo-scenario.json`, sortie : `frontend/lib/api/replay/`) |
| Réenregistrer une seule étape sur la base existante (notes de démo : voix de synthèse pour Léna et Inès, note bruitée `transcrire-lena-gare`, voir `config/demo-scenario.json`) | `uv run --project backend hal-record --only brief-question` (répétable ; les autres fichiers ne bougent pas) |
| Ajouter un document réservé (niveau 1 par défaut ; 2 technicien et plus ; 3 référent et plus) | `uv run --project backend hal-ingest backend/demo/formation-cybersecurite-interne.md --auteur "Cellule sécurité (simulé)" --titre "Formation cybersécurité interne (simulé)" --niveau 3` |
| Enregistrer les réponses par niveau (étapes avec `"compte"`, mots de passe hors Git) | `uv run --project backend hal-record --only formation-question-cyber-stagiaire --only formation-question-cyber-referent` (option `--mots-de-passe`, défaut `.vca-tmp/comptes-demo.json`) |
| Hacher un nouveau mot de passe (saisi sans écho) | `uv run --project backend python -m hal.auth.passwords` |
| Remplir la base avec un historique fictif d'une semaine (démo des métriques, O14 ; **serveur arrêté**, aucun appel à Ministral, refuse de tourner deux fois) | `uv run --project backend hal-historique` (fiches : `config/historique-simule.json`) |
| Mode direct de la finale (O10) : base de démo neuve en scène « depart », serveur avec la clé du relais, Ministral et Whisper chargés, tunnel ngrok, pas de veille ; Ctrl-C arrête tout | `bash backend/bin/mode-direct.sh` (`--sans-tunnel` pour un essai local ; détails : `docs/API.md`, « Mode direct ») |
| Remettre une **copie** de la base de démo dans la scène « depart » (serveur arrêté, `HAL_DATA_DIR` sur la copie) | `uv run --project backend hal-demo-reset` (`--jour AAAA-MM-JJ`, défaut aujourd'hui) |
| Tests (sans Ollama ni Whisper) | `uv --directory backend run pytest` |

La vidéo doit aussi être copiée dans `frontend/public/media/` : les sources pointent vers `/media/<fichier>#t=<secondes>`.

## Où vivent les données

`backend/data/` (ignoré par Git) :

- `chroma/` : la base de vecteurs, avec deux collections séparées : `formation` (vidéos des experts) et `terrain` (descriptions des signalements validés).
- `hal.sqlite3` : les signalements validés (table `signalements`), source de vérité, avec leur résolution (qui, quand, comment). Requêtes paramétrées uniquement. Une base créée avant O04 reçoit les colonnes de résolution au démarrage, sans perdre ses fiches. Depuis O05, aussi les propositions de la boucle (tables `propositions` et `proposition_signalements`, créées au démarrage). Une proposition validée entre dans `formation` comme document de « Retour terrain » (identifiant `ret_…`).
- `transcriptions/` : les transcriptions datées des vidéos, en JSON.
- `photos/` (O11) : les photos jointes aux fiches validées, une par fiche (`sig_….jpg` ou `.png`). Le nom du fichier est gardé dans la colonne `photo` de `signalements`. Une photo de brouillon n'y entre jamais.

Les brouillons de `POST /signalements/transcrire` ne sont jamais enregistrés.

Métriques (O14) : `GET /metriques` lit seulement `signalements`, par des requêtes SQL constantes (`hal/metriques/store.py`). Trois colonnes de comptage, `organe_cle`, `materiel_cle` et `lieu_cle` (« voie 11 » pour « Gare de Lyon, voie 11 »), sont recalculées au démarrage par des règles fixes (`hal/metriques/keys.py`), sans IA. Une fiche dont la transcription commence par « Historique simulé (O14) » est comptée dans `simulees` ; aucun autre code ne la traite à part.

## Fichiers de configuration (`backend/config/`, dans Git)

- `secteurs.json` : la liste fictive des secteurs, servie par `GET /secteurs`.
- `comptes.json` (O15) : les 4 comptes fictifs de démo (stagiaire niveau 1, technicien 2, référent 3, admin qui voit tout), avec le hash scrypt du mot de passe. Les mots de passe en clair ne sont jamais dans Git. Chaque morceau de `formation` porte un `niveau` (1, 2 ou 3) ; la recherche ChromaDB filtre sur ce niveau (`where`). Une base d'avant O15 reçoit `niveau: 1` au démarrage. Session : cookie `hal_session` signé HMAC par `HAL_SESSION_SECRET` (vide : secret au hasard, sessions perdues au redémarrage). Un document de niveau 2 ou 3 n'a pas de fichier public par défaut (`url: null`) : `frontend/public/media/` est lisible par tous.
- `glossaire.txt` (optionnel) : un terme du métier par ligne, donné à Whisper (notes vocales, et vidéos ingérées par `hal-ingest` sans `--glossaire`) et aux prompts de Ministral (Signaler, Formation, question du brief). Seulement des termes au sens certain. À compléter par l'équipe. Redémarre le serveur après un changement.

## Réglages

Variables `HAL_*` lues au démarrage (liste complète : `hal/config.py`). Les plus utiles :

- `HAL_FORMATION_MAX_DISTANCE` (0.42) : au-dessus, pas de source fiable, donc « Je ne sais pas. » sans appeler le modèle.
- `HAL_FORMATION_CONTEXT_DISTANCE` (0.55) : extraits voisins lus par le modèle quand une source fiable existe.
- `HAL_BRIEF_BRIDGE_MAX_DISTANCE` (0.42, O18) : au-dessus, une fiche du brief n'a pas de pont vers une vidéo (`pont: null`). Une fiche « Retour terrain » ne sert de pont qu'à un signalement du même organe.
- `HAL_BRIEF_TERRAIN_MAX_DISTANCE` (0.58) : fiches du secteur lues pour une question libre du brief. Mesuré sur les vrais fichiers (O06 partie 2) : fiches porte 0,517 à 0,547, question hors sujet 0,651.
- `HAL_BRIEF_DEFAULT_HOURS` (12) : période du brief quand `depuis` manque.
- `HAL_LOOP_MIN_REPORTS` (3) et `HAL_LOOP_MAX_DISTANCE` (0.4) : la boucle propose une fiche de formation après 3 fiches proches (même secteur, même organe).
- `HAL_CLOSURE_MAX_DISTANCE` (0.42) : une réparation dictée propose de clore la fiche ouverte la plus proche sous ce seuil.
- `HAL_CHAT_KEEP_ALIVE` (30s) : Ministral quitte la mémoire 30 s après sa réponse.
- `HAL_WHISPER_NOTES_MODEL` (small) : Whisper des notes de terrain (`POST /signalements/transcrire`). Mesuré sur le Mac de démo (CPU, int8) : note de Léna dans le bruit d'une gare (19,5 s) en 3,0 s ; avec `large-v3`, 16 à 18 s, plus 10 s au premier chargement. Mêmes mots sur les notes de démo.
- `HAL_WHISPER_INGEST_MODEL` (large-v3) : Whisper de `hal-ingest` (vidéos et audios des experts), lancé une fois avant la démo. Sur la vraie vidéo de Michel, `small` entend « pépisseur » au lieu de « pupitre » ; `large-v3` transcrit la vidéo des portes en 56 s.
- `HAL_METRICS_DEFAULT_DAYS` (7), `HAL_METRICS_RECURRING_MIN` (2), `HAL_METRICS_RECURRING_LIMIT` (5) : période par défaut de `GET /metriques` et de la ligne `metriques` du brief ; un problème « revient » à partir de 2 fiches (même organe, même lieu).
- `HAL_TIMEZONE` (Europe/Paris) : fuseau de l'heure d'un signalement.
- `HAL_AUDIO_MAX_BYTES` (25 Mo) : taille maximale d'une note vocale.
- `HAL_PHOTO_MAX_BYTES` (10 Mo) : taille maximale d'une photo (JPEG, PNG ou HEIC converti par `sips`).
- `HAL_CHAT_IMAGE_CONTEXT_TOKENS` (8192) : contexte de Ministral quand une photo est jointe.
