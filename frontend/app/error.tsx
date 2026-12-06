"use client";

import { useEffect } from "react";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { Button } from "@/components/ui/button";

/**
 * Erreur imprévue, à la charte d'Écho.
 * `retry` recharge et réaffiche la partie en erreur (Next 16.3 et plus).
 */
export default function PageErreur({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center text-ink">
      <div className="flex items-center gap-2" aria-label="Écho">
        <Symbole className="h-[15px]" />
        <MotEcho className="h-[24px]" />
      </div>
      <h1 className="mt-8 text-[clamp(26px,6vw,32px)] leading-[1.1] font-bold tracking-[-0.02em] text-balance">
        Un souci est survenu.
      </h1>
      <p className="mt-3 max-w-[34ch] text-muted-foreground">
        Rien n’est perdu. Réessaie dans un instant.
      </p>
      <Button className="mt-8" onClick={() => retry()}>
        Réessayer
      </Button>
    </main>
  );
}
