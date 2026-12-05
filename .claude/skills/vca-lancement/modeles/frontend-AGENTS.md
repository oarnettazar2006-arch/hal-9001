# frontend/AGENTS.md · règles d'interface

Ce fichier complète `AGENTS.md` (racine) pour tout travail dans `frontend/`. Il ne le remplace pas.
Claude Code le lit par `frontend/CLAUDE.md` (`@AGENTS.md`) ; le prompt d'une tâche d'interface dit aussi de le lire d'abord.

1. Lis `DESIGN.md` en entier avant d'écrire une ligne d'interface. N'utilise que ses couleurs, polices et espacements.
2. Composants : shadcn/ui d'abord (`frontend/components/ui/`). N'en crée un nouveau que si shadcn n'a rien d'équivalent.
3. Tailles tactiles : 44 px au moins pour tout bouton ou lien cliquable.
4. Texte : pas de tiret cadratin, pas d'emoji.
5. Écran simulé : le bandeau « données simulées » reste visible.
6. Fausses données : `frontend/lib/mocks/`, au format exact de `docs/API.md`.
7. Écris les fichiers avec l'outil d'écriture de l'agent, jamais par script : le rappel DESIGN.md et le formatage en dépendent.
8. Vérifie à 1280 px et à 375 px. Montre le résultat à l'humain avant de dire « fini ».
