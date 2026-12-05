# QUESTIONS-JURY.md

v0 écrite à l'étape 3 de `vca-lancement`, depuis l'idée (partie 13 du commentaire d'Oscar). Tenu par Giovanni (`AGENTS.md`, partie 2). Réponse en 2 phrases. Répondant : un membre de l'équipe, choisi sur place.

## Questions (fiche 07)
| N° | Catégorie | Question | Réponse en 2 phrases | Répondant |
|---|---|---|---|---|
| 1 | risques | Vous enregistrez les agents : c'est de la surveillance ? | C'est l'agent qui choisit d'enregistrer, et rien ne note les personnes. Les données restent dans l'entreprise. | |
| 2 | risques | Et si l'IA se trompe ? | Elle cite toujours ses sources et l'agent valide la fiche. Sans source, elle dit « je ne sais pas ». | |
| 3 | technique | Pourquoi une IA locale ? | Souveraineté et frugalité : aucune donnée ne sort. Aucun coût d'API, c'est la piste du thème 4. | |
| 4 | faisabilité | Les agents de terrain vont-ils l'utiliser ? | 20 secondes à la voix, sans clavier. Le brief leur fait gagner du temps à la relève. | |
| 5 | alternatives | Quelle différence avec un RAG classique ? | Le pont relie la mémoire des experts au terrain du jour. La boucle met la formation à jour depuis le terrain. | |
| 6 | déjà essayé | Ce code existait déjà ? | Le moteur de RAG vient d'un prototype d'Oscar de septembre, réécrit ici. La relève, le brief, le pont et la boucle sont écrits ce week-end. | |
| 7 | réel ou simulé | Ce qu'on voit est réel ? | L'IA tourne en local, sur notre machine. En ligne, vous voyez des résultats calculés en local, sous un bandeau « données simulées ». | |
| 8 | chiffres | Combien de savoir se perd vraiment ? | À remplir avec la recherche sourcée d'Oscar. Aucun chiffre sans source. | |

Catégories : problème, déjà essayé, chiffres, faisabilité, technique, risques, alternatives, réel ou simulé, décision.

## Points faibles et parades
| Point faible | Parade |
|---|---|
| Trop de périmètre pour 27 h | Un seul parcours complet d'abord : Signaler, puis Brief avec le pont |
| Bruit et jargon mal transcrits | Glossaire donné à la transcription, modèle Whisper plus grand, notes enregistrées au calme |
| Fiche mal remplie par l'IA | L'agent valide en un clic avant l'envoi |
| Brief qui invente | Chaque ligne cite sa source ; sans source, « rien de signalé » |
| Pont vers la mauvaise procédure | Recherche par vecteurs avec un seuil ; sous le seuil, pas de pont |
| Données ou marque réelles | Opérateur fictif, vidéos tournées par nous, bandeau |
| Lien en panne le jour J | Interface Vercel sans IA locale, vidéo intégrée |

## Limites (2 phrases)
La démo en ligne montre des résultats calculés en local, pas une IA en direct. Comptes, multi-entreprise, temps réel et branchement aux outils de l'entreprise restent hors périmètre.

## Terrain (donnée primaire, fiche 02)
| Personne (rôle, sans nom) | Question | Réponse | Heure |
|---|---|---|---|
