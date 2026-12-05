import type { Metadata } from "next";

import { JournalFil } from "@/components/hal/journal-fil";
import type { Fiche } from "@/lib/hal/types";
import journal from "@/lib/mocks/journal-du-jour.json";

export const metadata: Metadata = { title: "Émettre · HAL 9001" };

// Démo : Léna, Gare de Lyon. Les notes déjà prises ce matin sont simulées
// (aucune route ne liste les notes) ; la dictée et l'envoi passent par /api.
export default function PageJournal() {
  return (
    <JournalFil
      auteur="Léna"
      poste="Agente de maintenance"
      lieu="Gare de Lyon, voie 11"
      // Quentin, technicien du service suivant : c'est lui qui lit le brief de 19h00.
      destinataire="Quentin"
      secteurParDefaut="gare-de-lyon-suisse"
      notesInitiales={journal.notes as Fiche[]}
    />
  );
}
