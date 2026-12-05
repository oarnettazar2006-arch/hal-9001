# docs/API.md · contrat entre front et back

v1 écrite à l'étape 3 de `vca-lancement`. Relue et tenue par Oscar.
Le changer : demande d'abord à l'équipe, puis annonce-le dans le Tableau.

## Base
- En local : `http://localhost:3000/api` · en ligne (dès dim. 08h00) : `<url>/api`
- Format : JSON. Erreur : `{ "error": { "code": "...", "message": "..." } }`
- Mocks : si `NEXT_PUBLIC_USE_MOCKS=1`, le client lit `frontend/lib/mocks/<route>.json`.

## Routes

### `GET /api/<ressource>`
- Entrée :
- Sortie, avec un exemple réel :
- Erreurs :
- Statut : simulé ou réel

## Historique
- v1 · sam. <heure> · création
