import type { Metadata } from "next";

import { EcranVide } from "@/components/hal/ecran-vide";

export const metadata: Metadata = { title: "Tendances · HAL 9001" };

export default function PageTendances() {
  return (
    <EcranVide
      titre="Tendances"
      message="Aucun problème récurrent cette semaine."
    />
  );
}
