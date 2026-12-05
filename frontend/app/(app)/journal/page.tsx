import type { Metadata } from "next";

import { JournalFil } from "@/components/hal/journal-fil";

export const metadata: Metadata = { title: "Informer · Écho" };

// Le prénom du compte connecté part avec chaque note. Sans compte : Léna, l'agente de la démo.
// En mode rejoué, ce prénom choisit l'enregistrement (docs/API.md, « Modes du relais »).
export default function PageJournal() {
  return (
    <JournalFil auteurParDefaut="Léna" secteurParDefaut="gare-de-lyon-suisse" />
  );
}
