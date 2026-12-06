# PROJET.md · notre idée

Écrit à l'étape 3 de `vca-lancement`, depuis l'idée choisie (commentaire d'Oscar du 05.12 à 11h32 dans le Tableau, validée à trois). Résumé validé par Josué le 05.12 à 11h37. Relu et tenu par Giovanni (`AGENTS.md`, partie 2). Une ligne par case.

## L'idée
- Phrase à retenir (15 mots au plus) : HAL 9001 transmet à chaque agent de terrain le savoir des anciens et la journée des collègues.
- Utilisateur principal : agent de terrain en équipe postée (démo : maintenance ferroviaire, opérateur fictif).
- Problème vécu : le savoir des experts part à la retraite ; ce qui se passe dans la journée se perd à la relève de poste.
- Promesse (résultat mesurable) : un signalement en 20 secondes à la voix ; un brief de relève où chaque ligne cite sa source. Chiffres d'impact : recherche d'Oscar en cours, aucun chiffre sans source.
- Wow (montrable en 30 s) : dans le brief de 19h, le problème signalé à 9h04 est relié à la procédure de l'expert ; un clic ouvre sa vidéo à la bonne minute.

## Décisions
Une ligne par décision : date, ce qui est décidé, ce qui est abandonné. Les autres fichiers y renvoient au lieu de répéter.
- 05.12 11h20 · Thème 4 « Company Brain » (Arena 4). Autres thèmes abandonnés.
- 05.12 11h32 · Idée : transmettre le savoir du terrain (long terme : experts ; court terme : relève de poste). Texte de référence : commentaire d'Oscar dans le Tableau.
- 05.12 11h32 · Démo ferroviaire avec un opérateur fictif. Ni nom ni logo SNCF. Bandeau « données simulées ».
- 05.12 11h30 · L'IA tourne sur le Mac d'Oscar. La démo filmée est sous-titrée. Sur Vercel, le mode rejoué affiche les réponses produites et enregistrées à l'avance sur ce Mac. En mode direct, le tunnel transmet les requêtes au Mac, qui calcule les réponses sans IA externe.
- 05.12 11h32 · Point 0 de l'étape 3 : on garde le squelette Next.js ; Oscar ajoute un serveur Python local dans `backend/` (FastAPI, faster-whisper, embeddings multilingues, ChromaDB, Ollama).
- 05.12 11h32 · Le moteur RAG multimodal vient d'un prototype d'Oscar (septembre 2026). Il est réécrit ici et annoncé au jury. Règle de l'orga demandée par Oscar, réponse gardée par écrit.
- 05.12 11h37 · Priorité 1 avant 18h00 : Signaler puis Brief avec le pont. Formation ensuite. Ajouts de la partie 6 de l'idée après le parcours complet.

## Parcours principal (5 étapes au plus)
1. Signaler : Léna dicte 20 secondes sur la porte de la rame 63B. L'IA transcrit et propose une fiche.
2. Valider : Léna valide la fiche en un clic, ou la corrige.
3. Brief : Quentin choisit son secteur à 19h. Il voit les problèmes depuis sa dernière prise de service, du plus grave au moins grave, avec leur source.
4. Pont : le problème de Léna est relié à la procédure de Michel ; un clic ouvre la vidéo à la bonne minute.
5. Formation : une question libre reçoit une réponse citée, ou « Je ne sais pas » sans source fiable.

Ajouts validés, dans l'ordre, après le parcours complet : boucle terrain vers formation (3 signalements identiques deviennent une fiche proposée au référent), statut ouvert ou résolu, brief lu à voix haute par le navigateur, glossaire métier.

## Hors périmètre (on ne le fait pas)
- Vrais comptes et connexion.
- Plusieurs entreprises.
- Temps réel.
- Application mobile native (on fait un site, mobile d'abord).
- Branchement aux outils de l'entreprise.
Ces points vont sur la slide « vision » seulement.

## Réel ou simulé
| Élément | Réel | Simulé et annoncé |
|---|---|---|
| Transcription et fiche proposée | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Brief et pont | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Réponses de Formation | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Opérateur, rames, personnes | Non | Fictifs, bandeau « données simulées » |
| Vidéos d'expert | Tournées par l'équipe | Le rôle de Michel est joué |
| Voix des notes de Léna et d'Inès | Non | Voix de synthèse (ElevenLabs), annoncées au jury |

## Démo
Voir `docs/DEMO.md` (script et parcours clic par clic).

## Business (fiche 04, si la grille le note)
La grille (art. 6.2) ne note pas le business. Cibles citées dans l'idée : toute entreprise avec des équipes postées (industrie, énergie, hôpital, logistique).
