import type { Metadata } from "next";

import { EcranVide } from "@/components/hal/ecran-vide";

export const metadata: Metadata = { title: "Fréquences · HAL 9001" };

export default function PageTendances() {
  return (
    <EcranVide
      titre="Fréquences"
      message="Aucun problème récurrent cette semaine."
    />
  );
}
