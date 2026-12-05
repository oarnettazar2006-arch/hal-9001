import type { Metadata } from "next";

import { Semaine } from "@/components/hal/semaine";

export const metadata: Metadata = { title: "Bilan de la semaine · Écho" };

/**
 * Bilan de la semaine : ce qui revient sur le secteur, organe par organe.
 * On l'ouvre depuis les paramètres, sous le compte. Relève ne montre que le service.
 */
export default function PageBilan() {
  return (
    <div className="fondu flex flex-col gap-5">
      <header>
        <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-balance">
          Bilan de la semaine
        </h1>
        <p className="mt-1 text-muted-foreground">
          Gare de Lyon, trains vers la Suisse
        </p>
      </header>
      <Semaine secteur="gare-de-lyon-suisse" problemes={[]} />
    </div>
  );
}
