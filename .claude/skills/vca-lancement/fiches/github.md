# GitHub : réglages du dépôt

Remplace `<owner>/<nom>` par le dépôt du jour. Lance chaque commande dans le dossier du dépôt.

## Partie 1 · Options de fusion

```text
gh repo edit <owner>/<nom> --enable-auto-merge --delete-branch-on-merge --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false
```

Preuve : `gh api repos/<owner>/<nom> --jq "{auto: .allow_auto_merge, suppression: .delete_branch_on_merge, squash: .allow_squash_merge}"` affiche trois `true`.

## Partie 2 · Collaborateurs

```text
gh api -X PUT repos/<owner>/<nom>/collaborators/<login GitHub de Josué> -f permission=push
gh api -X PUT repos/<owner>/<nom>/collaborators/<login GitHub de Giovanni> -f permission=push
```

## Partie 3 · Protection de main (après le 1er passage de la CI)

Le dépôt est public : la protection de branche y est gratuite.

Écris ce fichier dans `.vca-tmp/protection.json` :

```json
{
  "required_status_checks": { "strict": false, "contexts": ["build"] },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
```

```text
gh api -X PUT repos/<owner>/<nom>/branches/main/protection --input .vca-tmp/protection.json
```

Preuve : `gh api repos/<owner>/<nom>/branches/main --jq "{p: .protected, checks: .protection.required_status_checks.contexts}"` affiche `true` et `["build"]`. Note-le dans `AGENTS.md`, partie 11 : « vérifiée par Oscar le HHhMM : build exigé ».

- `required_approving_review_count: 0` : une PR est obligatoire, une approbation ne l'est pas (QCM 5).
- `strict: false` : une PR n'a pas besoin d'être à jour avec `main`. La CI tourne aussi sur `main` après chaque fusion.
- Sans check obligatoire, `gh pr merge --auto` fusionne tout de suite. La protection est donc indispensable.

## Partie 4 · Tableau

1. Copie `.claude/skills/vca-lancement/modeles/tableau.md` vers `.vca-tmp/tableau.md`.
2. Remplis le lien vers `PLAN.md` sur GitHub. Plus aucun `<...>` ne doit rester.
3. Crée et épingle :

```text
gh issue create --title "Tableau" --body-file .vca-tmp/tableau.md
gh issue pin <n°>
```

Note le n° dans `AGENTS.md`, partie 11.

## Partie 5 · Relecture automatique (CodeRabbit)

CodeRabbit relit chaque PR et la commente. Gratuit pour un dépôt public. Il ne bloque pas la fusion.
1. Oscar ouvre https://github.com/apps/coderabbitai et clique **Install** (installer).
2. Il choisit son compte, puis **Only select repositories** (seulement certains dépôts), et coche le dépôt du jour.
3. Preuve : la 1re PR (étape 8) reçoit un commentaire de `coderabbitai` en quelques minutes.
