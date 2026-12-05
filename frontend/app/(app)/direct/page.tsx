import type { Metadata } from "next";

import { EcranVide } from "@/components/hal/ecran-vide";

export const metadata: Metadata = { title: "Direct · HAL 9001" };

export default function PageDirect() {
  return (
    <EcranVide
      titre="Direct"
      message="Rien de signalé depuis votre dernier service."
    />
  );
}
