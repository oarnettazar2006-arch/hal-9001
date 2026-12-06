# QUESTIONS-JURY.md

v0 écrite à l'étape 3 de `vca-lancement`, depuis l'idée (partie 13 du commentaire d'Oscar). Tenu par Giovanni (`AGENTS.md`, partie 2). Réponse en 2 phrases. Répondant : un membre de l'équipe, choisi sur place.

## Questions (fiche 07)
| N° | Catégorie | Question | Réponse en 2 phrases | Répondant |
|---|---|---|---|---|
| 1 | risques | Comment évitez-vous la surveillance des agents ? | L'agent choisit la note qu'il enregistre. Un pilote devra définir qui peut consulter les notes et combien de temps les conserver. | |
| 2 | risques | Et si l'IA se trompe ? | L'agent relit et peut corriger la fiche avant de la valider. Dans Formation, l'utilisateur peut ouvrir la source citée et vérifier la réponse. | |
| 3 | technique | Pourquoi une IA locale ? | Nous maîtrisons la machine qui fait tourner le modèle. En mode direct, Vercel et le tunnel relaient les requêtes vers le Mac de l'équipe. | |
| 4 | faisabilité | Les agents de terrain vont-ils l'utiliser ? | Une note vocale évite de saisir toute la fiche à la main. Le temps gagné et l'adoption restent à mesurer avec des agents en relève. | |
| 5 | alternatives | Quelle différence avec un RAG classique ? | Le pont relie la mémoire des experts au terrain du jour. La boucle met la formation à jour depuis le terrain. | |
| 6 | déjà essayé | Ce code existait déjà ? | Le moteur de RAG vient d'un prototype d'Oscar de septembre, réécrit ici. La relève, le brief, le pont et la boucle sont écrits ce week-end. | |
| 7 | réel ou simulé | Qu'est-ce qui est réel dans la démo ? | La battle rejoue des réponses produites à l'avance sur notre Mac, avec le bandeau « données simulées ». Les personnes et les incidents sont fictifs, et les voix de Léna et d'Inès sont synthétiques. | |
| 8 | chiffres | Combien de savoir se perd vraiment ? | La perte de savoir reste à mesurer en conditions réelles. Les chiffres affichés décrivent le scénario de démonstration. | |
| 9 | risques | Et si le direct se coupe ? | En mode auto, les lectures basculent vers les réponses enregistrées. Une écriture interrompue déclenche un message invitant à vérifier son résultat. | |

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
| Site indisponible le jour J | Vidéo de secours sous-titrée, conservée sur un deuxième support |

## Limites (2 phrases)
La battle utilise le mode rejoué. Un pilote en entreprise devra valider les droits d'accès, les flux de données et la conservation des notes.

## Terrain (donnée primaire, fiche 02)
| Personne (rôle, sans nom) | Question | Réponse | Heure |
|---|---|---|---|
