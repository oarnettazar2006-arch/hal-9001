---
name: vca-lancement
description: "Lance le dépôt de l'équipe HAL 9001 le jour J. Étape 1 (squelette, compte d'Oscar) dès le début officiel ; étape 2 (brief) avec la transcription du discours ; étape 3 (idée) avec l'idée choisie et la transcription de la discussion. Mode « rejoindre » pour Josué et Giovanni. À appeler seulement à la main."
argument-hint: "1 | 2 | 3 | rejoindre"
disable-model-invocation: true
---

# Lancement du dépôt (jour J), en trois étapes

Argument : `$ARGUMENTS`. Il commence par l'étape (1, 2, 3 ou rejoindre). La suite porte la transcription ou l'idée.
Sans étape donnée, demande laquelle.
Chaque action finit par sa preuve affichée. Une action échoue : arrête-toi et dis-le.
La méthode (brief, idée, design) est dans le skill `vca`. Les règles sont dans `AGENTS.md`. Ce skill y renvoie sans les répéter.
Les valeurs entre `<...>` viennent de l'humain. Ne les devine pas.

| Étape | Quand | Session | L'humain envoie | Résultat |
|---|---|---|---|---|
| 1 · Squelette | Dès le début officiel, pendant le discours | Oscar | rien | Dépôt réglé, squelette qui tourne, CodeRabbit, Tableau |
| rejoindre | Dès l'annonce « Dépôt prêt » | Josué, Giovanni | rien | Dépôt installé et testé |
| 2 · Brief | À la fin du discours | Josué (décision à trois) | la transcription du discours et le contexte | `HACKATHON.md`, décodage, vague 1 |
| 3 · Idée | Dès l'idée choisie | Josué, même session qu'à l'étape 2 | l'idée, le plus précisément possible, et la transcription de la discussion | Fichiers du projet, plans de chacun |

L'étape 1 tourne sur le compte d'Oscar : le dépôt est à son nom. Vercel n'intervient qu'une fois, dim. 08h00.

## Étape 1 · Squelette (Oscar, 30 min au plus)

Prérequis, une fois avant le 05.12, par Oscar :
- `gh repo edit <owner>/vca-kit --template` : sans ce réglage, `gh repo create --template` échoue.
- Son skill perso `bdd-war-room`, s'il est installé : désactive-le pour le week-end.
- Dépôt public : Oscar n'a ni GitHub Pro ni Vercel Pro. Sur un dépôt public, la protection de `main` et CodeRabbit sont gratuits.

À la main d'abord, dans un dossier hors de tout autre dépôt :

```text
gh repo create <owner>/<nom> --template <owner>/vca-kit --public --clone
```

Puis ouvre Claude Code dans le dossier `<nom>` et tape `/vca-lancement 1`.

Rien ici ne dépend du brief ni de l'idée.
1. Vérifie les outils : `git --version` (2.31 ou plus), `node -v` (22 ou plus), `gh auth status`.
2. Règle les options de fusion : `fiches/github.md`, partie 1.
3. Invite Josué et Giovanni : `fiches/github.md`, partie 2.
4. Crée le squelette neutre et pousse le premier commit sur `main` : `fiches/squelette.md`, parties 1 à 3. Copie aussi `modeles/frontend-AGENTS.md` en `frontend/AGENTS.md`, et écris `frontend/CLAUDE.md` avec la seule ligne `@AGENTS.md`. S'ils existent déjà (créés par `create-next-app`), remplace-les.
5. Installe CodeRabbit sur le dépôt : `fiches/github.md`, partie 5. Pas de Vercel maintenant.
6. Protège `main` après le 1er passage de la CI : `fiches/github.md`, partie 3. Vérifie la protection complète : `protected` vrai et `build` exigé.
7. Crée et épingle le Tableau : `fiches/github.md`, partie 4. Son texte du haut est écrit une fois, puis plus personne n'y touche.
8. Remplis la partie 11 d'`AGENTS.md` : dépôt, URL, n° du Tableau, « Protection de main : vérifiée par Oscar le HHhMM : build exigé ». Ouvre la PR avec `vca-push`. Cette 1re PR teste la CI, CodeRabbit et la fusion automatique.
9. Annonce dans le Tableau : « Dépôt prêt », avec l'URL du dépôt.

## Rejoindre (Josué, Giovanni, dès « Dépôt prêt »)

