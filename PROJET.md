# PROJET.md · notre idée

Écrit à l'étape 3 de `vca-lancement`, depuis l'idée choisie (commentaire d'Oscar du 05.12 à 11h32 dans le Tableau, validée à trois). Résumé validé par Josué le 05.12 à 11h37. Relu et tenu par Giovanni (`AGENTS.md`, partie 2). Une ligne par case.

## L'idée
- Phrase à retenir (15 mots au plus) : Écho transmet aux équipes le savoir des experts et les informations de la relève.
- Utilisateur principal : agent de terrain en équipe postée (démo : maintenance ferroviaire, opérateur fictif).
- Problème vécu : le savoir des experts part à la retraite ; ce qui se passe dans la journée se perd à la relève de poste.
- Promesse à vérifier en démo : une note vocale courte, visée à 20 secondes, et un brief de relève où chaque ligne cite sa source. Mesurer la durée et le résultat pendant les répétitions ; aucun gain de temps n'est encore démontré.
- Wow (montrable en 30 s) : dans le brief de 19h, le problème signalé à 9h04 est relié à la procédure de l'expert ; un clic ouvre sa vidéo à la bonne minute.

## Décisions
Une ligne par décision : date, ce qui est décidé, ce qui est abandonné. Les autres fichiers y renvoient au lieu de répéter.
- 05.12 11h20 · Thème 4 « Company Brain » (Arena 4). Autres thèmes abandonnés.
- 05.12 11h32 · Idée : transmettre le savoir du terrain (long terme : experts ; court terme : relève de poste). Texte de référence : commentaire d'Oscar dans le Tableau.
- 05.12 11h32 · Démo ferroviaire avec un opérateur fictif. Ni nom ni logo SNCF. Bandeau « données simulées ».
- 05.12 13h48 · Le produit s’appelle Écho ; HAL 9001 reste le nom de l’équipe. Nom de travail, disponibilité de la marque non vérifiée. [Décision](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7438226418).
- 05.12 14h00 · Battle : interface publique cliquable en mode rejoué, avec des réponses calculées à l’avance sur le Mac d’Oscar, et clip local sous-titré. Finale : une question en direct et une bascule vers le mode rejoué sont envisagées ; tunnel et bascule restent à construire et à tester. [Décision](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7438383305).
- 05.12 11h32 · Point 0 de l'étape 3 : on garde le squelette Next.js ; Oscar ajoute un serveur Python local dans `backend/` (FastAPI, faster-whisper, embeddings multilingues, ChromaDB, Ollama).
- 05.12 11h32 · Le moteur RAG multimodal vient d'un prototype d'Oscar (septembre 2026). Il est réécrit ici et annoncé au jury. Règle de l'orga demandée par Oscar, réponse gardée par écrit.
- 05.12 11h37 · Priorité 1 avant 18h00 : Signaler puis Brief avec le pont. Formation ensuite. Ajouts de la partie 6 de l'idée après le parcours complet.
- 05.12 · Même application pour tous. Léna signale un problème de maintenance et Léo un problème de bureau. Michel, à un an de la retraite, transmet son expérience en vidéo ou par écrit. L’interface livrée comporte Journal, Direct, Formation et Tendances. Quentin retrouve son brief dans Direct. [Décision d’équipe](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7437457132) · [Navigation livrée](https://github.com/oarnettazar2006-arch/hal-9001/pull/17).
- 05.12 · La battle montre le passage du signalement de Léna à la source de Michel dans l’interface, ainsi qu’un clip local sous-titré. La distribution des rôles reste ouverte.

## Parcours principal (5 étapes au plus)
1. Signaler : Léna dicte une note courte sur la porte de la rame 63B. L'IA transcrit et propose une fiche que Léna vérifie.
2. Valider : Léna valide la fiche en un clic, ou la corrige.
3. À 19h, Quentin choisit son secteur et indique sa prise de service. Le brief distingue les incidents à surveiller de ceux réglés depuis sa dernière prise de service. Pour chaque résolution, il retrouve qui est intervenu, quand et comment.
4. Sur le problème ouvert de Léna, Quentin lit le court texte du lien, si disponible. Un clic ouvre la vidéo de Michel au passage cité.
5. Dans Formation, une question libre peut renvoyer à une vidéo horodatée ou à une interview écrite (texte, Markdown, PDF). Pour un PDF, Quentin peut ouvrir la page citée. Sans source pertinente, il lit « Je ne sais pas ».

Le backend peut proposer une fiche au référent après trois signalements proches et suggérer un incident à clôturer après une note de réparation. L’essai local a vérifié que la proposition attend une validation humaine. La connexion à l’agenda relève de la vision produit. [Essais du backend](https://github.com/oarnettazar2006-arch/hal-9001/pull/19).

## Hors périmètre (on ne le fait pas)
- Vrais comptes et connexion.
- Plusieurs entreprises.
- Synchronisation en temps réel entre les équipes.
- Application mobile native (on fait un site, mobile d'abord).
- Branchement aux outils de l'entreprise.
Ces points vont sur la slide « vision » seulement.

## Réel ou simulé
| Élément | Réel | Simulé et annoncé |
|---|---|---|
| Transcription et fiche proposée | Note écrite et note vocale fictive essayées sur le backend local [#9](https://github.com/oarnettazar2006-arch/hal-9001/pull/9) | Sur Vercel, résultats préparés et signalés |
| Brief et pont | Essai backend sur vidéo simulée, y compris un incident sans lien pertinent [#12](https://github.com/oarnettazar2006-arch/hal-9001/pull/12). Clic à vérifier dans l’interface avec le film final. | Sur Vercel, résultats préparés et signalés |
| Réponses de Formation | Interview fictive en PDF citée à la page 2 lors d’un essai local [#11](https://github.com/oarnettazar2006-arch/hal-9001/pull/11) | Sur Vercel, résultats préparés et signalés |
| Opérateur, rames, personnes | Non | Fictifs, bandeau « données simulées » |
| Vidéos d'expert | À tourner et à vérifier par l'équipe | Le rôle de Michel est joué |

La photo jointe au signalement et son analyse locale sont prévues après l’enregistreur O06 ; elles restent à réaliser et tester. [Plan O11](https://github.com/oarnettazar2006-arch/hal-9001/pull/23).

Avant le passage, vérifier chaque ligne sur la version retenue et annoncer au jury ce qui est simulé ou encore prévu. Le site et le tunnel prévus peuvent relayer des données hors du bâtiment : vérifier les flux avant toute affirmation sur leur localisation.

## Démo
Voir `docs/DEMO.md` (script et parcours clic par clic).

## Business (fiche 04, si la grille le note)
La grille (art. 6.2) ne note pas le business. Cibles citées dans l'idée : toute entreprise avec des équipes postées (industrie, énergie, hôpital, logistique).
