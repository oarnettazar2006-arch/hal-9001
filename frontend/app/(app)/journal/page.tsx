import type { Metadata } from "next";

import { JournalFil } from "@/components/hal/journal-fil";

export const metadata: Metadata = { title: "Rapport · Écho" };

// Démo : l'équipe de jour, Gare de Lyon. Le prénom choisi part avec chaque note :
// en mode rejoué, il choisit l'enregistrement (docs/API.md, « Modes du relais »).
export default function PageJournal() {
  return (
    <JournalFil
      personnes={["Léna", "Marc", "Inès", "Sami"]}
      secteurParDefaut="gare-de-lyon-suisse"
    />
  );
}
