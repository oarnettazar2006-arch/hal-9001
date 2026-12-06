# backend · serveur Python local de HAL 9001

FastAPI, faster-whisper, Ollama (`bge-m3`, `ministral-3:14b`), ChromaDB. Le calcul de l'IA se fait sur la machine : aucun appel à une IA en ligne, aucune clé d'API.
Contrat des routes : `docs/API.md` (mêmes chemins, sans le préfixe `/api`). Relu contre le code le 06.12 (O31) : 17 routes Python, 21 routes du relais Next.js, mêmes codes d'erreur.

## Ce que fait le serveur

Il sert les trois fonctions d'Écho (HAL 9001) à des agents de terrain en équipe postée :

- **Signaler** : une note vocale (ou écrite, avec photo possible) devient une fiche proposée (matériel, organe, lieu, gravité, heure). L'agent valide ou corrige ; seule la fiche validée est enregistrée.
- **Relève** : le brief liste les problèmes ouverts du secteur, du plus grave au moins grave, chacun avec sa source. Le **pont** relie un problème du jour à la procédure d'un expert (vidéo à la minute, ou page d'un document). Les métriques de la semaine sont des comptes SQL exacts.
- **Formation** : une question reçoit une réponse qui cite ses sources (extrait exact, minute ou page), ou « Je ne sais pas. » quand aucune source n'est assez proche. La **boucle** propose au référent une fiche de formation après 3 signalements proches.

Règle de fond : aucune phrase sans citation. Quand la source la plus proche est trop loin (distance au-dessus du seuil), le modèle de langue n'est même pas appelé : la réponse est « Je ne sais pas. ».

## Architecture

```text
Navigateur ── Next.js (frontend/, Vercel ou local) ── relais /api ──┬─ rejoué : réponses réelles enregistrées (frontend/lib/api/replay/)
                                                                   └─ direct : serveur Python (ce dossier), par tunnel ngrok ou en local

backend/hal/
  main.py         application FastAPI, routes de santé, adaptateurs injectés (testables sans modèle)
  ai/             adaptateurs Ollama (embeddings, chat, chat avec photo) et faster-whisper
  formation/      ingestion (vidéo, audio, .txt, .md, .pdf), recherche, réponse citée, boucle, demandes d'enregistrement
  signaler/       transcription, fiche proposée, photo, signalements validés (SQLite + vecteurs « terrain »)
  brief/          brief, pont, question libre
  metriques/      comptes SQL constants, sans IA
  auth/           4 comptes fictifs, sessions signées HMAC
  record.py       enregistreur du mode rejoué ; historique.py, demo_reset.py : base de démo
```

Stockage : ChromaDB (vecteurs, deux collections `formation` et `terrain`) et SQLite (source de vérité). Modèles : `bge-m3` (embeddings), `ministral-3:14b` (réponses et lecture de photo), Whisper `small` (notes de terrain) et `large-v3` (vidéos des experts, une fois avant la démo).
Le moteur de recherche citée est réécrit ici à partir d'un prototype d'Oscar de septembre 2026 (lu, pas copié) ; ce choix est annoncé au jury.

## Où l'IA tourne, et ce qui sort de la machine

