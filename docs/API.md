# docs/API.md · contrat entre front et back

v1 écrite à l'étape 3 de `vca-lancement`, depuis l'idée. Relue et tenue par Oscar : il valide ou corrige par sa propre PR.
Le changer : demande d'abord à l'équipe, puis annonce-le dans le Tableau.

## Base
- En local : `http://localhost:3000/api` · en ligne (dès dim. 08h00) : `<url>/api`
- Les routes Next.js de `frontend/app/api/` relaient vers le serveur Python local (`backend/`, FastAPI). Adresse du serveur Python : `http://127.0.0.1:8000`, lue côté serveur dans la variable `BACKEND_URL` (jamais `NEXT_PUBLIC_`). Le serveur Python expose les mêmes chemins sans le préfixe `/api` (par exemple `POST /formation/question`).
- Vidéos et documents de démo : `frontend/public/media/` (servis en `/media/...`, en local comme sur Vercel). Accord de Josué demandé dans le Tableau.
- Format : JSON. Erreur : `{ "error": { "code": "...", "message": "..." } }`
- Mocks : si `NEXT_PUBLIC_USE_MOCKS=1`, le client lit `frontend/lib/mocks/<route>.json`. Sur Vercel, les mocks sont des résultats réels calculés en local.
- Heures : ISO 8601 avec fuseau, par exemple `2026-12-05T09:04:00+01:00`.

## Types communs

```json
// Source : d'où vient une information
{ "type": "signalement | video | document", "id": "sig_001", "titre": "Léna, 9h04", "auteur": "Léna", "date": "2026-12-05T09:04:00+01:00", "minute": "12:34", "page": null, "url": "/media/michel-portes.mp4#t=754" }

// Fiche de signalement
{ "id": "sig_001", "materiel": "Rame 63B", "organe": "Porte", "heure": "2026-12-05T09:04:00+01:00", "lieu": "Gare de Lyon, voie 11", "secteur": "gare-de-lyon-suisse", "gravite": "haute | moyenne | basse", "description": "La porte ne se verrouille plus. Le réarmement depuis le pupitre ne suffit pas.", "statut": "ouvert | resolu", "auteur": "Léna", "transcription": "..." }
```

## Routes

### `POST /api/signalements/transcrire`
- Entrée : `multipart/form-data`, champ `audio` (webm ou wav), ou JSON `{ "texte": "..." }` si l'agent écrit. Champ `auteur`.
- Sortie : `{ "transcription": "...", "fiche": <Fiche sans id, statut "ouvert"> }`
- Erreurs : `AUDIO_ILLISIBLE`, `TRANSCRIPTION_VIDE`
- Statut : simulé (mock) puis réel en local

### `POST /api/signalements`
- Entrée : la fiche validée ou corrigée par l'agent.
- Sortie : `{ "fiche": <Fiche avec id> }`
- Erreurs : `CHAMP_MANQUANT`
- Statut : simulé puis réel en local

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
- Statut : simulé

### `POST /api/formation/question`
- Entrée : `{ "question": "Comment débloquer une porte qui ne se verrouille plus ?" }`
- Sortie : `{ "reponse": "...", "sources": [<Source>], "sait": true }`. Sans source fiable : `{ "reponse": "Je ne sais pas.", "sources": [], "sait": false }`
- Erreurs : `QUESTION_VIDE`
- Statut : simulé puis réel en local

### Plus tard (si on a le temps)
- `PATCH /api/signalements/<id>` : `{ "statut": "resolu" }`.
- `GET /api/formation/propositions` : fiches proposées au référent (boucle des 3 signalements).

## Historique
- v1 · sam. 11h40 · création à l'étape 3, à valider par Oscar
- v1.1 · sam. 11h50 · validée par Oscar : adresse du serveur Python (`BACKEND_URL`), route `POST /api/brief/question`, dossier `frontend/public/media/`
