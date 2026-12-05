---
version: alpha
name: HAL 9001
description: "Noir et blanc, couleur réservée à la gravité : calme, sûr, humain. Un outil de terrain sobre, inspiré d'Apple, sans look IA."
colors:
  primary: "#E5E5E6"
  primary-hover: "#FFFFFF"
  on-primary: "#08090A"
  surface: "#08090A"
  surface-raised: "#0F1011"
  on-surface: "#F7F8F8"
  muted: "#8A8F98"
  outline: "#34343A"
  filet: "#23252A"
  danger: "#FF6166"
  warning: "#FFB224"
  success: "#45A557"
  info: "#52A8FF"
typography:
  heading:
    fontFamily: "Geist"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "Geist"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
  mono:
    fontFamily: "Geist Mono"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: 4px
  md: 12px
  lg: 16px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  input:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    height: 48px
  card:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  text-muted:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.small}"
  source-tag:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.mono}"
    rounded: "{rounded.sm}"
  message-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.small}"
---

## Overview
Direction « Noir et blanc, couleur réservée à la gravité » : calme, sûr, humain. Produits proches : Linear, Geist de Vercel. Densité aérée.
Outil généraliste pour toute entreprise à équipes postées. La démo habille un opérateur ferroviaire fictif : ni nom, ni logo, ni charte d'une vraie entreprise.
Mobile d'abord : l'agent signale debout, d'une main, sans aucune compétence technique. Une action par écran, un gros bouton.
Choisi par Josué le 05.12.2026 à 11h56 (configurateur et duel de polices).

## Structure de l'app
Figée par Josué le 05.12.2026 à 12h57 : la structure ne bouge plus, seul le contenu des pages évolue.
Même interface pour tous les rôles. Quatre onglets fixes en bas de l'écran (en haut sur ordinateur). Leurs noms à l'écran suivent le vocabulaire de l'onde : Émettre (le Journal), Réception (le Direct), Résonance (la Formation), Fréquences (les Tendances). Ce document garde les anciens noms pour désigner les pages.
Onglet actif en `primary`, les autres en `muted`. Cible de 48 × 48 px. Changement d'onglet par fondu de 150 ms. Sur ordinateur, les onglets restent collés en haut.
Ordre de construction : Journal et Direct avant 18h00 (parcours de démo), puis Formation, puis Tendances en bonus.

