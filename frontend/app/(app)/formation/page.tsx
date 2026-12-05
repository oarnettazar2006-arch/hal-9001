import type { Metadata } from "next";

import { EcranVide } from "@/components/hal/ecran-vide";

export const metadata: Metadata = { title: "Formation · HAL 9001" };

export default function PageFormation() {
  return <EcranVide titre="Formation" message="Posez votre question." />;
}
