---
version: alpha
name: HAL 9001
description: "Pétrole et crème : calme, sûr, humain. Un outil de terrain sobre, inspiré d'Apple, sans look IA."
colors:
  primary: "#E8D9B8"
  primary-hover: "#F3EAD3"
  on-primary: "#16202B"
  surface: "#16202B"
  surface-raised: "#1F2B39"
  on-surface: "#F3F1EC"
  muted: "#AEB6C8"
  outline: "#7586AA"
  danger: "#FF7B6E"
  warning: "#F2A65A"
  success: "#7FD1A1"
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
Direction « Pétrole et crème » : calme, sûr, humain. Produit proche : l'app Dictaphone d'Apple. Densité aérée.
Outil généraliste pour toute entreprise à équipes postées. La démo habille un opérateur ferroviaire fictif : ni nom, ni logo, ni charte d'une vraie entreprise.
Mobile d'abord : l'agent signale debout, d'une main, sans aucune compétence technique. Une action par écran, un gros bouton.
Choisi par Josué le 05.12.2026 à 11h56 (configurateur et duel de polices).

## Structure de l'app
Figée par Josué le 05.12.2026 à 12h57 : la structure ne bouge plus, seul le contenu des pages évolue.
Même interface pour tous les rôles. Quatre onglets fixes en bas de l'écran (en haut sur ordinateur) : Journal, Direct, Formation, Tendances.
Onglet actif en `on-surface` sur fond `surface-raised`, les autres en `muted`. Cible de 48 × 48 px. Changement d'onglet par fondu de 150 ms.
Ordre de construction : Journal et Direct avant 18h00 (parcours de démo), puis Formation, puis Tendances en bonus.

## Colors
Thème unique sombre : bleu pétrole en fond, texte crème, crème dorée pour l'action.
Sens : le pétrole dit confiance et sécurité ; la crème dorée dit chaleur humaine, le savoir qui passe d'une personne à l'autre.
Choix de Bonvin le 05.12.2026 (fond E, bouton 4), comparés dans l'artefact du Journal.
- `primary` (#E8D9B8) : action principale (Signaler, Valider), liens, anneau de focus. Contraste 11,8:1 sur le fond.
- `primary-hover` (#F3EAD3) : survol et appui, un ton plus clair.
- `on-primary` (#16202B) : texte pétrole sur la crème dorée, 11,8:1.
- `surface` (#16202B) : fond de page. `surface-raised` (#1F2B39) : cartes et champs, posés sur le fond.
- `on-surface` (#F3F1EC) : texte crème, jamais blanc pur. 14,6:1.
- `muted` (#AEB6C8) : texte secondaire, heures, sources. 8,1:1 (7,1:1 sur une carte).
- `outline` (#7586AA) : bordures de champs et séparateurs. 4,5:1.
- Gravité dans le brief : `danger` = grave, `warning` = à surveiller, `muted` = info. `success` = résolu.
- La crème dorée est proche du texte crème : le bouton principal se distingue par sa surface pleine et sa taille, jamais par la seule couleur. Pas de texte courant en crème dorée.
- `warning` et `primary` sont deux tons chauds : une gravité s'affiche toujours avec son mot (« Grave », « À surveiller »), en badge, jamais en bouton plein.

## Typography
Geist pour tout (choisie au duel de polices), Geist Mono pour les sources et les horaires (« Léna · 9h04 », « 12:34 »). Déjà chargées dans le squelette.
Trois tailles : titre 24 px, texte 16 px, petit texte 14 px. Deux graisses : 400 et 600.
Grand chiffre d'heure du brief : 32 px, graisse 600, seule exception.
Interligne 1,5 pour le texte. Texte des champs à 16 px au moins.

## Layout
- Espaces en multiples de 8 px ; 4 px seulement pour les petits détails.
- Marge latérale : 16 px sur téléphone, 32 px sur ordinateur.
- Colonne unique de 680 px au plus, centrée sur ordinateur.
- Bouton « Signaler » : grand rond crème dorée de 120 px, centré, micro et libellé dessous (geste du Dictaphone).
- Alignement à gauche. Testé à 375 px et à 1280 px.

## Elevation & Depth
La hiérarchie vient des espaces et du bleu plus clair des cartes.
Cartes : `surface-raised` sur `surface`, sans bordure ni ombre.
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
Bandeau « Données simulées » : fine bande `surface-raised`, texte `muted`, en haut de chaque écran, texte 14 px, jamais masquée.
Carte de problème : gravité (mot + couleur), titre, lieu, puis `source-tag` en bas.

## Do's and Don'ts
- Faire : contraste 4,5:1 pour le texte, 3:1 pour les icônes, bordures et focus.
- Faire : états vide, chargement et erreur sur chaque liste et chaque formulaire.
- Faire : une source visible sur chaque ligne générée.
- Ne pas faire : petites capitales au-dessus des titres, cartes toutes identiques, dégradés décoratifs.
- Ne pas faire : emoji, police Inter, plus de 2 polices, noir pur.
- Ne pas faire : texte gris ou de couleur sur la crème dorée ; sur elle, pétrole seulement.
- Ne pas faire : étincelles, halos violets, bulles de chat façon assistant. Aucun « look IA ».
- Ne pas faire : logo, nom ou couleurs d'une vraie entreprise.
- Ne pas faire : texte de moins de 16 px dans les champs.
- Ne pas faire : variante claire. L'app a un seul thème, sombre.
- Ne pas faire : blanc pur ou fond blanc.
