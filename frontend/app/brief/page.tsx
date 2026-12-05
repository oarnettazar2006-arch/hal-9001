import type { Metadata } from "next";

import { BriefImprimable } from "@/components/hal/brief-imprimable";

// « Voir mon brief » (O28) : la page A4 imprimable de la Relève, hors du dock.
// Le titre sert de nom au PDF enregistré par le navigateur.
export const metadata: Metadata = { title: "Brief de prise de service · Écho" };

export default function PageBrief() {
  return <BriefImprimable />;
}
