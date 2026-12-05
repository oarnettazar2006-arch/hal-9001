import type { Metadata } from "next";

import { Formation } from "@/components/hal/formation";

export const metadata: Metadata = { title: "Formation · Écho" };

export default function PageFormation() {
  return <Formation />;
}
