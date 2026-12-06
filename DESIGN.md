---
version: alpha
name: Écho
description: "Un seul verre : le dock. Tout le reste est plat et opaque, en gris teintés clairs. La couleur vive sert à trois choses : la marque, la gravité haute et le pont vers l'expert."
colors:
  mist: "oklch(93% 0.01 200)"
  surface: "oklch(97.5% 0.006 200)"
  sunk: "oklch(95% 0.008 200)"
  line: "oklch(86% 0.012 200)"
  line-strong: "oklch(62% 0.016 205)"
  ink: "oklch(22% 0.015 220)"
  ink-soft: "oklch(32% 0.018 220)"
  muted: "oklch(45% 0.02 220)"
  teal: "oklch(65.9% 0.181 262.9)"
  teal-text: "oklch(42.9% 0.176 270.6)"
  teal-bg: "oklch(93.5% 0.031 269.8)"
  teal-line: "oklch(85.2% 0.072 270.2)"
  teal-edge: "oklch(85.2% 0.072 270.2)"
  teal-ink: "var(--ink)"
  haute: "oklch(55% 0.19 28)"
  haute-text: "oklch(45% 0.17 28)"
  haute-bg: "oklch(94% 0.035 28)"
  moyenne-text: "oklch(45% 0.1 60)"
  moyenne-bg: "oklch(94% 0.04 70)"
  cadre: "oklch(89% 0.01 200)"
  glass: "oklch(97.5% 0.006 200 / 0.62)"
  glass-edge: "oklch(100% 0 0 / 0.55)"
  glass-bar: "oklch(100% 0 0 / 0.55)"
typography:
  title:
    fontFamily: "Instrument Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: -0.02em
  heading:
    fontFamily: "Instrument Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 1.25
  body:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.55
  answer:
    fontFamily: "Instrument Sans"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "Instrument Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.4
  mono:
    fontFamily: "Fragment Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: 8px
  md: 12px
  lg: 14px
  xl: 18px
  2xl: 28px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 28px
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    padding: 20px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.ink-soft}"
    textColor: "{colors.surface}"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    height: 48px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: 16px
    height: 48px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 16px
  card-sunk:
    backgroundColor: "{colors.sunk}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 16px
  text-muted:
    backgroundColor: "{colors.mist}"
    textColor: "{colors.muted}"
    typography: "{typography.small}"
  message-error:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.haute-text}"
    typography: "{typography.body}"
---

