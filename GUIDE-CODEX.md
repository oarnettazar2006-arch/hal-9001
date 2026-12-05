# GUIDE-CODEX.md · pour Giovanni

Ce kit marche pour Claude Code et pour Codex. Tu ne refais rien : tu reçois les mêmes règles et les mêmes skills.
Ce fichier liste seulement les 3 réglages propres à Codex, à faire **avant le 05.12**, avec ton agent Codex.

## Ce que Codex reçoit tout seul
- `AGENTS.md` : les règles de l'équipe et ta zone. Codex le lit à chaque session.
- Les skills : `.agents/skills/` contient des relais. Chacun dit « lis le skill de `.claude/skills/` et applique-le ». Tu les lances avec `$vca`, `$vca-push`, `$vca-lancement`, `$handoff`.
- Les scripts : `node scripts/verifier.mjs` (lint et build) et `scripts/nouveautes.mjs` (nouveautés du Tableau).

## 1. Approuver les 3 hooks
`.codex/hooks.json` contient 3 hooks :
1. début de session : rappels de départ ;
2. après compactage : quoi relire ;
3. à chaque message (UserPromptSubmit) : nouveaux commentaires du Tableau et nouvelles fusions sur `main`.

Tape `/hooks` et approuve-les. Codex redemande l'accord si un hook change : ne modifie plus les hooks après le 04.12.
Test : ouvre une session, puis envoie un message. Le rappel de départ doit apparaître.

## 2. Régler les autorisations
Côté Claude, les autorisations sont dans `.claude/settings.json`. Codex les écrit autrement : demande à ton agent Codex de trouver l'équivalent dans sa documentation (config du projet, politique d'approbation, règles de commandes). Le but, pareil pour les trois :
- **Passe seul** : lint, build, tests (`npm --prefix frontend run …`), `node scripts/…`, git courant (status, diff, add, commit, switch, fetch, merge, push de ta branche), `gh pr create|view|checks|list|comment`, `gh pr merge <n°> --auto --squash`, `gh issue view|comment`.
- **Demande d'abord** : installer une bibliothèque, `npx`, supprimer un dossier, `git rm`, `git push` vers `main`, `gh api` qui écrit.
- **Refusé** : push forcé, `reset --hard`, `--no-verify`, `gh pr merge --admin`.

Si ces réglages ne peuvent pas vivre dans le dépôt : mets-les dans ta config perso de Codex. La lecture de `.env.local` est interdite par `AGENTS.md` (Codex n'a peut-être pas de verrou pour ça).

## 3. Tester les relais
Dans une session Codex ouverte dans le dépôt de test :
1. `$vca` : l'agent doit lire `.claude/skills/vca/SKILL.md` et donner un état de mission en 4 lignes.
2. `$vca-push` sur une petite tâche : il doit lancer `node scripts/verifier.mjs`, ouvrir la PR et demander la fusion automatique.
3. Note ce qui casse et dis-le à Josué.

## À savoir
- Ta zone : `PROJET.md`, `QUESTIONS-JURY.md`, `README.md`, `docs/DEMO.md` (script de démo), `docs/captures/`, `frontend/tests/`, le pitch. Elle s'ajuste sur place.
- Codes de tes tâches : G01, G02… (X01 pour le pitch, tâche de départ). Branches : `giovanni/<code>-<mot>`.
- Lancer une sous-tâche : `git worktree add ../<dossier> -b <branche> origin/main`, puis `codex` dans ce dossier.
- Relecture : CodeRabbit commente toutes les PR, les tiennes comprises. Rien à activer de ton côté.
- Une question : écris-la dans le Tableau.
