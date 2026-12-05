---
version: alpha
name: HAL 9001
description: "Noir et blanc, couleur réservée à la gravité : calme, sûr, humain. Un outil de terrain sobre, inspiré d'Apple, sans look IA."
colors:
  primary: "#E6E6E6"
  primary-hover: "#FFFFFF"
  on-primary: "#08090A"
  surface: "#08090A"
  surface-raised: "#111214"
  on-surface: "#F7F8F8"
  muted: "#8A8F98"
  outline: "#4A4C52"
  filet: "#1F2124"
  danger: "#F2555A"
  warning: "#FFB224"
  success: "#4CC38A"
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
Même interface pour tous les rôles. Quatre onglets fixes en bas de l'écran (en haut sur ordinateur) : Journal, Direct, Formation, Tendances.
Onglet actif en `on-surface` sur fond `surface-raised`, les autres en `muted`. Cible de 48 × 48 px. Changement d'onglet par fondu de 150 ms.
Ordre de construction : Journal et Direct avant 18h00 (parcours de démo), puis Formation, puis Tendances en bonus.

## Colors
Thème unique sombre : noir en fond, texte blanc cassé, action en blanc. La couleur sert seulement à la gravité.
Sens : l'écran reste neutre ; une couleur qui apparaît signale toujours un état du matériel.
Choix de Bonvin le 05.12.2026 à 15h18 (« thème noir »), références Linear et Geist de Vercel.
- `primary` (#E6E6E6) : action principale (Parler, Valider), onglet actif, anneau de focus.
- `primary-hover` (#FFFFFF) : survol et appui ; aussi texte des boutons teintés (fond `primary` à 15 %).
- `on-primary` (#08090A) : texte noir sur le bouton blanc.
- `surface` (#08090A) : fond de page. `surface-raised` (#111214) : cartes, feuilles, ligne choisie.
- `on-surface` (#F7F8F8) : texte principal.
- `muted` (#8A8F98) : texte secondaire, heures, sources.
- `filet` (#1F2124) : séparateurs et contours de cartes, 1 px. `outline` (#4A4C52) : bordures de champs.
- Gravité : `danger` = grave, `warning` = à surveiller, gris `muted` = info. `success` = résolu et coche d'enregistrement. `info` = liens d'information.
- Plan des voies : une note s'allume sur sa voie dans la couleur de sa gravité ; la note choisie devient une pastille.
- Une gravité s'affiche toujours avec son mot (« Grave », « À surveiller »), jamais par la seule couleur.
- Barres (onglets, saisie) : matière translucide floutée (`.verre`, `.verre-carte`), pleine si l'appareil demande moins de transparence.

## Typography
Geist pour tout (choisie au duel de polices), Geist Mono pour les sources et les horaires (« Léna · 9h04 », « 12:34 »). Déjà chargées dans le squelette.
Trois tailles : titre 24 px, texte 16 px, petit texte 14 px. Deux graisses : 400 et 600.
Grand chiffre d'heure du brief : 32 px, graisse 600, seule exception.
Interligne 1,5 pour le texte. Texte des champs à 16 px au moins.

## Layout
- Espaces en multiples de 8 px ; 4 px seulement pour les petits détails.
- Marge latérale : 16 px sur téléphone, 32 px sur ordinateur.
- Colonne unique de 680 px au plus, centrée sur ordinateur.
- Saisie du Journal : barre façon app de chat, en bas au-dessus des onglets. Champ « Noter ce que vous avez vu… » et pilule blanche « Parler » (ondes) ; dès qu'on écrit, elle devient « Envoyer ».
- Fil du Journal : heure à gauche (Geist Mono), point de couleur de gravité sur un trait fin, puis la note. Une note enregistrée affiche une coche verte qui se trace puis s'efface (1,8 s).
- Alignement à gauche. Testé à 375 px et à 1280 px.

## Elevation & Depth
La hiérarchie vient des espaces et des filets de 1 px.
Cartes : `surface-raised` sur `surface`, contour `filet` de 1 px, sans ombre.
Une seule ombre, pour ce qui flotte (lecteur vidéo, feuille du bas) : `0 8px 24px rgba(0,0,0,0.35)`.

## Shapes
- `sm` 4 px : badges de gravité, étiquettes de source.
- `md` 12 px : boutons, champs.
- `lg` 16 px : cartes, feuille du bas, lecteur vidéo.
- `full` : bouton micro, avatars.

## Motion & Micro-interaction
- Survol et focus : 150 ms. Panneaux et feuille du bas : 250 ms. Rien au-delà de 400 ms.
- Courbe : `cubic-bezier(0.2, 0, 0, 1)`.
- Animer seulement `opacity` et `transform`.
- Dictée : le bouton micro respire doucement (échelle 1 à 1,04) pendant l'écoute. La transcription apparaît mot à mot, sans curseur clignotant.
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
Mention « Données simulées » : petite pastille « Simulé » en haut à droite de chaque écran, texte `muted` 12 px, jamais masquée (choix de Bonvin, 05.12.2026).
Carte de problème : gravité (mot + couleur), titre, lieu, puis `source-tag` en bas.

## Do's and Don'ts
- Faire : contraste 4,5:1 pour le texte, 3:1 pour les icônes, bordures et focus.
- Faire : états vide, chargement et erreur sur chaque liste et chaque formulaire.
- Faire : une source visible sur chaque ligne générée.
- Ne pas faire : petites capitales au-dessus des titres, cartes toutes identiques, dégradés décoratifs.
- Ne pas faire : emoji, police Inter, plus de 2 polices, noir pur.
- Ne pas faire : texte gris ou de couleur sur le bouton blanc ; sur lui, noir seulement.
- Ne pas faire : étincelles, halos violets, bulles de chat façon assistant. Aucun « look IA ».
- Ne pas faire : logo, nom ou couleurs d'une vraie entreprise.
- Ne pas faire : texte de moins de 16 px dans les champs.
- Ne pas faire : variante claire. L'app a un seul thème, sombre.
- Ne pas faire : blanc pur ou fond blanc.
