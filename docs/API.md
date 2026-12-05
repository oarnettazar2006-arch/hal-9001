# docs/API.md · contrat entre front et back

v1 écrite à l'étape 3 de `vca-lancement`, depuis l'idée. Relue et tenue par Oscar : il valide ou corrige par sa propre PR.
Le changer : demande d'abord à l'équipe, puis annonce-le dans le Tableau.

## Base
- En local : `http://localhost:3000/api` · en ligne (dès dim. 08h00) : `<url>/api`
- Les routes Next.js de `frontend/app/api/` relaient vers le serveur Python local (`backend/`, FastAPI). Adresse du serveur Python : `http://127.0.0.1:8000`, lue côté serveur dans la variable `BACKEND_URL` (jamais `NEXT_PUBLIC_`). Le serveur Python expose les mêmes chemins sans le préfixe `/api` (par exemple `POST /formation/question`).
- Vidéos et documents de démo : `frontend/public/media/` (servis en `/media/...`, en local comme sur Vercel). Accord de Josué demandé dans le Tableau.
- Format : JSON. Erreur : `{ "error": { "code": "...", "message": "..." } }`
- Erreurs communes à toutes les routes : `REQUETE_INVALIDE` (400, corps mal formé ou valeur hors liste) ; `MODELE_INDISPONIBLE` (503, Ollama ou Whisper ne répond pas, à réessayer). `message` est en français, lisible par l'agent.
- Mocks : si `NEXT_PUBLIC_USE_MOCKS=1`, le client lit `frontend/lib/mocks/<route>.json`. Sur Vercel, les mocks sont des résultats réels calculés en local.
- Heures : ISO 8601 avec fuseau, par exemple `2026-12-05T09:04:00+01:00`.

## Types communs

```json
// Source : d'où vient une information
{ "type": "signalement | video | document", "id": "sig_001", "titre": "Léna, 9h04", "auteur": "Léna", "date": "2026-12-05T09:04:00+01:00", "minute": "12:34", "page": null, "url": "/media/michel-portes.mp4#t=754" }

// Source d'un document (interview écrite en PDF) : pas de minute, une page
{ "type": "document", "id": "doc_michel_interview", "titre": "Michel · interview écrite", "auteur": "Michel", "date": null, "minute": null, "page": 2, "url": "/media/michel-interview.pdf#page=2" }

// Fiche de signalement
{ "id": "sig_001", "materiel": "Rame 63B", "organe": "Porte", "heure": "2026-12-05T09:04:00+01:00", "lieu": "Gare de Lyon, voie 11", "secteur": "gare-de-lyon-suisse", "gravite": "haute | moyenne | basse", "description": "La porte ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.", "statut": "ouvert | resolu", "auteur": "Léna", "transcription": "..." }
```

## Routes

### `POST /api/signalements/transcrire`
- Entrée, au choix :
  - note vocale : `multipart/form-data`, champ `audio` (fichier) et champ `auteur`. Formats acceptés : tout ce que lit ffmpeg, dont webm/opus (micro du navigateur), ogg, wav, m4a, mp3. 25 Mo au plus.
  - note écrite : JSON `{ "texte": "...", "auteur": "Léna" }`.
- Sortie : `{ "transcription": "...", "fiche": <Fiche sans id, statut "ouvert">, "assistee": true }`
- Règles :
  - Rien n'est enregistré : c'est un brouillon, à valider par `POST /api/signalements`.
  - Champs vides permis : un champ que la note ne donne pas vaut `""`, jamais une valeur inventée. Le front les montre à remplir.
  - `secteur` est un `id` de `GET /api/secteurs`, ou `""`. `gravite` vaut `haute`, `moyenne`, `basse` ou `""`.
  - `heure` : l'heure dite dans la note, sinon l'heure du serveur (Europe/Paris, ISO 8601).
  - `assistee: false` : l'IA locale (Ollama) ne répond pas. La fiche revient quand même : `description` = la transcription, `heure` = l'heure du serveur, `auteur` rempli, les autres champs vides, à remplir par l'agent.
- Erreurs : `AUDIO_ILLISIBLE` (400, fichier vide, illisible ou trop lourd), `TRANSCRIPTION_VIDE` (400, aucune parole ou texte vide), `CHAMP_MANQUANT` (400, `auteur` absent), `REQUETE_INVALIDE` (400), `MODELE_INDISPONIBLE` (503, Whisper absent)
- Statut : réel en local (O03)

### `POST /api/signalements`
- Entrée : la fiche validée ou corrigée par l'agent (format Fiche, sans `id` ; un `id` envoyé est ignoré). Les valeurs envoyées sont celles enregistrées.
- Champs obligatoires, non vides : `materiel`, `organe`, `heure`, `secteur`, `gravite`, `description`, `auteur`. `lieu` peut rester vide. `statut` vaut `ouvert` par défaut.
- `heure` : ISO 8601 ; sans fuseau, elle est lue en Europe/Paris.
- Sortie (201) : `{ "fiche": <Fiche avec id> }`, `id` de la forme `sig_3f9a1c2b7d4e`.
- Erreurs : `CHAMP_MANQUANT` (400, le message liste les champs vides), `SECTEUR_INCONNU` (400), `REQUETE_INVALIDE` (400, heure illisible ou gravité hors liste), `MODELE_INDISPONIBLE` (503 : rien n'est enregistré, l'agent réessaie)
- Statut : réel en local (O03)

