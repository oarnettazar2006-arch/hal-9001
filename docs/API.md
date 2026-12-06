# docs/API.md · contrat entre front et back

v1 écrite à l'étape 3 de `vca-lancement`, depuis l'idée. Relue et tenue par Oscar : il valide ou corrige par sa propre PR.
Le changer : demande d'abord à l'équipe, puis annonce-le dans le Tableau.

## Base
- En local : `http://localhost:3000/api` · en ligne : `https://echo-hal-9001.vercel.app/api` (projet Vercel `echo-hal-9001`, mis en ligne dim. 06.12 à 09h45, `main` `d62aee4`, mode `replay`). Vercel n'est pas relié à GitHub : chaque nouvelle version se déploie à la main (`vercel deploy --prod` depuis une copie propre de `frontend/`, sans `.env.local`). Deck des battles : `https://echo-deck-hal-9001.vercel.app`
- Les routes Next.js de `frontend/app/api/` relaient vers le serveur Python local (`backend/`, FastAPI). Adresse du serveur Python : `http://127.0.0.1:8000`, lue côté serveur dans la variable `BACKEND_URL` (jamais `NEXT_PUBLIC_`). Le serveur Python expose les mêmes chemins sans le préfixe `/api` (par exemple `POST /formation/question`).
- Vidéos et documents de démo : `frontend/public/media/` (servis en `/media/...`, en local comme sur Vercel). Accord de Josué demandé dans le Tableau.
- Format : JSON. Erreur : `{ "error": { "code": "...", "message": "..." } }`
- Erreurs communes à toutes les routes : `REQUETE_INVALIDE` (400, corps mal formé ou valeur hors liste) ; `MODELE_INDISPONIBLE` (503, Ollama ou Whisper ne répond pas, à réessayer). `message` est en français, lisible par l'agent.
- Erreurs ajoutées par le relais Next.js : `BACKEND_INDISPONIBLE` (503, serveur Python éteint ou muet plus de 240 s) ; `MOCK_ABSENT` (503, fausse donnée absente) ; `MOCK_INVALIDE` (500, fausse donnée qui n'est pas du JSON) ; `VERIFICATION_DIRECT_INDISPONIBLE` (503, vérification en direct demandée par `?verification=direct` ou par cookie sur `GET /api/fil`, `GET /api/formation/propositions` ou (O32) `GET /api/formation/sources`, impossible en `replay`, avec une session rejouée ou serveur muet : le relais ne rejoue jamais ces deux routes dans ce cas). Erreur du serveur Python lancé avec une clé de relais (O10) : `RELAIS_REFUSE` (401, en-tête `x-hal-relay-key` absent ou faux ; voir « Mode direct »). Sinon, le relais rend tel quel le statut et le corps du serveur Python.
- En-tête de réponse `x-echo-mode` sur toutes les routes `/api` : `live` (réponse du serveur Python), `replay` (réponse réelle enregistrée d'avance) ou `mock` (fausse donnée écrite à la main). Pour l'indicateur du mode à l'écran. Voir « Modes du relais ».
- Le client typé (`@/lib/api`) appelle `/api/...` et lève une `ApiError` avec un code, un message et un statut. Si le navigateur ne reçoit aucune réponse HTTP, le statut vaut 0. Le code est `ECRITURE_A_VERIFIER` pour la création d’un signalement, son changement de statut, la validation ou le rejet d’une proposition, et (O32) le changement de statut ou le dépôt d’une source de Formation. Pour les autres appels, le code est `RESEAU_INDISPONIBLE`. Une réponse reçue mais vide ou qui n'est pas du JSON lève `REPONSE_ILLISIBLE` (statut de la réponse) pour une lecture ; pour une écriture de la liste ci-dessus (réponse vide, ou 5xx qui n'est pas du JSON), elle lève `ECRITURE_A_VERIFIER` : l'appelant vérifie l'état en direct avant de réessayer. Les types figurent dans `frontend/lib/api/types.ts`.

## Fausses données (mocks)
- Si `NEXT_PUBLIC_USE_MOCKS=1`, chaque route `/api/...` rend le fichier `frontend/lib/mocks/<fichier>` au lieu d'appeler le serveur Python. Le front ne change rien : il appelle les mêmes routes.
- Les fichiers suivent le format de la réponse réussie. Pour un changement de statut, le relais applique la transition à la fiche simulée demandée. Fichier absent : 503 `MOCK_ABSENT`. Le build passe sans ces fichiers.
- Sur Vercel, les mocks sont des résultats réels calculés en local ; `frontend/next.config.ts` les inclut au déploiement.

| Route | Fonction de `@/lib/api` | Fichier attendu | Statut rendu |
|---|---|---|---|
| `GET /api/secteurs` | `getSectors()` | `secteurs.json` | 200 |
| `POST /api/signalements/transcrire` | `transcribeText({ texte, auteur }, photo?)`, `transcribeAudio(blob, auteur, nom?, photo?)` | `signalements-transcrire.json` | 200 |
| `POST /api/signalements` | `createReport(fiche, photo?)` | `signalements.json` | 201 |
| `GET /api/signalements/<id>/photo` | aucune : `fiche.photo_url` dans `<img src>` | aucun : une fausse fiche met `photo_url` vers `/media/<fichier>` ; la route rend 404 `PHOTO_ABSENTE` | 200 |
| `PATCH /api/signalements/<id>` | `resolveReport(id, par, note, heure?)`, `reopenReport(id)` | Fiche de `brief.json` avec le statut demandé et sa résolution. Le changement est simulé pour cette réponse. `heure` suit la règle du serveur (O27) | 200 |
| `GET /api/brief` | `getBrief({ secteur, depuis })` | `brief.json` | 200 |
| `POST /api/brief/question` | `askBrief({ secteur, depuis, question })` | `brief-question.json` | 200 |
| `POST /api/formation/question` | `askFormation({ question })` | `formation-question.json` | 200 |
| `GET /api/formation/propositions` | `getProposals(statut?)` | `formation-propositions.json` | 200 |
| `POST /api/formation/propositions/<id>/valider` | `validateProposal(id, par, texte?)` | `formation-proposition-valider.json` | 200 |
| `POST /api/formation/propositions/<id>/rejeter` | `rejectProposal(id, par?)` | `formation-proposition-rejeter.json` | 200 |
| `POST /api/auth/connexion`, `POST /api/auth/deconnexion`, `GET /api/auth/moi` (O15) | `login(identifiant, motDePasse)`, `logout()`, `getSession()` | aucun : les comptes de démo sont vérifiés dans Next.js, comme en `replay` | 200 |
| `POST /api/auth/demo` (O27) | `loginDemo()` | aucun : calculé dans Next.js, dans tous les modes | 200 |
| `GET /api/metriques` | `getMetrics({ secteur, depuis, jusqua })` | `metriques.json` | 200 |
| `GET /api/fil` (O10) | `getFeed({ depuis, limite })` | `fil.json` | 200 |
| `POST /api/formation/demandes` (O25) | `requestRecording({ theme })` | `formation-demande.json` | 201 |
| `GET /api/formation/demandes` (O25) | `getRecordingRequests()` | `formation-demandes.json` | 200 |
| `GET /api/formation/sources` (O32) | `getSources()` | `formation-sources.json` | 200 |
| `PATCH /api/formation/sources/<media_id>` (O32) | `updateSource(mediaId, { statut, motif?, revoir_le? })` | `formation-source-patch.json` | 200 |
| `POST /api/formation/sources` (O32) | `depositSource({ fichier, titre, auteur, date?, niveau?, revoir_le?, remplace? })` | `formation-source-depot.json` | 201 |
- Heures : ISO 8601 avec fuseau, par exemple `2026-12-05T09:04:00+01:00`.
- En fausses données, les réponses de Formation et du brief ne suivent pas le niveau connecté : seuls `live`, `replay` et `auto` l'appliquent.

## Modes du relais (O06)
Variable serveur `ECHO_MODE` (jamais `NEXT_PUBLIC_`), lue à chaque requête. Décision d'Oscar à 13h59 : battle en `replay`, finale en `auto`.

| `ECHO_MODE` | Ce que rend `/api` | `x-echo-mode` |
|---|---|---|
| vide ou `live` (défaut) | Le serveur Python, tel quel. Avec `NEXT_PUBLIC_USE_MOCKS=1` : les fausses données de `frontend/lib/mocks/` | `live` (ou `mock`) |
| `replay` | Les vraies réponses enregistrées dans `frontend/lib/api/replay/`, sans serveur Python. `NEXT_PUBLIC_USE_MOCKS` est ignoré | `replay` |
| `auto` | Le serveur Python s'il répond à `/health` (`{"statut": "ok"}`) en 1,5 s et rend sa réponse en moins de 60 s sans 5xx ; sinon `replay`. Aussi `replay` (O10) : erreur du tunnel (en-tête `ngrok-error-code`, par exemple `ERR_NGROK_3200` tunnel coupé, `ERR_NGROK_8012` Mac sans serveur), clé refusée (401 avec `x-hal-relay: refuse`), page HTML au lieu de JSON. O27 (option B) : sans session valide, un 401 `CONNEXION_REQUISE` est rejoué (en-tête `x-echo-repli: connexion`) ; avec une session refusée par le serveur, il passe tel quel | `live` ou `replay`, requête par requête |

- **Session rejouée** (O27) : une session de scène (`stagiaire`, `referent`) ou de démo (`POST /api/auth/demo`) est rendue par le rejoué **dans tous les modes**, `live` compris. Ses requêtes n'atteignent jamais le serveur Python, et le relais ne lui envoie jamais ce cookie. Seule une vraie connexion (`POST /api/auth/connexion`, mot de passe) part vers le serveur, sans ce cookie. Avec `NEXT_PUBLIC_USE_MOCKS=1` en `live`, les fausses données passent d'abord.
- **Option B** (O27, décision d'Oscar après O20) : en `auto`, sans session valide, les routes de terrain (brief, métriques, fil, `transcrire`, `signalements`, propositions, demandes) reçoivent 401 `CONNEXION_REQUISE` du serveur, avant toute écriture : le relais rend alors le rejoué, avec `x-echo-repli: connexion`. Les liens de scène marchent tunnel ouvert. Les questions de Formation (`POST /api/formation/question`, ouverte à tous au niveau 1) passent en direct, sans connexion. Un autre 401 (`IDENTIFIANTS_INVALIDES`) ou une session valide refusée par le serveur passent tels quels. En `live`, rien ne change.
- **Enregistrement** : `uv run --project backend hal-record --medias <dossier>` joue `backend/config/demo-scenario.json` (méthode, route, corps ou note audio, nom) sur le serveur Python lancé. Chaque réponse réelle va dans `frontend/lib/api/replay/<nom>.json` (`statut`, `reponse`, et ce qui a été envoyé). `index.json` relie (méthode, chemin, paramètres et corps normalisés) au fichier. Une étape en échec : rien n'est écrit.
- **Choix de la réponse rejouée**, dans l'ordre :
  1. Choix par auteur (O12). `POST /api/signalements/transcrire` (JSON ou multipart, note vocale ou écrite) et `POST /api/signalements` (JSON, ou multipart avec le champ `fiche`) rendent l'enregistrement de la personne nommée dans `auteur`. Accents et majuscules ne comptent pas ; seul le premier mot compte.

     | `auteur` | `transcrire` rend | `signalements` rend |
     |---|---|---|
     | Léna | `transcrire-lena` | `signalement-lena` |
     | Sami | `transcrire-sami` | `signalement-sami` |
     | Inès | `transcrire-ines` | `signalement-ines` |
     | Léo | `transcrire-leo` | `signalement-leo` |
     | Marc | `transcrire-reparation` (`cloture_possible` : le problème de Léna de 9h04) | `signalement-lena` (rien d'enregistré pour Marc) |
     | autre ou absent | `transcrire-lena` | `signalement-lena` |

     **Le front doit donc toujours envoyer `auteur`**, le prénom choisi à l'écran.
  2. Même chemin, mêmes paramètres, même corps, après normalisation : minuscules, espaces réduits, `?`, `!`, `.` finaux ignorés.
  3. Sinon, l'enregistrement de la même route qui partage le plus de champs (`secteur`, `auteur`...). À égalité, l'étape « repli » : `« Je ne sais pas. »` pour une question inconnue (Formation et brief), le brief de 19h00 pour `GET /api/brief`.
- Jamais de 5xx en `replay`. Route absente du scénario (par exemple `…/rejeter`) ou rien d'enregistré : 404 `REJOUE_ABSENT`.
- L'en-tête `x-echo-rejoue: <nom>` dit quelle étape a été rendue (pour déboguer).
- Rien n'est enregistré côté serveur en `replay` : valider ou résoudre rend la réponse enregistrée, la base ne change pas.
- **Cookie de démo** (O12) : chaque visiteur suit la démo de son côté. Le cookie `hal_demo` (HttpOnly, 24 h, aucune donnée personnelle) retient les étapes faites :
  - `lena` : fiche de Léna validée (`POST /api/signalements`, `auteur` Léna) ;
  - `resolu` : réparation de Marc validée (`POST /api/signalements`, `auteur` Marc) ou fiche passée en résolu (`PATCH /api/signalements/<id>`, `statut` `resolu`). Rouvrir (`statut` `ouvert`) retire l'étape.
  - `GET /api/brief` du secteur gare rend `brief-gare` (Léna dans `problemes`) sans l'étape `resolu`, et `brief-gare-apres` (Léna dans `resolus`) avec. `x-echo-rejoue` dit lequel. Même règle pour `GET /api/metriques` du secteur gare : `metriques-gare`, puis `metriques-gare-apres` (O14).
  - Sans cookie : l'état de départ. Deux visiteurs ne se voient pas.
  - Le cookie part avec chaque requête `fetch('/api/...')` du même site : rien à faire côté front.
- **Demandes d'enregistrement** (O25) : `hal-record` garde une vraie réponse de `POST /formation/demandes` par thème (`demande-pantographe`, `-porte`, `-climatisation`, `-frein`, `-autre`). Le cookie `hal_demandes` (HttpOnly, 24 h, aucune donnée personnelle) garde les thèmes demandés par ce visiteur. `POST` rend la réponse du thème : 201 la première fois, 200 ensuite ; un thème jamais enregistré rend 400 `THEME_INCONNU`. `GET` rend `{ "demandes": [...] }` construit depuis ce cookie, la plus récente d'abord (vide au départ). La remise à zéro et chaque scène effacent `hal_demandes`.
- **Remise à zéro** (O12) : `POST /api/demo/reset` efface le cookie et rend `{ "etapes": [] }`. Fonction `resetDemo()`. Un bouton « Rejouer la démo » l'appelle, puis recharge le brief.
- **État** (O12) : `GET /api/demo` rend `{ "etapes": ["lena", "resolu"] }`, lu dans le cookie. Fonction `getDemoState()`. Ces deux routes ne touchent jamais le serveur Python, dans aucun mode.
- En `auto`, une réponse rejouée suit les mêmes règles (auteur, cookie). Une réponse `live` ignore le cookie.
- Sur Vercel, `frontend/next.config.ts` inclut `frontend/lib/api/replay/*.json` au déploiement.
- **Niveau connecté** (O15) : chaque entrée de `index.json` porte le `niveau` du compte qui l'a enregistrée (1 sans compte ; étape du scénario avec `"compte"`). Une réponse n'est rendue qu'à un lecteur de ce niveau ou plus, et, à requête égale, celle du plus haut niveau permis gagne. Exemple : « Que faire si un courriel me demande mon mot de passe ? » rend `formation-question-cyber-stagiaire` (« Je ne sais pas. ») sans connexion, à la stagiaire et au technicien, et `formation-question-cyber-referent` (réponse citée) à la référente et à l'admin.

## Scènes de démo (O16)
Décision d'Oscar à 16h06 : 3 à 4 battles devant le même jury, un angle par tour. Un lien met le visiteur directement dans un état de la démo. Aucun écran ne change.

`GET /api/demo/scene/<nom>?vers=/<page>` pose le cookie de démo `hal_demo` (O12) et la session `hal_session` (O15), puis redirige (303) vers la page demandée. Sans `vers` : la page de la scène. Rien ne change côté serveur : chaque visiteur garde son état dans ses cookies.

| `nom` | `hal_demo` | Session | Page par défaut | Ce que rendent les routes |
|---|---|---|---|---|
| `depart` | vide | aucune | `/direct` | Brief : Inès, Léna, Sami dans `problemes` ; 6 ouverts. Proposition « Retour terrain · Porte » en attente, « Solutions notées : aucune pour l'instant ». Porte en Formation : Michel seul |
| `apres-lena` | `lena` | aucune | `/direct` | Comme `depart` (la fiche de Léna est déjà dans le brief) |
| `apres-marc` | `lena.resolu` | aucune | `/direct` | Brief : Léna dans `resolus` ; 5 ouverts. Proposition avec la solution de Marc. Porte : Michel seul |
| `boucle` | `lena.resolu.boucle` | aucune | `/formation` | Aucune proposition en attente. Porte : Michel et « Retour terrain · Porte » cités |
| `stagiaire` | `lena.resolu.boucle` | `stagiaire` (niveau 1) | `/formation` | Question cybersécurité : « Je ne sais pas. » |
| `referent` | `lena.resolu.boucle` | `referent` (niveau 3) | `/formation` | Question cybersécurité : réponse citée (document simulé de niveau 3) |
| `depot` (O32) | `lena.resolu.boucle.revoir` | `referent` (niveau 3) | `/formation` | Sources : vidéo de Michel « à revoir » (retour terrain validé). Question porte : Michel cité avec son avertissement. Après le dépôt de « Procédure porte, version 2 » : Michel remplacée, la question porte cite la version 2 avec `remplace` |

- Étape `boucle` (nouvelle) : posée aussi par `POST /api/formation/propositions/<id>/valider`.
- Étapes O32 : `revoir` (posée par la scène `depot` seulement) et `depot` (posée par `POST /api/formation/sources`). Sans elles, rien ne change : les 4 tours de la battle 1 rendent les mêmes enregistrements qu'avant.
- Réponse rejouée selon l'état (`x-echo-rejoue` dit laquelle) :

  | Route | sans `resolu` | `resolu` | `boucle` |
  |---|---|---|---|
  | `GET /api/brief` (gare) | `brief-gare` | `brief-gare-apres` | `brief-gare-boucle` |
  | `GET /api/metriques` (gare) | `metriques-gare` | `metriques-gare-apres` | `metriques-gare-apres` |
  | `GET /api/formation/propositions?statut=proposee` | `propositions-depart` | `propositions` | `propositions-boucle` (liste vide) |
  | `GET /api/formation/propositions` | `propositions-depart` | `propositions` | `propositions-toutes` (validée) |
  | `POST /api/formation/question` (porte) | `formation-question-depart` | `formation-question-depart` | `formation-question` |

  O32, en plus : `POST /api/formation/question` (porte) rend `formation-question-revoir` avec l'étape `revoir`, `formation-question-depot` avec l'étape `depot` ; `GET /api/formation/sources` rend `sources-avant`, puis `sources-apres` avec l'étape `depot`.

- `vers` : une page de ce site seulement (commence par `/`). Une adresse complète ou `//hôte` renvoie à la page de la scène.
- La redirection est relative : le navigateur reste sur l'hôte demandé (localhost, 127.0.0.1, Vercel), et les cookies suivent.
- Nom inconnu, ou mal encodé (`/api/demo/scene/%25`, O29 : avant, 500) : 404 `SCENE_INCONNUE` avec la liste. `ECHO_MODE=live`, ou `HAL_DEMO_SCENES=0` : 404 `SCENES_INDISPONIBLES`.
- `GET /api/demo` rend aussi la scène courante et la liste :

```json
{ "etapes": ["lena", "resolu", "boucle"], "compte": "referent", "scene": "referent", "scenes_actives": true,
  "scenes": [{ "nom": "depart", "titre": "Départ : rien fait", "etapes": [], "compte": null, "page": "/direct", "lien": "/api/demo/scene/depart" }] }
```

- `scene` vaut `null` quand les cookies ne correspondent à aucune scène (état atteint à la main).
- Sécurité : la scène connecte un compte de démo sans mot de passe, avec l'audience `replay`. Le serveur Python refuse cette audience (PR #42) et, depuis O27, le relais ne la lui envoie plus : la session de scène lit seulement le rejoué, dans tous les modes. Coupe quand même les scènes (`HAL_DEMO_SCENES=0`) après la finale.
- Type `SceneDemo` et champs ajoutés à `DemoStateResponse` dans `@/lib/api`. Les liens s'ouvrent dans le navigateur : pas de fonction client.

## Connexion et niveaux d'accès (O15)

En direct, les fiches de terrain, les photos, le fil, le brief, les métriques et les propositions sont réservés aux comptes de l’équipe. Tous ces comptes partagent les signalements. Le serveur utilise le nom du compte pour les créations et résolutions. Seuls les référents et administrateurs valident ou rejettent les propositions. Une session manque ou a expiré : HTTP 401 `CONNEXION_REQUISE`. Un rôle insuffisant donne HTTP 403 `ACCES_REFUSE`. L’écran Direct propose la connexion.

Les sessions portent une audience signée. Une session de scène ou de connexion hors ligne ouvre les données rejouées uniquement. Les utilisateurs déjà connectés avant cette modification doivent se reconnecter. L’enregistreur local peut travailler sans session sur un serveur lié à la boucle locale, appelé directement, sans relais ni clé de tunnel.

Le relais et le backend réservent 1 Mio aux champs de la requête. Pour une création multipart, ils ajoutent le plafond photo. Pour une transcription multipart, ils ajoutent les plafonds photo et audio. Définir les mêmes valeurs en octets pour `HAL_PHOTO_MAX_BYTES` et `HAL_AUDIO_MAX_BYTES` dans les deux environnements. Par défaut, les enveloppes totales sont respectivement de 11 et 36 Mio. Un dépassement donne HTTP 413 `REQUETE_TROP_LOURDE`. Chaque fichier garde également sa propre limite.

Si une réponse se perd après l’envoi d’une écriture, le client rend `ECRITURE_A_VERIFIER`. Le message indique où vérifier l’état en direct. Consulter `/api/fil?verification=direct` pour un signalement ou `/api/formation/propositions?verification=direct` pour une décision. Si le serveur réel est indisponible, la modification reste à confirmer. Pour un envoi direct de signalement, conserver l’identifiant du brouillon évite de créer deux fiches.
Le fil ou la liste des propositions reste en lecture directe dans tous les onglets jusqu’à la fin de la session du navigateur, même après une consultation réussie. Il faut retrouver la modification dans la liste pour la confirmer.
Chaque morceau de la base Formation porte un `niveau` : 1 pour tout le monde, 2 technicien et plus, 3 référent et plus. Un utilisateur ne reçoit jamais un extrait au-dessus de son niveau : ni dans `POST /api/formation/question`, ni dans le `pont` de `GET /api/brief`, ni dans `POST /api/brief/question`, ni dans `sources`. Le filtre se fait dans la recherche ChromaDB elle-même : l'extrait ne quitte pas la base et n'est jamais lu par le modèle. L'admin voit tout. Sans connexion : niveau 1. Les signalements (« terrain ») n'ont pas de niveau.

| Compte de démo (fictif) | `role` | `niveau` | Lit |
|---|---|---|---|
| `stagiaire` (Camille) | `stagiaire` | 1 | niveau 1 |
| `technicien` (Quentin) | `technicien` | 2 | niveaux 1 et 2 |
| `referent` (Nadia) | `referent` | 3 | niveaux 1 à 3 |
| `admin` | `admin` | 3, `voit_tout: true` | tout |

- Mots de passe : jamais dans le dépôt ni dans le Tableau. Oscar les donne de vive voix. Hashes scrypt dans `backend/config/comptes.json`. Depuis O19 : 32 caractères aléatoires (`secrets`), ceux d'O15 ne marchent plus.
- Compte de démo `technicien` (T02) : mot de passe simple, connu d'Oscar, pour une démo libre depuis la page `/connexion`. Hash seulement dans le dépôt. À changer après la finale.
- Session : cookie `hal_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, 12 h, signé HMAC-SHA256 (secret `HAL_SESSION_SECRET`, sinon au hasard au démarrage). `Secure` quand la requête arrive en HTTPS (O19, voir « Mise en ligne »). Le navigateur l'envoie seul avec chaque `fetch('/api/...')` : le front ne le lit jamais.
- Un cookie falsifié, modifié ou expiré vaut « pas de session » (niveau 1) sur toutes les routes ; `GET /api/auth/moi` le refuse (401) et l'efface.
- Base de démo : document fictif « Formation cybersécurité interne (simulé) » au niveau 3, sans fichier public (`url: null`). La même question donne « Je ne sais pas. » à la stagiaire et une réponse citée à la référente.

```json
// Session : réponse des 3 routes. Sans connexion : { "utilisateur": null, "niveau": 1, "voit_tout": false }
{ "utilisateur": { "identifiant": "referent", "nom": "Nadia (référente formation)", "role": "referent", "niveau": 3, "voit_tout": false }, "niveau": 3, "voit_tout": false }
```

### `POST /api/auth/connexion`
- Entrée : `{ "identifiant": "stagiaire", "mot_de_passe": "..." }`. L'identifiant ignore la casse et les espaces.
- Sortie (200) : la Session, et l'en-tête `set-cookie: hal_session=...`.
- Erreurs : `CHAMP_MANQUANT` (400, le message nomme `identifiant` ou `mot_de_passe`), `IDENTIFIANTS_INVALIDES` (401, même message pour un compte inconnu et un mauvais mot de passe : « Identifiant ou mot de passe incorrect. »)
- Statut : réel en local et en `replay` (O15)

### `POST /api/auth/deconnexion`
- Sortie (200) : `{ "utilisateur": null, "niveau": 1, "voit_tout": false }`, cookie effacé (`Max-Age=0`). Toujours 200, même sans session.
- Statut : réel en local et en `replay` (O15)

### `GET /api/auth/moi`
- Sortie (200) : la Session (`utilisateur: null` sans cookie). Session de démo (O27) : `{ "utilisateur": null, "niveau": 1, "voit_tout": false, "demo": true }`.
- Erreurs : `SESSION_INVALIDE` (401, cookie falsifié, modifié ou expiré ; le cookie est effacé : montrer l'écran de connexion)
- Statut : réel en local et en `replay` (O15)

### `POST /api/auth/demo` (O27)
Bouton « Entrer en démo » : une session sans mot de passe et sans compte, limitée au rejoué. Fonction `loginDemo()`.
- Entrée : rien (un corps éventuel est ignoré).
- Refus (O29) : envoyée par un autre site (en-tête du navigateur `Sec-Fetch-Site: cross-site`, par exemple un formulaire caché ailleurs), 403 `ORIGINE_REFUSEE`, « « Entrer en démo » s'ouvre depuis le site d'Écho. », sans cookie : la session du visiteur, vrai compte compris, reste en place. Le bouton du site envoie `same-origin` ; un client sans cet en-tête (`curl`) passe comme avant.
- Sortie (200) : `{ "utilisateur": null, "niveau": 1, "voit_tout": false, "demo": true }`, et `set-cookie: hal_session=...` (12 h, `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS). `x-echo-mode: replay`.
- Ensuite, chaque appel `/api/...` de ce visiteur est rendu par le rejoué, **dans tous les modes** (`replay`, `auto`, `live`) : `x-echo-mode: replay`. Rien n'atteint le serveur Python, ni lecture ni écriture. Le cookie de démo `hal_demo` et ses étapes (O12) marchent comme sans session.
- Une personne par fonction : aucun compte derrière la session, donc aucun nom de compte ne remplace la personne de la démo. Le front envoie `auteur` (« Léna », « Marc ») et `par` (« Marc », « Nadia ») comme les boutons de démo, et le rejoué rend la note de Léna, la clôture de Marc, la validation de Nadia. Afficher « Démo », jamais un prénom tiré de la session.
- Niveau 1 : la question cybersécurité rend « Je ne sais pas. », comme sans compte.
- Sortir : `logout()`. Une vraie connexion (`login()`) remplace la session de démo.
- Le jeton porte l'audience `replay` et `demo: true`, signé par `HAL_SESSION_SECRET`. Python refuse cette audience ; le relais ne la lui envoie jamais. Toujours actif, même avec `HAL_DEMO_SCENES=0` : il n'ouvre que le rejoué, déjà public en `replay`.
- Statut : réel dans tous les modes (O27). Preuve : `node --test frontend/app/api/_lib/o27-acces-demo.test.mjs` (faux serveur Python qui compte ses requêtes : 0 en `auto` et en `live`).

## Mise en ligne (Vercel) (O19)
Une seule mise en ligne, dim. 08h00, par Oscar. Variables à poser dans Vercel (Settings, Environment Variables, Production), côté serveur seulement :

| Variable | Valeur pour les battles et la finale | Pourquoi |
|---|---|---|
| `ECHO_MODE` | `replay` | Pas de serveur Python sur Vercel : le relais rend les vraies réponses enregistrées |
| `HAL_DEMO_SCENES` | vide (ou `1`) | Scènes actives pour les liens des 4 tours. `0` les coupe (404 `SCENES_INDISPONIBLES`) |
| `HAL_SESSION_SECURE_COOKIE` | vide (automatique) ou `1` | Vide : `Secure` dès que `x-forwarded-proto` vaut `https`, ce que Vercel envoie. `1` le force, `0` le coupe |
| `HAL_SESSION_SECRET` | 32 caractères aléatoires, tirés le jour même | Sans lui, chaque fonction Vercel tire son secret : les sessions se perdent |
| `NEXT_PUBLIC_USE_MOCKS` | vide ou `0` | `replay` passe déjà avant les fausses données |
| `BACKEND_URL` | seulement en mode direct : `https://emphatic-tank-barman.ngrok-free.dev` (O10) | Inutile en `replay` |
| `HAL_RELAY_KEY` | seulement en mode direct : le contenu de `.vca-tmp/relay-secret` du Mac d'Oscar (O10) | Le relais l'envoie en `x-hal-relay-key` ; sans elle, le serveur Python rend 401 et le relais rejoue |

**Finale, mode direct (O10)** : les mêmes variables, sauf `ECHO_MODE=auto`, plus `BACKEND_URL` et `HAL_RELAY_KEY` ci-dessus. Changer une variable sur Vercel demande un redéploiement. Si le Mac ou le tunnel tombe, `auto` rejoue tout seul, sauf l'écriture coupée ci-dessous. Après la finale : retirer `HAL_RELAY_KEY` et `BACKEND_URL`, repasser en `replay`, effacer `.vca-tmp/relay-secret`.

**Ce que la PR #42 change en direct** (mesuré par O20, sam. 22h10, `next start` en `auto` vers le tunnel), **et ce qu'O27 (option B) corrige**
- Sans session en direct, le serveur Python rend 401 `CONNEXION_REQUISE` sur le brief, les métriques, le fil, les propositions, les demandes, `transcrire` et `signalements`. O20 : ce 401 arrivait tel quel, et 7 liens de scène sur 10 montraient la connexion. **Depuis O27** : en `auto`, ce 401 sans session est rejoué (`x-echo-repli: connexion`). Les liens de scène remarchent tunnel ouvert ; seules les questions de Formation passent en direct (13 à 18 s de Ministral mesurées par O20).
- Formation en direct, sans boucle validée en direct : la réponse porte ne cite pas « Retour terrain » (risque accepté de l'option B).
- « Entrer en démo » (`POST /api/auth/demo`, O27) : tout le parcours en rejoué, même tunnel ouvert. Aucune requête vers le Mac.
- Pour un direct complet (option C, non codée), il faut encore une connexion avec un vrai compte sur le poste de la démo : compte `referent` pour valider la boucle. Mot de passe : 32 caractères aléatoires, jamais dans le Tableau.
- Avec un vrai compte, chaque fiche et chaque clôture portent le nom du compte connecté (« Nadia (référente formation) »), jamais le prénom de la note de démo. La note de Léna crée une 2e fiche à 9h04 : la Relève affiche « 8 portes en 7 jours » au lieu de 7. La session de démo n'a pas ce défaut : elle ne touche jamais le serveur.
- Une écriture coupée pendant l'envoi (Mac ou tunnel qui tombe) rend 503 `ECRITURE_A_VERIFIER` : l'écran affiche un message, pas le rejoué.
- Après une bascule, les écrans déjà chargés gardent les chiffres du direct ; les suivants lisent le rejoué.
- Plafonds : si `HAL_PHOTO_MAX_BYTES` ou `HAL_AUDIO_MAX_BYTES` changent, mettre la même valeur sur Vercel et sur le Mac.
- Un nouveau `HAL_SESSION_SECRET` fait tomber les sessions ouvertes avant : se reconnecter.

**Check-list du jour J** (dim. 08h00, battles en `replay`)
1. Poser les variables du tableau : `ECHO_MODE=replay`, `HAL_SESSION_SECRET` tiré le jour même, ni `BACKEND_URL` ni `HAL_RELAY_KEY`. Déployer.
2. En fenêtre privée, à 1280 et 390 px, ouvrir les liens des 4 tours. Attendu : `x-echo-mode: replay`, aucun 5xx, aucun écran de connexion.
3. Liens des 4 tours, adresses d'écran de V2-4 (`<site>` = `https://echo-hal-9001.vercel.app`), dans le même onglet :
   - Tour 1 : `<site>/api/demo/scene/depart?vers=/direct`, puis `<site>/api/demo/scene/depart?vers=/journal` (bouton « Léna, 9h04 »).
   - Tour 2 : `<site>/api/demo/scene/apres-marc?vers=/direct?vue=semaine` (remplace `?vers=/tendances`, qui marche encore par une redirection de plus), puis `<site>/api/demo/scene/apres-marc?vers=/formation`. Secours : `<site>/api/demo/scene/boucle?vers=/formation`.
   - Tour 3 : `<site>/api/demo/scene/stagiaire?vers=/formation`, puis `<site>/api/demo/scene/referent?vers=/formation`.
   - Tour 4 : `<site>/api/demo/scene/apres-marc?vers=/direct`, puis `<site>/api/demo/scene/apres-marc?vers=/journal` (bouton « Marc, 14h10 »).
4. Direct (`auto`, option B) seulement sur décision d'Oscar : `bash backend/bin/mode-direct.sh`, variables du direct, redéploiement. Sans connexion : liens de scène en rejoué (`x-echo-repli: connexion` sur `/api/brief`), question de Formation en direct (`x-echo-mode: live` sur `/api/formation/question`). Avec un vrai compte : `x-echo-mode: live` sur `/api/brief`.

- Cookie `Secure`, règle commune au relais Next.js et au serveur Python : `1` toujours, `0` jamais, vide selon la requête. Le relais transmet `x-forwarded-proto` au serveur Python. En local en `http://`, rien ne change : la connexion marche.
- Le secret de session ne va jamais dans le dépôt, le Tableau ou un log. Tire-le avec `openssl rand -hex 16`.
- Mode direct (`live` ou `auto`) : même `HAL_SESSION_SECRET` côté Python, sinon les cookies ne se croisent pas.

**Après la finale (dimanche)**
1. `HAL_DEMO_SCENES=0` : plus de connexion sans mot de passe par lien.
2. Changer `HAL_SESSION_SECRET` : toutes les sessions ouvertes tombent.
3. Redéployer pour appliquer. Ou mettre le projet Vercel en pause s'il ne sert plus.
4. Mots de passe de démo : à refaire avant toute nouvelle mise en ligne publique.

## Mode direct (O10)
Pour la finale : le site Vercel parle au serveur Python du Mac d'Oscar par un tunnel ngrok à adresse fixe, `https://emphatic-tank-barman.ngrok-free.dev` (port 8000). Décision d'Oscar (Tableau, commentaire 7440712663, partie 3) : tunnel et moment du téléphone gardés, la bascule protège le lien.

- **Commande unique**, sur le Mac d'Oscar, depuis la racine du dépôt : `bash backend/bin/mode-direct.sh`. Elle :
  1. lit la clé du relais dans `.vca-tmp/relay-secret` (tirée par Python `secrets` au premier lancement, droits 600, jamais affichée, jamais dans Git) ;
  2. copie la base sauvegardée `.vca-tmp/demo-data-o14/` dans `.vca-tmp/mode-direct-data/` (l'original ne bouge jamais) ;
  3. la remet dans la scène `depart` d'O16 (`hal-demo-reset`) : fiche de Léna rouverte, Sami et Inès ouvertes, proposition `prop_6aa6a21362d1` « Retour terrain · Porte » en attente sans solution ; dates déplacées au jour même, heures gardées ;
  4. lance le serveur Python avec cette base et la clé, Whisper préchargé (`HAL_WHISPER_PRELOAD=1`), Ministral gardé en mémoire (`HAL_CHAT_KEEP_ALIVE=-1m`, chargé tout de suite, sans génération) ;
  5. ouvre `ngrok http 8000 --url <domaine>` ; 6. lance `caffeinate` (pas de veille) ; 7. affiche l'état.
  - Ctrl-C arrête seulement ses processus (par leur PID) et décharge Ministral. Option `--sans-tunnel` pour un essai en local.
- **Démo libre, base vierge (T03)** : `bash backend/bin/mode-direct.sh --vierge`. Sans option, rien ne change (scène `depart`). Avec `--vierge` :
  - étape 3 remplacée par `hal-demo-reset --vierge` : aucune fiche, aucune question posée, aucune proposition, aucune demande, aucun vecteur de terrain, aucune photo. Donc ni alerte « porte, voie 11 », ni chiffre hérité dans la vue Semaine ;
  - la base de Formation reste : vidéos et documents de Michel, document simulé de niveau 3. Une note sur une porte qui ne se verrouille plus a toujours son pont vers Michel ; une note Slack n'en a aucun ;
  - un seul secteur, `backend/config/secteurs-vierge.json` (`HAL_SECTORS_PATH`) : même `id` que la Relève de Quentin (`gare-de-lyon-suisse`), nom neutre « Démo libre · tous métiers ». Toute note validée arrive donc dans le brief de Quentin, quel que soit le métier ;
  - se combine avec `--sans-tunnel`. Relancer la commande remet la base vierge.
- **Commande des battles en démo libre** (Mac d'Oscar, racine du dépôt principal, à jour sur `main`) :

  ```
  HAL_SESSION_SECRET="$(cat .vca-tmp/session-secret-direct)" nohup bash backend/bin/mode-direct.sh --vierge > .vca-tmp/mode-direct-logs/run.log 2>&1 &
  echo $! > .vca-tmp/mode-direct-logs/script.pid
  ```

  Prêt quand `run.log` affiche « Mode direct prêt » et « base vierge, démo libre ». Arrêt : `kill "$(cat .vca-tmp/mode-direct-logs/script.pid)"`. Site : `https://echo-direct-hal-9001.vercel.app/connexion`, compte `technicien`.
- **Relève en direct (T03)** : la Relève lit le mode de chaque brief (`x-echo-mode`). Rejoué et fausses données : créneau du jour de la démo (05.12), requête inchangée. Direct (`live`) : créneau du jour réel, celui qui contient l'heure actuelle. Avant T03, une note du 06.12 tombait après le départ du créneau du 05.12 et n'apparaissait jamais. En direct, avec un vrai compte, Informer cache aussi les notes de démo (Léna, Marc), et le bandeau dit « En direct. Secteurs fictifs ; réponses calculées en local sur notre machine. ».
- **Remise à zéro avant la scène** : Ctrl-C, puis relancer la commande. La base repart de la copie sauvegardée. Côté navigateur, ouvrir `/api/demo/scene/depart?vers=/direct` (cookies de démo). Sans connexion, la Relève est rejouée (option B, O27) ; avec un vrai compte, elle est en direct.
- **Clé partagée** : serveur Python lancé avec `HAL_RELAY_KEY` ; chaque requête doit porter `x-hal-relay-key`, sinon 401 `RELAIS_REFUSE` avec l'en-tête `x-hal-relay: refuse` (une mauvaise connexion reste un 401 `IDENTIFIANTS_INVALIDES`, sans cet en-tête). Exception : `GET /health` reste ouvert, réduit à `{ "statut": "ok" }` sans la clé. Le relais Next.js envoie la clé et `ngrok-skip-browser-warning` à chaque appel. `hal-record` envoie aussi la clé si `HAL_RELAY_KEY` est posée.
- **Bascule** (`ECHO_MODE=auto`) : tunnel coupé, Mac éteint, serveur arrêté, clé refusée, 5xx ou page d'erreur ngrok donnent la réponse rejouée (voir « Modes du relais »). Exception : écriture coupée pendant l'envoi (voir « Mise en ligne »). Un 401 `CONNEXION_REQUISE` sans session est rejoué depuis O27 (option B). Mesure d'O20 : serveur arrêté en plein parcours, les 6 étapes suivantes rejouées, aucun 5xx.
- **Plan gratuit de ngrok** : un seul agent à la fois, un seul domaine fixe, volume de requêtes et de données limité par mois. Rafraîchir le fil toutes les 5 s au plus. Les vidéos et PDF sont servis par Vercel (`/media/`), jamais par le tunnel.

### `GET /api/fil?depuis=<heure>&limite=<n>` (O10)
Fil en direct du grand écran : les dernières fiches validées, **tous secteurs, la plus récente d'abord** (tri sur `heure`). Fonction `getFeed({ depuis, limite })`, type `FilResponse`. Interroger toutes les 5 s au plus.
- `depuis` (optionnel) : fiches dont l'heure est à partir de ce moment (ISO 8601 ; sans fuseau : heure de Paris). Absent : les dernières, quelle que soit leur date.
- `limite` (optionnel) : 20 par défaut, 100 au plus.
- Réponse :
```json
{ "depuis": null, "maintenant": "2026-12-06T14:02:00+01:00", "fiches": [ /* Fiche, la plus récente d'abord */ ] }
```
- Erreur : `REQUETE_INVALIDE` (400, `depuis` illisible ou `limite` sous 1).
- Mode rejoué : l'étape `fil` (scène `depart` : Inès 11h30, Sami 10h15, Léna 9h04, Léo 8h40, puis l'historique simulé), quels que soient les paramètres.
- Pour repérer une nouvelle fiche : comparer les `id` à ceux du tour précédent.

## Types communs

```json
// Source : d'où vient une information. `extrait` (O25) : les mots exacts du passage cité
{ "type": "signalement | video | document", "id": "sig_001", "titre": "Léna, 9h04", "auteur": "Léna", "date": "2026-12-05T09:04:00+01:00", "minute": "12:34", "page": null, "url": "/media/michel-portes.mp4#t=754", "extrait": "..." }

// Source d'une vidéo, exemple réel (formation-question-depart, enregistré le 05.12 à 20h56)
{ "type": "video", "id": "vid_michel_portes", "titre": "Michel · portes", "auteur": "Michel", "date": null, "minute": "00:10", "page": null, "url": "/media/michel-portes.mp4#t=10", "extrait": "Premier cas le plus fréquent, la porte ne se verrouille plus. Quand une porte ne se verrouille plus, on la réarme depuis le pupitre du conducteur. On appuie trois secondes sur le bouton de réarmement, puis on vérifie que le voyant vert s'allume." }

// Source d'un document (interview écrite en PDF) : pas de minute, une page
{ "type": "document", "id": "doc_michel_interview", "titre": "Michel · interview écrite", "auteur": "Michel", "date": null, "minute": null, "page": 2, "url": "/media/michel-interview.pdf#page=2" }

// Fiche de signalement
{ "id": "sig_001", "materiel": "Rame 63B", "organe": "Porte", "heure": "2026-12-05T09:04:00+01:00", "lieu": "Gare de Lyon, voie 11", "secteur": "gare-de-lyon-suisse", "gravite": "haute | moyenne | basse", "description": "La porte ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.", "statut": "ouvert | resolu", "auteur": "Léna", "transcription": "...", "resolution": null, "photo_url": "/api/signalements/sig_001/photo" }

// Résolution : champ `resolution` d'une fiche résolue (null tant qu'elle est ouverte)
{ "par": "Quentin", "le": "2026-12-05T19:20:00+01:00", "note": "Capteur de fin de course remplacé." }
```

- `statut`, `avertissement`, `remplace` (O32, facultatifs, sources de Formation seulement, dans `POST /api/formation/question`, le `pont` du brief et `POST /api/brief/question`) : `statut` et `avertissement` sont absents pour une source en vigueur, donc pour toutes les réponses enregistrées avant O32 ; `remplace` reste présent sur une source en vigueur qui en a remplacé une autre. `statut: "a_revoir"` : la source est encore citée, avec `avertissement`, une phrase prête à afficher (« À revoir : revue dépassée depuis le 01.12.2026 », « À revoir : Retour terrain validé le 06.12 : 3 signalements »). `remplace: { "media_id": "vid_michel_portes", "titre": "Michel · portes" }` : la source plus ancienne que celle-ci a remplacée. Une source `remplacee` ou `retiree` n'est jamais citée. Voir « Sources de Formation (O32) ».
- `extrait` (O25, facultatif) : le texte exact du passage cité, 280 caractères au plus, pour que le jury vérifie la citation sans ouvrir la vidéo. Vidéo ou audio : la transcription de Whisper à cette minute (le morceau cité, fautes comprises). Document : le texte de la page du PDF (le morceau cité). Signalement : sa `description`. Fiche « Retour terrain » : son texte. Seuls les espaces sont réduits ; `…` marque une coupe, au début ou à la fin. Depuis O32 (point 25 de Josué), un extrait trop long s'arrête à la fin de la dernière phrase complète qui tient dans les 280 caractères, sans `…` final ; si aucune phrase entière ne tient, il est coupé après le dernier mot entier, avec `…`. Extraits du pont réécrits ainsi dans `brief-gare`, `brief-gare-apres` et `brief-gare-boucle` ; les autres réponses enregistrées avant O32 gardent l'ancienne coupe. Texte trop long : la fenêtre de phrases qui partage le plus de mots avec la réponse qui le cite (sans modèle). Pont du brief : l'extrait commence à la phrase de l'expert citée. Absent ou `null` dans les réponses enregistrées avant O25 : le front le traite comme facultatif.
- `resolution.le` (Europe/Paris) : depuis O27, l'heure dite dans la note de réparation (`heure` du `PATCH`, 14h10 pour Marc) quand elle tombe entre l'heure de la fiche et maintenant ; sinon, ou sans `heure`, l'heure du serveur au moment du `PATCH`. Voir `PATCH /api/signalements/<id>`.
- Heures envoyées au serveur (`heure` d'une fiche ou d'un `PATCH`, `depuis` et `jusqua` du brief, des métriques et du fil) : ISO 8601, années 2000 à 2100 (O29). Hors de cette plage : refusées comme illisibles (400 `REQUETE_INVALIDE`), sauf l'`heure` d'un `PATCH`, remplacée par l'heure du serveur comme toute heure impossible.
- Une source de type `signalement` a `minute`, `page` et `url` à `null` ; `titre` vaut « auteur, heure » (« Léna, 9h04 »).
- `photo_url` (O11) : `"/api/signalements/<id>/photo"` si une photo a été jointe à la validation, sinon `null`. Le serveur le remplit ; une valeur envoyée par le front est ignorée. La fiche du brief (`problemes[].fiche`, `resolus[].fiche`) et celles des propositions le portent aussi.

### Calcul (O25)
Champ `calcul` des réponses de `POST /api/formation/question`, `POST /api/brief/question` et `POST /api/signalements/transcrire`. Il dit où la réponse a été calculée. Exemple réel (`formation-question-inconnue`, enregistré le 05.12 à 20h56) :

```json
{ "reponse": "Je ne sais pas.", "sources": [], "sait": false,
  "calcul": { "local": true, "ia_externe": false, "modeles": ["bge-m3"], "duree_ms": 55, "mesure": "2026-12-05T20:56:32+01:00" } }
```

- `local` vaut toujours `true` et `ia_externe` toujours `false` : le serveur Python n'appelle aucune IA en ligne. Phrase juste pour le jury : « aucune IA externe ». Ne jamais écrire « rien ne sort du site » : en mode direct, la requête passe par Vercel et le tunnel ngrok.
- `modeles` : seulement les modèles locaux **vraiment appelés** pour cette réponse, dans l'ordre du premier appel. Chaque adaptateur (Ollama, faster-whisper) note son modèle quand il répond ; un appel en échec (Ollama éteint) n'est pas noté. Noms : `bge-m3` (vecteurs), `ministral-3:14b` (réponse, fiche), `whisper-small` (note vocale). « Je ne sais pas. » sans appel à Ministral : `["bge-m3"]`. Note écrite : `["ministral-3:14b"]`. Note vocale : `["whisper-small", "ministral-3:14b"]`, plus `bge-m3` pour une réparation (clôture proposée).
- `duree_ms` : mesuré sur le serveur Python, de la requête lue (note vocale reçue) à la réponse prête. Le trajet réseau n'y est pas.
- `mesure` : l'heure du serveur à la fin du calcul (ISO 8601, Europe/Paris).
- Mode rejoué : le `calcul` de l'enregistrement, avec son heure réelle. Absent dans les réponses enregistrées avant O25 et dans les fausses données : le front le traite comme facultatif.

## Routes

### `POST /api/signalements/transcrire`
- Entrée, au choix :
  - note vocale : `multipart/form-data`, champ `audio` (fichier) et champ `auteur`. Fournir un fichier autonome lisible par FFmpeg, par exemple WebM/Opus (micro du navigateur), Ogg, WAV, M4A ou MP3. La conversion lit uniquement le fichier transmis. La limite par défaut est de 25 Mio.
  - note écrite : JSON `{ "texte": "...", "auteur": "Léna" }`, ou `multipart/form-data` avec les champs `texte` et `auteur` (forme obligatoire avec une photo).
  - photo (O11, facultative, multipart seulement) : champ `photo`, avec la note vocale ou écrite. JPEG, PNG ou HEIC (iPhone, converti en JPEG sur le Mac par `sips`). Le type est lu dans le contenu, pas dans le nom. 10 Mo au plus.
- Sortie : `{ "transcription": "...", "fiche": <Fiche sans id, statut "ouvert">, "assistee": true, "nature": "probleme | reparation", "cloture_possible": null, "lu_sur_photo": [], "texte_photo": "", "calcul": <Calcul> }`
  - `calcul` (O25) : voir « Calcul ». Exemple réel, note vocale de Léna : `{ "local": true, "ia_externe": false, "modeles": ["whisper-small", "ministral-3:14b"], "duree_ms": 35705, "mesure": "2026-12-05T20:54:36+01:00" }`. Avec `assistee: false` (Ollama éteint), Ministral n'est pas listé.
  - Chaque nouveau brouillon direct porte un UUID v4 dans `fiche.operation_id`. Conserver cette valeur pendant la correction de la fiche et ses tentatives d’envoi. Les anciens enregistrements de démo peuvent omettre ce champ.
- Photo (O11) :
  - Ministral lit la photo dans le **même appel** que la fiche. Il lit le matériel seulement (numéro de rame, plaque, panneau, organe visible). Il ne décrit jamais une personne. Consigne à l'écran : « Photographiez le matériel, pas les personnes. »
  - `texte_photo` : les inscriptions lues sur la photo, par exemple `"RAME 63B"`. `""` sans photo ou sans texte lisible.
  - `lu_sur_photo` : les champs dont la valeur vient **seulement** de la photo, pas de la note : `"materiel"`, `"lieu"`, `"organe"`. Exemple : `["materiel"]`. Le front marque ces champs « lu sur la photo, à confirmer ». `[]` sans photo.
  - Un numéro (rame, voie) qui n'est ni dans la note ni dans `texte_photo` est refusé : le champ vaut `""`. Le modèle produit aussi `texte_photo`. L’agent compare la proposition à la photo avant validation.
  - La photo n'est pas gardée : le front la garde à l'écran et la renvoie avec la fiche validée (`POST /api/signalements`).
- Clôture à la voix (O05) :
  - `nature` : la note signale un problème (`probleme`) ou une réparation (`reparation`). Donnée par le même appel à Ministral que la fiche. `""` si `assistee: false`.
  - `cloture_possible` : pour une réparation, la fiche **ouverte** du même secteur qui a lancé le problème, sinon `null`. La fiche la plus proche sous le seuil donne le problème. Parmi les fiches sous le seuil, même matériel et même organe, la plus ancienne est proposée (Léna avant Inès, depuis O13). Exemple : `{ "id": "sig_f7cf9565295b", "texte": "Ce message règle-t-il le problème de Sami de 10h15 ?" }`. Un autre jour : « … de Léna du 04/12 à 23h10 ? ».
  - Rien n'est clos par cette route. Si l'agent répond oui, le front appelle `PATCH /api/signalements/<id>` avec `{ "statut": "resolu", "par": <auteur de la note>, "note": <fiche.description> }`. Le brouillon de réparation n'a pas besoin d'être enregistré.
- Règles :
  - Rien n'est enregistré : c'est un brouillon, à valider par `POST /api/signalements`.
  - Champs vides permis : un champ que la note ne donne pas vaut `""`, jamais une valeur inventée. Le front les montre à remplir. Exception (T01) : `materiel` et `organe` jamais nommés valent `"Non précisé"`, à corriger par l'agent s'il le souhaite.
  - Tout métier (T01) : la note peut venir de n'importe quel métier (usine, hôpital, énergie, chantier, entrepôt, informatique). `materiel` reprend ce qui est nommé, logiciel compris (« Slack », « VPN », « Presse 2 »). Première lettre en majuscule. `secteur` reste `""` si aucun secteur de la liste ne correspond : le front met son secteur par défaut.
  - Lieu dit (T03) : chaque mot de 3 lettres ou plus de `lieu` doit être dans la note ou dans `texte_photo` (accents, casse et espaces ignorés), sinon `lieu` vaut `""`. Exemple : « La porte de la rame 63B ne se verrouille plus » ne donne plus « gare de Lyon », pris dans le glossaire.
  - `secteur` est un `id` de `GET /api/secteurs`, ou `""`. `gravite` vaut `haute`, `moyenne`, `basse` ou `""`.
  - `heure` : l'heure dite dans la note, sinon l'heure du serveur (Europe/Paris, ISO 8601).
  - `assistee: false` : l'IA locale (Ollama) ne répond pas. La fiche revient quand même : `description` = la transcription, `heure` = l'heure du serveur, `auteur` rempli, les autres champs vides, à remplir par l'agent.
- Erreurs : `AUDIO_ILLISIBLE` (400, fichier vide, illisible ou trop lourd), `NOTE_TROP_LONGUE` (400, plus de 120 s de son ; durée mesurée sur le son décodé par ffmpeg, jamais lue dans les métadonnées du fichier ; réglage `HAL_AUDIO_NOTE_MAX_SECONDS` ; les vidéos et audios de Formation n'ont pas de limite), `PHOTO_ILLISIBLE` (400, photo vide, illisible, sans dimensions lisibles, d'un autre format ou de plus de 10 Mo ; rien n'est envoyé au modèle), `PHOTO_TROP_GRANDE` (400, plus de 50 millions de pixels ; dimensions lues dans l'en-tête PNG ou JPEG, ou par `sips -g` pour un HEIC, avant tout décodage ; réglage `HAL_PHOTO_MAX_PIXELS`), `TRANSCRIPTION_VIDE` (400, aucune parole ou texte vide), `CHAMP_MANQUANT` (400, `auteur` absent), `REQUETE_INVALIDE` (400), `MODELE_INDISPONIBLE` (503, Whisper absent)
- Statut : réel en local (O03, photo O11)

### `POST /api/signalements`
- Entrée : la fiche validée ou corrigée par l'agent (format Fiche, sans `id` ; un `id` envoyé est ignoré). Les valeurs envoyées sont celles enregistrées.
  - sans photo : JSON, la fiche.
  - avec photo (O11) : `multipart/form-data`, champ `fiche` (la fiche en JSON, texte) et champ `photo` (le même fichier qu'au brouillon). La photo est rangée avec la fiche ; `fiche.photo_url` y renvoie.
- En direct, renvoyer la même fiche et la même photo avec le même `operation_id` rend la réponse de création initiale pour ce compte. Réutiliser cet identifiant avec un contenu différent donne HTTP 409 `OPERATION_EN_CONFLIT`. Pour un brouillon construit par le client, générer l’UUID une seule fois. Les anciens clients qui omettent ce champ créent une fiche à chaque envoi.
- Champs obligatoires, non vides : `heure`, `secteur`, `gravite`, `description`, `auteur`. `lieu` peut rester vide. `materiel` et `organe` vides sont enregistrés `"Non précisé"` (T01), jamais refusés. Une nouvelle fiche est toujours `ouvert` (un `statut` envoyé est ignoré) : on la résout ensuite par `PATCH`.
- `heure` : ISO 8601 ; sans fuseau, elle est lue en Europe/Paris.
- Sortie (201) : `{ "fiche": <Fiche avec id> }`, `id` de la forme `sig_3f9a1c2b7d4e`.
- Erreurs : `CHAMP_MANQUANT` (400, le message liste les champs vides), `SECTEUR_INCONNU` (400), `REQUETE_INVALIDE` (400, heure illisible, gravité hors liste, champ `fiche` absent ou pas du JSON), `PHOTO_ILLISIBLE` et `PHOTO_TROP_GRANDE` (400, comme au brouillon), `MODELE_INDISPONIBLE` (503 : rien n'est enregistré, ni fiche ni photo, l'agent réessaie)
- Statut : réel en local (O03, photo O11)

### `GET /api/signalements/<id>/photo`
- Sortie (200) : l'image, `content-type` `image/jpeg` ou `image/png`. C'est l'adresse de `fiche.photo_url` : à mettre telle quelle dans `<img src>`.
- Erreurs : `SIGNALEMENT_INCONNU` (404), `PHOTO_ABSENTE` (404, fiche sans photo ou fichier absent, également en mode fausses données), `REJOUE_ABSENT` (404, mode `replay` : aucune photo enregistrée).
- Si le stockage des photos est temporairement indisponible, la fiche conserve son lien. La même URL sert de nouveau la photo dès la restauration du fichier. Les photos sans fiche restent inaccessibles par l’API. Pour les déplacer vers `photos-orphaned/`, arrêter tous les serveurs qui écrivent dans la base ou le dossier des photos, vérifier que le stockage est monté, puis lancer `uv run python -m hal.signaler.quarantine --serveurs-arretes` depuis `backend/` avec le même `HAL_DATA_DIR`.
- Statut : réel en local (O11)

### `PATCH /api/signalements/<id>`
- Résoudre : `{ "statut": "resolu", "par": "Quentin", "note": "Capteur de fin de course remplacé." }`. Le serveur ajoute l'heure (`resolution.le`).
- Résoudre depuis une note de réparation (O27, bouton « C'est réglé » après « Ce message règle-t-il le problème de Léna de 9h04 ? ») : ajouter `heure`, la `fiche.heure` du brouillon de réparation. Fonction `resolveReport(id, par, note, brouillon.fiche.heure)`.

```json
{ "statut": "resolu", "par": "Marc", "note": "Nettoyage du capteur de fin de course…", "heure": "2026-12-05T14:10:00+01:00" }
```

- `resolution.le` vaut alors l'heure dite dans la note (14h10), pas celle de la validation (15h54). Le brief dit « Réglé à 14h10 par Marc », la boucle « (Marc, le 05/12 à 14h10) », et le temps moyen de résolution compte jusqu'à 14h10.
- Règle de `heure` : lue en Europe/Paris si sans fuseau, coupée à la minute. Gardée si elle tombe entre l'heure de la fiche et maintenant. Dans le futur, avant la fiche qu'elle clôt, ou hors des années 2000 à 2100 (O29) : heure du serveur, comme sans `heure`. Illisible : 400 `REQUETE_INVALIDE`.
- Rouvrir : `{ "statut": "ouvert" }`. `resolution` repasse à `null`.
- Sortie (200) : `{ "fiche": <Fiche avec id et resolution> }`
- Règles : `par` (qui) et `note` (comment) sont obligatoires pour résoudre. Résoudre une fiche déjà résolue remplace sa résolution.
- Erreurs : `SIGNALEMENT_INCONNU` (404), `CHAMP_MANQUANT` (400, le message liste `par` ou `note`), `REQUETE_INVALIDE` (400, statut hors liste ou `heure` illisible)
- Statut : réel en local (O04) ; `heure` réelle en local (O27). Rejoué : `signalement-resolu` réenregistré le 05.12 à 23h01, `resolution.le` 14h10.

### `GET /api/brief?secteur=<id>&depuis=<heure>`
- Entrée : `secteur` (obligatoire), `depuis` (heure de la dernière prise de service, ISO 8601). Sans `depuis` : 12 h avant l'heure du serveur. Sans fuseau : lu en Europe/Paris.
- Sortie, exemple réel raccourci (« ... »), calculé le 05.12 à 12h51 sur la vidéo de test simulée. La phrase de l'expert reprend la transcription de Whisper telle quelle, fautes comprises (« voyant vers allume ») :

```json
{
  "secteur": "gare-de-lyon-suisse",
  "depuis": "2026-12-05T07:00:00+01:00",
  "problemes": [
    {
      "fiche": { "id": "sig_45394577e534", "materiel": "Rame 63B", "organe": "Porte", "gravite": "haute", "statut": "ouvert", "auteur": "Léna", "heure": "2026-12-05T09:04:00+01:00", "description": "...", "resolution": null, "...": "..." },
      "source": { "type": "signalement", "id": "sig_45394577e534", "titre": "Léna, 9h04", "auteur": "Léna", "date": "2026-12-05T09:04:00+01:00", "minute": null, "page": null, "url": null },
      "pont": {
        "texte": "Procédure habituelle : pour tester l'outil, premier sujet, les portes des rames, quand une porte ne se verrouille plus, on commence par réarmer la porte depuis le pupitre du conducteur, on appuie sur le bouton de réarmement pendant trois secondes, puis on vérifie que le voyant vers allume (vidéo de Michel, 00:00). Mais à 9h04, Léna a signalé que la porte de l UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.",
        "source": { "type": "video", "id": "vid_michel_portes", "titre": "Michel · portes (simulé)", "auteur": "Michel", "date": null, "minute": "00:00", "page": null, "url": "/media/michel-portes.mp4#t=0" }
      }
    }
  ],
  "resolus": [
    {
      "fiche": { "id": "sig_3c41f20b0373", "organe": "Climatisation", "statut": "resolu", "auteur": "Inès", "heure": "2026-12-05T08:30:00+01:00", "resolution": { "par": "Quentin", "le": "2026-12-05T12:51:00+01:00", "note": "Disjoncteur du groupe de clim relancé, la voiture refroidit." }, "...": "..." },
      "source": { "type": "signalement", "id": "sig_3c41f20b0373", "titre": "Inès, 8h30", "auteur": "Inès", "date": "2026-12-05T08:30:00+01:00", "minute": null, "page": null, "url": null },
      "texte": "Réglé à 12h51 par Quentin : disjoncteur du groupe de clim relancé, la voiture refroidit. Signalé à 8h30 par Inès."
    }
  ]
}
```
- `depuis` (sortie) : la période retenue, toujours remplie, ISO 8601 Europe/Paris.
- `problemes` : les fiches **ouvertes** du secteur dont l'heure est après `depuis`. Tri : gravité (haute, moyenne, basse), puis la plus récente d'abord. Chacune a sa `source` (qui, quand).
- `pont` : texte à trous, sans modèle de langue. « Procédure habituelle : <phrase de l'expert> (vidéo de <auteur>, <minute>). Mais à <heure>, <auteur> a signalé que <description>. » Les mots de l'expert et ceux de l'agent sont repris tels quels. Si la phrase vient d'une interview écrite : « (interview de <auteur>, page <n>) », ou « (interview de <auteur>) » sans page, et `pont.source.type` vaut `document`. L'expert passe d'abord. Sans passage d'expert assez proche, le pont peut citer une fiche « Retour terrain » validée (O05), par ses solutions : « Retour terrain validé : <solutions> (fiche Retour terrain · Porte · Rame 63B). Mais à … », `pont.source.auteur` vaut « Retour terrain » et `url` vaut `null`. `pont.source` ouvre la vidéo à la minute. `pont` vaut `null` sous le seuil de similarité, ou si l'IA locale est éteinte. Le brief revient toujours, même sans Ministral.
- Heure du pont : « à 9h04 » le jour même, « hier à 23h10 » la veille, « le 03/12 à 9h04 » avant.
- `pont.source.extrait` (O25) : la transcription de l'expert à partir de la phrase citée, 280 caractères au plus. Exemple réel (`brief-gare`, Inès) : pont « Procédure habituelle : premier cas le plus fréquent, la porte ne se verrouille plus (vidéo de Michel, 00:10). … », extrait « …Premier cas le plus fréquent, la porte ne se verrouille plus. Quand une porte ne se verrouille plus, on la réarme depuis le pupitre du conducteur. On appuie trois secondes sur le bouton de réarmement, puis on vérifie que le voyant vert s'allume. Si le voyant vert ne s'allume… ». Fiche « Retour terrain » : l'extrait commence à ses solutions. `problemes[].source` et `resolus[].source` portent la description de la fiche.
- `resolus` : les fiches du secteur **résolues pendant la période** (heure de résolution après `depuis`), même signalées avant. La plus récente résolution d'abord. Pas de `pont` : un problème résolu n'est jamais présenté comme un danger actuel (décision d'Oscar). `texte` est prêt à afficher.
- Listes vides : le front affiche « Rien de signalé ».
- `metriques` (O14) : la ligne des 7 derniers jours, prête à afficher, sans modèle de langue. `{ "texte": "Cette semaine sur ton secteur : 8 portes, 3 freins, 2 chauffages, 10 autres.", "alerte": "Problème qui revient : porte, voie 11, 7 fois en 7 jours.", "detail": <Metriques> }`. `texte` nomme les 3 organes les plus signalés ; « Non précisé » n'est pas un organe et compte dans « autres » (T03). `alerte` : le problème le plus répété (même organe, même lieu, 3 fois au moins), sinon `null`. `detail` : la réponse de `GET /api/metriques` sans dates (7 derniers jours, quel que soit `depuis`). Sans signalement : « Cette semaine sur ton secteur : aucun signalement. ». Les réponses rejouées enregistrées avant O14 n'ont pas ce champ : le front le traite comme facultatif.
- Erreurs : `SECTEUR_INCONNU` (400, secteur absent ou hors liste), `REQUETE_INVALIDE` (400, `depuis` illisible)
- Statut : réel en local (O04, ligne `metriques` O14)

### `GET /api/metriques?secteur=<id>&depuis=<heure>&jusqua=<heure>` (O14)
- Entrée : `secteur` (obligatoire), `depuis` et `jusqua` (facultatifs, ISO 8601 ; sans fuseau : lus en Europe/Paris). Période : `[depuis, jusqua)`, fin exclue. Sans `jusqua` : maintenant, et la minute en cours compte (T03, comme les questions) : une fiche validée à 10h59 et lue à 10h59 est comptée. Sans `depuis` : 7 jours avant `jusqua`, comptés sur l'horloge de Paris (même heure, même au changement d'heure).
- Sortie (200), exemple réel raccourci (`metriques-gare`, enregistré le 05.12 à 15h54 sur la base de démo, historique simulé compris) :

```json
{
  "secteur": "gare-de-lyon-suisse", "depuis": "2026-11-28T15:54:00+01:00", "jusqua": "2026-12-05T15:54:00+01:00", "fuseau": "Europe/Paris",
  "total": 23, "ouverts": 6, "regles": 17, "simulees": 20, "ecart": 23,
  "resolution_moyenne": { "nombre": 17, "minutes": 421, "texte": "7 h 01 min" },
  "par_organe": [{ "cle": "porte", "libelle": "Porte", "nombre": 8, "ouverts": 3, "regles": 5, "precedent": 0, "ecart": 8 }, "..."],
  "par_materiel": [{ "cle": "rame 64a", "libelle": "Rame 64A", "nombre": 4, "ouverts": 1, "regles": 3, "precedent": 0, "ecart": 4 }, "..."],
  "par_lieu": [{ "cle": "voie 11", "libelle": "voie 11", "nombre": 8, "ouverts": 2, "regles": 6, "precedent": 0, "ecart": 8 }, "..."],
  "recurrents": [{ "organe": "Porte", "lieu": "voie 11", "nombre": 7, "ouverts": 2, "materiels": 6, "dernier": "2026-12-05T11:30:00+01:00", "texte": "Porte, voie 11 : 7 signalements, 2 encore ouverts." }],
  "precedente": { "depuis": "2026-11-21T15:54:00+01:00", "jusqua": "2026-11-28T15:54:00+01:00", "total": 0, "ouverts": 0, "regles": 0, "resolution_moyenne": { "nombre": 0, "minutes": null, "texte": "aucun problème réglé" } }
}
```
- Chaque chiffre vient d'une requête SQL constante et paramétrée sur les fiches (`backend/hal/metriques/store.py`). Aucun modèle de langue, aucun vecteur.
- Une fiche compte dans la période si son **heure de signalement** y tombe. `ouverts` et `regles` : son statut **maintenant**.
- `par_organe`, `par_materiel`, `par_lieu` : du plus signalé au moins signalé. `precedent` : même compte sur la période précédente de même durée ; `ecart` = `nombre` - `precedent`. Un organe absent cette semaine mais présent avant reste listé avec `nombre: 0`, pour la comparaison.
- Normalisation sans IA (`backend/hal/metriques/keys.py`), pour compter juste :
  - lieu : la voie ou le quai nommé (« Gare de Lyon, voie 11 », « gare de Lyon voie 11 », « Voie n°11 » donnent `voie 11`), sinon le lieu en minuscules ; vide : `libelle` « lieu non précisé » ;
  - matériel : « Rame 63B », « la 63B », « rame 63 b » donnent `rame 63b` ;
  - organe : minuscules, singulier (« Portes » donne `porte`).
- `recurrents` : même organe au même lieu, 2 fois au moins dans la période ; 5 au plus, du plus fréquent au moins fréquent.
- `resolution_moyenne` : moyenne de (heure de résolution - heure de signalement) des fiches de la période déjà réglées.
- `simulees` : fiches de l'historique fictif (`hal-historique`, transcription « Historique simulé (O14) … ») comptées dans `total`. Plus de 0 : afficher le bandeau « données simulées ».
- Erreurs : `SECTEUR_INCONNU` (400, secteur absent ou hors liste), `REQUETE_INVALIDE` (400, date illisible, ou `depuis` après `jusqua`)
- Mode rejoué : `metriques-gare` (Léna ouverte), et `metriques-gare-apres` quand le cookie de démo a l'étape `resolu`, comme le brief.
- Statut : réel en local (O14)

#### Champ `questions` (O23, facultatif)
Questions posées à HAL sur la même période. Exemple réel (`metriques-gare`, réenregistré le 05.12 à 20h36 sur la base de démo ; toutes simulées) :

```json
"questions": {
  "total": 15, "sans_reponse": 5, "simulees": 15,
  "par_theme": [
    { "cle": "porte", "libelle": "Porte", "nombre": 6, "sans_reponse": 1, "exemple": "Porte qui frotte à l'ouverture : quelle pièce faut-il graisser ?" },
    { "cle": "pantographe", "libelle": "Pantographe", "nombre": 3, "sans_reponse": 3, "exemple": "Qui sait réparer un pantographe sur la voie 7 ?" },
    { "cle": "climatisation", "libelle": "Climatisation", "nombre": 3, "sans_reponse": 0, "exemple": "Comment relancer le disjoncteur du groupe de clim ?" },
    { "cle": "frein", "libelle": "Frein", "nombre": 2, "sans_reponse": 0, "exemple": "Le frein de parking de la 62B est réparé ?" },
    { "cle": "autre", "libelle": "Autre", "nombre": 1, "sans_reponse": 1, "exemple": "Où trouver le planning des astreintes ?" }
  ]
}
```
- Source : chaque question de `POST /api/formation/question` et de `POST /api/brief/question` est gardée dans SQLite (table `questions_posees`) : texte, thème, heure, route, secteur (brief seulement), niveau du lecteur, `sait`. Aucun nom, aucun identifiant de compte. Une question refusée (vide, secteur inconnu) ou une erreur du modèle ne compte pas.
- Périmètre : les questions du brief **de ce secteur**, plus toutes les questions de Formation (sans secteur, elles servent tous les secteurs).
- Période : celle des fiches. Sans `jusqua`, la minute en cours compte aussi.
- `sans_reponse` : questions où HAL a répondu « Je ne sais pas. » (`sait: false`). Chacune montre un savoir à enregistrer avec un expert.
- `par_theme` : 5 au plus, du plus posé au moins posé (à égalité : le plus de `sans_reponse` d'abord). `exemple` : la dernière question du thème restée sans réponse, sinon la dernière question du thème.
- Thème sans IA (`backend/hal/metriques/questions.py`), mots comparés sans accent, casse ni pluriel, comme `keys.py` : d'abord un organe déjà signalé (« Comment débloquer une porte ? » donne `porte`), puis un terme du glossaire, hors lieux et rame (« pantographe »), sinon `autre`. Un mot de 4 lettres ou plus qui commence un terme long le désigne (« clim » donne `climatisation`).
- `simulees` : questions de l'historique fictif (`hal-historique`). Plus de 0 : afficher le bandeau « données simulées ».
- Absent ou `null` : pas de journal des questions (ancienne réponse rejouée, comme `metriques-siege`).
- Statut : réel en local (O23)

### `POST /api/brief/question`
- Entrée : `{ "secteur": "gare-de-lyon-suisse", "depuis": "2026-12-05T07:00:00+01:00", "question": "La 63B a-t-elle déjà eu ce problème ?" }`
- Sortie : `{ "reponse": "...", "sources": [<Source>], "sait": true, "calcul": <Calcul> }`. Sans source fiable : `{ "reponse": "Je ne sais pas.", "sources": [], "sait": false, "calcul": { ..., "modeles": ["bge-m3"] } }`. Voir « Calcul » (O25).
- Règles : la réponse s'appuie seulement sur les signalements du secteur (ouverts ou résolus, toutes dates : la question peut porter sur l'historique) et sur la base Formation ; chaque phrase cite sa source, `[1]` = `sources[0]`. Un signalement résolu est dit réglé, avec qui et quand. Sans source au-dessus du seuil : « Je ne sais pas. », sans appeler le modèle. `depuis` est accepté mais ne filtre pas.
- Erreurs : `QUESTION_VIDE`, `QUESTION_TROP_LONGUE` (400, voir `POST /api/formation/question`), `SECTEUR_INCONNU`, `MODELE_INDISPONIBLE` (503, Ministral éteint)
- Statut : réel en local (O04)

### `GET /api/secteurs`
- Sortie : `{ "secteurs": [{ "id": "gare-de-lyon-suisse", "nom": "Gare de Lyon · trains vers la Suisse" }] }`
- Liste fictive, lue dans `backend/config/secteurs.json`.
- Statut : réel en local (O03)

### `POST /api/formation/question`
- Entrée : `{ "question": "Comment débloquer une porte qui ne se verrouille plus ?" }`
- Sortie : `{ "reponse": "...", "sources": [<Source>], "sait": true, "calcul": <Calcul> }`. Sans source fiable : `{ "reponse": "Je ne sais pas.", "sources": [], "sait": false, "calcul": { ..., "modeles": ["bge-m3"] } }`. Voir « Calcul » (O25). Chaque source porte son `extrait`.
- Erreurs : `QUESTION_VIDE`, `QUESTION_TROP_LONGUE` (400, O29 : plus de 500 caractères, espaces autour exclus ; message « Question trop longue : 500 caractères au plus. Raccourcis-la. » ; refusée avant tout appel de modèle, jamais comptée dans les métriques). Le client (`askFormation`, `askBrief`) la refuse avant l'envoi, dans tous les modes, rejoué compris : constantes `QUESTION_MAX_CARACTERES`, `MESSAGE_QUESTION_TROP_LONGUE`, fonction `questionTropLongue()`. Formation et Relève affichent ce message dans la barre du dock et gardent la question dans le champ.
- Sources : vidéos et audios des experts (`type: "video"`, `minute`, `url` en `#t=<secondes>`) et interviews écrites (`type: "document"`). Une même réponse peut citer les deux.
- Cas document : `minute` vaut `null`. Pour un PDF, `page` est la page citée (à partir de 1) et `url` vaut `/media/<fichier>#page=<n>` : le lecteur PDF du navigateur ouvre cette page. Pour un `.txt` ou un `.md`, `page` vaut `null` et `url` vaut `/media/<fichier>`.
- `[n]` dans `reponse` désigne `sources[n-1]`. Deux extraits de la même page d'un document partagent un seul numéro.
- Fiche « Retour terrain » validée (O05) : `type: "document"`, `auteur: "Retour terrain"`, `titre` comme « Retour terrain · Porte · Rame 63B », `page` et `url` à `null` (pas de fichier : son texte est dans `GET /api/formation/propositions`).
- Niveau (O15) : seuls les extraits au niveau connecté ou en dessous sont cherchés. Un extrait plus haut ne donne ni phrase, ni source : la réponse peut devenir « Je ne sais pas. ». Une source de niveau 2 ou 3 n'a pas de fichier public (`url: null`).
- Statut : réel en local (O02 vidéos, O08 documents, O05 fiches validées, O15 niveaux)

### Demandes d'enregistrement (O25)
Écho sait ce qui lui manque et le demande. Les métriques comptent les questions restées sans réponse par thème (`metriques.questions.par_theme`, O23 : « pantographe, 3 questions, 3 sans réponse »). Un clic transforme un thème en demande « à enregistrer » avec l'expert. Une demande par thème, gardée dans la même base SQLite (table `demandes_enregistrement`). Aucun modèle de langue. En direct, compte de l'équipe exigé, comme les métriques : sans session, 401 `CONNEXION_REQUISE`.

```json
// Demande, exemple réel (demande-pantographe, enregistré le 05.12 à 20h53 sur la base de démo)
{ "id": "dem_e8fde691e985", "theme": "pantographe", "libelle": "Pantographe", "exemple": "Qui sait réparer un pantographe sur la voie 7 ?", "statut": "a_enregistrer", "creee": "2026-12-05T20:53:00+01:00" }
```

#### `POST /api/formation/demandes`
- Entrée : `{ "theme": "pantographe" }`, une clé de `metriques.questions.par_theme[].cle`. Casse, accents et pluriel ne comptent pas (« Pantographes » donne `pantographe`).
- Sortie (201) : la Demande créée. `exemple` : la dernière question du thème restée sans réponse, sinon la dernière question du thème. `libelle` : comme dans les métriques. `creee` : heure du serveur, Europe/Paris.
- Même thème déjà demandé : 200 avec la demande existante, inchangée.
- Erreurs : `THEME_INCONNU` (400, aucune question de ce thème dans le journal), `CHAMP_MANQUANT` (400, `theme` absent ou vide), `CONNEXION_REQUISE` (401, en direct sans session)
- Mode rejoué : voir « Modes du relais » (cookie `hal_demandes`).
- Statut : réel en local (O25)

#### `GET /api/formation/demandes`
- Sortie (200) : `{ "demandes": [<Demande>] }`, la plus récente d'abord. Liste vide : `{ "demandes": [] }`.
- Statut : réel en local (O25)

### Boucle du terrain vers la Formation (O05)
Un problème signalé 3 fois devient une fiche de formation proposée au référent. Conditions : 3 fiches distinctes, même secteur, même organe, descriptions proches (collection « terrain », distance 0,40 au plus de la nouvelle fiche). Ouvertes ou résolues, toutes comptent. Le test se fait à chaque `POST /api/signalements`, sans modèle de langue. Une 4e fiche proche rejoint la proposition en attente. Une fiche appartient à une seule proposition ; celles d'une proposition validée ou rejetée ne comptent plus.

```json
// Proposition
{
  "id": "prop_375196cd3d1c",
  "statut": "proposee | validee | rejetee",
  "secteur": "gare-de-lyon-suisse",
  "organe": "Porte",
  "titre": "Retour terrain · Porte · Rame 63B",
  "texte": "Problème signalé 3 fois : la porte de l'UM ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas (Léna, le 05/12 à 9h04) ; porte de la rame 63B bloquée : elle ne se verrouille pas, même après réarmement au pupitre (Sami, le 05/12 à 10h15) ; encore la porte de la 63B : verrouillage impossible, le réarmement depuis le pupitre ne change rien (Inès, le 05/12 à 11h30).\n\nSolutions notées : capteur de fin de course nettoyé, la porte se verrouille (Quentin, le 05/12 à 13h33).",
  "nombre": 3,
  "creee_le": "2026-12-05T13:33:00+01:00",
  "fiches": [<Fiche avec resolution>, "..."],
  "decision": null,
  "source": null
}
```
- `texte` : texte à trous, sans modèle de langue. « Problème signalé <n> fois : <descriptions> (<auteur>, le <jj/mm> à <heure>). Solutions notées : <notes de résolution> (<qui>, le …). » Sans résolution : « Solutions notées : aucune pour l'instant. ». En attente, il suit ses fiches (une résolution ajoutée apparaît) ; une fois décidé, il est figé.
- `fiches` : les fiches sources, de la plus ancienne à la plus récente, avec leur `resolution`.
- `decision` : `{ "par": "Nadia", "le": "<heure du serveur>" }` une fois validée ou rejetée.
- `source` : la Source Formation, une fois validée (`type: "document"`, `auteur: "Retour terrain"`, `url: null`). Sinon `null`.

#### `GET /api/formation/propositions?statut=<statut>`
- `statut` (optionnel) : `proposee`, `validee` ou `rejetee`. Sans lui : toutes.
- Sortie : `{ "propositions": [<Proposition>] }`, les `proposee` d'abord, puis la plus récente d'abord.
- Erreurs : `REQUETE_INVALIDE` (400, statut hors liste)
- Statut : réel en local (O05)

#### `POST /api/formation/propositions/<id>/valider`
- Entrée : `{ "par": "Nadia", "texte": "texte corrigé, optionnel" }`. Sans `texte` : le texte proposé.
- Effet : la fiche entre dans la collection « formation », comme document de « Retour terrain », en un seul morceau. Formation (`POST /api/formation/question`) et le pont du brief peuvent la citer.
- Sortie : `{ "proposition": <Proposition validee, avec decision et source> }`
- Erreurs : `PROPOSITION_INCONNUE` (404), `PROPOSITION_TRAITEE` (409, déjà validée ou rejetée), `CHAMP_MANQUANT` (400, `par` vide), `MODELE_INDISPONIBLE` (503, bge-m3 éteint : rien n'est changé, réessayer)
- Statut : réel en local (O05)

#### `POST /api/formation/propositions/<id>/rejeter`
- Entrée : `{ "par": "Nadia" }` (optionnel). Rien n'entre dans Formation.
- Sortie : `{ "proposition": <Proposition rejetee> }`
- Erreurs : `PROPOSITION_INCONNUE` (404), `PROPOSITION_TRAITEE` (409)
- Statut : réel en local (O05)

### Sources de Formation (O32)
Un savoir vieillit. Chaque source de la base Formation (vidéo, audio, document, fiche « Retour terrain ») a un statut : `en_vigueur`, `a_revoir`, `remplacee` ou `retiree`, avec `revoir_le` (prochaine revue, AAAA-MM-JJ), `motif` et `remplace_par`. Écho ne cite jamais une source remplacée ou retirée, et avertit sur une source à revoir.

- Stockage : dans les métadonnées des morceaux de la source, dans ChromaDB. Un changement de statut réécrit ces métadonnées sur place : aucun vecteur n'est recalculé. Une base faite avant O32 reçoit `statut: en_vigueur` au démarrage, sans réindexer.
- Recherche : `remplacee` et `retiree` sont exclues dans la requête ChromaDB elle-même (`where`), à côté du filtre de niveau (O15) : leurs extraits ne quittent pas la base et ne sont jamais lus par le modèle. Pour tous, admin compris.
- `a_revoir`, deux causes :
  1. `revoir_le` passée : calculé à la lecture, chaque jour (heure de Paris), jamais écrit. Le jour même n'est pas passé. Motif : « revue dépassée depuis le 01.12.2026 ».
  2. Une proposition de la boucle (O05) validée : les sources d'expert que cite le pont du brief pour les fiches de cette proposition (tous niveaux, fiches « Retour terrain » exclues) passent `a_revoir`, motif « Retour terrain validé le 06.12 : 3 signalements ». Une proposition rejetée ne change rien.
- Accès : niveau 3 seulement (`referent`, `admin`). En direct, sans session 401 `CONNEXION_REQUISE`, en dessous 403 `ACCES_REFUSE`. Le rejoué applique la même règle à la session rejouée.

```json
// SourceFormation, exemple réel (sources-avant, enregistré le 06.12 à 07h36 sur une copie de la base de démo)
{ "media_id": "vid_michel_portes", "titre": "Michel · portes", "auteur": "Michel", "type": "video", "date": null, "niveau": 1,
  "statut": "a_revoir", "revoir_le": null, "motif": "Retour terrain validé le 06.12 : 3 signalements",
  "remplace_par": null, "remplace": null, "avertissement": "À revoir : Retour terrain validé le 06.12 : 3 signalements" }
```
- `type` : `video` (vidéo et audio) ou `document`, comme dans Source. `statut` : celui du jour (`a_revoir` aussi quand `revoir_le` est passée). `motif` : `null` sans motif. `remplace_par` et `remplace` : `{ "media_id", "titre" }` ou `null`. `avertissement` : la phrase de la source citée, `null` en vigueur (« Remplacée par « … ». », « Retirée : … » pour les autres).

#### `GET /api/formation/sources`
- Sortie (200) : `{ "sources": [<SourceFormation>], "a_revoir": 1 }`. Ordre : à revoir, en vigueur, remplacées, retirées ; par titre dans chaque groupe. `a_revoir` : leur nombre.
- Fonction `getSources()`. Mode rejoué : `sources-avant`, puis `sources-apres` après un dépôt (étape `depot`).

#### `PATCH /api/formation/sources/<media_id>`
- Entrée : `{ "statut": "en_vigueur | a_revoir | retiree", "motif": "facultatif, 300 caractères au plus", "revoir_le": "AAAA-MM-JJ, facultatif" }`.
- `remplacee` est refusé (400) : il vient seulement d'un dépôt avec `remplace`. Un statut posé à la main met fin au remplacement (`remplace_par` vidé).
- `en_vigueur` sans `revoir_le` : revue faite aujourd'hui ; une date passée ou absente devient aujourd'hui + 12 mois.
- Sortie (200) : `{ "source": <SourceFormation> }`. Fonction `updateSource(mediaId, { statut, motif?, revoir_le? })`.
- Erreurs : `CHAMP_MANQUANT` (400, `statut` absent), `REQUETE_INVALIDE` (400, statut hors liste, date illisible ou hors des années 2000 à 2100, motif trop long), `SOURCE_INCONNUE` (404), `CONNEXION_REQUISE` (401), `ACCES_REFUSE` (403).
- Mode rejoué : `source-patch`, quelle que soit la source (rien ne change côté serveur).

#### `POST /api/formation/sources`
- Entrée : `multipart/form-data`. `fichier` (PDF, `.txt` ou `.md`, 4 Mio au plus : Vercel coupe une requête à 4,5 Mo), `titre` et `auteur` (obligatoires), `date` (AAAA-MM-JJ, défaut aujourd'hui), `niveau` (1, 2 ou 3, défaut 1), `revoir_le` (AAAA-MM-JJ, défaut aujourd'hui + 12 mois), `remplace` (facultatif, `media_id` d'une source existante).
- Contrôles : le type est lu dans le contenu (`%PDF-`, sinon texte UTF-8 sans caractère de contrôle), jamais dans le nom. Le nom envoyé sert seulement à distinguer `.md` de `.txt`. Le fichier est rangé sous un nom tiré au hasard dans le dossier de données du serveur (`<HAL_DATA_DIR>/sources/`) : aucun chemin ne vient du client. Pas de lien public (`url: null` dans les citations).
- Effet : indexé tout de suite par `ingest_document` (mêmes morceaux et vecteurs `bge-m3` qu'une interview écrite), `media_id` tiré au hasard (`doc_<12 hex>`). Avec `remplace`, l'ancienne source passe `remplacee` (`remplace_par` = la nouvelle) et n'est plus jamais citée ; la nouvelle porte `remplace`. Vecteurs d'abord : si Ollama est éteint, rien ne change (503, fichier effacé).
- Sortie (201) : `{ "source": <SourceFormation>, "remplacee": <SourceFormation> | null }`. Fonction `depositSource({ fichier, titre, auteur, date?, niveau?, revoir_le?, remplace? })`, constante `SOURCE_MAX_OCTETS`.
- Erreurs : `FORMAT_REFUSE` (415 : vidéo et audio, reconnus à leurs premiers octets, s'ajoutent sur le Mac par `hal-ingest` ; tout autre format), `FICHIER_TROP_LOURD` (413, fichier de plus de 4 Mio), `REQUETE_TROP_LOURDE` (413, requête de plus de 5 Mio, au relais et au serveur), `CHAMP_MANQUANT` (400, `fichier`, `titre` ou `auteur`), `REQUETE_INVALIDE` (400, niveau ou date), `DOCUMENT_ILLISIBLE` (400, fichier vide ou PDF sans texte), `SOURCE_INCONNUE` (404, `remplace`), `MODELE_INDISPONIBLE` (503), `CONNEXION_REQUISE` (401), `ACCES_REFUSE` (403).
- Écriture : une réponse perdue rend `ECRITURE_A_VERIFIER` ; vérifier sur `/api/formation/sources?verification=direct`.
- Mode rejoué : `source-depot` (« Procédure porte, version 2 (document fictif) », `backend/demo/procedure-porte-v2.md`, écrit d'après la solution de Marc, déposé par Nadia, remplace `vid_michel_portes`), et l'étape `depot` du cookie de démo.
- Statut des 3 routes : réel en local (O32). Rejoué enregistré le 06.12 à 07h36 sur une copie de la base de démo (scène `depart` du 05.12, réparation de Marc à 14h10, validation de Nadia à 07h36), 2 appels Ministral. `hal-record --only` réécrit aussi `replay/comptes.json` depuis `backend/config/comptes.json` : remis tel quel (les empreintes y diffèrent, écart antérieur à O32).

## Historique
- v1 · sam. 11h40 · création à l'étape 3, à valider par Oscar
- v1.1 · sam. 11h50 · validée par Oscar : adresse du serveur Python (`BACKEND_URL`), route `POST /api/brief/question`, dossier `frontend/public/media/`
- v1.2 · sam. 12h40 · Oscar (O03) : erreurs communes `MODELE_INDISPONIBLE` (503) et `REQUETE_INVALIDE` (400) ; Signaler réel : formats audio acceptés, champs vides permis dans le brouillon, nouveau champ `assistee`, champs obligatoires et code 201 de `POST /api/signalements`, erreur `SECTEUR_INCONNU` ; `GET /api/secteurs` lu dans `backend/config/secteurs.json`
- v1.3 · sam. 13h · Oscar (O08) : Source `document` pour les interviews écrites (`.txt`, `.md`, `.pdf`) : `page`, `minute: null`, `url` en `/media/<fichier>#page=<n>` ; vidéos et documents cités dans la même réponse
- v1.4 · sam. 13h05 · Oscar (O04, écrite comme v1.3 puis renumérotée après la fusion de O08) : brief réel. `GET /api/brief` rend `problemes` (ouverts, avec `source` et `pont`) et la nouvelle liste `resolus` ; défaut de `depuis` : 12 h avant ; erreur `REQUETE_INVALIDE`. Nouveau champ `resolution` de la fiche. `PATCH /api/signalements/<id>` sorti de « Plus tard » (`par` et `note` obligatoires, erreurs `SIGNALEMENT_INCONNU` et `CHAMP_MANQUANT`). Une nouvelle fiche est toujours `ouvert`. `POST /api/brief/question` réel, erreur `MODELE_INDISPONIBLE`. Secteur fictif `siege-informatique` ajouté. Le pont peut aussi viser une interview écrite (`source.type: "document"`, « interview de Michel, page 2 »)
- v1.5 · sam. 13h20 · Oscar (O01) : relais Next.js et client typé `@/lib/api` ; erreurs du relais `BACKEND_INDISPONIBLE`, `MOCK_ABSENT`, `MOCK_INVALIDE` ; partie « Fausses données » avec le nom du fichier attendu pour chaque route (pour J02)
- v1.6 · sam. 13h45 · Oscar (O05) : boucle réelle, routes `GET /api/formation/propositions`, `POST …/<id>/valider` et `POST …/<id>/rejeter` sorties de « Plus tard » (type Proposition, erreurs `PROPOSITION_INCONNUE` et `PROPOSITION_TRAITEE`) ; clôture à la voix : champs `nature` et `cloture_possible` de `POST /api/signalements/transcrire` ; Source « Retour terrain » (`url: null`) citée par Formation et, à défaut d'expert, par le pont. Relais Next.js de ces routes pas encore écrit (tâche à part)
- v1.7 · sam. 13h45 · Oscar (O09) : relais Next.js et client typé des 3 routes des propositions (`getProposals`, `validateProposal`, `rejectProposal`) ; types `Proposition`, `Decision`, `Nature`, `CloturePossible` et champs `nature`, `cloture_possible` dans `@/lib/api` ; codes `PROPOSITION_INCONNUE` et `PROPOSITION_TRAITEE` côté client. Formation : aucune phrase sans citation, une réponse citée ne finit plus par « Je ne sais pas. ». Pas de changement de format
- v1.8 · sam. 14h30 · Oscar (O06) : partie « Modes du relais » (`ECHO_MODE` : `live`, `replay`, `auto`) ; en-tête `x-echo-mode` (`live`, `replay`, `mock`) et `x-echo-rejoue` sur toutes les routes ; enregistreur `hal-record` et réponses réelles dans `frontend/lib/api/replay/` ; erreur `REJOUE_ABSENT` (404). Pas de changement de format des routes
- v1.9 · sam. 14h45 · Oscar (O11, écrite comme v1.8 puis renumérotée après la fusion de O06) : photo jointe au signalement. Champ `photo` (multipart) de `POST /api/signalements/transcrire`, note écrite possible en multipart (`texte`) ; champs `lu_sur_photo` et `texte_photo` du brouillon ; `POST /api/signalements` en multipart (`fiche` + `photo`) ; champ `photo_url` de la fiche ; route `GET /api/signalements/<id>/photo` ; erreurs `PHOTO_ILLISIBLE` et `PHOTO_ABSENTE`. Fonctions `transcribeText(…, photo?)`, `transcribeAudio(…, photo?)`, `createReport(fiche, photo?)`
- v1.10 · sam. 15h30 · Oscar (O12) : mode rejoué fidèle au parcours. Choix de la réponse par `auteur` (`transcrire` et `signalements`) ; cookie de démo `hal_demo` (brief avant et après la réparation) ; routes `POST /api/demo/reset` et `GET /api/demo`, fonctions `resetDemo()` et `getDemoState()`, type `DemoStateResponse`. Pas de changement de format des routes existantes
- v1.11 · sam. 16h00 · Oscar (O13) : `cloture_possible` propose la plus ancienne fiche ouverte du même problème (même matériel, même organe, sous le seuil). Réponses rejouées de Léna et d'Inès refaites avec leurs voix de synthèse. Pas de changement de format
- v1.12 · sam. 16h45 · Oscar (O15) : connexion et niveaux d'accès. Routes `POST /api/auth/connexion`, `POST /api/auth/deconnexion`, `GET /api/auth/moi` (fonctions `login`, `logout`, `getSession` ; types `SessionResponse`, `Utilisateur`, `ConnexionRequest`, `Niveau`, `Role`) ; cookie `hal_session` ; erreurs `IDENTIFIANTS_INVALIDES` et `SESSION_INVALIDE`. Formation, pont du brief et question du brief filtrés par niveau. Mode rejoué : réponse enregistrée selon le niveau connecté. Pas de changement de format des routes existantes
- v1.13 · sam. 16h00 · Oscar (O14, écrite comme v1.12 puis renumérotée après la fusion de O15) : route `GET /api/metriques` (comptes exacts par organe, matériel et lieu, ouverts et réglés, période précédente, problèmes qui reviennent, temps moyen de résolution ; lieu normalisé sans IA), fonction `getMetrics()` et types `MetriquesResponse`, `BriefMetriques` ; champ `metriques` de `GET /api/brief` ; historique fictif `hal-historique` (champ `simulees`) ; mode rejoué `metriques-gare` et `metriques-gare-apres`
- v1.14 · sam. 17h · Oscar (O16) : partie « Scènes de démo ». Route `GET /api/demo/scene/<nom>?vers=` (6 scènes) ; étape `boucle` du cookie de démo ; `GET /api/demo` rend `compte`, `scene`, `scenes_actives`, `scenes` ; type `SceneDemo` ; réponses rejouées selon l'état (`propositions-depart`, `formation-question-depart`, `propositions-boucle`, `brief-gare-boucle`) ; variable `HAL_DEMO_SCENES`. Pas de changement de format des routes existantes
- v1.15 · sam. 17h30 · Oscar (O19) : partie « Mise en ligne (Vercel) ». Cookie `hal_session` `Secure` en HTTPS (automatique, `HAL_SESSION_SECURE_COOKIE=1` le force, `0` le coupe) ; le relais transmet `x-forwarded-proto` ; mots de passe de démo changés (aléatoires). Pas de changement de format des routes
- v1.16 · sam. 17h30 · Oscar (O10) : partie « Mode direct » (commande `backend/bin/mode-direct.sh`, tunnel ngrok à domaine fixe, remise à zéro `hal-demo-reset`) ; clé partagée `HAL_RELAY_KEY` (en-tête `x-hal-relay-key`, erreur `RELAIS_REFUSE` 401, `/health` réduit sans clé) ; bascule `auto` sur erreur ngrok, clé refusée ou page HTML ; route `GET /api/fil` (fonction `getFeed`, type `FilResponse`, étape rejouée `fil`) ; variables de la finale dans « Mise en ligne ». Pas de changement de format des routes existantes
- v1.17 · sam. 20h30 · Oscar (O23) : champ facultatif `questions` de `GET /api/metriques` (types `QuestionsMetriques`, `ThemeQuestions`) : questions posées, `sans_reponse`, `simulees`, 5 thèmes trouvés sans IA. Questions simulées dans `hal-historique`. `metriques-gare` et `metriques-gare-apres` réenregistrées ; fausse donnée `frontend/lib/mocks/metriques.json` créée. Pas d'autre changement de format
- v1.18 · sam. 21h00 · Oscar (O24) : erreurs `NOTE_TROP_LONGUE` (400, note vocale de plus de 120 s, `HAL_AUDIO_NOTE_MAX_SECONDS`) et `PHOTO_TROP_GRANDE` (400, photo de plus de 50 millions de pixels, `HAL_PHOTO_MAX_PIXELS`) sur `POST /api/signalements/transcrire`, et `PHOTO_TROP_GRANDE` sur `POST /api/signalements`. Pas de changement de format
- v1.19 · sam. 21h30 · Oscar (O25) : champ `calcul` (`local`, `ia_externe`, `modeles` vraiment appelés, `duree_ms`, `mesure`) de `POST /api/formation/question`, `POST /api/brief/question` et `POST /api/signalements/transcrire` (type `Calcul`) ; champ facultatif `extrait` de chaque Source, pont du brief compris (280 caractères au plus, mots exacts) ; routes `POST` et `GET /api/formation/demandes` (fonctions `requestRecording`, `getRecordingRequests` ; types `DemandeEnregistrement`, `DemandesResponse` ; erreur `THEME_INCONNU`) ; mode rejoué des demandes par le cookie `hal_demandes` ; fausses données `formation-demande.json` et `formation-demandes.json`. Ajouts seulement : aucun champ existant ne change
- v1.20 · sam. 22h15 · Oscar (O20) : partie « Mise en ligne » corrigée pour la PR #42 (401 `CONNEXION_REQUISE` sans rejoué en `auto`, liens de scène en direct, fiches au nom du compte, `ECRITURE_A_VERIFIER`, plafonds des deux côtés) ; check-list du jour J avec les liens des 4 tours sur les adresses de V2-4 ; bascule mesurée. Aucun changement de route ni de format
- v1.21 · sam. 23h15 · Oscar (O27) : heure de réparation, champ facultatif `heure` de `PATCH /api/signalements/<id>` (`resolution.le` = heure dite dans la note si elle tombe entre la fiche et maintenant, sinon heure du serveur ; `resolveReport(id, par, note, heure?)`) ; rejoués réenregistrés : `signalement-resolu`, `brief-gare-apres`, `brief-gare-boucle`, `metriques-gare-apres`, `propositions`, `proposition-valider`, `propositions-toutes` (« Réglé à 14h10 par Marc »). Route `POST /api/auth/demo` (fonction `loginDemo()`, champ `demo` de `SessionResponse`) : session sans compte, rejouée dans tous les modes. Option B en `auto` : 401 `CONNEXION_REQUISE` sans session rejoué (`x-echo-repli: connexion`) ; une session rejouée n'atteint jamais le serveur Python, même en `live`. Ajouts seulement : aucun champ existant ne change
- v1.22 · sam. 23h55 · Oscar (O29, troisième audit de sécurité) : erreur `QUESTION_TROP_LONGUE` (400, question de plus de 500 caractères) sur `POST /api/formation/question` et `POST /api/brief/question`, refusée aussi par le client (`questionTropLongue`, `QUESTION_MAX_CARACTERES`, `MESSAGE_QUESTION_TROP_LONGUE`) ; erreur `ORIGINE_REFUSEE` (403) sur `POST /api/auth/demo` envoyée par un autre site ; heures hors des années 2000 à 2100 : 400 `REQUETE_INVALIDE` au lieu d'un 500 (fiche, brief, métriques, fil), heure du serveur pour l'`heure` d'un `PATCH` ; nom de scène mal encodé : 404 `SCENE_INCONNUE` au lieu d'un 500. Correction : `resolution.le` suit l'heure dite dans la note depuis O27 (« Types communs »). Aucun champ ne change
- v1.24 · dim. 08h00 · Oscar (O32) : partie « Sources de Formation » : statut de chaque source (`en_vigueur`, `a_revoir`, `remplacee`, `retiree`), `revoir_le`, `motif`, `remplace_par`, gardés dans ChromaDB sans réindexer ; recherche sans les sources remplacées ou retirées (filtre dans la requête) ; « à revoir » par date passée ou par une proposition de la boucle validée. Routes niveau 3 `GET /api/formation/sources`, `PATCH /api/formation/sources/<media_id>`, `POST /api/formation/sources` (dépôt PDF, `.txt`, `.md`) ; fonctions `getSources`, `updateSource`, `depositSource` ; types `SourceFormation`, `StatutSource`, `SourceRef` ; erreurs `SOURCE_INCONNUE`, `FORMAT_REFUSE`, `FICHIER_TROP_LOURD`, `DOCUMENT_ILLISIBLE`. Champs facultatifs `statut`, `avertissement`, `remplace` des sources citées (`statut` et `avertissement` absents en vigueur ; `remplace` reste sur une source en vigueur qui en a remplacé une autre). Scène `depot`, étapes `revoir` et `depot`, 6 réponses rejouées nouvelles. Ajouts seulement : les réponses déjà enregistrées ne changent pas
- v1.23 · dim. 06h35 · Oscar (O31, relecture avant le dépôt, aucun code changé) : contrat relu contre le code. 17 routes du serveur Python et 21 fichiers de route du relais : mêmes chemins, mêmes méthodes ; tous les codes d'erreur du serveur Python sont décrits. Ajouts de documentation : codes `VERIFICATION_DIRECT_INDISPONIBLE` (relais) et `REPONSE_ILLISIBLE` (client) dans « Base ». Aucun changement de route ni de format
