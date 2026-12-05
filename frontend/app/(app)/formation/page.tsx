import type { Metadata } from "next";

import { Formation } from "@/components/hal/formation";

export const metadata: Metadata = { title: "Questions · Écho" };

export default function PageFormation() {
  return <Formation />;
}
