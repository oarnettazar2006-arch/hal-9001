# QUESTIONS-JURY.md

Préparation du jury par Giovanni. La colonne « Répondant proposé » est une proposition à discuter à trois. Les exemples techniques renvoient aux essais consignés par l’équipe.

## Questions (fiche 07)

| N° | Catégorie | Question | Réponse courte | Répondant proposé |
|---|---|---|---|---|
| 1 | risques | Est-ce que vous surveillez les salariés ? | L’agent choisit ce qu’il signale. Avant un pilote, l’entreprise devra préciser qui peut consulter ses notes et combien de temps les conserver. | Giovanni |
| 2 | risques | Et si l’IA se trompe ? | Léna relit et corrige la fiche avant de la valider. Quentin peut ouvrir la source pour vérifier si elle s’applique à son cas. | Josué |
| 3 | technique | Pourquoi une IA locale ? | L’entreprise peut traiter ses documents sur sa machine et maîtriser où ils circulent. Ce traitement évite la facturation de chaque appel à un modèle distant. | Oscar |
| 4 | faisabilité | Comment savez-vous que les agents vont l’utiliser ? | L’adoption reste à tester avec des agents. Pendant une relève, nous observerions ce qu’ils retrouvent, ce qu’ils corrigent et où ils hésitent. | Josué |
| 5 | alternatives | Quelle différence avec un assistant qui cherche dans les documents ? | Quentin part de l’incident qui le concerne dans son brief. Depuis la fiche de Léna, il peut ouvrir le passage où Michel parle de cette porte. | Giovanni |
| 6 | déjà essayé | Qu’aviez-vous avant le hackathon ? | Oscar avait prototypé la recherche documentaire, puis a réécrit et adapté le moteur pour Écho. Les PR du week-end documentent le signalement, le brief et son lien vers l’extrait. [#9](https://github.com/oarnettazar2006-arch/hal-9001/pull/9) · [#12](https://github.com/oarnettazar2006-arch/hal-9001/pull/12) | Oscar |
| 7 | réel ou simulé | Qu’est-ce qui est réel dans la présentation ? | Les personnages et les incidents sont fictifs. En mode rejoué, nous prévoyons d’afficher des réponses calculées auparavant sur le Mac ; leur enregistrement reste à vérifier. | Giovanni |
| 8 | chiffres | Combien de savoir se perd lors d’un départ ? | Nous ne l’avons pas mesuré. Les projections de France Stratégie et de la Dares quantifient les besoins de remplacement liés aux départs, pas les connaissances perdues. [Étude Les métiers en 2030](https://www.vie-publique.fr/rapport/284354-les-metiers-en-2030-rapport-groupe-prospective-metiers-et-qualifications) | Giovanni |
| 9 | technique | Comment retrouvez-vous la bonne seconde ? | Chaque passage est indexé avec son texte et son horodatage. Lorsque la recherche retrouve le passage, le lecteur utilise cet horodatage. [Essai vidéo](https://github.com/oarnettazar2006-arch/hal-9001/pull/12) | Oscar |
| 10 | risques | Et si vous proposez la mauvaise vidéo ? | Un seuil limite les rapprochements et Quentin peut vérifier l’extrait. En test, le signalement de porte a retrouvé Michel et la panne d’imprimante est restée sans lien. [Essai comparatif](https://github.com/oarnettazar2006-arch/hal-9001/pull/12) | Oscar |
| 11 | alternatives | Et si l’expert préfère écrire ? | Formation accepte une interview en texte, en Markdown ou en PDF. En essai local, une réponse a renvoyé à la page 2 d’un PDF fictif. [Essai PDF](https://github.com/oarnettazar2006-arch/hal-9001/pull/11) | Josué |
| 12 | risques | Et si le problème a déjà été réglé ? | Il apparaît parmi les cas réglés. Quentin retrouve qui est intervenu, quand et ce qui a été fait. [Essai de résolution](https://github.com/oarnettazar2006-arch/hal-9001/pull/14) | Josué |
| 13 | réel ou simulé | Si l’IA tourne en local, à quoi sert le site public ? | Le site permet au jury d’accéder à l’interface. Il doit afficher des réponses enregistrées ou relayer les demandes vers le Mac, selon le mode. | Giovanni |
| 14 | chiffres | Combien coûte une relève ? | Le coût par relève reste à mesurer. Sur un pilote, nous répartirions le coût du matériel, de l’électricité et de l’exploitation sur les relèves traitées. | Oscar |
| 15 | risques | Comment protégez-vous les données ? | Les données à protéger incluent l’audio, les transcriptions et l’index. Avant un pilote, il faudra vérifier les flux réseau, définir les droits d’accès et convenir d’une durée de conservation. | Oscar |
| 16 | faisabilité | Que se passe-t-il si la transcription comprend mal le jargon ? | Lors du test, la transcription a mal reconnu « gare de Lyon ». Léna peut corriger la fiche avant validation ou saisir une note écrite. [Retour d’essai](https://github.com/oarnettazar2006-arch/hal-9001/issues/1#issuecomment-7437249354) | Josué |
| 17 | décision | Comment vérifieriez-vous que l’outil aide vraiment ? | Nous comparerions deux relèves similaires, avec le support habituel puis avec Écho. Nous mesurerions le temps pour retrouver la source, les incidents oubliés et les corrections nécessaires. | Giovanni |
| 18 | problème | Qui d’autre pourrait s’en servir ? | Une équipe de support informatique, par exemple. À la relève, elle pourrait retrouver une panne signalée et le passage documenté par un collègue expérimenté. | Giovanni |
| 19 | déjà essayé | Quelle preuve avez-vous en dehors de la vidéo ? | Un test via l’API a envoyé une note, enregistré la fiche et retrouvé l’incident ouvert dans le brief. Après résolution, un nouvel appel a retrouvé le même incident parmi les cas réglés. [Résultats des appels](https://github.com/oarnettazar2006-arch/hal-9001/pull/14) | Oscar |
| 20 | technique | L’IA rédige-t-elle chaque ligne du brief ? | Le serveur sélectionne les fiches du secteur et de la période, puis trie les incidents ouverts par gravité. La recherche sert à associer un passage pertinent à la bonne fiche. [Fonctionnement du brief](https://github.com/oarnettazar2006-arch/hal-9001/pull/12) | Oscar |
| 21 | direct | La démonstration est-elle en direct ? | En battle, nous prévoyons le mode rejoué : des réponses calculées au préalable sur le Mac. En finale, nous souhaitons aussi montrer une question traitée en direct. | Giovanni |
| 22 | direct | Que signifie « rejoué » ? | On clique dans l’interface, qui affiche des réponses enregistrées avant le passage. Le mode est annoncé à l’écran et à l’oral. | Giovanni |
| 23 | direct | Le jury peut-il poser une nouvelle question en mode rejoué ? | Pas comme à une IA en direct : le mode rejoué présente le scénario et les réponses disponibles. Une question nouvelle nécessite le mode direct. | Oscar |
| 24 | secours | Que se passe-t-il si le Mac ou le tunnel ne répond pas ? | L’équipe prévoit une bascule automatique vers les réponses enregistrées. Elle doit encore être construite et testée ; nous annoncerons le mode réellement affiché. | Oscar |
| 25 | secours | La bascule garantit-elle que l’adresse sera toujours accessible ? | Non. Elle vise à couvrir une panne du Mac ou du tunnel, pas toutes les pannes du site ou du réseau. Nous prévoyons aussi une vidéo et des captures de secours. | Oscar |
| 26 | données | Les données restent-elles vraiment dans le bâtiment ? | Le modèle et la base doivent tourner sur le Mac dans la salle. Le site public et le tunnel peuvent relayer des données hors du bâtiment : il faut vérifier les flux avant toute affirmation plus forte. | Oscar |
| 27 | sécurité | Comment sécurisez-vous le mode direct ? | Un tunnel et une authentification sont prévus entre le site et le Mac. Leur configuration et les données qui transitent doivent être vérifiées avant la démonstration. | Oscar |
| 28 | direct | Pourquoi ne pas tout montrer en direct ? | Les réponses générées peuvent prendre plusieurs secondes. Le scénario rejoué tient dans le temps de la battle ; la finale prévoit une seule question libre si le direct fonctionne. | Giovanni |
| 29 | direct | Que faites-vous sans micro ni son sur le poste du jury ? | Nous utiliserons une note déjà enregistrée ou du texte. Le clip sera sous-titré et lisible sans son. | Giovanni |
| 30 | risques | Que se passe-t-il si la question n’a pas de source pertinente ? | Le système doit répondre qu’il ne sait pas plutôt qu’inventer une réponse. Nous vérifierons ce cas sur les fichiers définitifs avant de le montrer. | Oscar |
| 31 | nom | Pourquoi Écho ? Et Amazon Echo ? | Écho est le nom de travail de notre outil de transmission du savoir ; HAL 9001 est le nom de l’équipe. La disponibilité de la marque n’a pas été vérifiée. | Giovanni |
| 32 | données | Vos exemples prouvent-ils un gain de temps ? | Non. Le scénario et les personnes sont fictifs. Un pilote auprès d’équipes réelles serait nécessaire pour mesurer les effets. | Giovanni |
| 33 | technique | La photo est-elle déjà analysée ? | La photo et son analyse locale sont prévues après l’enregistreur de démo. Elles restent à construire et à vérifier. | Oscar |

Catégories : problème, déjà essayé, chiffres, faisabilité, technique, risques, alternatives, réel ou simulé, décision.

## Points faibles et parades
| Point faible | Parade |
|---|---|
| Trop de périmètre pour 27 h | Un seul parcours complet d'abord : Signaler, puis Brief avec le pont |
| Bruit et jargon mal transcrits | Tester une note au calme ; le glossaire et un modèle plus grand sont des pistes à vérifier |
| Fiche mal remplie par l'IA | L'agent vérifie et corrige la fiche avant l'envoi |
| Confondre absence de source et absence d'incident | Montrer les fiches validées du secteur. Si aucun extrait de Michel ne convient, la fiche reste dans le brief avec la source de Léna. |
| Pont vers la mauvaise procédure | Recherche par vecteurs avec un seuil ; sous le seuil, pas de pont |
| Données ou marque réelles | Opérateur fictif, vidéos tournées par nous, bandeau |
| Lien en panne le jour J | Tester l'URL depuis un autre appareil ; préparer une copie de la vidéo et convenir d'un secours utilisable sur place avec l'organisation |

## Limites (2 phrases)
La présentation prévue distingue le mode rejoué du mode direct ; les personnages et incidents restent fictifs. Le tunnel et la bascule restent à construire et à tester. Un pilote demanderait notamment des comptes, des droits d’accès et des essais avec de vraies équipes.

## Terrain (donnée primaire, fiche 02)
| Personne (rôle, sans nom) | Question | Réponse | Heure |
|---|---|---|---|
