# Modèle : lancer une sous-session

Un seul message, en mode auto. Le /goal lance le travail tout de suite : sa condition sert de consigne.
Remplace chaque `<...>`. La condition fait 4 000 caractères au plus.
Avant de lancer : écris le code de la tâche dans ta partie de `PLAN.md`. Choisis le modèle : Sonnet par défaut, Opus pour une tâche dure.

```text
/goal La tâche <code> de PLAN.md est livrée. Fini quand : (1) <résultat visible, par exemple « la page /score affiche le score et sa source »> ; (2) `node scripts/verifier.mjs` passe et sa sortie est affichée ; (3) la PR vers main est ouverte avec le skill vca-push et fusionnée, ou son blocage est écrit dans le Tableau ; (4) <preuve : résultat montré à l'humain, ou sortie du test>. Contexte : <2 phrases : pourquoi cette tâche, ce qui la bloque ou ce qu'elle débloque>. Contraintes : suis AGENTS.md ; modifie seulement <dossiers> et ton bloc de PLAN.md. <Tâche d'interface : lis d'abord frontend/AGENTS.md et DESIGN.md ; utilise shadcn, puis impeccable pour la finition, et l'agent verificateur-interface s'il est installé.> Crédits autorisés : <non | oui, Josué, HHhMM, montant>. Termine par vca-push. Ou arrête après 40 tours : écris alors le blocage dans le Tableau.
```

## Règles

- Une bonne condition a un état final mesurable, une preuve énoncée et les contraintes à garder.
- Le juge lit seulement la conversation. Il ne lance aucune commande et ne lit aucun fichier. Fais donc afficher chaque preuve.
- Claude : `/goal` seul affiche l'état. `/goal clear` l'arrête.
- Codex CLI : même texte, `/goal` y existe aussi.