À la main d'abord :
1. Accepte l'invitation : `https://github.com/<owner>/<nom>/invitations`.
2. Télécharge le dépôt hors de tout dossier qui contient un CLAUDE.md. Commande : `gh repo clone <owner>/<nom> <dossier de ton choix>\<nom>`.
3. Ouvre une session dans ce dossier. Codex : marque le dossier comme projet de confiance (« trusted ») s'il le demande. Tape `/vca-lancement rejoindre` (Claude) ou `$vca-lancement rejoindre` (Codex).

Puis l'agent :
1. Vérifie les outils : `git --version` (2.31 ou plus), `node -v` (22 ou plus), `gh auth status`.
2. Installe : `npm --prefix frontend install` (PowerShell : `npm.cmd --prefix frontend install`).
3. Crée `frontend/.env.local` depuis `frontend/.env.example`. Les valeurs arrivent en privé, jamais par le Tableau.
4. Lis `AGENTS.md` en entier.
5. Teste : `node scripts/verifier.mjs` passe, puis `npm --prefix frontend run dev` affiche la page.
6. Josué : règle le préfixe de branche de l'app sur `josue/`. Ouvre une sous-session vide et clique **Trust repository** (faire confiance au dépôt), puis ferme-la.
7. Giovanni : suis `GUIDE-CODEX.md`. Tape `/hooks` et approuve les 3 hooks Codex (début de session, après compactage, nouveautés). Teste `$vca`.
8. Annonce dans le Tableau : « <prénom> prêt ».

## Étape 2 · Brief (session de Josué, à la fin du discours)

L'humain colle la transcription (règles, sujets, horaires, critères) et tout le contexte utile.
1. Suis la fiche 01 de `vca` en entier, sortie comprise : `.claude/skills/vca/fiches/01-brief.md`.
2. Lance sa vague 1 (étape 4) dans un sous-agent. Continue pendant ce temps.
3. Ensuite, passe à la fiche 02 avec l'équipe. Garde cette session : l'étape 3 s'en sert.

## Étape 3 · Idée (session de Josué, dès l'idée choisie)

L'humain colle l'idée choisie (fiche 02, étape 6) et la transcription de la discussion à trois.
0. L'idée demande une autre technologie qu'un site Next.js (app mobile, serveur Python, pas d'interface) : dis-le tout de suite dans le Tableau. Oscar remplace le squelette avant que les plans commencent.
1. Résumé : garde seulement la version finale (phrase du projet, utilisateur, parcours, indispensables). Ignore les pistes écartées. Montre le résumé à Josué, chef d'équipe. Il valide seul. N'écris rien avant son oui.
2. Écris, sur la branche `josue/lancement-projet` :
   - `PROJET.md` depuis `modeles/PROJET.md`, avec sa partie « Décisions » ;
   - le script de démo (`docs/DEMO.md`) : une personne réelle, sa situation, l'action qui lance la démo, le moment waouh, la conclusion. Tout le reste passe en « si on a le temps » ;
   - `docs/API.md` v1 depuis `modeles/API.md`, en 30 min au plus ;
   - `PLAN.md` depuis `modeles/PLAN.md` : jalons, reprise (demande à l'équipe qui reprend chaque zone), une partie par personne avec seulement les tâches de départ du modèle ;
   - `QUESTIONS-JURY.md` v0 depuis `modeles/QUESTIONS-JURY.md`.
3. Ouvre la PR avec `vca-push`. Annonce-la dans le Tableau.
4. `DESIGN.md` : suis la fiche 03 de `vca`, étapes 1 et 2. Josué choisit la direction. Ouvre une 2e PR.
5. Cette étape écrit dans toutes les zones : c'est l'exception du lancement. Chaque propriétaire relit son fichier en 15 min et corrige par sa propre PR. Giovanni : `PROJET.md`, `QUESTIONS-JURY.md`, `docs/DEMO.md`. Oscar : `docs/API.md`.
6. Plans de chacun : annonce dans le Tableau « Chacun fait son plan ». Josué, Oscar et Giovanni font leur plan avec leur agent, dans leur partie de `PLAN.md`, par une PR. Le script de démo les guide.
7. Quand les trois plans sont fusionnés : relis-les et signale dans le Tableau les blocages oubliés (« J04 attend une route que personne n'a prévue »).
8. Annonce dans le Tableau : « Fichiers du projet prêts ». C'est le jalon de 11h30.
