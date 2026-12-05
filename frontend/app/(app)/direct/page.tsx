import type { Metadata } from "next";

import { BriefDirect } from "@/components/hal/brief-direct";
import type { Brief } from "@/lib/hal/types";
import brief from "@/lib/mocks/brief.json";
import secteurs from "@/lib/mocks/secteurs.json";

export const metadata: Metadata = { title: "Direct · HAL 9001" };

// Démo : Quentin prend son service à 19h00. Données simulées (frontend/lib/mocks/)
// en attendant le client de l'API d'Oscar (O01).
const PRISE_DE_SERVICE = "2026-12-05T19:00:00+01:00";

export default function PageDirect() {
  const donnees = brief as Brief;
  const nomSecteur =
    secteurs.secteurs.find((s) => s.id === donnees.secteur)?.nom ??
    donnees.secteur;

  return (
    <BriefDirect
      brief={donnees}
      nomSecteur={nomSecteur}
      priseDeService={PRISE_DE_SERVICE}
    />
  );
}
