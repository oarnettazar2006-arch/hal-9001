# Écho

Écho transmet aux équipes le savoir des experts et les informations de la relève.

Équipe HAL 9001 · Vibe Coding Arena II, Lille, 05 et 06.12.2026 · thème 4, « Company Brain ».

## Le problème

Le savoir des experts part à la retraite avec eux. Ce qui se passe pendant la journée se perd à la relève de poste : l'agent du soir ne croise jamais celui du matin.

Pour qui : l'agent de terrain en équipe postée. La démo prend la maintenance ferroviaire, avec un opérateur fictif.

## La solution et le moment fort

- **Informer** : l'agent dicte un problème en 20 secondes. Écho transcrit la note et propose une fiche. L'agent la valide en un clic, ou la corrige.
- **Relève** : à la prise de service, l'agent voit les problèmes depuis son dernier passage, du plus grave au moins grave. Chaque ligne cite sa source. La vue « Semaine » montre ce qui revient.
- **Formation** : une question libre reçoit une réponse qui cite ses sources. Sans source fiable, Écho répond « Je ne sais pas. ». Trois signalements proches deviennent une fiche proposée au référent.

**Moment fort** : dans le brief de 19h00, le problème signalé par Léna à 9h04 est relié à la procédure de Michel, expert qui part à la retraite. Le pont cite sa vidéo à 00:10, avec un lien vers Formation.

![Relève : le problème de Léna relié à la procédure de Michel](docs/captures/releve-pont.png)

![Informer : notes de démo et dictée](docs/captures/informer.png)

## Tester en 3 clics

Site en ligne : https://echo-hal-9001.vercel.app

1. Onglet **Informer** : touche la note de démo « Léna, 9h04 », puis valide la fiche.
2. Onglet **Relève** : le problème de Léna arrive en tête, avec sa source. Le pont cite « Vidéo de Michel, 00:10 » : touche « voir dans Formation ».
3. Onglet **Formation** : touche une question fréquente. La réponse cite ses sources.

Personnes et opérateur fictifs. Le bandeau « Données simulées » reste sur chaque écran. Script complet : [`docs/DEMO.md`](docs/DEMO.md).

## Réel ou simulé

Tableau recopié de [`PROJET.md`](PROJET.md).

| Élément | Réel | Simulé et annoncé |
|---|---|---|
| Transcription et fiche proposée | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Brief et pont | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Réponses de Formation | En local, sur le Mac d'Oscar | Sur Vercel : réponses réelles enregistrées à l'avance (mode rejoué), bandeau « données simulées » |
| Opérateur, rames, personnes | Non | Fictifs, bandeau « données simulées » |
| Vidéos d'expert | Non | Clip des portes généré avec Higgsfield ; le rôle de Michel est fictif |
| Voix des notes de Léna et d'Inès | Non | Voix de synthèse (ElevenLabs), annoncées au jury |

## Ce qui répond à la grille

| Critère | Ce que le jury peut vérifier |
|---|---|
| Idée et pertinence du problème | Le pont entre deux mémoires qui se perdent : le savoir de l'expert et la journée du terrain. Thème 4, « Company Brain ». |
| Qualité et fonctionnalité du MVP | Informer, Relève avec le pont, Formation et la boucle marchent de bout en bout. Serveur : 489 tests verts, et 59 tests du relais ([`backend/README.md`](backend/README.md)). Fiche technique : [`docs/TECHNIQUE-JURY.md`](docs/TECHNIQUE-JURY.md). |
| Qualité de la démonstration | Un parcours : Léna à 9h04, Quentin à 19h00, la vidéo de Michel à la bonne minute ([`docs/DEMO.md`](docs/DEMO.md)). |
| Qualité du pitch | Une minute pour le problème et la solution ; réponses préparées dans [`QUESTIONS-JURY.md`](QUESTIONS-JURY.md). |
| Design et expérience utilisateur | Site mobile d'abord, direction « Un seul verre » ([`DESIGN.md`](DESIGN.md)) : un seul élément en verre, le dock des onglets et de la dictée. |
| Bonus Ship Clean | Audits CybeDefend en local : 1 alerte trouvée et corrigée avec un test (O07), puis 0 alerte avant et après (O17, O29) ; gitleaks, 0 secret dans l'arbre et l'historique. Détails dans [`backend/README.md`](backend/README.md). |

## IA frugale, éthique, souveraine

- L'IA tourne en local, sur le Mac d'Oscar : Whisper (transcription), `bge-m3` (recherche), `ministral-3:14b` par Ollama (réponses). Aucune IA en ligne, aucune clé d'API. Seule exception, hors du produit : les médias de démonstration (clip de Michel, voix de Léna et d'Inès).
- Sans source fiable, Écho ne devine pas : il répond « Je ne sais pas. ».
- Une source au-dessus du niveau d'accès du lecteur n'est jamais citée.

## Architecture

- **Interface** : Next.js, Tailwind, shadcn/ui ([`frontend/`](frontend/)).
- **Serveur local** : FastAPI en Python ([`backend/`](backend/)), avec faster-whisper, ChromaDB et SQLite. Lancement et tests : [`backend/README.md`](backend/README.md).
- **Relais** : les routes `frontend/app/api/` transmettent au serveur local. Contrat : [`docs/API.md`](docs/API.md).
- **Modes** : direct (serveur local, par tunnel), rejoué (réponses réelles enregistrées à l'avance, mode de la version en ligne), fausses données.

## Lancer en local

```text
npm --prefix frontend install
cp frontend/.env.example frontend/.env.local
npm --prefix frontend run dev
```

Puis ouvrir http://localhost:3000. Sans Python ni Ollama, le site marche en rejoué (`ECHO_MODE=replay`). Noms des variables : `frontend/.env.example`. Serveur complet : [`backend/README.md`](backend/README.md).

## Équipe et usage de l'IA

- Josué, chef d'équipe : interface et design.
- Oscar : serveur, IA locale, dépôt.
- Giovanni : projet, démo, pitch.

L'équipe a codé avec des agents IA : Claude Code et Codex. Les règles communes des agents sont dans [`AGENTS.md`](AGENTS.md). Médias de démonstration générés avec des IA en ligne : Higgsfield (clip de Michel sur les portes, voix de Giovanni), ElevenLabs (voix de synthèse de Léna et d'Inès). Tout le code de ce dépôt est écrit pendant le week-end (historique Git depuis le 05.12 à 10h18).

## Liens

- Site en ligne : https://echo-hal-9001.vercel.app
- Présentation : https://echo-deck-hal-9001.vercel.app
- Dépôt : https://github.com/oarnettazar2006-arch/hal-9001
- Page de l'équipe : https://vca.euratechnologies.com/team/hal-9001
