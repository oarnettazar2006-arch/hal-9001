import type { Metadata } from "next";

import { Releve } from "@/components/hal/brief-direct";

export const metadata: Metadata = { title: "Relève · Écho" };

// Démo : le secteur de Quentin. Les routes /api lisent le serveur d'Oscar,
// ou frontend/lib/mocks/ si NEXT_PUBLIC_USE_MOCKS=1.
export default function PageDirect() {
  return <Releve secteur="gare-de-lyon-suisse" />;
}
