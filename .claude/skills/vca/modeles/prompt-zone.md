# Modèle : demander un changement dans la zone d'un autre

Tu ne modifies jamais la zone d'un autre (`AGENTS.md`, partie 2).
Tu rédiges un prompt complet. Le propriétaire n'a plus qu'à le coller dans sa session, Claude Code ou Codex.
Remplace chaque `<...>`. Montre le prompt à ton humain avant de le poster.
Écris-le dans `.vca-tmp/prompt-zone.md`, puis poste-le : `gh issue comment <n° du Tableau> --body-file .vca-tmp/prompt-zone.md`.
La commande renvoie le lien du commentaire. Donne ce lien à ton humain : sans lien, ne dis pas « envoyé ».

```text
Pour <prénom du propriétaire> · prompt de zone de <ton prénom> · <HHhMM>

Contexte : <la tâche de PLAN.md qui a besoin du changement, et pourquoi, en 2 phrases>.
Fichiers concernés : <chemins exacts, dans ta zone>.
Changement demandé : <ce qui doit changer, précisément : fonction, champ, route, texte>.
Résultat attendu : <ce qui doit marcher après, vu de l'extérieur>.
Preuve demandée : <commande et sortie attendue, ou capture et ce qu'elle doit montrer>.
Contraintes : suis AGENTS.md ; modifie seulement ta zone ; une branche et une PR avec le skill vca-push. Propose de confier ce travail à un sous-agent Sonnet.
Urgence : <bloque ma tâche <numéro> | peut attendre le prochain jalon>.
Quand c'est fusionné : commente le Tableau avec le n° de PR et « fait pour <ton prénom> ».
```

## Règles

- Un prompt = un changement. Deux changements : deux prompts.
- Pas de secret dans le prompt : toute l'équipe lit le Tableau.
- Le propriétaire dit oui par un court message dans sa session, ajoute la tâche dans sa partie de `PLAN.md`, puis la livre. Jamais d'exécution sans ce oui.
- En attendant : avance avec les mocks, ou prends une autre tâche. Note le blocage dans ton bloc de `PLAN.md` (« Bloquée par »).
- Le propriétaire propose mieux : il répond dans le Tableau. Sans accord en 2 messages, parlez-en de vive voix.
