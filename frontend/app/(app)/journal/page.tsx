import type { Metadata } from "next";

import { EcranVide } from "@/components/hal/ecran-vide";

export const metadata: Metadata = { title: "Journal · HAL 9001" };

export default function PageJournal() {
  return <EcranVide titre="Journal" message="Rien noté aujourd'hui." />;
}
