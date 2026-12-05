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

Les deux blocs ci-dessous sont écrits par Next.js 16.5 (`next dev` les remet s'ils manquent). Garde-les tels quels.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
