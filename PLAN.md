# PLAN.md · jalons et tâches

Une partie par personne. Chacun modifie seulement sa partie (une tâche cédée : voir `AGENTS.md`, partie 2).
Statut : « à faire » ou « fini ». « Fini » s'écrit dans la PR qui fusionne la tâche. « En cours » = une PR ouverte.
Le code d'une tâche est écrit ici avant de la commencer. Deux tâches n'ont jamais le même code.
Les jalons changent seulement avec l'accord de l'équipe.

Format d'une tâche :

```text
### J03 · Formulaire d'ajout · à faire
Bloquée par : O02 · Infos manquantes : quels champs ?
- [ ] Champs du formulaire
- [ ] Contrôle des valeurs
- [ ] Version téléphone (375 px)
```

## Jalons

- sam. 10h30 · idée choisie
- sam. 11h30 · fichiers du projet prêts, squelette qui tourne en local
- sam. 18h00 · parcours principal qui marche en local, même simulé
- dim. 07h00 · gel des fonctions
- dim. 08h00 · version battle mise en ligne (seule mise en ligne, par Oscar)
- dim. 08h30 · vidéo de secours
- dim. 12h00 · README pour le jury
- dim. 13h15 · dépôt prêt (mail avant 14h00)

## Reprise

Si un membre ne livre plus, qui reprend sa zone (décidé au lancement) : zone de Josué → à décider en équipe · zone d'Oscar → à décider en équipe · zone de Giovanni → à décider en équipe. Question posée dans le Tableau.

## Josué · interface et design

### J01 · Page de référence /design · fini
Bloquée par : DESIGN.md validé · Infos manquantes : -
- [x] Couleurs, polices, espacements de DESIGN.md (jetons dans `app/globals.css`)
- [x] Composants shadcn de base réglés (bouton et champ 48 px, carte), bandeau, badges de gravité, étiquette de source

### J04 · Coque de l'app à 4 onglets · fini
Bloquée par : J01 · Infos manquantes : -
- [x] Onglets Journal, Direct, Formation, Tendances : en bas sur téléphone, en haut sur ordinateur, fondu de 150 ms
- [x] Bandeau « Données simulées » sur chaque écran ; `/` ouvre Journal
- [x] Vérifiée à 375 et 1280 px

### J02 · Fausses données au format de docs/API.md · fini
Bloquée par : docs/API.md v1 · Infos manquantes : -
- [x] Une fausse donnée par route de `docs/API.md` v1.4, dans `frontend/lib/mocks/` (liste des cas : `README.md` du dossier)

### J05 · Direct : brief en cartes et pont vers Michel · fini
Bloquée par : J02, J04 · Infos manquantes : vraie vidéo de Michel dans `frontend/public/media/`
- [x] Heure de prise de service, période, secteur ; résumé « 3 problèmes · 1 grave » ; cartes du plus grave au moins grave, chacune avec sa source
- [x] Carte ouverte sur place : description, puis la procédure de Michel qui glisse dessous (250 ms), bouton « Ouvrir la vidéo »
- [x] Lecteur en feuille du bas, démarre à la minute, son coupé ; vidéo absente : message d'erreur
- [x] États : chargement, erreur avec « Réessayer », pont absent (carte seule), brief vide, problèmes réglés
- [x] Branché sur `getBrief` et `getSectors` (`@/lib/api`) ; fausses données par `NEXT_PUBLIC_USE_MOCKS=1`

### J07 · Fausses données de la boucle (O09) · fini
Bloquée par : O09 · Infos manquantes : -
- [x] `formation-propositions.json`, `formation-proposition-valider.json`, `formation-proposition-rejeter.json`, au format de `docs/API.md` v1.7 (partie « Boucle »)

### J06 · Journal : noter à la voix ou au texte · abandonnée, remplacée par O26 (Informer)
Bloquée par : J02, J04 · Infos manquantes : -
- [ ] Gros bouton « Noter », écoute de 20 s, transcription mot à mot, repli au clavier
- [ ] Fiche proposée, « Valider » ou « Corriger », confirmation « Noté »
- [ ] Cas de démo : Léna, 9h04, rame 63B, porte

### J08 · Formation : questions et réponses structurées · fini
Bloquée par : - · Infos manquantes : métier de la démo (questions provisoires) ; champs `etapes`, `precision`, `occasion` du contrat (prompt de zone prêt, pas envoyé)
- [x] Champ de question, 5 questions fréquentes cliquables (`frontend/lib/mocks/formation-demo.json`, un seul fichier)
- [x] Réponse structurée : phrase, étapes numérotées, encadré « Source » (senior, date ou occasion, vidéo ou page)
- [x] Question de précision à options (2 au plus), puis la réponse ; marche aussi avec la réponse actuelle sans étapes
- [x] États : vide, chargement, erreur avec « Réessayer », champ vide, « Je ne sais pas. » ; vérifiée à 375 et 1280 px

### J09 · Pages impeccables · abandonnée, remplacée par O26 et O30
Bloquée par : J05, J06, J08 · Infos manquantes : -
- [ ] États vide, chargement et erreur sur chaque écran
- [ ] Textes relus selon la voix de `DESIGN.md`
- [ ] Vérifiées à 375 et 1280 px, cibles de 48 px, focus visible

### J10 · Transitions et détails · abandonnée (gel à 07h00)
Bloquée par : J09 · Infos manquantes : -
- [ ] Animations de la partie « Motion » de `DESIGN.md`, rien au-delà de 400 ms
- [ ] Fondu seul si les animations sont réduites

### J11 · Vraies données de démo · abandonnée, remplacée par O06 et O30 (vidéo de Michel à 00:10)
Bloquée par : J10 · Infos manquantes : vraie vidéo de Michel dans `frontend/public/media/`
- [ ] Parcours complet : Léna 9h04, Quentin 19h00, Michel 12:34
- [ ] Données de test retirées

### J12 · Tests du parcours, puis mise en ligne · à faire
Bloquée par : version battle (O06) · Infos manquantes : -
- [ ] Parcours joué trois fois de suite sans accroc en local
- [ ] Lien de la version battle (Oscar, dim. 08h00) ouvert sur téléphone ; petites retouches après seulement

### J13 · Direct : Mon service (créneau de l'agent) · fini
Bloquée par : J05 · Infos manquantes : jour de la finale (`JOUR_DEMO` dans `frontend/lib/service/mon-service.ts`, fixé au 05.12)
- [x] Bouton « Mon service » dans l'en-tête du Direct, horaire en cours ; panneau arrivée et départ, bouton « Enregistrer », erreur si même heure
- [x] Brief depuis la fin du service précédent (`depuis` envoyé au serveur), filtré côté front jusqu'au départ ; défaut 19:00 à 07:00, gardé en sessionStorage ; vérifiée à 375 et 1280 px

### J17 · Interface « Un seul verre » (vitrine V2-4) sur le vrai site · abandonnée, PR #43 fermée, remplacée par O26 (PR #48)
Bloquée par : J09 · Infos manquantes : -
- [x] Jetons clairs, Instrument Sans et Fragment Mono, logo Écho, bandeau, en-tête, dock en verre (onglets et barre de chat)
- [x] Rapport, Relève et Questions (noms choisis par Josué, 19h58) en fil, branchés sur l'API ; sources en colonne (1100 px et plus) ou en fenêtre
- [x] `/tendances` renvoie à la Relève ; `DESIGN.md` réécrit ; tutoiement partout
- [x] Vue « Semaine » dans la Relève (sélecteur Service / Semaine), branchée sur `/api/metriques` ; pas de 4e onglet
- [ ] Relue par l'agent vérificateur à 1280 et 375 px, puis fusion sur le oui de Josué

### J18 · DESIGN.md conforme au mail d'Oscar de 20h14 · fini
Bloquée par : - · Infos manquantes : -
- [x] `DESIGN.md` repris par Josué (Tableau, 06.12 00h30)
- [x] Vue Semaine : dernier signalement, délai moyen, « Première semaine de données », note de calcul en pied
- [x] Sarcelle : pont, vidéo, citation, attente, clôture, boucle, rien d'autre
- [x] Comparaison complète avec V2-4 et le site : titres, tailles (rien sous 13 px), dock, barre, colonne de sources, bandeau, en-tête, pastilles, fiche, ton, textes de chantier interdits

### J19 · Plafond des questions dans DESIGN.md (prompt de zone d'Oscar, O30) · fini
Bloquée par : O29 · Infos manquantes : -
- [x] Ligne `QUESTION_TROP_LONGUE` après celle de `NOTE_TROP_LONGUE`

