# PLAN.md · jalons et tâches

Une partie par personne. Chacun modifie seulement sa partie (une tâche cédée : voir `AGENTS.md`, partie 2).
Statut : « à faire » ou « fini ». « Fini » s'écrit dans la PR qui fusionne la tâche. « En cours » = une PR ouverte.
Le code d'une tâche est écrit ici avant de la commencer. Deux tâches n'ont jamais le même code.
Les jalons changent seulement avec l'accord de l'équipe.

Format d'une tâche :

```text
### J03 · Formulaire d'ajout · à faire
Bloquée par : O02 · Infos manquantes : quels champs ?
- [ ] Champs du formulaire
- [ ] Contrôle des valeurs
- [ ] Version téléphone (375 px)
```

## Jalons

- sam. 10h30 · idée choisie
- sam. 11h30 · fichiers du projet prêts, squelette qui tourne en local
- sam. 18h00 · parcours principal qui marche en local, même simulé
- dim. 07h00 · gel des fonctions
- dim. 08h00 · version battle mise en ligne (seule mise en ligne, par Oscar)
- dim. 08h30 · vidéo de secours
- dim. 12h00 · README pour le jury
- dim. 13h15 · dépôt prêt (mail avant 14h00)

## Reprise

Si un membre ne livre plus, qui reprend sa zone (décidé au lancement) : zone de Josué → à décider en équipe · zone d'Oscar → Josué (backend/, frontend/app/api/, frontend/lib/api/, docs/API.md, config ; annonce d'Oscar, Tableau, 11h47) · zone de Giovanni → à décider en équipe. Question posée dans le Tableau.

## Josué · interface et design

Ordre et heure cible : J03 et J02 en parallèle (12h30), J01 (13h15), J04 (14h00), J05 et J06 (15h30), J07 et J08 (17h30), parcours de bout en bout à 18h00. J09 et J10 seulement après 18h00, si le parcours marche. Les valeurs visuelles (couleurs, polices, gravité) vivent dans `DESIGN.md`, jamais ici.

### J03 · Direction de design et DESIGN.md · à faire
Bloquée par : - · Infos manquantes : direction choisie par Josué parmi les maquettes
- [ ] Direction choisie (premium, sobre, aucun « look IA »)
- [ ] `DESIGN.md` rempli depuis le modèle (fiche vca 03-design), validé par Josué
- [ ] Couleurs des 3 gravités (haute, moyenne, basse) et du statut

### J01 · Page de référence /design · à faire
Bloquée par : J03 · Infos manquantes : -
- [ ] Couleurs, polices, espacements de DESIGN.md
- [ ] Composants shadcn de base

### J02 · Fausses données au format de docs/API.md · à faire
Bloquée par : docs/API.md v1 · Infos manquantes : -
- [ ] Une fausse donnée par route : transcrire, signalements, brief, secteurs, formation
- [ ] Cas de la démo : Léna, 9h04, rame 63B, porte ; pont vers la vidéo de Michel à 12:34
- [ ] Brief vide (« Rien de signalé ») et Formation « Je ne sais pas »