### `GET /api/brief?secteur=<id>&depuis=<heure>`
- Entrée : `secteur` (obligatoire), `depuis` (heure de la dernière prise de service).
- Sortie, exemple :

```json
{
  "secteur": "gare-de-lyon-suisse",
  "depuis": "2026-12-05T07:00:00+01:00",
  "problemes": [
    {
      "fiche": { "id": "sig_001", "materiel": "Rame 63B", "organe": "Porte", "gravite": "haute", "statut": "ouvert", "auteur": "Léna", "heure": "2026-12-05T09:04:00+01:00", "description": "..." },
      "pont": {
        "texte": "Procédure habituelle : on réarme la porte depuis le pupitre. Mais ce matin à 9h04, Léna a signalé que sur la rame 63B, le réarmement ne suffit pas.",
        "source": { "type": "video", "id": "vid_michel_portes", "titre": "Michel · portes", "auteur": "Michel", "minute": "12:34", "url": "/media/michel-portes.mp4#t=754" }
      }
    }
  ]
}
```
- Règles : tri du plus grave au moins grave ; `pont` vaut `null` sous le seuil de similarité ; liste vide : le front affiche « Rien de signalé ».
- Erreurs : `SECTEUR_INCONNU`
- Statut : simulé puis réel en local

### `POST /api/brief/question`
- Entrée : `{ "secteur": "gare-de-lyon-suisse", "depuis": "2026-12-05T07:00:00+01:00", "question": "La 63B a-t-elle déjà eu ce problème ?" }`
- Sortie : `{ "reponse": "...", "sources": [<Source>], "sait": true }`. Sans source fiable : `{ "reponse": "Je ne sais pas.", "sources": [], "sait": false }`
- Règles : la réponse s'appuie seulement sur les signalements du secteur et sur la base Formation ; chaque affirmation cite sa source.
- Erreurs : `QUESTION_VIDE`, `SECTEUR_INCONNU`
- Statut : simulé puis réel en local

### `GET /api/secteurs`
- Sortie : `{ "secteurs": [{ "id": "gare-de-lyon-suisse", "nom": "Gare de Lyon · trains vers la Suisse" }] }`
- Liste fictive, lue dans `backend/config/secteurs.json`.
- Statut : réel en local (O03)

### `POST /api/formation/question`
- Entrée : `{ "question": "Comment débloquer une porte qui ne se verrouille plus ?" }`
- Sortie : `{ "reponse": "...", "sources": [<Source>], "sait": true }`. Sans source fiable : `{ "reponse": "Je ne sais pas.", "sources": [], "sait": false }`
- Erreurs : `QUESTION_VIDE`
- Sources : vidéos et audios des experts (`type: "video"`, `minute`, `url` en `#t=<secondes>`) et interviews écrites (`type: "document"`). Une même réponse peut citer les deux.
- Cas document : `minute` vaut `null`. Pour un PDF, `page` est la page citée (à partir de 1) et `url` vaut `/media/<fichier>#page=<n>` : le lecteur PDF du navigateur ouvre cette page. Pour un `.txt` ou un `.md`, `page` vaut `null` et `url` vaut `/media/<fichier>`.
- `[n]` dans `reponse` désigne `sources[n-1]`. Deux extraits de la même page d'un document partagent un seul numéro.
- Statut : réel en local (O02 vidéos, O08 documents)

### Plus tard (si on a le temps)
- `PATCH /api/signalements/<id>` : `{ "statut": "resolu" }`.
- `GET /api/formation/propositions` : fiches proposées au référent (boucle des 3 signalements).

## Historique
- v1 · sam. 11h40 · création à l'étape 3, à valider par Oscar
- v1.1 · sam. 11h50 · validée par Oscar : adresse du serveur Python (`BACKEND_URL`), route `POST /api/brief/question`, dossier `frontend/public/media/`
- v1.2 · sam. 12h40 · Oscar (O03) : erreurs communes `MODELE_INDISPONIBLE` (503) et `REQUETE_INVALIDE` (400) ; Signaler réel : formats audio acceptés, champs vides permis dans le brouillon, nouveau champ `assistee`, champs obligatoires et code 201 de `POST /api/signalements`, erreur `SECTEUR_INCONNU` ; `GET /api/secteurs` lu dans `backend/config/secteurs.json`
- v1.3 · sam. 13h · Oscar (O08) : Source `document` pour les interviews écrites (`.txt`, `.md`, `.pdf`) : `page`, `minute: null`, `url` en `/media/<fichier>#page=<n>` ; vidéos et documents cités dans la même réponse
