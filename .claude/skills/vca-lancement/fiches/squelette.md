# Squelette neutre (étape 1, avant le brief et l'idée)

Règle (art. 5.3) : aucun code préparé avant l'événement. Le squelette naît sur place, depuis zéro, sans lien avec l'idée.
Les `<version testée>` sont notées pendant le gros test. Ne prends jamais `latest` le jour J.

## Partie 1 · Next.js

```text
npx create-next-app@<version testée> frontend --ts --tailwind --eslint --app --use-npm --disable-git --yes
```

## Partie 2 · shadcn/ui

Exception à la règle « pas de `cd` » : shadcn travaille dans le dossier courant. Cette étape de lancement tourne une seule fois.

```text
cd frontend
npx shadcn@<version testée> init -d
npx shadcn@<version testée> add button input card
cd ..
```

Preuve : `frontend/lib/utils.ts` exporte `cn`, construit avec `clsx` et `tailwind-merge`.

Page d'accueil neutre : le nom de l'équipe et l'heure du build. Rien d'autre.

Réglages du squelette :
- Formatage : `npm --prefix frontend install -D prettier@<version testée>` (sinon, le formatage automatique ne fait rien).
- Pas de mode sombre : retire le bloc `@media (prefers-color-scheme: dark)` de `frontend/app/globals.css`.
- Téléphone : rien à régler ici. Avant dim. 08h00, on teste sur le PC.
- `.env.local` de test : copie `.env.example` vers `.env.local`, pour que `.worktreeinclude` le copie dans chaque worktree.
Les commandes des parties 1 et 2 sont à valider au gros test.

## Partie 3 · Premier commit (le seul push direct sur main)

1. Copie `.claude/skills/vca-lancement/modeles/ci.yml` vers `.github/workflows/ci.yml`.
2. Copie `.claude/skills/vca-lancement/modeles/env.example` vers `frontend/.env.example`.
3. `node scripts/verifier.mjs` (lint, puis build).
4. À la racine : `git add -A`, `git commit -m "chore: neutral skeleton"`, `git push origin main`.
5. Preuve : `gh run list --limit 1` affiche le check `build` réussi.

Ce push direct a lieu avant la protection de `main`. Ensuite, tout passe par une PR.

## Partie 4 · Vercel : une seule mise en ligne, dim. 08h00 (Oscar)

Oscar n'a pas Vercel Pro. Pas d'intégration Git : aucune mise en ligne automatique pendant le week-end. On teste en local.
Une seule mise en ligne, au jalon « version battle » (dim. 08h00), depuis `main` à jour :
1. `git switch main`, puis `git pull`.
2. `npx vercel@<version testée> link --cwd frontend` (une fois) : compte d'Oscar, nouveau projet.
3. Variables d'environnement : `npx vercel env add <NOM> production --cwd frontend` pour chaque nom de `frontend/.env.example`. Oscar entre les valeurs.
4. `npx vercel deploy --prod --cwd frontend`.
5. Note l'URL dans `AGENTS.md`, partie 11, et annonce-la dans le Tableau.

Preuve : l'URL affiche le parcours principal.
Correction urgente avant 13h15 : même commande `deploy --prod`, après la fusion de la correction. Pas d'autre mise en ligne.

## Partie 5 · Client de l'API et fausses données (tâches O01 et J02, après l'étape 3)

- `frontend/lib/api/` (Oscar) : une fonction par route de `docs/API.md`.
- `frontend/lib/mocks/<route>.json` (Josué) : données de démo au format de `docs/API.md`. J02 couvre les routes présentes à son démarrage ; Oscar ajoute la fausse donnée de chaque route qu'il crée ou change ensuite.
- Si `NEXT_PUBLIC_USE_MOCKS=1` : la fonction renvoie les mocks. Le front avance ainsi sans attendre le back.
