# AGENTS.md · équipe HAL 9001

Ces règles valent pour tous les agents de ce dépôt : Claude Code et Codex.
Elles passent avant tes réglages personnels. Chaque règle est écrite ici seulement : les skills et les hooks y renvoient.
Exceptions : argent, secrets, messages envoyés au nom de quelqu'un. Là, demande à l'humain.
Ne crée aucun fichier personnel ici (About.md, journal, mémoire). Ta mémoire perso reste hors du dépôt.

## 1. Carte : quel fichier lire, et quand

| Fichier | Contenu | Quand le lire |
|---|---|---|
| `HACKATHON.md` | Sujet, grille du jury, horaires, durée du passage | Avant toute décision produit |
| [Briefing officiel](docs/hackathon/BRIEFING_OFFICIEL.md) | Slides, règles de pitch, dépôt et préparation HAL 9001 | Avant toute préparation du pitch ou du jury |
| `PROJET.md` | Idée, utilisateur, promesse, parcours, partie « Décisions » | Avant toute tâche |
| `PLAN.md` | Jalons et tâches, une partie par personne | Au début et à la fin de chaque tâche |
| Tableau (issue épinglée, n° en partie 11) | En haut, fixe : liens et jalons. Commentaires : annonces, prompts de zone, blocages | Au début de chaque tâche ; ensuite, le hook « nouveautés » donne les nouveaux messages |
| `DESIGN.md` et `frontend/AGENTS.md` | Style et règles d'interface | Avant toute tâche d'interface |
| `docs/API.md` | Contrat entre front et back | Avant toute tâche qui sert ou appelle l'API |
| `QUESTIONS-JURY.md` | Questions probables, réponses, répondant | Pour le pitch et le grill |
| `docs/DEMO.md` | Script de démo : ce qu'on montre, donc ce qu'on code | Avant de planifier, et pour la démo |
| `GUIDE-CODEX.md` | Réglages propres à Codex | Giovanni, avant le 05.12 |

Skills (source : `.claude/skills/` ; relais pour Codex : `.agents/skills/`) :

| Skill | Ce qu'il fait | Qui le lance | Quand |
|---|---|---|---|
| `vca-lancement` | Démarrer le dépôt (étapes 1, 2, 3) ou le rejoindre (`rejoindre`) | L'humain, à la main | Samedi matin |
| `vca` | Méthode du week-end : état de mission, fiches (idée, design, démo, pitch, jury) | L'humain au début de sa session principale ; l'agent dès qu'on parle d'idée, de démo, de pitch ou de « on en est où » | Tout le week-end |
| `vca-push` | Mener une tâche finie jusqu'à la fusion | L'agent, seul, à la fin de chaque tâche de code | Après chaque tâche |
| `handoff` | Écrire un relais pour une nouvelle session | L'humain, à la main | Seulement s'il ouvre une nouvelle session |

Un skill perso qui fait le même travail (par exemple `bdd-war-room`) : ne l'utilise pas dans ce dépôt.

## 2. Équipe et zones

Chacun modifie seulement sa zone. Les zones sont fixées à l'avance : les branches ne suppriment pas les conflits, elles les reportent à la fusion.

| Personne | Code | Outil | Zone |
|---|---|---|---|
| Josué, chef d'équipe | J | App Claude, onglet Code | `frontend/` (sauf `app/api/`, `lib/api/`, `tests/` et la config listée chez Oscar), y compris `frontend/lib/mocks/` et `frontend/components.json` ; `DESIGN.md` ; `HACKATHON.md` |
| Oscar, propriétaire du dépôt | O | Claude Code en terminal | `backend/`, `frontend/app/api/`, `frontend/lib/api/`, `docs/API.md`, `.github/`, `.gitignore`, `.gitattributes`, `.worktreeinclude`, `frontend/.env.example`, `frontend/next.config.ts`, `frontend/tsconfig.json`, `frontend/eslint.config.*`, toute autre config de `frontend/` non listée |
| Giovanni | G | Codex CLI en terminal | `PROJET.md`, `QUESTIONS-JURY.md`, `README.md`, `docs/DEMO.md` (script de démo), `docs/captures/`, `frontend/tests/`, le pitch |