## Overview
Direction « Un seul verre » (vitrine V2-4 d'Oscar), choisie par Bonvin le 05.12.2026 à 19h13. Elle remplace le thème noir du matin.
Source de ce fichier : le mail d'Oscar du 05.12.2026 à 20h14 (validé par Bonvin à 20h15) et la vitrine V2-4 (`echo-V2-4-un-seul-verre.html`, dossier `vca/v2-4/` des fichiers du projet). En cas de doute, la vitrine fait foi, sauf écart écrit ici.
Zone front reprise par Oscar le 05.12.2026 à 21h05 (Tableau). `DESIGN.md` repris par Josué le 06.12.2026 à 00h30 (Tableau). Tâche O26 : le site reprend le rendu de V2-4, valeurs exactes (`:root`, recette du verre, `.e-prob`, `.e-msg--echo`, `.chip`, `.tab`). Référence : `.vca-tmp/vitrines/V2-4/`.
Une seule surface en verre : le dock, en bas. Tout le reste est plat et opaque. Calme, sûr, humain.
Outil généraliste pour toute entreprise à équipes postées. La démo habille un opérateur ferroviaire fictif : ni nom, ni logo, ni charte d'une vraie entreprise.
Mobile d'abord : l'agent parle debout, d'une main. L'app tutoie l'agent.
Nom à l'écran : Écho. Logo : trois ronds qui s'effacent, puis le mot « écho » vectorisé, en encre.

## Structure de l'app
Onglets du dock, noms et ordre de V2-4 (O26) : Informer (`/journal`, le signalement), Formation (`/formation`), Relève (`/direct`). Pas de quatrième onglet. Les adresses ne changent pas : les liens de scène des battles restent valides.
Relève a deux vues, choisies par deux puces sous le titre : Service (le brief) et Semaine (`/direct?vue=semaine`). Semaine : un titre qui conclut (le problème qui revient), une barre par organe (ouverts en encre, réglés en gris), le bloc des questions titré par le nombre de questions sans réponse, avec « Demander un enregistrement » par thème. Aucun chiffre deux fois sur un écran. `/tendances` renvoie à la vue Semaine.
Semaine, le temps : le dernier signalement en phrase (« dernier : aujourd'hui 11h30 ») et le délai moyen en phrase (« Réglé en 7 h en moyenne »). Pas de comparaison avec la semaine d'avant sans historique : la note « Première semaine de données ». En pied, une note grise dit comment les chiffres sont calculés (sur les fiches du secteur, sans modèle de langue) et à quelle heure. Pas de jargon d'API à l'écran.
Informer : deux puces « Notes de démo, sans micro » (Léna, 9h04 ; Marc, 14h10) jouent la démo sans micro sur scène.
Formation : le fil d'abord, puis le bloc « Niveau du lecteur » (lecteurs de démo par leurs scènes, questions d'exemple), puis la carte de la boucle.
Chaque écran est un fil : la bulle sombre de l'agent à droite, la réponse d'Écho en carte plate.
En-tête : le logo à gauche (symbole de 34 px, mot « écho » de 22 px de haut, fichiers SVG, jamais le mot tapé en texte) ; qui tient l'écran (600, `ink`) et où (13 px, `muted`), à droite. Ce texte ouvre le panneau du compte (compte, comptes de démo, connexion) : pas d'icône de plus. Le même nom de compte partout : en-tête, panneau, écrans.
Bandeau « Données simulées » : pleine largeur, en haut de chaque écran, jamais masqué, même par le panneau du compte. 13 px, `muted` (le mot fort en `ink`), fond `surface`, filet `line` en bas, marges 8 et 16 px. Il défile avec la page (V2-4) : il ne couvre jamais le haut d'une fiche ni la colonne des sources.
Horaires de service : ils changent rarement, ils se règlent dans le panneau du compte (« Mon service »), pas dans la Relève (J21).
Fenêtres (source sur téléphone, « Mon service ») : `<dialog>` natif, au-dessus du dock, 440 px au plus, rayon 18 px, voile d'encre à 45 % ; Échap ferme et rend le focus.
Semaine, le titre qui conclut (mail d'Oscar, 20h14) : le fait et le lieu (« Voie 11 : 7 portes en 7 jours, sur 6 rames différentes. »), un sous-titre qui dit quoi vérifier, puis le bouton de la vidéo de Michel juste dessous. Barres sans numéros de rang. Détail seulement pour un organe avec un problème ouvert ; un organe tout réglé tient sur une ligne grise. Chaque chiffre de Semaine se calcule sur les mêmes fiches que Service.
Sources : sur ordinateur (1100 px et plus), une colonne « Source ouverte » de 380 px à droite de la réponse. Sans choix, elle montre la vidéo de l'expert citée par l'écran. Sans aucune source, la colonne garde sa place (bord en pointillé `line-strong`) et dit « La source s'ouvre ici » : Formation et Relève partent ainsi du même bord gauche, la page ne saute pas d'un onglet à l'autre (J21). En dessous de 1100 px, une fenêtre par-dessus l'écran, seulement sur demande. Informer n'a pas de colonne.
Vidéos de l'expert : visibles (O26 remplace le réglage `VIDEOS_VISIBLES` du 05.12 à 20h24). Vignette et lecteur : un cadre neutre (`cadre`) et un bouton lecture, jamais une image tirée de la vidéo. Un appui lance la vidéo, son coupé, à la minute citée. Un appui sur une source vidéo (bouton ou numéro) suffit : la vidéo part tout de suite, même si la colonne la montrait déjà (J21). Sous le lecteur, seulement « Ouverte à 00:10 » : le titre est déjà en tête de la colonne ou de la fenêtre, et le lecteur a sa propre barre de temps. Sur ordinateur, le cadre fait 260 px de haut au plus, pour que les mots de l'expert tiennent dessous.

## Colors
Thème unique, clair. Gris teintés en OKLCH (teinte 200 à 220), jamais de blanc pur ni de noir pur.
- `mist` : fond de page, avec un marbre très léger aux veines ardoise (#3D5157 à 7 %, version 2 choisie par Josué, J21) sur un calque fixe ; rien à l'impression. `surface` : cartes et champs. `sunk` : en creux (réglé, repos, survol).
- `line` : bordure de carte, 1 px (décor). `line-strong` : bordure de bouton et de champ, à 3:1 au moins sur `surface`.
- Icône du site (`app/icon.svg`) : seul fichier où l'encre et le fond sont écrits en hex, un SVG ne lit pas les variables.
- `ink` : texte. `ink-soft` : survol, bulle de l'agent. `muted` : texte secondaire, onglet au repos.
- Noms dans le code (shadcn) : le `muted` de ce fichier s'appelle `muted-foreground` dans `globals.css` ; la classe `bg-muted` y vaut `sunk`. `teal-text` et `haute-text` sont les `--teal-11` et `--haute-11` de V2-4.
- Répartition 70/20/10 : `mist` et les gris (70 %), `ink` (20 %), la couleur vive (10 % au plus).
- La couleur vive a trois emplois, et trois seulement :
  - ardoise de marque (choisie par Josué le 06.12.2026 à 07h51 : une teinte sourde, qui va avec le noir et blanc du site) : `teal` et `teal-text` valent #3D5157. Emplois : symbole du logo, filet du pont, tout plein (élément choisi : vue, niveau, puce ; action principale : bouton plein, envoi, micro ; compteur), texte blanc dessus (8,4:1), survol `teal-hover` ; pâle `teal-bg` pour la pastille de citation. Exception : les onglets du dock (Informer, Formation, Relève) gardent le bleu d'Oscar (#2f3fae sur #e1e9ff), par une règle sur `nav[aria-label="Onglets"]` dans `globals.css`. Les noms `teal` restent dans le code. Le texte reste en encre ;
  - rouge (`haute`, `haute-text`, `haute-bg`) : gravité haute, alerte, erreur. Rouge calmé (J21) : la pastille de gravité, l'icône d'alerte, un filet ou un message d'erreur ; jamais d'aplat rose sous un texte, jamais de barre rouge, le texte d'une alerte reste en encre ;
  - repères ardoise (`teal`, `teal-text`, `teal-bg`, `teal-line`, `teal-edge`, `teal-ink`) : le pont vers l'expert (fond `sunk`, filet gauche de 3 px en `teal`, texte en encre), le bord de la vidéo de Michel, le numéro de citation (V2-4 : `.e-cite`), le message de clôture et l'en-tête de la boucle (V2-4 : `.e-cloture`, `.e-boucle__head`), le contour d'un champ en correction. Rien d'autre : une barre d'organe, un chiffre ou un texte courant n'est jamais en ardoise. `teal-edge` : bord d'un bouton de vidéo. `teal-ink` vaut l'encre.
- `cadre` : cadre neutre d'une vidéo (vignette, lecteur).
- Verre du dock (recette exacte de V2-4) : `glass`, bord `glass-edge`, creux de la barre de chat `glass-bar`, flou de 20 px, saturation 1,5.
- Gravité moyenne : `moyenne-text` sur `moyenne-bg`. Gravité basse et carte réglée : neutres (`sunk`).
- Une gravité s'affiche toujours avec son mot (« Gravité haute »), jamais par la seule couleur.

## Typography
Instrument Sans pour le texte. Fragment Mono pour les données seulement : heure, minute de vidéo, minuteur, niveau, compteur.
Tailles : titre d'écran de 26 à 36 px selon la largeur (V2-4 : `clamp(26px, 7vw, 36px)`, interlettrage -0,02 em), interligne 1,08 ; titre de partie, de fiche et de colonne 20 px, titre de fenêtre 17 px, titre de carte 19 px, texte 16 px, réponse et transcription 17 px (62 caractères par ligne au plus), puces, onglets et titres de source 15 px, note 14 px, libellé discret 13 px. Rien sous 13 px, mono compris (V2-4 met le détail mono à 12 px : on monte à 13). « Je ne sais pas. » : 26 px, 700, sans ponctuation ajoutée.
Graisses : 400 pour le texte, 500 pour les puces et les valeurs d'une fiche, 600 pour les boutons, les onglets et les libellés forts, 700 pour les titres.
Le mono ne porte jamais une phrase : seulement le chiffre (« Ouverte à » en Instrument Sans, « 00:10 » en mono).
Interligne 1,55 pour le texte. Texte des champs à 16 px au moins. `text-wrap: pretty` sur les paragraphes, `balance` sur les titres.

## Layout
- Marge latérale : 16 px sur téléphone, 32 px à partir de 1100 px.
- Sur ordinateur, les trois onglets gardent la même grille : contenu, plus la colonne de sources de 380 px. Informer n'ouvre aucune source : sa colonne reste vide. Le titre part du même bord d'un onglet à l'autre, la page ne saute pas (J21).
- Pages « introuvable » (404) et « erreur » : logo, une phrase simple, un seul bouton (« Revenir à l'accueil » ou « Réessayer »), sur le fond marbré.
- Un élément atteint au clavier reste au-dessus du dock (`scroll-padding-bottom`). Un mot très long passe à la ligne dans sa carte.
- Le contenu garde sous lui la hauteur du dock (`--dock`, mesurée) plus 28 px (36 px à partir de 1100 px). Un message qui arrive est amené au-dessus du dock.
- À partir de 1100 px : contenu de 1240 px au plus (1304 px avec les marges), grille `1fr` + 380 px, 32 px entre les deux. La colonne de sources est collante (20 px du haut), 18 px de marge intérieure, et ne passe jamais sous le dock : sa hauteur s'arrête au-dessus du dock, plus 28 px.
- Dock : flottant, 12 px des bords et du bas (plus la zone sûre du téléphone), 768 px au plus (dès 1100 px, sur une ligne, aux bords de la colonne de 880 px), centré, 8 px de marge intérieure.
- Espaces : 4, 8, 12, 16, 20, 28 px. Carte : 16 px de marge intérieure, 12 à 14 px entre deux cartes.
- Alignement à gauche. Vérifié à 375 px et à 1280 px.

## Elevation & Depth
Le dock est le seul élément en verre et le seul qui porte une ombre. Recette exacte : fond `glass`, `backdrop-filter: blur(20px) saturate(1.5)`, bord 1 px `glass-edge`, rayon 28 px, ombre `inset 0 1px 0 oklch(100% 0 0 / .7), 0 12px 32px oklch(22% 0.015 220 / .16)`.
Si l'appareil demande moins de transparence, ou ne sait pas flouter, le dock devient `surface` plein.
Cartes : `surface` sur `mist`, bordure `line` de 1 px, aucune ombre. Carte réglée : `sunk`, même bordure, texte `muted` (V2-4 : `.e-prob--regle`).

## Shapes
- `sm` 8 px : numéro de citation et vignette (7 px dans V2-4), anneau de focus. `md` 12 px : champs, bouton de source, bloc du pont, fiche proposée, clôture, vidéo.
- `lg` 14 px : cartes. `xl` 18 px : bulle de l'agent, fenêtre de source. `2xl` 28 px : dock.
- `full` : boutons, onglets, puces, pastilles, barre de chat.

## Motion & Micro-interaction
- Survol et focus : 150 ms. Changement d'écran sur téléphone : fondu de 150 ms, en opacité seule.
- Changement d'onglet sur ordinateur (dès 1100 px) : la page glisse de 48 px en 320 ms, dans le sens des onglets. Vers la droite, l'ancienne part à gauche ; vers la gauche, elle part à droite. L'ancienne s'efface en 140 ms, puis la nouvelle apparaît : jamais deux textes l'un sur l'autre. L'en-tête, la colonne des sources et le dock ne bougent pas. Mouvement réduit : aucun glissement (J21, choix de Josué). Secours : si le navigateur ne lance pas le glissement, la page arrive en fondu de 150 ms.
- Appui sur un bouton : il se tasse à 97 %. Une réponse attendue reste affichée en attente 700 ms au moins : jamais un éclair.
- « C'est réglé » validé : la carte arrive dans « Réglé », entourée d'un liseré `teal` qui s'éteint en 1,8 s, avec une coche qui rebondit et « Validé à l'instant ». La page défile jusqu'à elle.
- Entrée d'un message du fil : 300 ms, il monte de 6 px.
- Dictée : les onglets se replient et la barre grandit à 72 px ; l'onde suit le niveau du micro ; le minuteur compte jusqu'à 0:20.
- Attente : un point sarcelle qui bat.
- Courbe : `cubic-bezier(0.2, 0.8, 0.2, 1)`. Animer seulement `opacity` et `transform` (et la grille des onglets du dock).
- `prefers-reduced-motion: reduce` : plus d'animation.

## Voice & Content Strategy
Ton : direct, factuel, terrain. L'app tutoie (« Dicte vingt secondes », « Vérifie la connexion, puis réessaie »), réponses enregistrées de Formation comprises (« réarme », pas « réarmez »).
Aucun texte de chantier à l'écran : ni « provisoire », ni « test », ni balise, ni jargon d'API. Un même nom s'écrit partout pareil (personnes, rames, lieux).
Verbe d'action sur les boutons (« Valider », « Corriger », « Écouter », « Réessayer »).
Chaque réponse cite sa source : personne et heure, vidéo et minute, document et page. Un numéro de citation ouvre la source.
Accroche (choisie par Josué, J21) : « Écho garde le savoir des experts et le transmet à l'équipe suivante. » En tête de Formation et dans la description du site.
Sans source fiable : « Je ne sais pas. » Puis une note courte, rien d'autre. Relève : « Aucune fiche ne répond à cette question : Écho ne répond pas. » (J21), vraie pour toute question.
Message d'erreur : ce qui ne va pas, puis comment le corriger. Pas d'emoji, pas de tiret cadratin, pas de flèche « → ».
Jamais « IA », « magique », « intelligent » dans l'interface. On montre le résultat, pas la machine.
Une seule exception, voulue : le badge de calcul (O25) dit « aucune IA externe ». Jamais « rien ne sort du site ».
Un seul format d'heure : « 7h00 », « 19h00 », toujours en Fragment Mono, dans une carte comme dans une phrase (composant `Heures`). Une minute de vidéo reste « 00:10 ».

## Components
- Dock : 3 onglets en grille égale (48 px de haut sur le site, 44 px au moins ; 15 px, 600 ; chaque onglet porte son signe de 16 px avant son nom, repris en gris (`muted`, 18 px) devant le champ de la barre : stylo pour Informer, livre pour Formation, presse-papiers pour Relève (J21, choix de Josué) ; au repos `muted` sans fond ; l'actif en pilule pâle `teal-bg`, texte `teal-text`, partout : le micro reste le seul rond plein (J21) ; dès 1100 px, onglets et barre tiennent sur une seule ligne, choix de Josué le 06.12.2026 à 03h12 : les onglets à gauche, chacun à la taille de son texte, 56 px de haut comme la barre ; la barre prend le reste ; pendant la dictée, les onglets se replient en largeur), puis la barre de chat de l'écran courant : 56 px de haut, creux `glass-bar`, champ, appareil photo et micro sur Informer, envoi. Boutons ronds de 46 px ; le micro est plein (`teal-text`). Le contenu défile dessous : on le voit flou à travers le verre.
- Bouton principal : pilule `teal-text`, texte `surface`, 48 px, 600 ; dès 1100 px, 44 px et 15 px, comme les onglets et les puces : jamais de « pavé ». Bouton secondaire : pilule `surface`, bordure `line-strong` (V2-4 met `line` ; on garde `line-strong` pour le contraste 3:1).
- Pastille de gravité : pilule, 13 px, 600, icône et mot ; haute en `haute-text` sur `haute-bg`, moyenne en `moyenne-text` sur `moyenne-bg`, basse en `ink` sur `sunk`.
- Compteur : pastille `teal-text` de 26 px (à zéro : `sunk`, bord `line`, chiffre `muted`), chiffre mono 13 px en `surface`.
- Fiche proposée (Informer) : bloc `sunk`, rayon 12 px, titre 20 px, puis les champs en deux colonnes sous un filet `line` (libellé 13 px `muted`, valeur 500). Lieu court (« Voie 11 »), pas de ligne Secteur : la gare est dans l'en-tête. « Valider la fiche » juste sous les champs ; sur téléphone, sur toute la largeur, « Corriger » et « Annuler » côte à côte dessous ; la photo après (J21).
- Puce : pilule de 44 px au moins (personne, niveau). Question d'exemple : rectangle arrondi, texte à gauche.
- Bulle de l'agent : `ink-soft`, un noir adouci (J21, choix de Josué : la bulle en `ink` pesait trop), à droite, coin bas droit de 6 px. Écho ne répond jamais dans une bulle.
- Carte de problème : pastille de gravité et heure, titre « Rame 63B, porte », lieu, description, bloc du pont, source en pied. Ordre : la gravité d'abord, puis l'heure du signalement (Léna à 9h04 avant Inès à 11h30). Le lieu garde la voie seule (« Voie 11 ») : la gare est dans le titre de la page (J21).
- Carte de la boucle (Formation) : la solution notée d'abord, en gras ; les signalements qui y ont mené dessous, en `muted` (J21).
- Pont vers l'expert : bloc `sunk`, filet gauche de 3 px en `teal` (V2-4 : `.e-pont`), petit libellé « Pont vers Michel » (le nom de l'expert) en `teal-text`, texte en encre, bouton de la vidéo de l'expert, puis l'extrait de ses mots. Sur téléphone, l'extrait reste dans la fenêtre de la source, à un appui : la carte tient sur l'écran (J21).
- Relève sur téléphone : pas de ligne « Brief de Quentin » ; « Voir mon brief » au bout de la ligne Service / Semaine ; le résumé garde seulement « Problème qui revient ». La vue Semaine dit sa période (« Les 7 derniers jours, jusqu'au 05/12 ») et titre ses barres « Fiches par organe, tout le secteur » (J21).
- Fenêtre de la source (téléphone) : elle monte du bas, sur toute la largeur, coins hauts arrondis ; vidéo de 30 % de l'écran en hauteur au plus (J21).
- Bouton de source : 48 px au moins, rayon 12 px, titre 15 px 600 en Instrument Sans, détail court (« Vidéo, à 00:10 ») en 13 px : les mots en Instrument Sans, seuls les chiffres en mono (J21). Titre sans mention de chantier (« provisoire », « test »). Seule la vidéo porte une vignette neutre et un bord `teal-edge` ; son titre reste en encre, son détail en gris. Dès 1100 px, le bouton « Ouvrir le document » fait 44 px, comme le bouton principal. Pas d'icône répétée sous chaque problème.
- Extrait (O25) : les mots exacts du passage cité, entre guillemets, sous chaque source de la réponse. Les sources passent alors en colonne.
- Badge de calcul (O25), sous la réponse : « Calculé sur notre machine · modèles · durée · aucune IA externe ». Modèles et durée en mono.
- Numéro de citation : 24 px, chiffre mono 13 px en `teal-text` sur `teal-bg`, zone d'appui élargie à 44 px, collé à la ponctuation qui le suit.
- États de chaque élément cliquable : survol (`sunk` ou `ink-soft`), focus clavier (anneau `ink` de 2 px, décalé de 2 px), désactivé (opacité 50 %), chargement (libellé gardé).
- Erreur : texte `haute-text`, `role="alert"`, puis « Réessayer ».
- Cible tactile : 44 × 44 px au moins. Chaque champ a un libellé, visible ou lu.
- Erreurs de plafond du serveur (`NOTE_TROP_LONGUE`, `PHOTO_TROP_GRANDE`) : son message, affiché tel quel dans la barre d'Informer.
- Question trop longue (`QUESTION_TROP_LONGUE`, plus de 500 caractères, O29) : `MESSAGE_QUESTION_TROP_LONGUE` du client, affiché tel quel, avant tout envoi, dans Formation et dans la question du brief de Relève.
- Bandeau de mode : « Données simulées », « Réponses enregistrées » ou « En direct », selon l'en-tête `x-echo-mode` de l'API. Remise à zéro de la démo : le lien de scène `/api/demo/scene/depart`.

## Do's and Don'ts
- Faire : contraste 4,5:1 pour le texte, 3:1 pour les icônes, bordures et focus.
- Faire : états vide, chargement et erreur sur chaque liste et chaque formulaire.
- Faire : une source visible sur chaque réponse.
- Ne pas faire : un second élément en verre. Le dock est le seul.
- Ne pas faire : une ombre sur une carte, un dégradé, une couleur vive hors marque, gravité haute et pont.
- Ne pas faire : petites capitales au-dessus des titres, cartes dans des cartes, cartes toutes identiques.
- Ne pas faire : emoji, police Inter, plus de 2 polices, noir pur, blanc pur.
- Ne pas faire : étincelles, halos violets, avatar de robot. Aucun « look IA ».
- Ne pas faire : Fragment Mono pour du texte courant ou des libellés.
- Ne pas faire : logo, nom ou couleurs d'une vraie entreprise.
- Ne pas faire : thème sombre. L'app a un seul thème, clair.