### J22 · HACKATHON.md et partie de Josué à jour · fini
Bloquée par : - · Infos manquantes : -
- [x] `HACKATHON.md` : direction de design, noms des onglets, gabarits vides retirés
- [x] `PLAN.md` : statuts de J06, J09 à J12 et J17

### J23 · Image d'aperçu du lien · fini
Bloquée par : - · Infos manquantes : -
- [x] `frontend/app/opengraph-image.png` (1200 × 630, logo et phrase à retenir) et son texte de remplacement ; reprise annoncée dans le Tableau

### J25 · README conforme à l'audit A01 (prompts de zone d'Oscar, 10h16 et 11h17) · fini
Bloquée par : - · Infos manquantes : -
- [x] `README.md` (cédé par Giovanni) : liens en ligne et deck, 489 et 59 tests, CybeDefend, Higgsfield et ElevenLabs, `.env.local`, lien vers `docs/TECHNIQUE-JURY.md`, phrase du prototype remplacée, pont vers Formation
- [x] `docs/captures/` : Relève avec le pont, Informer, prises sur https://echo-hal-9001.vercel.app

### X02 · Déclarer le sujet à l'organisation · fini
Bloquée par : - · Infos manquantes : -
- [x] Thème 4 inscrit sur la plateforme VCA le 05.12 à 11h20 (voir `HACKATHON.md`)

### X04 · Barème du jury dans HACKATHON.md · fini · cédée à G
Bloquée par : - · Infos manquantes : -
- [x] Grille de la finale (Tableau, Oscar, 05.12 10h58) reprise dans `HACKATHON.md`
- [x] Colonnes « Ce qui le maximise » et « Propriétaire » remplies
- [x] Ligne « BONUS : Ship Clean » (qualité du code, outils, mentoring)

### X03 · Mail de dépôt avant 14h00 · à faire
Bloquée par : version battle · Infos manquantes : -
- [ ] Mail envoyé par le chef d'équipe (art. 5.2 bis), même après une élimination (art. 6.1)

## Oscar · serveur et dépôt

Méthode : une feature à la fois, livrée de bout en bout (serveur Python, route `/api`, tests, explication écrite pour Oscar). La suivante démarre après l'explication.
Serveur Python local dans `backend/` (FastAPI, faster-whisper, Ollama avec `ministral-3:14b` et `bge-m3`, ChromaDB).
Ministral tourne peu : tests sur modèle simulé, brief et pont sans modèle de langue.

### O00 · Plan d'Oscar et contrat d'API v1.1 · fini · PR #5, #23
Bloquée par : - · Infos manquantes : -
- [x] Tâches O01 à O06 écrites ici
- [x] `docs/API.md` v1.1 : adresse du serveur Python, route `POST /api/brief/question`, dossier des vidéos

### O01 · Client de l'API et interrupteur des fausses données · fini · PR #14
Bloquée par : docs/API.md v1.1 · Infos manquantes : -
- [x] Une fonction par route de `docs/API.md`, dans `frontend/lib/api/` (import `@/lib/api`)
- [x] `NEXT_PUBLIC_USE_MOCKS=1` renvoie les fausses données de `frontend/lib/mocks/` (noms dans `docs/API.md` v1.5 ; absente : 503 `MOCK_ABSENT`)
- [x] Routes `frontend/app/api/` qui relaient vers `BACKEND_URL` (éteint : 503 `BACKEND_INDISPONIBLE`)
- [x] Preuve de bout en bout par `curl` (note vocale, fiche, résolution, brief) et explication `.vca-tmp/explications/O01.md`

### O02 · Feature Formation, avec le socle du serveur · fini · PR #7
Bloquée par : - · Infos manquantes : vraies vidéos de Michel (14h00) : les ingérer, puis vérifier le seuil avec `hal-chercher`
- [x] Socle `backend/` : uv, Python 3.12, FastAPI, route de santé, réglages, tests (34, adaptateurs simulés), job CI `backend`
- [x] Ingestion : vidéo, audio, transcription datée, morceaux, vecteurs `bge-m3`, ChromaDB (testée sur une vidéo simulée)
- [x] `POST /formation/question` : réponse citée avec la minute, ou « Je ne sais pas. »
- [x] Explication écrite pour Oscar (`.vca-tmp/explications/O02.md`)

### O03 · Feature Signaler · fini · PR #9
Bloquée par : O02 · Infos manquantes : -
- [x] `POST /signalements/transcrire` : note vocale ou texte, transcription, fiche proposée
- [x] `POST /signalements` : fiche validée, enregistrée (SQLite) et mise en vecteurs
- [x] `GET /secteurs` : liste fictive (`backend/config/secteurs.json`) ; glossaire métier optionnel
- [x] Explication écrite pour Oscar (`.vca-tmp/explications/O03.md`)

### O04 · Brief, pont et statut résolu · fini · PR #12
Bloquée par : O02, O03 · Infos manquantes : vraies vidéos de Michel : revérifier le seuil du pont (`HAL_BRIEF_BRIDGE_MAX_DISTANCE`, 0,47)
- [x] `GET /brief` : problèmes ouverts du secteur depuis `depuis` (défaut : 12 h avant), triés par gravité puis heure, chacun avec sa source
- [x] Liste `resolus` : fiches réglées sur la période, avec qui, quand et comment, jamais présentées comme un danger actuel
- [x] Pont vers la vidéo de l'expert au-dessus d'un seuil de similarité, texte à trous sans modèle de langue, sinon `null`
- [x] `PATCH /signalements/<id>` : résolu (qui, heure du serveur, comment) ou rouvert ; SQLite et vecteurs « terrain » à jour
- [x] `POST /brief/question` : question libre, réponse citée (fiches du secteur et Formation), « Je ne sais pas. » sans appeler Ministral
- [x] Secteur fictif `siege-informatique` ; `docs/API.md` v1.4 (écrite comme v1.3, renumérotée après la fusion de O08)
- [x] Pont aussi vers une interview écrite (O08) : « interview de Michel, page 2 »
- [x] Tests métier (27 du brief, 105 en tout) ; explication écrite pour Oscar (`.vca-tmp/explications/O04.md`)