### J04 · Coque de l'application · à faire
Bloquée par : J01 · Infos manquantes : -
- [ ] Mise en page mobile d'abord (375 px), puis 1280 px
- [ ] Navigation : Signaler, Brief, Formation
- [ ] Bandeau « données simulées » visible sur chaque écran
- [ ] Aucune note ni score sur les personnes, aucune analyse de la voix (AI Act, recherche d'Oscar 11h43)

### J05 · Écran Signaler · à faire
Bloquée par : J02, J04, O01 · Infos manquantes : -
- [ ] Gros bouton « Signaler », dictée par le micro du navigateur (sans bibliothèque)
- [ ] Repli : saisie au clavier (`{ "texte": "..." }`)
- [ ] Transcription affichée, puis fiche proposée (`POST /api/signalements/transcrire`)
- [ ] États : écoute, envoi, erreur (`AUDIO_ILLISIBLE`, `TRANSCRIPTION_VIDE`)

### J06 · Valider ou corriger la fiche · à faire
Bloquée par : J05 · Infos manquantes : -
- [ ] Fiche lisible : matériel, organe, heure, lieu, secteur, gravité, description
- [ ] Validation en un clic, correction champ par champ (`POST /api/signalements`)
- [ ] Confirmation claire, puis retour à l'accueil

### J07 · Écran Brief · à faire
Bloquée par : J02, J04, O01 · Infos manquantes : -
- [ ] Choix du secteur (`GET /api/secteurs`)
- [ ] Problèmes depuis la dernière prise de service, du plus grave au moins grave (`GET /api/brief`)
- [ ] Source sur chaque ligne (« Léna, 9h04 »), état vide « Rien de signalé »

### J08 · Pont et vidéo à la bonne minute · à faire
Bloquée par : J07 · Infos manquantes : vidéo de Michel (qui la tourne, à quelle heure, quelle minute)
- [ ] Bloc « pont » sous le problème : procédure habituelle et signalement du jour
- [ ] Un clic ouvre la vidéo à la minute de la source (`#t=`)
- [ ] Rien d'affiché quand `pont` vaut `null`

### J09 · Écran Formation · à faire
Bloquée par : parcours de 18h00 · Infos manquantes : -
- [ ] Question libre, réponse avec ses sources cliquables (`POST /api/formation/question`)
- [ ] Réponse « Je ne sais pas » sans source, bien visible

### J10 · Finition du parcours de démo · à faire
Bloquée par : J08 · Infos manquantes : -
- [ ] Parcours Léna puis Quentin sans accroc, à 375 px et 1280 px
- [ ] Chargements, erreurs et transitions soignés
- [ ] Écrans prêts pour la vidéo filmée par Giovanni

### X02 · Déclarer le sujet à l'organisation · fini
Bloquée par : - · Infos manquantes : -
- [x] Thème 4 inscrit sur la plateforme VCA le 05.12 à 11h20 (voir `HACKATHON.md`)

### X04 · Barème de la finale dans HACKATHON.md · à faire
Bloquée par : - · Infos manquantes : valeur du bonus Ship Clean
- [ ] Grille d'Oscar (Tableau, 10h58) reprise, colonnes « Ce qui le maximise » et « Propriétaire » remplies
- [ ] Bonus Ship Clean (atelier sam. 17h00) et checkpoint mentors (sam. 18h00)

### X05 · Présentation sur URL publique · à faire
Bloquée par : J10, vidéo de démo sous-titrée · Infos manquantes : outil (page HTML sur Vercel ou Canva)
- [ ] Slides au style de DESIGN.md, chiffres d'Oscar avec leur source (Tableau, 11h43 et 11h47)
- [ ] Vidéo de démo sous-titrée intégrée, sans son
- [ ] Lien testé depuis un autre appareil (sans lien qui marche : élimination)

### X06 · Inscription aux battles · à faire
Bloquée par : - · Infos manquantes : -
- [ ] Inscription par le capitaine sur /battles, dim. entre 10h00 et 12h00
- [ ] Liens présentation, dépôt et démo sur la page d'équipe avant dim. 15h00

### X03 · Mail de dépôt avant 14h00 · à faire
Bloquée par : version battle · Infos manquantes : -
- [ ] Mail envoyé par le chef d'équipe (art. 5.2 bis), même après une élimination (art. 6.1)

## Oscar · serveur et dépôt

### O01 · Client de l'API et interrupteur des fausses données · à faire
Bloquée par : docs/API.md v1 · Infos manquantes : -
- [ ] Une fonction par route
- [ ] `NEXT_PUBLIC_USE_MOCKS=1` renvoie les fausses données

## Giovanni · projet, jury, pitch

### X01 · Message et script du pitch · à faire
Bloquée par : idée choisie · Infos manquantes : -
- [ ] Message (fiche 06 de vca)
- [ ] Script minuté

## À répartir (hors code)

Vidéo de secours, grill : répartis sur place. Deck : pris par Josué (X05). Celui qui en prend une la déplace dans sa partie.