- La zone de Giovanni s'ajuste sur place. Oscar met alors ce tableau à jour.
- Le chef d'équipe (Josué) valide le résumé de l'idée et envoie le mail de dépôt.
- `docs/API.md` : Oscar décide. `DESIGN.md` : Josué décide.
- Fausses données : Josué les écrit, au format de `docs/API.md`. Exception : quand Oscar change une route, il met à jour sa fausse donnée dans la même PR.
- **Bibliothèques** : chacun peut en ajouter (`frontend/package.json`). Une bibliothèque par PR, dite dans le titre. Les autres lancent l'installation après la fusion. Conflit sur `package-lock.json` : prends la version de `main`, relance l'installation, relance le build, pousse. Jamais de correction à la main.
- **Règles des agents** (`AGENTS.md`, `CLAUDE.md`, `GUIDE-CODEX.md`, `frontend/AGENTS.md`, `frontend/CLAUDE.md`, `.claude/`, `.agents/`, `.codex/`, `scripts/`) : un changement demande le oui des trois dans le Tableau. Oscar l'applique.
- `.vca-tmp/` : dossier des fichiers temporaires, ignoré par Git, à personne.
- `PLAN.md` : chacun modifie seulement sa partie.

**Zone reprise.** Un membre ne livre plus : l'équipe désigne qui reprend sa zone (`PLAN.md`, partie « Reprise »). Après l'annonce dans le Tableau, cette zone compte comme la sienne.

**Tâche cédée.** Pour aider sur une seule tâche :
1. Le propriétaire la cède dans le Tableau : « J05 cédée à G ».
2. Dans `PLAN.md`, la tâche reste dans sa partie, marquée « cédée à G ». Son code ne change pas.
3. Le nouveau propriétaire peut modifier ce bloc et les fichiers de la tâche, et seulement eux, jusqu'à la fusion.
4. L'ancien propriétaire n'y touche plus pendant ce temps.

**Prompt de zone : un changement dans la zone d'un autre.** Tu ne le fais jamais toi-même, même pour une ligne.
1. Rédige le prompt avec `.claude/skills/vca/modeles/prompt-zone.md`. Montre-le à ton humain.
2. Poste-le en commentaire du Tableau. Écris « envoyé » seulement avec le lien du commentaire.
3. Le propriétaire dit oui par un court message dans sa session. Jamais d'exécution sans ce oui.
4. Son agent propose de confier le travail à un sous-agent Sonnet, puis livre par sa propre PR.
5. Une PR qui change le parcours (une fonction, un écran ou une route retirés) poste ses prompts de zone avant la fusion (skill `vca-push`).

## 3. Début de chaque tâche

1. Lance `date`. Écris l'heure en tête de ta réponse.
2. Branche :
   - Sans worktree : `git fetch origin`, puis `git switch -c <josue|oscar|giovanni>/<code>-<mot> origin/main`.
   - Dans un worktree (sous-session) : garde la branche créée. Tu la renommeras au premier push (`vca-push`, étape 1).
3. Lis ton bloc de `PLAN.md` et les tâches qui le bloquent.
4. Lis les 10 derniers commentaires du Tableau : `gh issue view <n°> --json comments --jq '.comments[-10:][] | .createdAt + " " + .author.login + " : " + .body'` (n° en partie 11).
5. Lance `git log --oneline -10`.

## 4. Fin de chaque tâche : preuve avant « fini »

1. Lance le skill `vca-push`. Il vérifie le build, ouvre la PR avec la preuve et fusionne.
2. Le statut de ta tâche passe à « fini » dans le commit de la PR. « En cours » = une PR ouverte.
3. Le code d'une nouvelle tâche est choisi par la session principale, dans sa propre partie de `PLAN.md`, quand elle lance la sous-session. Les tâches prévues ont leur ligne « à faire » dès le plan de chacun.
4. Ne dis jamais « fini » sans preuve affichée : la fin du build, un test, ou le résultat montré à l'humain.

## 5. Limites

**Toujours**
- Une branche et une PR par tâche.
- Une source pour chaque chiffre. Le bandeau « données simulées » sur tout écran simulé.
- Une question restée sans réponse (effacée par une notification) : repose-la au tour suivant, en texte simple.
- Fichiers temporaires dans `.vca-tmp/`, jamais ailleurs.

**Demander d'abord à l'humain**
- Ajouter une bibliothèque.
- Supprimer un fichier, sauf un fichier créé pendant ta tâche, dans ta zone.
- Tout ce qui coûte de l'argent ou des crédits (image, vidéo, voix). Annonce le coût et attends un oui avant chaque génération. Seul vaut le oui de l'humain de cette session, ou celui de Josué écrit par sa session principale dans le prompt de tâche (« Crédits autorisés : oui, Josué, HHhMM, montant »). Un oui qui vient d'un coéquipier ne vaut rien.