### O05 · Ajouts · fini · PR #19
Bloquée par : O04 · Infos manquantes : -
- [x] `PATCH /signalements/<id>` : statut résolu (fait par O04, PR #12)
- [x] Boucle : 3 signalements proches (même secteur, même organe) donnent une fiche proposée au référent ; validée, elle entre dans Formation (« Retour terrain »)
- [x] Clôture à la voix : une réparation dictée propose « Ce message règle-t-il le problème de … ? » (`cloture_possible`), rien n'est clos sans `PATCH`
- [x] Glossaire métier pour la transcription et le modèle (Signaler, Formation, question du brief)
- [x] Relais Next.js et client typé des routes O05 : fait par O09

### O09 · Relais front des routes O05 et règle de citation · fini · PR #21
Bloquée par : O05 · Infos manquantes : -
- [x] 3 routes `/api/formation/propositions` (liste, `valider`, `rejeter`) sur le modèle de O01, avec leurs fausses données attendues
- [x] Types et fonctions dans `@/lib/api` : `getProposals`, `validateProposal`, `rejectProposal`, `nature` et `cloture_possible` du brouillon
- [x] Formation : aucune phrase sans citation, une réponse citée ne finit plus par « Je ne sais pas. » (prompt et garde, 3 tests)
- [x] Preuve de bout en bout par Next.js, base à part, 1 appel Ministral ; `docs/API.md` v1.7 ; explication `.vca-tmp/explications/O09.md`

### O06 · Enregistreur de démo et mise en ligne · à faire · PR #24, #27, #28
Bloquée par : O04, fichiers de démo de Giovanni (15h00) · Infos manquantes : URL Vercel
Fait : parties 1 et 2. Reste : sous-titres du clip et mise en ligne de dim. 08h00 (cases ouvertes plus bas).
Format décidé à 13h59 : battle en option B (mode « rejoué »), finale en option C (mode direct, O10). Tableau, commentaire 7438383305.
Partie 1 · mécanique du mode « rejoué » · fini
- [x] `hal-record` joue `backend/config/demo-scenario.json` sur le backend lancé et écrit les vraies réponses dans `frontend/lib/api/replay/` (index et un fichier par étape)
- [x] Relais à 3 modes (`ECHO_MODE` : `live`, `replay`, `auto`), en-tête `x-echo-mode`, jamais de 5xx en `replay`, fichiers inclus au déploiement Vercel
- [x] Scénario initial sur les médias de test, base à part, 5 appels Ministral ; preuve par `curl` en `replay` et `auto`, backend arrêté ; `docs/API.md` v1.8 ; explication `.vca-tmp/explications/O06.md`
Partie 2 · sur les vrais fichiers de Giovanni · fini
- [x] `hal-record` relancé sur les vrais fichiers : 2 vidéos et l'interview de Michel, 5 vraies notes (Whisper `large-v3`, glossaire) ; médias dans `frontend/public/media/`
- [x] Seuils du pont, de la boucle et de la clôture revérifiés sur les vrais contenus ; seuil de la question libre du brief passé à 0,58 ; « Je ne sais pas. » seulement si aucune phrase n'est citée ; explication `.vca-tmp/explications/O06-partie2.md`
- [x] Question libre du brief réenregistrée seule (`hal-record --only`, choix C d'Oscar) : elle cite les 3 fiches porte ; 9 appels Ministral sur 10 pour toute la partie 2
- [ ] Sous-titres du clip de 30 s de la chaîne locale
- [x] Mise en ligne (version battle), faite dim. 06.12 à 09h45 par le Chef sur demande d'Oscar : https://echo-hal-9001.vercel.app, `main` `d62aee4`, `ECHO_MODE=replay`, secret de session tiré le jour même ; liens des 4 tours et scène `depot` joués à 1280 et 390 px, 0 erreur console, 0 réponse 5xx ; deck en ligne : https://echo-deck-hal-9001.vercel.app (O39)

### T01 · Mode direct de la battle 2 et notes libres de tout métier · en cours
Bloquée par : - · Infos manquantes : -
Décision d'Oscar à 09h55 : « écrire n'importe quoi dans Informer et ça me met une fiche ». Site à part `echo-direct-hal-9001`, la production `echo-hal-9001` ne change pas. PR sans fusion : le Chef fusionne.
- [x] Mode direct lancé (serveur, tunnel, veille coupée) ; projet Vercel à part, Next.js, Node 24, `ECHO_MODE=auto` ; scènes rejouées, Formation en direct, 0 réponse 5xx sur 59
- [x] Cause : la consigne de Ministral visait la maintenance ferroviaire. Hors ferroviaire, `materiel` restait vide (5 notes sur 5) et la validation rendait 400 `CHAMP_MANQUANT`
- [x] Correctif simple : consigne pour tout métier, logiciels compris, mêmes règles contre l'invention ; `materiel` ou `organe` jamais nommé : « Non précisé », corrigeable ; majuscule initiale. Rejoué non modifié
- [x] Preuves : 11 notes réelles avant et après (6 industries, Slack, VPN, imprimante, presse, note de Léna), 494 tests ; explication `.vca-tmp/explications/T01.md`
- [ ] Après la fusion : dépôt principal à jour, `mode-direct.sh` relancé, site direct redéployé, connexion technicien et note « Slack ne marche pas » testées

### T02 · Page de connexion d'Écho et compte technicien à mot de passe simple · fini
Bloquée par : - · Infos manquantes : -
Décision d'Oscar à 10h07 (front repris, gel levé pour lui seul) : démo libre. Aucune bibliothèque, aucun crédit, aucune couleur nouvelle. PR sans fusion : le Chef fusionne.
- [x] `/connexion` : logo Écho (fichiers SVG du site), une phrase, champs `username` et `current-password`, « Se connecter », message clair si refusé, arrivée sur `/journal`, lien « Entrer en démo » en secours, bandeau « Données simulées »
- [x] Compte `technicien` (Quentin, niveau 2) : nouveau mot de passe, hash scrypt seulement dans `backend/config/comptes.json` et `frontend/lib/api/replay/comptes.json` ; les 3 autres comptes inchangés
- [x] `metadataBase` dans `frontend/app/layout.tsx` (audit A01 du Chef) : l'aperçu du lien ne vise plus localhost
- [x] Tests : `test_t02_technicien.py` (4) et `t02-connexion-technicien.test.mjs` (4), mot de passe lu dans `T02_MDP_TECHNICIEN`, jamais dans un fichier ; rejoué : connexion, saisie, arrivée sur `/journal` avec « Quentin », 1280 px et iframe de 390 px, 7 liens de scène de la battle 1, 0 erreur console, 0 réponse 5xx ; pytest 493 verts, 63 tests node verts, lint et build verts ; explication `.vca-tmp/explications/T02.md`, captures `.vca-tmp/captures-t02/`

### T03 · Démo libre en direct cohérente : ce qu'Oscar tape arrive dans le brief de Quentin · fini
Bloquée par : - · Infos manquantes : -
Constat d'Oscar à 10h44 (ordinateur de Josué) : « je tape n'importe quoi dans Informer, le brief de Quentin ne se met pas à jour, et il y a encore des trucs de rails ». Front repris par Oscar. Aucune bibliothèque, aucun crédit. PR sans fusion : le Chef fusionne.
- [x] Cause 1 : la Relève filtrait toujours sur le créneau du 05.12 (`JOUR_DEMO`). Une fiche du 06.12 tombait après le départ (06.12 7h00) : jamais affichée. Correctif : en direct (`x-echo-mode: live`), créneau du jour réel ; rejoué et fausses données inchangés (même requête). Même règle pour le brief imprimable
- [x] Cause 2 : Ministral prenait « gare de Lyon » dans le glossaire comme lieu d'une note sans lieu. Un lieu dont un mot n'est pas dans la note est vidé
- [x] Cause 3 : les chiffres de la semaine excluaient la minute en cours (« aucun signalement » au-dessus de 3 fiches). Minute en cours comptée, comme les questions ; « Non précisé » compte dans « autres »
- [x] `mode-direct.sh --vierge` : aucune fiche, question ni proposition, un seul secteur au nom neutre (« Démo libre, tous métiers »), Formation de Michel gardée ; défaut inchangé. En direct avec un vrai compte : notes de démo cachées, bandeau sans « ferroviaire »
- [x] Preuve en local (serveur Python du worktree sur base jetable, `next start` en `auto`, vrai Ministral) : connexion `technicien`, 3 notes validées (Slack 22 s, presse 7 s, porte 8 s), Relève : 3 fiches, pont seulement sous la porte, aucun mot ferroviaire non tapé, 0 erreur console, 1280 et 390 px ; rejoué : scènes `depart` et `apres-marc` identiques
- [x] Tests : pytest 515 verts, 70 tests node verts, lint et build verts ; explication `.vca-tmp/explications/T03.md`, captures `.vca-tmp/captures-t03/`
- [ ] Après la fusion : le Chef relance `mode-direct.sh --vierge` et redéploie le site direct

### O38 · Plein écran de la vidéo de Michel : on la voit en entier · en cours
Bloquée par : - · Infos manquantes : -
Front repris par Oscar. Demande d'Oscar à 09h01 : « ça zoome trop ». Aucune bibliothèque, aucun crédit, aucune couleur nouvelle. PR sans fusion : le Chef fusionne.
- [x] Cause : la vidéo portrait 720 × 1280 gardait `object-cover` en plein écran, donc l'écran paysage la recadrait. En plein écran (`:fullscreen` et `:-webkit-full-screen` pour Safari), `object-contain` et plus de limite de taille : vidéo entière, centrée, bandes sur les côtés (`source.tsx`) ; hors plein écran, rien ne change
- [x] Preuves : rejoué, scène `boucle`, clic sur la citation « Michel · portes », `requestFullscreen()` : `objectFit` = `contain` (1280 × 800), `cover` avant et après la sortie, 0 erreur console ; lint, build et 59 tests node verts ; explication `.vca-tmp/explications/O38.md`

### O37 · Deux gestes de la démo plus fluides · en cours
Bloquée par : - · Infos manquantes : -
Front repris par Oscar (oui du 06.12 à 08h50, gel levé pour lui seul). Aucune bibliothèque, aucun crédit, aucune couleur nouvelle.
- [x] Formation : un clic sur une citation vidéo ouvre la source et lance la vidéo à la seconde citée, avec le son ; si le navigateur refuse (`NotAllowedError`), elle part son coupé avec un bouton « Activer le son » ; la vignette sans visage reste tant que la vidéo n'est pas lancée (`source.tsx`)
- [x] Relève, « C'est réglé » : la carte montre 1,5 s une coche et « Validé à l'instant », puis rejoint « Réglé » (`brief-direct.tsx`)
- [x] Preuves : rejoué, `video.paused === false`, `muted === false`, `currentTime` 11,2 s (1280 px) et 11,4 s (iframe de 390 px) 1,5 s après le clic ; repli `NotAllowedError` joué (son coupé, bouton « Activer le son », son rendu au clic) ; 4 tours de la battle 1 joués avec leurs gestes (dictées de démo de Léna et Marc, Valider, questions de secours, Camille, Nadia, C'est réglé) à 1280 et en iframe de 390 px, 0 erreur console, 0 réponse 5xx ; lint, build et 11 tests node verts, après fusion de #70, #67, #71, #73 ; explication `.vca-tmp/explications/O37.md`

### O35 · Défauts du front relevés par Josué (liste de 06h52, issue 1) · fini
Bloquée par : - · Infos manquantes : -
Oui d'Oscar à 07h40 (gel levé pour lui seul). Style actuel de `main`, rien repris de `josue/J21-sarcelle`. Aucune bibliothèque, aucun crédit, aucune couleur nouvelle. PR sans fusion : le Chef fusionne vers 11h00.
- [x] 1 · Semaine : le titre dit « Voie 11 : 7 des 8 portes de la semaine », les barres comptent 8 portes ; chaque chiffre égale ce qu'il compte (`semaine.tsx`)
- [x] 2 · Accord « 2 ouvertes, 6 réglées » selon l'organe (`semaine.tsx`)
- [x] 3 · Relève : le pont entier sur la première fiche d'une même source, une ligne qui renvoie à elle sur les suivantes (`brief-direct.tsx`)
- [x] 4 · Pages 404 et d'erreur en français (`app/not-found.tsx`, `app/error.tsx`)
- [x] 5 · Un élément amené au focus garde 28 px au-dessus du dock, comme le contenu (`globals.css`)
- [x] 6 · Panneau « Paramètres » renommé « Compte » (`menu-compte.tsx`)
- [ ] 7 · écarté : à 390 x 844 la première fiche et l'alerte « Problème qui revient » sont déjà à l'écran ; plus haut sur un écran plus court exigerait de déplacer l'alerte ou les boutons du brief
- [ ] À faire après O33 (PR #67) : tout ce qui touche `source.tsx`, `formation.tsx` ; hors périmètre : zoom, couleurs, polices, animations, dock
- [x] Battle 1 rejouée (9 liens, 8 gestes, 1280 et 390 px) : 0 erreur console, 0 réponse 5xx ; 42 tests node, lint et build verts ; explication `.vca-tmp/explications/O35.md`

### O32 · Expiration des savoirs et dépôt de sources, côté serveur et relais · fini · PR #70 (fusion par le Chef après 11h00)
Bloquée par : - · Infos manquantes : - · Oui d'Oscar à 07h00 (gel levé pour Oscar seul). PR sans fusion : le Chef fusionne après 11h00. L'interface est la tâche O33.
- [x] Statut de chaque source Formation (`en_vigueur`, `a_revoir`, `remplacee`, `retiree`), `revoir_le`, `motif`, `remplace_par`, dans les métadonnées ChromaDB, sans réindexer ; recherche sans les sources remplacées ou retirées, filtre dans la requête comme le niveau
- [x] « À revoir » : date de revue passée (calcul à la lecture) ou proposition de la boucle validée (source citée par le pont, motif « Retour terrain validé le 06.12 : 3 signalements »)
- [x] Sources citées (Formation, pont, question du brief) : `statut`, `avertissement`, `remplace`, absents en vigueur
- [x] Routes niveau 3 `GET`, `PATCH`, `POST /formation/sources` (PDF, `.txt`, `.md`, 4 Mio ; type lu dans le contenu ; nom tiré au hasard ; vidéo et audio 415) ; relais Next, client typé, fausses données, rejoué ; scène `depot` et document fictif `backend/demo/procedure-porte-v2.md`
- [x] Ajout du Chef (oui d'Oscar 07h18, point 25 de Josué) : extrait coupé à la fin de la dernière phrase complète ; pont de `brief-gare`, `brief-gare-apres`, `brief-gare-boucle` réécrit
- [x] `docs/API.md` v1.24 ; 487 pytest, 56 tests node, ruff, lint et build verts ; explication `.vca-tmp/explications/O32.md`
- [x] Battle 1 rejouée, build de production, `main` `8d35cd3` (après O34) contre branche, un build à la fois, 9 liens des 4 tours à 1280 et 390 px : 18 textes sur 18 identiques hors extraits du pont (coupe demandée), 0 erreur, 0 réponse 5xx ; `/api/demo` ne change que par la scène `depot` ajoutée, `/api/brief` que par ses extraits (6 scènes vérifiées)
- [ ] Sonar local aux règles de Regis : sauté sur décision du Chef (disque plein, Docker tombé à 07h40), mesure par le Chef à l'intégration de 11h00
- [ ] À faire après le hackathon (CodeRabbit, PR #70, 3 remarques « Heavy lift », réponses sur GitHub) : (1) reprise après échec partiel de `flag_for_review` après la décision (`loop.py`) ; (2) course entre `flag_for_review` et un PATCH ou un dépôt, un seul verrou ou une écriture atomique (`sources.py`) ; (3) fin de remplacement reprenable après l'ingestion (`sources.py`), sans créer deux versions actives

### O34 · Plus aucune vidéo de formation dans la Relève · fini
Bloquée par : - · Infos manquantes : -
Décision d'Oscar, 06.12 à 07h13 : « pour l'onglet relève enlève la vidéo, je trouve pas pertinent le fait qu'il y ait des vidéos de formation dans cet onglet ». Front seulement, aucune bibliothèque, aucun crédit, aucune couleur nouvelle.
- [x] `/direct` (Service, Semaine, réponses de « Question sur la journée ») : plus de lecteur, plus de vignette vidéo, la colonne ne s'ouvre plus d'elle-même sur la vidéo de Michel (`source-releve.tsx`, `brief-direct.tsx`, `semaine.tsx`)
- [x] Le pont garde son texte ; la citation vidéo devient « Vidéo de Michel, 00:10 · voir dans Formation », lien vers `/formation` (Formation ne lit pas d'adresse de source). Fiches et photos du terrain, et Formation, inchangées
- [x] Battle 1 rejouée (9 liens, 1280 et 390 px, build de production, avant contre après) : seul écart, la vidéo absente de la Relève ; 0 erreur console, 0 réponse 5xx ; 42 tests node, lint et build verts ; explication `.vca-tmp/explications/O34.md`

### O36 · Nouvelle vidéo de Michel sur les portes (version de Giovanni) · fini
Bloquée par : - · Infos manquantes : -
Demande d'Oscar, 06.12 à 08h39 : remplacer la vidéo de Michel par la « Version finale » de Giovanni (mail de 08h37), générée avec Higgsfield, voix et synchro des lèvres de Giovanni, 51 s.
- [x] `frontend/public/media/michel-portes.mp4` remplacé : format portrait 720 × 1280, celui du cadre du lecteur (300/530), donc plus de recadrage ; recompressé de 23,5 à 7,4 Mo (H.264, démarrage rapide)
- [x] Minutage vérifié par Whisper (`small`) sur les deux vidéos : à 00:10, « La porte ne se verrouille plus » ; à 00:36, « En hiver, ce capteur peut aussi givrer » ; la phrase citée à 00:40 arrive 3 s plus tard (00:43). Index et rejoué inchangés : même texte, même ordre
- [ ] Usage de l'IA pour cette vidéo à dire dans le README (zone de Josué) : prompt de zone

### R02 · Roadmap Regis (audit d'entraînement, 4,7/100) · fini · PR #62
Bloquée par : R01, O30, J19 (PR #54 à #57) · Infos manquantes : -
Roadmap du mail de Josué (06.12, 00h48). Agent de nuit. Aucune bibliothèque, aucun crédit ; seuils, pont, boucle et réponses rejouées inchangés.
- [x] Points 1 à 14 corrigés dans l'ordre, un commit par point ; chromadb : faux positif rédigé (client embarqué seul, aucune version corrigée), test garde
- [x] SonarQube 26.12 en conteneur `--network none`, profils alignés sur Regis : 63 constats avant, 13 après (`python:S6663`, faux positif hors roadmap) ; 0 constat dans les tests
- [x] Équivalence prouvée : 3 603 requêtes rejouées, 60 000 textes de citations, 15 000 en-têtes JPEG, OpenAPI identique à `2ec0000` ; 440 tests backend, 42 tests node, lint et build verts
- [x] Battle 1 rejouée, build de production, 9 liens des 4 tours à 1280 et 390 px : textes identiques à `2ec0000` (18 sur 18), 0 erreur, 0 réponse 5xx ; explication `.vca-tmp/explications/R02.md`

### O33 · Interface discrète de l'expiration des savoirs et du dépôt de sources · en cours · PR ouverte, sans fusion
Bloquée par : O32 (routes `/api/formation/sources`, côté serveur) · Infos manquantes : -
Front repris par Oscar (gel levé pour lui seul, 07h00). Consigne : ne pas alourdir l'écran. Aucun crédit, aucun déploiement, aucun mail.
- [x] Carte de source : badge « À revoir » (jeton `moyenne`, déjà dans `DESIGN.md`), avertissement sur une ligne, « Remplace : <titre> »
- [x] Niveau 3 seulement : « Sources · 1 à revoir » (texte, fin du chapeau) ; panneau latéral, feuille du bas sur téléphone ; « À revoir » (Garder, Remplacer, Retirer en deux appuis) puis « Déposer » (« Options » repliées), étape « Vérifier » puis « Publier » ; 413, 415 et 403 dits en clair
- [x] Fausses données `frontend/lib/mocks/formation-sources.json` ; seule couture : `frontend/lib/formation/sources.ts` (ni `lib/api/` ni `app/api/` touchés)
- [ ] Après la fusion d'O32 : `git merge origin/main`, brancher les trois fonctions de `sources.ts` sur `lib/api/`, tester la scène `depot`
- [ ] Sonar local aux règles de Regis : non lancé (scripts du worktree R02 disparus, conteneur arrêté)

### O31 · Dépôt prêt pour l'envoi au jury, côté zone d'Oscar · fini · PR #63
Bloquée par : R01, O30 · Infos manquantes : -
Documentation seulement, aucun code changé, aucun crédit, aucun déploiement, aucun mail. Relu à 06h30 le dim. 06.12 sur `main` (3542e4e).
- [x] `backend/README.md` : ce que fait le serveur, architecture, IA 100 % locale et ce qui sort de la machine (rejoué, direct, tunnel), lancement en une commande, tests (440 pytest, 42 tests node), audits, limites honnêtes
- [x] `docs/API.md` v1.23 relu contre le code (17 routes Python, 21 routes du relais) ; deux codes d'erreur ajoutés (`VERIFICATION_DIRECT_INDISPONIBLE`, `REPONSE_ILLISIBLE`)
- [x] Partie d'Oscar de ce fichier : numéro de PR sur chaque tâche O et R ; statuts d'O06, O10 et O11 ramenés à « à faire » ou « fini », avec ce qui reste dit dans le bloc. Aucune tâche F dans ce plan. R02 (PR #62) fusionnée pendant la tâche : statut mis à "fini", contenu repris tel quel
- [x] Preuves : gitleaks 8.28.0 `--network none`, 0 secret dans l'arbre et dans 223 commits ; aucun fichier temporaire suivi (`.vca-tmp/`, `.env*` ignorés) ; `uv --directory backend run pytest` 427 verts ; `node scripts/verifier.mjs` vert
- [x] Relecture CodeRabbit de la PR #63 : 6 remarques réelles corrigées dans la PR #65 (seuil de distance, champ `calcul`, consigne photo, marqueurs simulés, bascule du rejoué, statuts du plan, `REPONSE_ILLISIBLE`)
- [x] Relecture des autres zones : écarts postés au Tableau en prompts de zone (README racine absent, `PROJET.md`, `docs/DEMO.md`, `QUESTIONS-JURY.md`, `HACKATHON.md`) ; message « Dépôt prêt pour l'envoi » au Tableau ; explication `.vca-tmp/explications/O31.md`

### O30 · Corrections du front relevées par Josué, nettoyage avant Regis · fini · PR #56
Bloquée par : R01 (PR #54) · Infos manquantes : -
Relecture de Josué de 00h07 (vérificateur, 6/10) ; ses points 1, 2 et 4 venaient des fausses données. Zone front reprise par Oscar. Aucune bibliothèque, aucun crédit ; pont, boucle et réponses rejouées inchangés.
- [x] Fausses données alignées sur le rejoué : vidéo de Michel à 00:10 avec l'extrait, plus de « (vidéo provisoire) » ni de fiche « Rame 41A, porte <B> & quai 2 » ; question inconnue : « Je ne sais pas. » (Formation et Relève)
- [x] Vue Semaine : après « C'est réglé », porte 3 ouverts puis 2, comme le Service, en rejoué et en fausses données (`lib/hal/semaine.ts`, mêmes comptes que le serveur)
- [x] À 1280 x 800 et 1280 x 720, la colonne Source s'arrête 28 px au-dessus du dock (règle de J18) ; captures à 390 px
- [x] Tutoiement partout ; un seul nom selon le mode (Léna sur Informer et Quentin ailleurs, « Session de démo », compte connecté) ; plus de « Sans compte » ni « Démo N1 »
- [x] R01 option B : `.gitleaksignore` (6 empreintes), gitleaks `--network none` sur 147 commits : 6 alertes sans, 0 avec ; option H : `components/ui/card.tsx` supprimé (0 import, oui d'Oscar)
- [x] `DESIGN.md`, repris par Josué à 00h30 : ligne `QUESTION_TROP_LONGUE` demandée par prompt de zone (Tableau, 00h50, choix A du Chef) ; navigateur, build de production : rejoué 31 sur 31 (dont 20 liens de scène de la battle 1), fausses données 9 sur 9 ; explication `.vca-tmp/explications/O30.md`

### R01 · Pré-audit qualité Regis · fini · PR #53, #54
Bloquée par : O29 (PR #52) · Infos manquantes : -
Atelier « Vibe code, ship clean » (Diag n'Grow, 05.12 17h00). Outils déterministes en local ; rien envoyé à Regis ; gitleaks en `--network none`. Aucun crédit.
- [x] Pré-audit sur `37244f6` : npm audit, pip-audit, osv-scanner, gitleaks (historique et arbre), jscpd, ruff, radon, Bandit, ESLint, knip, vulture
- [x] pytest 8.4.2 → 9.2.0 (PYSEC-2026-1845, groupe dev seulement), PR #53 à part (version majeure) ; 422 tests verts
- [x] Constantes de test tirées au lancement : gitleaks, arbre courant 3 → 0 ; CI : tests du relais (32 tests node) et `ruff check` ; B023 et PLW2901 figés par `test_qualite_r01.py` ; FastAPI 0.165.2 ; 3 clones de test en moins
- [x] Oui d'Oscar (00h01) : 6 fichiers morts supprimés, 0 référence ; Tailwind 4.3.5 écarté (sélecteurs des écrans réécrits) ; `docs/API.md` v1.22 datée sam. 23h55
- [x] Faux positifs (chromadb embarqué, gitleaks d'historique, Bandit, B008, SIM118, knip) et options A à H chiffrées ; mode d'emploi `.vca-tmp/explications/R01.md` du worktree R01, script `.vca-tmp/r01/mesurer.sh`

### O29 · Troisième audit de sécurité avec CybeDefend · fini · PR #52
Bloquée par : O17, PR #42, O23 à O28 · Infos manquantes : -
Demande d'Oscar à 23h25, pour le bonus Ship Clean. Rien envoyé à CybeDefend (aucun compte, aucun `--upload`, `--network none`). Aucune bibliothèque, aucun crédit.
- [x] Scan opengrep 1.0.0 (même image, même digest, script d'O17) sur `backend/` et `frontend/` : 0 alerte avant (347423d, 121 fichiers lus), 0 après (020b3b1, 128) ; témoin piégé exprès : 5 alertes sur 5
- [x] Relecture à la main de la PR #42 et d'O23 à O28 ; O27 : 0 requête vers Python sur 25 routes, en `auto` et en `live`
- [x] Corrigé (oui d'Oscar à 23h46) : heure hors des années 2000 à 2100 (500 devenu 400, ou heure du serveur pour le `PATCH`) ; scène mal encodée (500 devenu 404) ; « Entrer en démo » envoyé par un autre site (403 `ORIGINE_REFUSEE`) ; question de plus de 500 caractères (`QUESTION_TROP_LONGUE`, message dans la barre du dock de Formation et de Relève)
- [x] Tests `test_securite_o29.py` (13) et `o29-securite.test.mjs` (12), qui échouaient avant ; `docs/API.md` v1.22 (dont `resolution.le` depuis O27) ; explication `.vca-tmp/explications/O29.md`

### O28 · Front : « Entrer en démo », « Voir mon brief », « C'est réglé » · fini · PR #51
Bloquée par : O27 (`loginDemo`, heure de Marc) · Infos manquantes : -
Décision d'Oscar à 22h35. Zone front reprise par Oscar. Aucune bibliothèque, aucun appel à une IA, aucun crédit.
- [x] « Entrer en démo » sur l'écran de connexion de Relève et dans le menu du compte : sans mot de passe, `loginDemo()` (`POST /api/auth/demo`, session limitée au rejoué) ; aucun compte précis, une personne par feature
- [x] « Voir mon brief » remplace « Écouter » (voix du navigateur retirée) : page A4 `/brief` (ouverts par gravité, réglés avec qui et quand, pont vers Michel, sources numérotées, « Enregistrer en PDF ») ; en rejoué, le PDF de l'état de la démo (`frontend/public/briefs/`, avant et après Marc) choisi par `getDemoState()`, imprimé par Chrome sans fenêtre (`frontend/scripts/briefs-demo.mjs`)
- [x] « C'est réglé » sur chaque carte ouverte : confirmation dans la carte, `PATCH` statut `resolu`, la carte passe dans « Réglé » ; en rejoué, seule la fiche dont la réparation est enregistrée (Léna, 9h04) le porte : étape `resolu`
- [x] Après O27 (PR #50) : `loginDemo()` d'O27, menu « Démo » pour la session de démo, PDF « après Marc » réimprimé (« Réglé à 14h10 par Marc »)
- [x] Navigateur, build de production en rejoué, 390 et 1280 px : 12 contrôles sur 12 ; liens de scène des 4 tours : 10 sur 10, aucun 5xx ; captures `.vca-tmp/captures-o28/` ; explication `.vca-tmp/explications/O28.md` (worktree O28)
- [x] Décision d'Oscar à 23h16 : plus d'heure de validation pour « Retour terrain · Porte » (« Validée par Nadia, le 05/12 ») ; aucune heure de validation ni de source à l'écran de Formation, vérifié à 390 et 1280 px
- [x] Prompt de zone pour Giovanni : « brief lu à voix haute » dans `PROJET.md` et `docs/DEMO.md` (Tableau)

### O20 · Répétition générale et tunnel en battle 1 · fini · PR #49
Bloquée par : O26, PR #42 · Infos manquantes : choix d'Oscar entre les options du verdict (Tableau)
Build de production (`next start`), profils de navigateur neufs (Playwright). Aucun crédit, aucun déploiement. Tunnel ngrok ouvert de 21h58 à 22h10.
- [x] Direct local (backend, Ollama) : parcours de la battle 1, 11 étapes sur 11, 53 s ; Ministral 17 s (Léna), 11 s (Marc), 18 s (Formation)
- [x] Rejoué : 4 tours de liens de scène, 10 sur 10 à 1280 et 390 px ; battle 1, 11 sur 11, 3,5 s ; aucun 5xx ; lien `/tendances` remplacé par `/direct?vue=semaine`
- [x] `auto` par le tunnel : connecté, 11 sur 11, 50,6 s ; serveur arrêté en plein parcours, 6 étapes rejouées ; sans connexion, 401 `CONNEXION_REQUISE` et 7 liens de scène sur 10 bloqués
- [x] Verdict « tunnel en battle 1 : non en l'état », options chiffrées dans le Tableau ; `docs/API.md` v1.20 (mise en ligne après la PR #42) ; explication `.vca-tmp/explications/O20.md` (worktree O20), captures `.vca-tmp/captures-o20/`

### O27 · Heure de réparation, direct partiel B, connexion démo · fini · PR #50
Bloquée par : O20 (PR #49, option B décidée par Oscar) · Infos manquantes : -
Côté serveur et relais seulement ; le front (boutons « Entrer en démo », « Voir mon brief », « C'est réglé ») est fait par O28. 0 appel Ministral, bge-m3 seul, aucun crédit, aucun tunnel.
- [x] Heure de Marc : champ facultatif `heure` du `PATCH /signalements/<id>` (heure dite dans la note si entre la fiche et maintenant, sinon heure du serveur) ; « Réglé à 14h10 par Marc » au lieu de 15h54 ; tests `test_o27.py`
- [x] Rejoués refaits (`hal-record --only`, copie de `demo-data-o14` en scène `depart`) : `signalement-resolu`, `brief-gare-apres`, `brief-gare-boucle`, `metriques-gare-apres`, `propositions`, `proposition-valider`, `propositions-toutes` ; `formation-question` gardé (Ministral)
- [x] Option B en `auto` : 401 `CONNEXION_REQUISE` sans session rejoué (`x-echo-repli: connexion`), Formation en direct sans connexion ; session rejouée jamais envoyée au serveur Python, même en `live`
- [x] `POST /api/auth/demo` et `loginDemo()` : session sans compte (`demo: true`), une personne par fonction ; tests du relais `frontend/app/api/_lib/o27-acces-demo.test.mjs` (0 requête vers Python en `auto` et `live`) ; `docs/API.md` v1.21

### O26 · Front d'Écho fidèle à la vitrine V2-4 · fini · PR #48
Bloquée par : J17 (PR #43), O25 · Infos manquantes : -
Zone front reprise par Oscar à 21h05 (Tableau). Part de la tête de la PR #43 de Josué, qu'elle remplace. Aucune bibliothèque, 0 appel Ministral, aucun crédit.
- [x] Rendu de V2-4 : un seul verre (le dock, recette exacte), cartes plates, jetons, polices, logo E1 ; onglets Informer, Formation, Relève (routes inchangées) ; sources en colonne, vidéo de Michel par défaut ; vignettes et lecteur à cadre neutre, lecture à la minute citée
- [x] Parcours en `replay` et en fausses données : notes de démo de Léna et Marc sans micro, fiche validée, Relève de 19h00 avec le pont et la vidéo à 00:10, clôture par Marc, vue Semaine (bloc questions titré par `sans_reponse`, « Demander un enregistrement »), Formation citée, « Je ne sais pas. », niveaux par scènes, boucle ; 6 liens de scène testés
- [x] Codes `NOTE_TROP_LONGUE` et `PHOTO_TROP_GRANDE`, connexion de la PR #42, bandeau ; O25 : badge `calcul`, `extrait` sous chaque source ; restes de la PR #43 corrigés ; `DESIGN.md` à jour
- [x] Lint et build OK, aucun débordement à 390 px ; captures côte à côte dans `.vca-tmp/captures-o26/` ; explication `.vca-tmp/explications/O26.md`

### O25 · Savoir à enregistrer, calcul local, extrait cité · fini · PR #47
Bloquée par : O23 · Infos manquantes : -
Thème « IA frugale, éthique, souveraine ». 9 appels Ministral (+1 jeté) sur une copie de `demo-data-o14`. Aucune bibliothèque.
- [x] `calcul` sur Formation, question du brief et `transcrire` : `local`, `ia_externe: false`, modèles vraiment appelés (adaptateurs mesurés), `duree_ms`, `mesure` ; « Je ne sais pas. » sans Ministral : `bge-m3` seul
- [x] `extrait` de chaque Source (280 caractères, mots exacts, `…` aux coupes), pont du brief compris ; fenêtre choisie sans modèle
- [x] `POST` et `GET /formation/demandes` (201, 200 si déjà demandé, `THEME_INCONNU`, compte exigé en direct) ; relais, `requestRecording`, `getRecordingRequests`, types, fausses données ; rejoué par cookie `hal_demandes`
- [x] Réenregistré : demandes (5 thèmes), réponses au même sens ; 8 fichiers gardés anciens (sens, citations ou texte dégradé, ou comptes requis), listés dans la PR ; `docs/API.md` v1.19 ; explication `.vca-tmp/explications/O25.md`

### O24 · Plafonds des notes vocales et des photos, alertes Bandit · fini · PR #45
Bloquée par : O11, O17 · Infos manquantes : -
D'après le mail de Giovanni de 20h27, pour le bonus Ship Clean. Aucune bibliothèque nouvelle, 0 appel Ministral.
- [x] Note vocale : 120 s au plus (`HAL_AUDIO_NOTE_MAX_SECONDS`), ffmpeg coupé à 121 s (`-t`), durée mesurée sur le son décodé ; erreur `NOTE_TROP_LONGUE` ; Formation sans limite
- [x] Photo : 50 millions de pixels au plus (`HAL_PHOTO_MAX_PIXELS`), lus dans l'en-tête PNG ou JPEG, ou par `sips -g` (HEIC), avant `sips` et FFmpeg ; erreur `PHOTO_TROP_GRANDE`
- [x] Tests `test_plafonds_o24.py` : plafonds abaissés, sous la limite et juste au-dessus, audio WAV et MP3, PNG, JPEG, HEIC
- [x] Bandit local avant et après : MD5 des tests en `usedforsecurity=False`, `/tmp` remplacé par `tmp_path`, chemin complet de ffmpeg ; `docs/API.md` v1.18 ; explication `.vca-tmp/explications/O24.md`

### O16 · Scènes de démo · fini · PR #38
Bloquée par : O12, O14, O15 · Infos manquantes : -
Décision d'Oscar à 16h06 : 3 à 4 battles devant le même jury, un angle par tour. 2 appels Ministral sur 3 permis. Aucune bibliothèque, aucun écran.
- [x] `GET /api/demo/scene/<nom>?vers=` : `depart`, `apres-lena`, `apres-marc`, `boucle`, `stagiaire`, `referent` ; cookies `hal_demo` et `hal_session`, puis 303 relative ; `vers` limité au site
- [x] Étape `boucle` du cookie (aussi posée par la validation) ; `GET /api/demo` rend la scène courante et la liste ; coupure `HAL_DEMO_SCENES=0`
- [x] Réenregistré sur une copie de `demo-data-o14` (`hal-record --only`) : proposition sans puis avec la solution de Marc, réponse porte sans puis avec « Retour terrain », propositions après validation, brief à l'étape boucle
- [x] Preuve curl, backend arrêté, `replay` : 6 scènes, 2e visiteur au départ, validation qui pose `boucle`, garde-fous ; `auto` vérifié
- [x] `docs/API.md` v1.14 ; explication `.vca-tmp/explications/O16.md`

### O17 · Nouvel audit de sécurité · fini · PR #39
Bloquée par : O07, O11, O14, O15, O16 · Infos manquantes : -
Décision d'Oscar à 16h06, pour le bonus Ship Clean. Rien envoyé à CybeDefend ni à RTK. Aucune bibliothèque nouvelle.
- [x] Scan CybeDefend opengrep 1.0.0 (même script et même image qu'O07, `--network none`) : 0 alerte avant (120a24a), 0 après (cec6a88) ; 43 fichiers Python lus, 63 en forçant les tests
- [x] Relecture à la main : connexion, photo, métriques, relais, scènes O16 ; 10 constats classés par gravité
- [x] Corrigé : cookie non ASCII qui donnait 500 ; compte inconnu refusé sans scrypt (énumération par le temps), côté Python et relais rejoué ; 6 tests dans `test_security_o17.py`
- [x] Signalé, non corrigé (choix d'Oscar) : scène `referent` connectée sans mot de passe, à couper par `HAL_DEMO_SCENES=0` hors battles ; pas de limite d'essais ; `HAL_SESSION_SECURE_COOKIE=1` sur Vercel
- [x] RTK sur 273 tests : 1 867 → 28 octets (98,50 %) ; explication `.vca-tmp/explications/O17.md`

### O23 · Compteur des questions posées · fini · PR #44, #46
Bloquée par : O14 · Infos manquantes : -
Demande de Josué pour la vue « Semaine » de Relève : un vrai compteur à la place du bloc « Questions les plus posées » inventé. 0 appel Ministral.
- [x] Chaque question de `POST /formation/question` et `POST /brief/question` gardée dans SQLite (`questions_posees`) : texte, thème, heure, route, secteur, niveau, `sait` ; aucun nom ni compte
- [x] Champ facultatif `questions` de `GET /metriques` : `total`, `sans_reponse`, `simulees`, 5 thèmes ; thème sans IA (organes signalés, puis glossaire, sinon « autre ») ; « pantographe » ajouté au glossaire ; tests `test_questions_o23.py`
- [x] `hal-historique` : 16 questions simulées (portes voie 11, clim, pantographe sans réponse) ; ajoutées seules sur une base O14 ; réparé depuis la PR #42 (client local)
- [x] `metriques-gare` et `-apres` réenregistrés sur une copie de `demo-data-o14` ; `docs/API.md` v1.17, types, fausse donnée `metriques.json`
- [x] Cohérence (oui d'Oscar 20h37) : clim (disjoncteur) et frein de parking 62B passent à `sait=true` ; 5 sans réponse ; rejoués refaits à 20h36

### O19 · Durcissement avant la mise en ligne · fini · PR #40
Bloquée par : O15, O16, O17 · Infos manquantes : -
Décision d'Oscar à 16h57 sur les constats 3, 5 et 6 d'O17. Aucune bibliothèque nouvelle, 0 appel Ministral.
- [x] Scènes de démo gardées en `replay` et `auto` ; coupées par `HAL_DEMO_SCENES=0` (404 `SCENES_INDISPONIBLES`), preuve `curl`
- [x] 4 mots de passe de démo aléatoires (32 caractères, `secrets`), hachés scrypt dans `comptes.json` et sa copie du relais ; anciens refusés (401), nouveaux acceptés en `replay` et en `live` ; en clair hors Git seulement
- [x] Cookie `hal_session` `Secure` en HTTPS (`x-forwarded-proto`), Python et relais ; `HAL_SESSION_SECURE_COOKIE=1` force, `0` coupe ; HTTP local inchangé ; tests `test_secure_cookie_o19.py`
- [x] `docs/API.md` v1.15, partie « Mise en ligne (Vercel) » : variables de dim. 08h00 et ce qu'on coupe après la finale ; `frontend/.env.example` à jour

### O18 · Marge du pont · fini · PR #37
Bloquée par : O04, O13, O14 · Infos manquantes : -
Signalé par O13 à 15h30 (Léo à 0,471 pour un seuil de 0,47), décision d'Oscar à 16h06. 0 appel Ministral, aucun réenregistrement.
- [x] Distances mesurées sur une copie de `demo-data-o14` : Léna 0,352, Sami 0,313, Inès 0,337 ; Léo 0,519 ; « Slack ne fonctionne pas » 0,581 ; 22 fiches d'historique
- [x] Cause : Léo à 0,472 de la fiche « Retour terrain · Porte » validée (mots génériques de panne), reproduite sur une seconde copie
- [x] Règle : une fiche « Retour terrain » sert de pont seulement à un signalement du même organe ; seuil `HAL_BRIEF_BRIDGE_MAX_DISTANCE` 0,47 → 0,42 (marge 0,068 et 0,099 sur la démo)
- [x] `test_thresholds.py` mis à jour, test de la règle dans `test_loop.py` ; ponts identiques aux enregistrements ; explication `O18.md`

### O14 · Métriques des signalements · fini · PR #35
Bloquée par : O04, O12 · Infos manquantes : -
Demande d'Oscar à 15h30 (« 7 problèmes de porte sur la voie 11 cette semaine »). Choix du Chef : 5 portes voie 11 dans l'historique, + Léna et Inès = 7. 0 appel Ministral.
- [x] `GET /metriques` : comptes SQL constants par organe, matériel et lieu, ouverts et réglés, période précédente, problèmes qui reviennent, temps moyen de résolution ; 7 jours par défaut, Europe/Paris
- [x] Lieu, matériel et organe normalisés sans IA (« Gare de Lyon, voie 11 » donne « voie 11 »)
- [x] Ligne `metriques` du brief ; relais `/api/metriques`, `getMetrics()`, types ; rejoué `metriques-gare` et `-apres` (cookie)
- [x] `hal-historique` : 22 fiches simulées par `POST /signalements`, avant 6h ; 5 portes de pannes différentes, au-dessus du seuil de la boucle (bge-m3, 0,418 au plus près) ; `hal-record --only` accepte une étape nouvelle
- [x] Base de démo refaite (celle d'O13 effacée avec son worktree) ; briefs et métriques réenregistrés ; `docs/API.md` v1.13

### O15 · Connexion et niveaux d'accès · fini · PR #33
Bloquée par : O02, O06, O12 · Infos manquantes : -
Demande d'Oscar à 15h30. 3 appels Ministral sur 4 permis. Aucune bibliothèque nouvelle.
- [x] 4 comptes fictifs (stagiaire 1, technicien 2, référent 3, admin) dans `backend/config/comptes.json`, hashes scrypt ; mots de passe hors Git
- [x] `POST /auth/connexion`, `POST /auth/deconnexion`, `GET /auth/moi` ; cookie `hal_session` signé HMAC, `HttpOnly`, `SameSite=Lax`
- [x] `niveau` sur chaque morceau Formation (`hal-ingest --niveau`, « Retour terrain » au niveau 1) ; filtre `where` dans ChromaDB pour Formation, pont et question du brief
- [x] Document simulé « Formation cybersécurité interne » au niveau 3 : « Je ne sais pas. » à la stagiaire, réponse citée à la référente
- [x] Relais `frontend/app/api/auth/`, `login()`, `logout()`, `getSession()` ; mode rejoué : connexion sans Python, réponse du niveau connecté
- [x] Tests (stagiaire, admin, mauvais mot de passe, cookie falsifié, déconnexion) ; `docs/API.md` v1.12 ; explication `.vca-tmp/explications/O15.md`

### O13 · Voix de synthèse et Whisper large-v3 · fini · PR #30
Bloquée par : O06, O12 · Infos manquantes : -
Décisions d'Oscar : 15h14 (large-v3), puis 15h18 (deux réglages). Clôture A validée par le Chef. 8 appels Ministral, autorisés.
- [x] Whisper en deux réglages : notes de terrain `small` (note de 19,5 s en 3,0 s), ingestion `large-v3` (16 à 18 s sur la même note) ; README et tests
- [x] Scénario : Léna et Inès en voix de synthèse ElevenLabs (à annoncer au jury) ; étape « difficile tenu » `transcrire-lena-gare`, transcrite, jamais validée, hors index
- [x] Clôture : la plus ancienne fiche ouverte du même problème (Léna avant Inès) ; `docs/API.md` v1.11
- [x] Base refaite, `hal-record --only` ; note bruitée avec « rame 63B », « 9h04 », « réarmement », « pupitre » ; preuve en mode rejoué par `curl`

### O12 · Mode rejoué fidèle au parcours · fini · PR #29
Bloquée par : O06 · Infos manquantes : -
Aucun nouvel enregistrement : tous les instantanés existaient. 0 appel Ministral.
- [x] `transcrire` et `signalements` rendent l'enregistrement de la personne nommée dans `auteur` (Léna, Sami, Inès, Léo, Marc ; inconnu : Léna), en JSON comme en multipart
- [x] Cookie de démo `hal_demo` (étapes `lena`, `resolu`) : brief de la gare avant ou après la réparation, par visiteur, sans serveur Python ni base
- [x] `POST /api/demo/reset` et `GET /api/demo`, fonctions `resetDemo()` et `getDemoState()` ; `live` et `auto` inchangés
- [x] Preuve par `curl`, backend arrêté ; `docs/API.md` v1.10 ; explication `.vca-tmp/explications/O12.md`

### O10 · Mode direct pour la finale · à faire · PR #41
Bloquée par : O06 · Infos manquantes : - · Décision d'Oscar (Tableau 7440712663, partie 3) : tunnel et moment du téléphone gardés. ngrok gratuit, aucun crédit.
Fait : tout le mode direct. Reste : l'essai complet avec le site Vercel (dernière case), possible seulement après la mise en ligne de dim. 08h00.
- [x] Tunnel ngrok à domaine fixe `emphatic-tank-barman.ngrok-free.dev` vers le port 8000 ; commande unique `backend/bin/mode-direct.sh` (base neuve en scène « depart » par `hal-demo-reset`, Whisper et Ministral chargés, `caffeinate`, Ctrl-C par PID)
- [x] Clé secrète `HAL_RELAY_KEY` (en-tête `x-hal-relay-key`, 401 `RELAIS_REFUSE`, `/health` réduit) ; clé hors Git dans `.vca-tmp/relay-secret`
- [x] Bascule `auto` sur tunnel coupé, clé refusée, erreur ngrok ou 5xx ; preuve par `curl` depuis le domaine (401, 200, `live`, puis `replay`), 0 génération Ministral
- [x] Fil en direct `GET /api/fil` (`getFeed`, `FilResponse`, réponse rejouée `fil`) pour le grand écran de Josué ; `docs/API.md` v1.16 ; explication `.vca-tmp/explications/O10.md` (worktree O10)
- [ ] Essai complet avec le site Vercel, dim. après 08h00 (check-list du jour J dans l'explication)

### O11 · Photo jointe au signalement · fini · PR #25, #26
Bloquée par : O06 · Infos manquantes : photo de démo de la porte de la 63B (Giovanni)
Décision d'Oscar à 14h08. Ministral (`ministral-3:14b`) lit les images en local : rien ne sort du Mac.
Niveau 3 (case ouverte, « si le temps ») : non fait ; niveaux 1 et 2 livrés.
- [x] Niveau 1 (côté serveur) : photo jointe à la note (multipart), rangée avec la fiche (`backend/data/photos/`), servie par `GET /api/signalements/<id>/photo`, `photo_url` dans la fiche et le brief. Affichage : bouton photo de Josué
- [x] Niveau 2 : Ministral lit la photo dans le même appel que la fiche (numéro de rame, organe) ; numéro hors note et hors photo refusé ; `lu_sur_photo` à confirmer ; essai réel « Rame 63B » lu sur une photo simulée
- [ ] Niveau 3 (si le temps) : une phrase décrivant la photo sert aussi à chercher le pont (pas fait)
- [x] Matériel seulement : consigne dans le prompt, aucune description des personnes ; `docs/API.md` v1.9. Consigne à l'écran : Josué
- [x] Relecture CodeRabbit de la PR #25 : 4 remarques corrigées (organe avec numéro contrôlé, provenance sans numéro marquée, photo illisible refusée par `sips`, pas de fichier à moitié écrit)

### O08 · Formation : interviews écrites et PDF · fini · PR #11
Bloquée par : O02 · Infos manquantes : vraie interview écrite de Michel (à ingérer avec `hal-ingest`)
- [x] `hal-ingest` lit aussi `.txt`, `.md` et `.pdf` (`pypdf`), morceaux par paragraphes, même collection « formation »
- [x] `POST /formation/question` cite un document à la bonne page (`type: "document"`, `url` en `#page=<n>`), vidéos et documents ensemble
- [x] `docs/API.md` v1.3 : cas document ; tests sans Ollama ni Whisper ; essai réel sur une interview simulée en PDF
- [x] Explication écrite pour Oscar (`.vca-tmp/explications/O08.md`)

### O07 · Outils partenaires RTK et CybeDefend · fini · PR #13
Bloquée par : - · Infos manquantes : -
Proposition de Giovanni (Tableau, commentaire 7436400837). Rien envoyé à RTK ni à CybeDefend.
- [x] RTK 1.3.0 installé par le script officiel, sans hook ni télémétrie ; mesure sur `pytest` du backend (97 % d'octets en moins sur la suite verte)
- [x] Scan CybeDefend opengrep 1.0.0 en local (SARIF, sans `--upload`) : 28 fichiers de `backend/hal` analysés, `backend/tests` ignoré par défaut (40 fichiers en forçant)
- [x] 1 alerte `python-sql-string-format` (migration O04) corrigée avec un test ; scan relancé : 0 alerte
- [x] Explication écrite pour Oscar (`.vca-tmp/explications/O07.md`)

## Giovanni · projet, jury, pitch

### G01 · Documentation du projet, de la démo et du jury · fini
- [x] Présenter Écho et aligner la documentation sur le parcours et le périmètre livrés.
- [x] Vérifier le passage de Michel à 00:10 et préciser le mode rejoué avant la battle.
- [x] Aligner les réponses au jury sur les flux du direct, les données fictives et les limites du prototype.

### X01 · Message et script du pitch · à faire
Bloquée par : idée choisie · Infos manquantes : -
- [ ] Message (fiche 06 de vca)
- [ ] Script minuté

### G02 · Réel ou simulé dans la documentation du jury · fini
- [x] Distinguer les réponses enregistrées rejouées sur Vercel du calcul en direct sur le Mac d'Oscar.
- [x] Indiquer que les voix des notes de Léna et d'Inès sont synthétiques.

### G05 · Documentation de soutenance · fini
- [x] Parcours de la Relève vers Formation aligné sur la PR #69.
- [x] Questions du jury et guide technique avec les preuves backend et RTK.

## À répartir (hors code)

Deck, vidéo de secours, grill : répartis sur place. Celui qui en prend une la déplace dans sa partie.
