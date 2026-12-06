# QUESTIONS-JURY.md

v0 écrite à l'étape 3 de `vca-lancement`, depuis l'idée (partie 13 du commentaire d'Oscar). Tenu par Giovanni (`AGENTS.md`, partie 2). Réponse en 2 phrases. Voir la [fiche technique](docs/TECHNIQUE-JURY.md) et le [script de démo](docs/DEMO.md). Les noms indiquent qui prépare chaque réponse. L’équipe valide les rôles avant le passage.

## Questions (fiche 07)
| N° | Catégorie | Question | Réponse en 2 phrases | Répondant |
|---|---|---|---|---|
| 1 | risques | Comment évitez-vous la surveillance des agents ? | L'agent choisit la note qu'il enregistre. Un pilote devra définir qui peut consulter les notes et combien de temps les conserver. | |
| 2 | risques | Et si l'IA se trompe ? | L'agent relit et peut corriger la fiche avant de la valider. Dans Formation, l'utilisateur peut ouvrir la source citée et vérifier la réponse. | |
| 3 | technique | Pourquoi une IA locale ? | Nous maîtrisons la machine qui fait tourner le modèle. En mode direct, Vercel et le tunnel relaient les requêtes vers le Mac de l'équipe. | |
| 4 | faisabilité | Les agents de terrain vont-ils l'utiliser ? | Une note vocale évite de saisir toute la fiche à la main. Le temps gagné et l'adoption restent à mesurer avec des agents en relève. | |
| 5 | alternatives | Quelle différence avec un RAG classique ? | Le pont relie la mémoire des experts au terrain du jour. La boucle met la formation à jour depuis le terrain. | |
| 6 | déjà essayé | Ce code existait déjà ? | Le moteur de RAG vient d'un prototype d'Oscar de septembre, réécrit ici. La relève, le brief, le pont et la boucle sont écrits ce week-end. | |
| 7 | réel ou simulé | Qu'est-ce qui est réel dans la démo ? | La battle rejoue des réponses produites à l'avance sur notre Mac, avec le bandeau « données simulées ». Les personnes et les incidents sont fictifs. Les voix de Léna et d'Inès sont synthétiques et la vidéo de Michel sur les portes a été générée avec Higgsfield. | |
| 8 | chiffres | Combien de savoir se perd vraiment ? | La perte de savoir reste à mesurer en conditions réelles. Les chiffres affichés décrivent le scénario de démonstration. | |
| 9 | risques | Et si le direct se coupe ? | En mode auto, les lectures basculent vers les réponses enregistrées. Une écriture interrompue déclenche un message invitant à vérifier son résultat. | |

| 10 | problème | Pourquoi les équipes postées ? | Les personnes qui prennent et quittent leur poste ne se croisent pas toujours. Écho rassemble les informations du jour et le savoir des experts utiles au service suivant. | Giovanni |
| 11 | technique | Où sont stockées les fiches et les sources ? | SQLite conserve les fiches et leurs décisions. ChromaDB indexe les passages et les descriptions pour rechercher des textes proches. | Oscar |
| 12 | technique | Quand Écho répond-il « Je ne sais pas » ? | Formation vérifie d’abord qu’un extrait autorisé est suffisamment proche. Sans extrait admissible, Écho s’abstient avant d’appeler le modèle de rédaction. | Oscar |
| 13 | risques | Que faites-vous d’une procédure dépassée ? | Une source à revoir peut porter un avertissement. Une source remplacée ou retirée est écartée de la recherche. | Oscar |
| 14 | faisabilité | Qui publie les nouveaux savoirs ? | Un référent de niveau 3 peut vérifier et publier un document. Il peut aussi valider une proposition issue du terrain. | Oscar |
| 15 | technique | Où avez-vous utilisé RTK ? | Pendant le développement, Oscar a lancé `uv --directory backend run rtk pytest` pour filtrer la sortie. La CI lance directement pytest. | Giovanni |
| 16 | chiffres | Que signifie le gain RTK de 97,26 % ? | Sur 58 tests verts, l’équipe a mesuré 989 octets de sortie brute et 27 octets filtrés. Ce chiffre mesure le texte de la commande sur cet essai. | Giovanni |
| 17 | déjà essayé | RTK conserve-t-il les erreurs utiles ? | Lors d’un échec volontaire, les deux commandes ont rendu le code 1. RTK a conservé le nom du test et l’assertion, avec 401 octets au lieu de 2 115. | Giovanni |
| 18 | décision | Comment sauriez-vous si Écho aide vraiment ? | Nous comparerions le temps nécessaire pour prendre connaissance de la relève. Nous vérifierions aussi combien d’incidents ouverts sont effectivement retrouvés par le service suivant. | Giovanni |
| 19 | réel ou simulé | Comment la vidéo de Michel a-t-elle été produite ? | Le clip sur les portes a été généré avec Higgsfield avec la voix de Giovanni. Michel, les personnages et l’opérateur sont fictifs. | Giovanni |
| 20 | alternatives | Pourquoi garder une validation humaine ? | L’agent connaît le contexte et les faits qu’il vient de signaler. Il peut corriger la fiche avant qu’elle devienne visible pour la relève. | Giovanni |

Catégories : problème, déjà essayé, chiffres, faisabilité, technique, risques, alternatives, réel ou simulé, décision.

## Points faibles et parades
| Point faible | Parade |
|---|---|
| Trop de périmètre pour 27 h | Un seul parcours complet d'abord : Signaler, puis Brief avec le pont |
| Bruit et jargon mal transcrits | Glossaire métier et validation humaine de la fiche |
| Fiche mal remplie par l'IA | L'agent valide en un clic avant l'envoi |
| Brief qui invente | Chaque fiche du brief garde l’auteur et l’heure du signalement. Les extraits de Formation ouvrent vers leur source. |
| Pont vers la mauvaise procédure | Recherche par vecteurs avec un seuil ; sous le seuil, pas de pont |
| Données ou marque réelles | Opérateur fictif, médias de démonstration et bandeau visible |
| Site indisponible le jour J | Vidéo de secours sous-titrée, conservée sur un deuxième support |

## Limites (2 phrases)
La battle utilise le mode rejoué. Un pilote en entreprise devra valider les droits d'accès, les flux de données et la conservation des notes.

## Terrain (donnée primaire, fiche 02)
| Personne (rôle, sans nom) | Question | Réponse | Heure |
|---|---|---|---|