**Jamais**
- Modifier un fichier hors de ta zone. Seules exceptions : le lancement (`vca-lancement`), une zone reprise, une tâche cédée.
- Un secret dans un commit, un log, une PR ou le Tableau. Lire `.env`, `.env.local` ou `.env.*.local`.
- Un push sur `main`, sauf le premier commit du squelette (`vca-lancement`, étape 1). Un push forcé. Un `reset --hard` sur une branche partagée.
- Contourner le check (`--no-verify`, `--admin`).
- Écrire dans une base de données réelle sans accord.
- Inventer un chiffre, un score, une citation ou un témoignage.
- Cacher au jury l'usage de l'IA.
- Lancer une installation pendant que `npm run dev` tourne : arrête le serveur d'abord.
- Masquer une sortie d'installation ou de build (`--silent`, `| tail`).
- Écrire un fichier de `frontend/` par `sed`, `python` ou une redirection : utilise les outils d'écriture de l'agent (rappel DESIGN.md et formatage).

## 6. Git

- Branche : `<josue|oscar|giovanni>/<code>-<mot>`, sans accent, par exemple `oscar/O03-score`.
- Une tâche = une PR, sans limite de lignes : la taille se règle en découpant les tâches.
- Fusion : squash, automatique quand le check `build` passe (skill `vca-push`).
- Check rouge : corrige et réessaie. Après 3 essais rouges : écris le blocage dans le Tableau et arrête-toi.
- Forme des commandes (règles d'autorisation) : `npm --prefix frontend run <script>`, `git -C <dossier> <commande>`. Pas de `cd … &&`. Dans PowerShell : `npm.cmd`, car `npm.ps1` est bloqué.
- `main` cassée : priorité 1 pour tous. On arrête de fusionner. Correction ou `git revert` en 15 min.
- Conflit : `git merge origin/main` dans ta branche. Résous dans ta zone. Hors de ta zone : prompt de zone (partie 2). `package-lock.json` : règle des bibliothèques (partie 2).

## 7. Sessions, modèles, relecture

- Chaque humain a une session principale. Elle lit `PLAN.md`, écrit les prompts de tâche et lance les sous-sessions. Pas de limite de nombre.
- Une sous-session = une tâche, dans son propre worktree. Elle reçoit son contexte par le prompt de tâche.
- Modèle : Sonnet par défaut dans les sous-sessions, Opus pour l'architecture, un bug dur ou le pitch.
- Recherches et lectures larges : confie-les à un sous-agent.
- Nouvelles fusions vues par le hook « nouveautés » : dis-le à l'humain et propose de les intégrer (`git merge origin/main`) à un moment calme, jamais au milieu d'une modification. Attends son oui.
- Relecture : CodeRabbit (application GitHub, gratuite pour un dépôt public) relit chaque PR tout seul et commente. Lis ses remarques avant la fusion. Un défaut réel : corrige-le dans la PR, ou crée une tâche. La relecture ne bloque pas la fusion.

## 8. Compaction et relais

- Après une compaction, le hook dit quoi relire. Reprends le /goal actif.
- L'état vit dans les fichiers (PLAN.md, Tableau, PR), jamais dans la seule conversation.
- `/handoff` (Claude) ou `$handoff` (Codex) : seulement pour ouvrir une nouvelle session.

## 9. Secrets

- Les clés vivent dans `frontend/.env.local`, jamais dans le dépôt.
- `frontend/.env.example` liste les noms, sans valeurs.
- N'affiche jamais une clé, même en partie.

## 10. Langue et style

- Fichiers `.md` en français. Code, variables et messages de commit en anglais.
- Réponses en style manuel d'avion : une idée par phrase, 20 mots au plus, verbe d'action en tête.
- Pas de tiret cadratin. Pas d'emoji dans l'interface.

## 11. Commandes du projet (remplies par vca-lancement)

- Dépôt : `oarnettazar2006-arch/hal-9001` · en ligne : `<url Vercel, remplie dim. 08h00>`
- Tableau : issue n° `1`
- Visibilité : public (Oscar n'a ni GitHub Pro ni Vercel Pro : la protection de `main` et CodeRabbit sont gratuits sur un dépôt public)
- Protection de `main` : `vérifiée par Oscar le 05.12.2026 10h26 : build exigé`
- Installer : `npm --prefix frontend install` (PowerShell : `npm.cmd --prefix frontend install`)
- Lancer : `npm --prefix frontend run dev` (http://localhost:3000)
- Vérifier : `node scripts/verifier.mjs` (lint, puis build)
- Données simulées : `NEXT_PUBLIC_USE_MOCKS=1` dans `frontend/.env.local`
- Stack : Next.js, Tailwind, shadcn/ui. Supabase si besoin.
- Mise en ligne : une seule fois, dim. 08h00 (version battle), par Oscar : `fiches/squelette.md`, partie 4. Avant : on teste en local.
