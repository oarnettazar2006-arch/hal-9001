import type { Metadata } from "next";

import { Formation } from "@/components/hal/formation";

export const metadata: Metadata = { title: "Résonance · HAL 9001" };

export default function PageFormation() {
  return <Formation />;
}
