---
name: handoff
description: "Écrit un relais court pour qu'une nouvelle session reprenne le travail sans perte. À taper avant de dormir, avant de passer la main, ou quand la session devient trop longue."
argument-hint: "À quoi servira la prochaine session ?"
disable-model-invocation: true
---

# handoff · relais pour la prochaine session

Adapté du skill `handoff` de github.com/mattpocock/skills (licence MIT).
But de la prochaine session : `$ARGUMENTS`. Sans but donné, demande-le.

1. Lance `date`, `git branch --show-current`, `git status` et `gh pr list --author @me --state open`.
2. Écris le relais dans `.vca-tmp/relais/<josue|oscar|giovanni>-<code>-<HHhMM>.md`, à la racine du dossier principal du dépôt (pas dans un worktree, qui sera supprimé). Ce dossier est ignoré par Git. Crée-le si besoin.
3. Contenu, dans cet ordre, 40 lignes au plus :
   1. Tâche (code de PLAN.md), branche, n° de PR, texte exact du /goal actif.
   2. Fait, avec la preuve (commande et résultat).
   3. Reste, dans l'ordre, et la prochaine commande exacte.
   4. Décisions prises et pièges rencontrés, avec leur raison.
   5. Skills et fiches à rappeler (`vca` et sa fiche, `vca-push`).
4. Ne recopie rien de ce qui existe ailleurs (PLAN.md, PR, commits, AGENTS.md). Renvoie à eux par leur nom.
5. Retire tout secret, même partiel.
6. Nettoyage : `git worktree list`. Un worktree dont la PR est fusionnée : demande à l'humain, puis `git worktree remove <chemin>`. Signale tout fichier non commité.
7. Termine par le chemin complet du fichier. La prochaine session commence par le lire.

Pour passer la main à un autre : poste aussi une version de 5 lignes, sans secret, en commentaire du Tableau.
