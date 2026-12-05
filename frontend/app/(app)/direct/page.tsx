import { Suspense } from "react";
import type { Metadata } from "next";

import { Releve } from "@/components/hal/brief-direct";

export const metadata: Metadata = { title: "Relève · Écho" };

// Démo : le secteur de Quentin. Les routes /api lisent le serveur d'Oscar,
// ou frontend/lib/mocks/ si NEXT_PUBLIC_USE_MOCKS=1.
// `?vue=semaine` ouvre la vue Semaine (lien direct pour la scène des métriques).
export default function PageDirect({ searchParams }: PageProps<"/direct">) {
  // L'adresse se lit à la demande : elle reste sous Suspense (Next.js 16).
  return (
    <Suspense>
      <ReleveSelonVue searchParams={searchParams} />
    </Suspense>
  );
}

async function ReleveSelonVue({
  searchParams,
}: Pick<PageProps<"/direct">, "searchParams">) {
  const { vue } = await searchParams;
  return (
    <Releve
      secteur="gare-de-lyon-suisse"
      vue={vue === "semaine" ? "semaine" : "service"}
    />
  );
}