- **IA 100 % locale** : Whisper, `bge-m3` et Ministral tournent sur le Mac d'Oscar. Aucune clé, aucun appel à une IA externe. Les réponses de `POST /formation/question`, `POST /brief/question` et `POST /signalements/transcrire` portent un champ `calcul` (`local: true`, `ia_externe: false`, modèles vraiment appelés, durée) que l'écran affiche. 8 réponses rejouées gardées anciennes (liste dans la PR #47) n'ont pas ce champ : l'écran n'affiche alors aucune mesure.
- **Sur le site en ligne (Vercel)** : il n'y a pas de serveur Python. Le relais rend des réponses **réelles enregistrées d'avance** sur ce serveur (mode `replay`). Elles ont été calculées en local, mais ce n'est pas un calcul en direct. Le site le dit (bandeau « données simulées », mode indiqué).
- **Mode direct (finale, facultatif)** : le site parle au Mac par un tunnel ngrok. La question passe alors par Vercel et le tunnel, puis le calcul reste local. Ne jamais dire « rien ne sort du site » dans ce mode.
- Les notes de démo de Léna et d'Inès utilisent des voix de synthèse (ElevenLabs), à annoncer au jury ; les autres notes sont enregistrées par l'équipe.

## Prérequis

- `uv` et Python 3.12 (`uv python install 3.12`).
- FFmpeg 6.0 ou ultérieur (`brew install ffmpeg`). La conversion lit un seul fichier audio ou vidéo autonome.
- Ollama lancé, avec `ollama pull bge-m3` et `ollama pull ministral-3:14b`.

## Lancer en une commande

Prérequis installés (voir ci-dessus), puis, depuis la racine du dépôt :

```bash
uv --directory backend sync && uv run --project backend hal-serve   # http://127.0.0.1:8000
```

Pour tout le site en local : `npm --prefix frontend install`, puis `npm --prefix frontend run dev` (http://localhost:3000, `BACKEND_URL` par défaut `http://127.0.0.1:8000`). Sans Python ni Ollama, le site marche en rejoué (`ECHO_MODE=replay`) : c'est le mode de la version en ligne.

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
| Tests (sans Ollama ni Whisper ; 489 tests verts le 06.12, en 24 s) | `uv --directory backend run pytest` |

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
- `HAL_AUDIO_NOTE_MAX_SECONDS` (120) et `HAL_PHOTO_MAX_PIXELS` (50 millions) : plafonds des notes vocales et des photos (O24), erreurs `NOTE_TROP_LONGUE` et `PHOTO_TROP_GRANDE`.

## Tests

- **Serveur Python : 489 tests, tous verts** (`uv --directory backend run pytest`, 24 s le 06.12). Ils tournent sans Ollama ni Whisper : des adaptateurs simulés (`tests/fakes.py`) remplacent les modèles. Les seuils de distance, les migrations, le mode direct, les plafonds, la sécurité et les citations ont chacun leur fichier.
- **Relais Next.js et client : 59 tests node** (`node --test tests/*.test.mjs app/api/_lib/*.test.mjs` dans `frontend/`), dont ceux de la session de démo (0 requête vers Python) et de la sécurité (O29).
- **CI** (`.github/workflows/ci.yml`, à chaque PR) : job `frontend` nommé `build` (recherche de secrets, lint, tests node, build) et job `backend` (`uv sync --locked`, `ruff check`, pytest). Le check `build` est exigé pour fusionner dans `main`.
- Les modèles réels ne sont pas dans la CI : ils sont mesurés à la main (durées de Ministral et de Whisper dans « Réglages » ci-dessus et dans `PLAN.md`).

## Sécurité et audits

Pour le bonus Ship Clean. Rien n'a été envoyé à un service externe (aucun compte CybeDefend, aucun `--upload`, conteneurs coupés du réseau).

| Audit | Quand | Résultat |
|---|---|---|
| CybeDefend (opengrep 1.0.0), `backend/` | O07, O17 | 1 alerte corrigée avec un test (SQL construit en chaîne) ; puis 0 alerte avant et après O17 |
| CybeDefend (opengrep 1.0.0), `backend/` et `frontend/` | O29 | 0 alerte avant, 0 après ; 4 défauts trouvés à la main et corrigés, chacun avec un test qui échouait avant |
| Bandit | O24 | 0 alerte haute ou moyenne |
| Pré-audit qualité (R01) | PR #53, #54 | npm audit 0 ; pytest 9.2.0 (faille PYSEC-2026-1845) ; pip-audit et osv-scanner : seul reste `chromadb`, voir « Limites » |
| Roadmap Regis (R02) : SonarQube 26.12 en conteneur sans réseau, profils alignés sur Regis | PR #62 | 63 constats avant, 13 après (faux positif `python:S6663` connu, hors roadmap) ; équivalence prouvée sur 3 603 requêtes rejouées |
| gitleaks 8.28.0, `--network none` | O31, 06.12 | 0 secret dans l'arbre et dans l'historique de 223 commits (6 faux positifs anciens listés dans `.gitleaksignore`, tests tirés au hasard depuis R01) |

Garde-fous du code : requêtes SQL paramétrées seulement ; mots de passe hachés scrypt, sessions signées HMAC (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS) ; compte inconnu refusé en autant de temps qu'un mauvais mot de passe (pas de fuite par le temps, O17) ; niveaux d'accès appliqués dans la recherche elle-même (filtre ChromaDB) ; plafonds de taille (corps, note, photo, question de 500 caractères) ; clé de relais pour le mode direct ; photo : le modèle reçoit la consigne de ne lire que le matériel (numéro de rame, organe) et de ne pas décrire les personnes ; c'est une consigne du prompt, non un filtre garanti sur le texte produit ; aucun secret dans Git (clés dans `frontend/.env.local` et `.vca-tmp/`, ignorés).

## Limites, dites honnêtement

- **Le site en ligne rejoue.** Sur Vercel, les réponses sont de vraies réponses enregistrées, pas un calcul au moment du clic. Le mode direct existe (tunnel ngrok vers le Mac) mais dépend du Mac, du tunnel gratuit et de Ministral : 11 à 18 s par réponse mesurées (O20). Avec `ECHO_MODE=auto` et un tunnel tombé avant la requête, le relais rejoue seul ; en `replay`, le tunnel n'est pas utilisé ; en `live`, un serveur éteint donne 503 `BACKEND_INDISPONIBLE` ; une écriture coupée en route donne 503 `ECRITURE_A_VERIFIER`, sans rejoué.
- **Données et voix simulées** : opérateur, rames et personnes sont fictifs ; 22 fiches d'historique et 16 questions sont simulées (les fiches commencent par « Historique simulé (O14) » ; les questions portent le champ `simulee` en base et n'affichent pas ce texte) ; les voix de Léna et d'Inès sont synthétiques ; 4 comptes fictifs seulement, aucun vrai compte.
- **Pas de limite d'essais** sur la connexion (constat O17 non corrigé, choix d'Oscar) ; les liens de scène connectent sans mot de passe tant que `HAL_DEMO_SCENES` n'est pas coupé (`0` après la finale, voir `docs/API.md`).
- **Alertes `chromadb`** : pip-audit (5) et osv-scanner (4) les signalent sur la bibliothèque. R01 les classe en faux positifs (ChromaDB est embarqué dans le processus du serveur, pas exposé en réseau) ; elles restent listées, non corrigées.
- **Machine** : prévu pour un Mac (HEIC converti par `sips`, `caffeinate` du mode direct). FFmpeg, Ollama et les modèles (plusieurs Go) sont à installer ; la première réponse de Ministral charge le modèle.
- **Périmètre** : un opérateur, un secteur de démo, pas de multi-entreprise, pas d'application native. Sources chiffrées sur l'impact : aucune dans le code ; le serveur n'invente aucun chiffre (les comptes viennent de SQL).
- Le moteur de recherche citée vient du prototype d'Oscar de septembre 2026, réécrit ici et déclaré.
