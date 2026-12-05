---
name: vca-push
description: "À lancer à la fin de chaque tâche de code, et quand on dit « c'est fini », « push », « envoie », « ouvre la PR », « fusionne ». Mène la tâche jusqu'à la fusion dans main : branche, contrôle de zone et de secrets, build, PR avec preuve, fusion automatique, annonce aux autres."
---

# vca-push · de la tâche finie à la fusion

Suis les étapes dans l'ordre. Les règles de fond sont dans `AGENTS.md` : ce skill ne les répète pas.
Un contrôle échoue (étapes 4, 6 ou 9) : corrige, puis reprends à l'étape 3.

1. **Branche.** Lance `git branch --show-current`. Le nom doit être `<josue|oscar|giovanni>/<code>-<mot>`, sans accent. Sur `main` : `git switch -c <nom>`. Autre nom (worktree, ou nom donné par l'app) : `git branch -m <nom>` avant le premier push. Lancement sans code : `<josue|oscar|giovanni>/lancement-<mot>`.
2. **PLAN.md.** Passe ton bloc à « fini » dans ce commit. Tâche nouvelle, sans bloc : ajoute-le dans ta partie avec le code choisi par la session principale.
3. **Ajout.** Lance `git status`. Ajoute seulement tes fichiers : `git add <fichiers>`. Jamais `git add -A` à l'aveugle.
4. **Contrôle.**
   - `git diff --cached --stat` : rien hors de ta zone (zone reprise et tâche cédée comprises), aucun `.env` sauf `.env.example`. Un fichier hors zone : `git restore --staged <fichier>`, puis prompt de zone (`AGENTS.md`, partie 2).
   - `git diff --cached -G "sk-ant-|sk-proj-|sb_secret_|_KEY=.|eyJhbGci" --name-only` : la sortie doit être vide. La CI refait ce contrôle.
   - Mots retirés : le diff supprime un nom de route, d'écran, de fonction ou de techno ? Cherche ces mots dans `PROJET.md`, `PLAN.md`, `docs/API.md`, `DESIGN.md`, `QUESTIONS-JURY.md`, `HACKATHON.md`, `README.md` et le script de démo (`git grep -n -i "<mot>"`). Fichier de ta zone : corrige-le dans cette PR. Fichier d'un autre : prompt de zone, posté avant la fusion, avec son lien dans la PR.
5. **Commit.** `git commit -m "<type>: <résumé en anglais>"`. Types : feat, fix, chore, docs, style.
6. **Mise à jour.** `git fetch origin`, puis `git merge origin/main`. Conflit dans ta zone : résous-le. `package-lock.json` : règle des bibliothèques (`AGENTS.md`, partie 2). Autre conflit hors zone : `git merge --abort`, puis prompt de zone.
7. **Vérification.** `node scripts/verifier.mjs`. Il lance le lint puis le build, et écrit la fin de la sortie dans `.vca-tmp/preuve.txt`. Échec : rien ne part, corrige.
8. **PR.** `git push -u origin HEAD`. PR déjà ouverte : le push suffit, passe à l'étape 9.
   Sinon, écris le corps dans `.vca-tmp/pr.md` : ce qui change (2 lignes), la preuve (contenu de `.vca-tmp/preuve.txt`), le bloc de PLAN.md, les liens des prompts de zone.
   Puis `gh pr create --base main --title "<code> · <titre>" --body-file .vca-tmp/pr.md`.
   Tâche d'interface : montre le résultat à l'humain dans la session (page en local).
9. **Fusion.**
   - Lis la protection : `gh api repos/<owner>/<nom>/branches/main`. Elle est complète si `protected` vaut `true` et si `protection.required_status_checks.contexts` contient `build`. Repli : AGENTS.md partie 11 indique « vérifiée par Oscar : build exigé ».
   - Protection complète : `gh pr merge <n°> --auto --squash`. GitHub fusionne seul quand le check est vert.
   - Sinon : ne fusionne pas. Écris dans le Tableau « Oscar : protection de main absente, PR <n°> en attente ».
   - Check rouge : corrige sur la même branche. Après 3 essais rouges : écris le blocage dans le Tableau et arrête-toi.
10. **Après la fusion.** `--auto` rend la main tout de suite : attends que `gh pr view <n°> --json state --jq .state` affiche `MERGED` (une vérification par minute, 10 min au plus). Check devenu rouge pendant l'attente : retourne à l'étape 9 (« Check rouge »). Pas fusionnée après 10 min : écris-le dans le Tableau et arrête-toi.
    - Tâches débloquées : `git fetch origin`, puis `git grep -n "Bloquée par" origin/main -- PLAN.md`, et garde les blocs qui citent ton code. Pour chacun, écris dans le Tableau, avec le prénom et sans `@` : « Oscar : O05 débloquée (J03 fusionnée) ». Ne modifie pas la partie des autres.
    - Relecture : CodeRabbit commente la PR tout seul (`AGENTS.md`, partie 7).
    - Tâche suivante dans la même session : `git fetch origin`, puis `git switch -c <branche suivante> origin/main`.

Dans l'app Claude, Josué peut remplacer les étapes 8 et 9 par les boutons **Create PR** (créer la PR), puis **Merge when ready** (fusionner quand c'est prêt).