## Colors
Thème unique sombre : noir en fond, texte blanc cassé, action en blanc. La couleur sert seulement à la gravité.
Sens : l'écran reste neutre ; une couleur qui apparaît signale toujours un état du matériel.
Choix de Bonvin le 05.12.2026 à 15h18 (« thème noir »). Valeurs mesurées le même jour : fonds, filets et textes de Linear ; rouge, ambre et vert de Geist (Vercel).
- `primary` (#E5E5E6) : action principale (Parler, Valider), onglet actif, anneau de focus.
- `primary-hover` (#FFFFFF) : survol et appui ; aussi texte des boutons teintés (fond `primary` à 15 %).
- `on-primary` (#08090A) : texte noir sur le bouton blanc.
- `surface` (#08090A) : fond de page. `surface-raised` (#0F1011) : fiches. Gris `#1C1C1F` : bulle de l'agent, champs en correction.
- `on-surface` (#F7F8F8) : texte principal.
- `muted` (#8A8F98) : texte secondaire, heures, sources.
- `filet` (#23252A) : séparateurs et contours de fiches, 1 px. `outline` (#34343A) : voies du plan, fiche choisie.
- Gravité : `danger` = grave, `warning` = à surveiller, gris `muted` = info. `success` = résolu et coche d'enregistrement. Rien d'autre n'est en couleur.
- Gravité en trois barres (une, deux, trois), toujours avec son mot.
- Fil de relais du Journal : un trait `filet` de 1 px à gauche. Chaque information y est accrochée par un point de 11 px dans la couleur de sa gravité ; la fiche en cours a un point blanc. Aucune boîte ni carte autour des informations.
- Une gravité s'affiche toujours avec son mot (« Grave », « À surveiller »), jamais par la seule couleur.
- Barres (onglets, saisie) : matière translucide floutée (`.verre`, `.verre-carte`), pleine si l'appareil demande moins de transparence.

## Typography
Geist pour le texte (choisie au duel de polices). Geist Mono pour les données seulement : heure, voie (« V11 »), numéro de fiche, minuteur. Déjà chargées dans le squelette.
Trois tailles : titre 24 px, texte 16 px, petit texte 14 px. Deux graisses : 400 et 600.
Grand chiffre d'heure du brief : 32 px, graisse 600. Titre de l'information ouverte du Journal : 20 px, graisse 600. Ce sont les deux seules exceptions.
Interligne 1,5 pour le texte. Texte des champs à 16 px au moins.

## Layout
- Espaces en multiples de 8 px ; 4 px seulement pour les petits détails.
- Marge latérale : 16 px sur téléphone, 32 px sur ordinateur.
- Colonne unique de 680 px au plus, centrée sur ordinateur.
- Journal (choix de Bonvin, 05.12.2026, 17h36 : « fil de relais ») : une seule page qui réagit. Les mots de l'agent ne s'affichent pas. L'information la plus récente est en haut, ouverte ; les autres tiennent sur deux lignes (titre et barres de gravité, puis relais et heure), un appui les ouvre. Pendant une note, toutes se replient et la fiche proposée prend la place. Photo jointe : vignette de 64 px.
- Relais : qui a donné l'information, une flèche dessinée (icône, jamais le caractère), qui la reçoit (« Léna », flèche, « Quentin »). Texte `muted` 14 px ; heure, voie et numéro en Geist Mono.
- Information ouverte : gravité (barres + mot), titre « matériel · organe » en 20 px, description, puis la ligne de relais et « V11 · 9h04 · E534 ». Une information enregistrée affiche une coche verte qui se trace puis s'efface (1,8 s).
- Fiche proposée : dans la page, sans cadre. Lignes libellé et valeur séparées par des filets, correction sur place, gravité en trois segments, « Valider la fiche ».
- Saisie du Journal : barre en bas, au-dessus des onglets. Appareil photo, champ « Écrire une note », pilule blanche « Parler » ; dès qu'on écrit, elle devient « Envoyer ». L'écoute se fait dans la barre : niveau du micro, minuteur, « Terminer ».
- En-tête du Journal : titre, agent et lieu, puis « 3 notes pour Quentin · 1 grave ». L'onde est en pause : elle n'est pas dans la page.
- Alignement à gauche. Testé à 375 px et à 1280 px.

## Elevation & Depth
La hiérarchie vient des espaces et des filets de 1 px.
Fiches : `surface-raised` sur `surface`, contour `filet` de 1 px, sans ombre.
Une seule ombre, pour ce qui flotte (lecteur vidéo) : `0 8px 24px rgba(0,0,0,0.35)`.

## Shapes
- `sm` 4 px : badges de gravité, segments de gravité, champs en correction.
- `md` 12 px : fiches, boutons secondaires, champs.
- `lg` 16 px : cartes du Direct, lecteur vidéo.
- `full` : bouton principal (Parler, Valider la fiche, Envoyer). Barre de saisie : 28 px.

## Motion & Micro-interaction
- Survol et focus : 150 ms. Entrée d'une note ou d'une fiche : 250 ms. Rien au-delà de 400 ms, sauf la rame grave qui s'allume sur le plan (900 ms, une fois).
- Changement d'onglet : fondu en opacité seule, sans `transform` (les barres fixes restent calées).
- Courbe : `cubic-bezier(0.2, 0, 0, 1)`.
- Animer seulement `opacity` et `transform`.
- Écoute : les traits suivent le niveau du micro ; le minuteur compte jusqu'à 0:20. Mise en fiche : les trois barres s'allument tour à tour.
- Pont : la carte de la procédure de Michel glisse sous le problème de Léna (250 ms). C'est le seul effet appuyé de l'app.
- `@media (prefers-reduced-motion: reduce)` : fondu seulement.

## Voice & Content Strategy
Ton : direct, factuel, terrain. Phrases courtes, verbe d'action sur les boutons (« Signaler », « Valider », « Ouvrir la vidéo »).
Chaque ligne du brief cite sa source : personne et heure, ou vidéo et minute.
Sans source fiable : « Je ne sais pas. » Rien d'autre.
Message d'erreur : ce qui ne va pas, puis comment le corriger. Pas d'emoji, pas de tiret cadratin, pas de flèche « → ».
Jamais « IA », « magique », « intelligent » dans l'interface. On montre le résultat, pas la machine.

## Components
États de chaque élément cliquable :
- Survol : `primary-hover` sur les boutons principaux.
- Focus clavier : anneau visible de 2 px en `primary`, décalé de 2 px.
- Désactivé : opacité 50 %, pas de clic.
- Erreur : bordure `danger` sur le champ, message `message-error` sous le champ, lié par `aria-describedby`.
- Chargement : bouton désactivé avec un indicateur, libellé gardé.
Tailles : boutons et champs de 48 px de haut ; cible tactile de 48 × 48 px au minimum (gants, quai).
Un seul bouton principal par écran. Chaque champ a un libellé visible.
Pastille de mode : en haut à droite de chaque écran, texte `muted` 12 px, jamais masquée (choix de Bonvin, 05.12.2026). Elle dit « Simulé », « Réponses enregistrées » ou « En direct », selon l'en-tête `x-echo-mode` de l'API.
En mode rejoué, deux appuis sur la pastille relancent la démo (« Rejouer la démo ? »).
Notes d'exemple du Journal : une ligne « exemples, données simulées » au-dessus d'elles, dans tous les modes.
Carte de problème (Direct) : gravité (mot + couleur), titre, lieu, puis `source-tag` en bas.
Bouton principal : pilule blanche pleine, texte noir, 48 px au moins (52 px pour « Valider la fiche »).

## Do's and Don'ts
- Faire : contraste 4,5:1 pour le texte, 3:1 pour les icônes, bordures et focus.
- Faire : états vide, chargement et erreur sur chaque liste et chaque formulaire.
- Faire : une source visible sur chaque ligne générée.
- Ne pas faire : petites capitales au-dessus des titres, cartes toutes identiques, dégradés décoratifs.
- Ne pas faire : emoji, police Inter, plus de 2 polices, noir pur.
- Ne pas faire : texte gris ou de couleur sur le bouton blanc ; sur lui, noir seulement.
- Ne pas faire : étincelles, halos violets, avatar de robot. Aucun « look IA ».
- Ne pas faire : réponse de l'app dans une bulle. Seul l'agent a une bulle ; l'app répond par une fiche de données.
- Ne pas faire : Geist Mono pour du texte courant ou des libellés.
- Ne pas faire : logo, nom ou couleurs d'une vraie entreprise.
- Ne pas faire : texte de moins de 16 px dans les champs.
- Ne pas faire : variante claire. L'app a un seul thème, sombre.
- Ne pas faire : blanc pur ou fond blanc.
