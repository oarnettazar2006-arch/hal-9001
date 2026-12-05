---
version: alpha
name: <nom du projet>
description: "<ambiance en une phrase>"
colors:
  primary: "<#RRGGBB>"
  primary-hover: "<#RRGGBB>"
  on-primary: "<#RRGGBB>"
  surface: "<#RRGGBB>"
  on-surface: "<#RRGGBB>"
  muted: "<#RRGGBB>"
  outline: "<#RRGGBB>"
  danger: "<#RRGGBB>"
typography:
  heading:
    fontFamily: "<police des titres>"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "<police du texte>"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "<police du texte>"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: 4px
  md: 8px
  lg: 12px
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
    height: 44px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.on-primary}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    height: 44px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  text-muted:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.small}"
  message-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.danger}"
    typography: "{typography.small}"
---

## Overview
<ambiance en 3 mots, produit réel qui s'en approche, densité aérée ou compacte.>

## Colors
Noir et blanc d'abord. La couleur `primary` sert seulement à ce qui est cliquable.
- `primary` : action principale, liens, anneau de focus.
- `primary-hover` : `primary` un peu plus foncé, pour le survol.
- `on-primary` : texte sur `primary`, contraste 4,5:1 au moins.
- `surface` : fond. `on-surface` : texte, jamais noir pur.
- `muted` : texte secondaire, contraste 4,5:1 au moins sur `surface`.
- `outline` : bordures des champs et séparateurs, contraste 3:1 au moins sur `surface`.
- `danger` : erreurs et actions destructrices seulement.

## Typography
Deux polices au plus (plus une police de code si besoin). Pas d'Inter.
Trois tailles : titre 24 px, texte 16 px, petit texte 14 px. Deux graisses : 400 et 600.
Interligne 1,5 pour le texte. Texte des champs à 16 px au moins (sinon Safari iOS zoome).

## Layout
- Espaces en multiples de 8 px ; 4 px seulement pour les petits détails.
- Échelle : 4, 8, 16, 24, 32, 48 px.
- Marge latérale : 16 px sur téléphone, 32 px sur ordinateur.
- Largeur de lecture : 680 px au plus pour un bloc de texte.
- Alignement à gauche. Testé à 375 px et à 1280 px.

## Elevation & Depth
Peu d'ombres et peu de bordures. La hiérarchie vient des espaces.
Une seule ombre légère, pour ce qui flotte (menu, fenêtre) : `0 4px 16px rgba(0,0,0,0.08)`.

## Shapes
- `sm` 4 px : badges, cases à cocher.
- `md` 8 px : boutons, champs.
- `lg` 12 px : cartes, fenêtres.
- `full` : pastilles et avatars.

## Motion & Micro-interaction
- Survol et focus : 150 ms. Panneaux et fenêtres : 250 ms. Rien au-delà de 400 ms.
- Courbe : `cubic-bezier(0.2, 0, 0, 1)`.
- Animer seulement `opacity` et `transform`.
- `@media (prefers-reduced-motion: reduce)` : remplacer les déplacements par un fondu ou les couper.

## Voice & Content Strategy
<ton en 3 mots.> Phrases courtes, verbe d'action sur les boutons (« Créer », « Envoyer »).
Message d'erreur : ce qui ne va pas, puis comment le corriger. Pas d'emoji, pas de tiret cadratin, pas de flèche « → ».

## Components
États de chaque élément cliquable :
- Survol : `primary-hover` sur les boutons principaux.
- Focus clavier : anneau visible de 2 px en `primary`, décalé de 2 px (`outline-offset: 2px`), contraste 3:1 au moins. Ne jamais retirer l'outline sans le remplacer.
- Désactivé : opacité 50 %, pas de clic (`pointer-events: none`).
- Erreur : bordure `danger` sur le champ, message `message-error` sous le champ, lié par `aria-describedby`.
- Chargement : bouton désactivé avec un indicateur, libellé gardé.
Tailles : boutons et champs de 44 px de haut ; cible tactile de 44 × 44 px au minimum.
Un seul bouton principal par écran. Chaque champ a un libellé visible.

## Do's and Don'ts
- Faire : contraste 4,5:1 pour le texte, 3:1 pour les icônes, bordures et focus.
- Faire : états vide, chargement et erreur sur chaque liste et chaque formulaire.
- Ne pas faire : petites capitales au-dessus des titres, cartes toutes identiques, dégradés décoratifs.
- Ne pas faire : emoji dans l'interface, police Inter, plus de 2 polices, noir pur.
- Ne pas faire : texte de moins de 16 px dans les champs.
- Ne pas faire : texte gris ou de couleur sur une couleur moyenne (bois, par exemple) ; sur ces fonds, texte blanc ou très foncé seulement.
- Ne pas faire : variantes de mode sombre. L'app a un seul thème.
