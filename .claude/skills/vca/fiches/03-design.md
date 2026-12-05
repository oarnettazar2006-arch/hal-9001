# Fiche 03 · Design (samedi, 10h30 à 11h30, Josué)

But : un style net, fixé en 1 h, que les 3 agents suivent sans dériver.
Entrée : `PROJET.md`, la grille. Sortie : `DESIGN.md` validé, page `/design` qui tourne en local.
Pendant l'étape 3 de `vca-lancement`, suis seulement les étapes 1 et 2. Les étapes 3 (page) et 4 (contrôle) deviennent la tâche J01.

## Étape 1 · Trois directions (15 min)

Josué peut apporter ses associations testées (couleurs et polices) : pars d'elles.
Propose 3 directions, chacune en 5 lignes :
- l'ambiance en 3 mots ;
- la couleur principale et sa fonction ;
- 2 polices au plus ;
- la densité (aérée ou compacte) ;
- un produit réel qui s'en approche.

Josué choisit. L'agent ne choisit pas.

## Étape 2 · DESIGN.md (20 min)

Remplis `DESIGN.md` depuis le modèle `.claude/skills/vca-lancement/modeles/DESIGN.md` (format Google) :
- en-tête YAML : `colors`, `typography`, `rounded`, `spacing`, `components` ;
- sections dans cet ordre : Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Motion & Micro-interaction, Voice & Content Strategy, Components, Do's and Don'ts.

Chaque couleur a une fonction : action, alerte, fond, texte. Un token renvoie à un autre par `{colors.primary}`.
Vérifie sous PowerShell : `npx -p @google/design.md@0.4.0 designmd lint DESIGN.md`. Corrige chaque contraste refusé.

## Étape 3 · Page de référence (20 min)

- Une page `/design` : boutons, champs, cartes, titres, états vide, chargement et erreur.
- Composants shadcn/ui, réglés par les tokens de `DESIGN.md`.
- Captures à 1280 px et à 375 px.

## Étape 4 · Contrôle (5 min)

1. Yeux plissés : on voit d'abord l'action principale, puis le reste.
2. Un vérificateur à contexte séparé passe la page et rend les défauts classés par gravité.

## À rejeter

- Petites capitales au-dessus des titres. Cartes toutes identiques. Dégradés décoratifs.
- Emoji dans l'interface. Tiret cadratin. Flèche « → » dans les textes.
- Police Inter. Plus de 2 polices, sauf une police de code. Noir pur.
- Texte de moins de 16 px dans les champs.

## Règles

- Changer `DESIGN.md` après sa validation : c'est la zone de Josué. Les autres lui envoient un prompt de zone (`modeles/prompt-zone.md`).
- Le deck suit les mêmes couleurs et les mêmes polices que l'app.
