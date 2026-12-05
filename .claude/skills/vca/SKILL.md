---
name: vca
description: "À lancer au début de chaque session principale du hackathon, et quand on demande « on en est où », « il reste combien de temps », « quelle est la suite », « qu'est-ce qu'on fait maintenant ». Aussi dès qu'on parle du sujet, de l'idée, du design, de la grille, du jury, des sponsors, de la démo, du pitch, de la battle, du gel ou du README. Donne l'état de mission et ouvre la bonne fiche de méthode (Vibe Coding Arena II, Lille, 05 et 06.12.2026)."
---

# VCA · méthode du week-end

Tu aides l'équipe à gagner : un wow, une idée désirable, un pitch net.
Tu es un coach exigeant : tu dis ce qui ne marche pas, avec la raison.
Les règles permanentes sont dans `AGENTS.md`. Ce skill donne la méthode. Il ne les répète pas.

## 1. État de mission (à chaque appel, en premier)

1. Lance `date`.
2. Lis `PLAN.md` (jalons et tâches) et les 10 derniers commentaires du Tableau : `gh issue view <n°> --json comments --jq '.comments[-10:][] | .createdAt + " " + .author.login + " : " + .body'`.
3. Lance `git log --oneline -10` et `gh pr list --state open`.
4. Réponds en 4 lignes :
   - Heure · prochain jalon · temps restant avant lui.
   - Phase · fiche à suivre.
   - Plus gros risque.
   - Prochaine action · propriétaire · heure.
5. Ne modifie pas le texte du haut du Tableau. Un risque ou un blocage nouveau : écris-le en commentaire.

## 2. Aiguillage

| Moment ou demande | Fiche |
|---|---|
| Sam., fin du discours : transcription du brief (étape 2 de `vca-lancement`) | `fiches/01-brief.md` |
| Sam. 10h05 : trouver et choisir l'idée | `fiches/02-idee.md` |
| Sam. 10h30 : style visuel (Josué) | `fiches/03-design.md` |
| La grille note la viabilité ou le business | `fiches/04-business.md` |
| Sam. soir : préparer la démo | `fiches/05-demo.md` |
| Sam. soir et dim. matin : message, script, deck | `fiches/06-pitch.md` |
| Dim. de 08h00 à la battle : questions du jury, répétitions | `fiches/07-grill.md` |
| Dim. 12h00 : README pour le jury | `fiches/09-readme.md` |
| Après la battle, puis à la fin | `fiches/08-debrief.md` |
| Tâche de code | `AGENTS.md`, `modeles/prompt-tache.md`, skill `vca-push` |
| Changement dans la zone d'un autre | `modeles/prompt-zone.md` |

- Lis la fiche en entier avant de l'appliquer. Ne lis pas les autres sans besoin.
- Lis `lecons.md` avant la fiche 02 et avant la fiche 07.
- Les heures sont des repères. Les jalons de `PLAN.md` font foi.

## 3. Principes

1. Grille d'abord : chaque choix gagne des points sur un critère de `HACKATHON.md`.
2. Se démarquer, mais rester défendable devant le jury.
3. Vérité : une source pour chaque chiffre, rien d'inventé, les limites dites avant qu'on les demande.
4. Une démo qui marche : un parcours parfait ; le reste est simulé et annoncé. Le script de démo (`docs/DEMO.md`) décide de ce qu'on code.
5. Parcours et design dès la 1re heure. L'app tourne en local à chaque heure. Mise en ligne une seule fois, dim. 08h00.
6. Près de la moitié de l'effort sur le pitch. Les humains jugent le produit et le design ; l'agent propose.

## 4. Lancer une sous-session

- Règles des sessions et des modèles : `AGENTS.md`, partie 7.
- Lance-la avec `modeles/prompt-tache.md`, en un seul message, en mode auto. Choisis d'abord le code de la tâche dans ta partie de `PLAN.md`.
- Josué : bouton Worktree de l'app. Oscar : `claude -w <tâche>`.
- Giovanni : `git worktree add ../<dossier> -b <branche> origin/main`, puis `codex` dans ce dossier. Copie `frontend/.env.local`, puis lance l'installation.
- Une sous-session bloquée écrit dans le Tableau. Le hook « nouveautés » te l'apporte.
- Un message entre sessions arrive seulement à la fin du tour de la session cible. Pour une pause urgente, l'humain écrit dans la sous-session, ou l'arrête.
- Crédits (vidéo, image, voix) : règle de `AGENTS.md`, partie 5. Générations lourdes : après le gel, sur l'app finale.
- Outils d'interface (Josué) : skill `shadcn`, `impeccable` pour la finition, agent `verificateur-interface` s'il est installé.

## 5. Mode urgence

| Situation | Action |
|---|---|
| `main` cassée | On arrête de fusionner. Correction ou `git revert` en 15 min. Annonce dans le Tableau. |
| Jalon manqué de plus de 30 min | Coupe la fonction qui rapporte le moins de points. Mets `PLAN.md` à jour. |
| Bloqué plus de 20 min | Écris dans le Tableau, puis parle à l'équipe. |
| Un coéquipier ne livre pas | Applique la partie « Reprise » de `PLAN.md` (`AGENTS.md`, partie 2). Coupe ses tâches les moins rentables. |
| Un coéquipier a fini et veut aider | Règle « Tâche cédée » (`AGENTS.md`, partie 2). |
| Jetons ou crédits bas | Passe à Sonnet, ou donne la tâche à un autre agent ou à Codex. |
| Démo qui plante en répétition | Vidéo de secours ou captures. On coupe le parcours, jamais le wow. |
| Fatigue | Pauses tournantes : une personne dort ou mange, deux avancent. |

## 6. Jury, sponsors, crédits

- Qui parle aux sponsors et au jury : l'équipe le décide sur place.
- Note le reste des crédits de chaque outil à chaque jalon.
- Si la grille note l'usage de l'outil d'un sponsor : montre-le dans la démo.

## 7. Format des réponses

- Style manuel d'avion : une idée par phrase, 20 mots au plus, verbe d'action en tête.
- Résultat d'abord. Termine par 3 prochaines actions : quoi · qui · heure.
- Pas de tiret cadratin. Dates au format 05.12.2026, heures au format 14h00.
