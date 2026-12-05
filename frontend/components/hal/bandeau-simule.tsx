"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";

import { resetDemo } from "@/lib/api";
import { cn } from "@/lib/utils";

type Mode = "mock" | "replay" | "live";

const MODES: Record<Mode, { mot: string; court: string; lu: string }> = {
  mock: { mot: "Simulé", court: "Simulé", lu: "Données simulées" },
  replay: {
    mot: "Réponses enregistrées",
    court: "Rejoué",
    lu: "Réponses réelles, enregistrées d'avance",
  },
  live: { mot: "En direct", court: "Direct", lu: "Réponses en direct" },
};

// Sans réponse de l'API, la mention « Simulé » reste si les fausses données sont actives.
const REPLI: Mode | null =
  process.env.NEXT_PUBLIC_USE_MOCKS === "1" ? "mock" : null;

const FORME =
  "verre fixed top-3 right-3 z-40 rounded-full px-2.5 py-0.5 text-xs font-semibold text-muted-foreground ring-1 ring-outline/50 ring-inset";

/**
 * Pastille de mode, en haut à droite de chaque écran, jamais masquée :
 * « Simulé » (fausses données), « Réponses enregistrées » ou « En direct ».
 * Le mode vient de l'en-tête `x-echo-mode` de l'API (docs/API.md, « Modes du relais »).
 * En mode rejoué, deux appuis sur la pastille relancent la démo.
 */
export function BandeauSimule() {
  const [mode, setMode] = useState<Mode | null>(null);
  const [arme, setArme] = useState(false);
  const [remise, setRemise] = useState(false);

  useEffect(() => {
    let actif = true;
    fetch("/api/secteurs", { cache: "no-store" })
      .then(
        (r) => r.headers.get("x-echo-mode"),
        () => null,
      )
      .then((m) => {
        if (actif)
          setMode(m === "mock" || m === "replay" || m === "live" ? m : REPLI);
      });
    return () => {
      actif = false;
    };
  }, []);

  // Sans second appui, la question s'efface après 4 s.
  useEffect(() => {
    if (!arme) return;
    const t = setTimeout(() => setArme(false), 4000);
    return () => clearTimeout(t);
  }, [arme]);

  if (!mode) return null;
  const { mot, court, lu } = MODES[mode];
  const libelle = (
    <>
      <span className="md:max-lg:hidden">{mot}</span>
      <span className="hidden md:max-lg:inline">{court}</span>
    </>
  );

  if (mode !== "replay")
    return (
      <div
        role="status"
        title={lu}
        className={cn(FORME, "pointer-events-none")}
      >
        <span className="sr-only">{lu}</span>
        <span aria-hidden>{libelle}</span>
      </div>
    );

  async function rejouer() {
    if (!arme) return setArme(true);
    setRemise(true);
    try {
      await resetDemo();
      window.location.reload();
    } catch {
      setRemise(false);
      setArme(false);
    }
  }

  return (
    <button
      type="button"
      title={lu}
      onClick={rejouer}
      disabled={remise}
      aria-label={
        arme ? "Confirmer : rejouer la démo" : `${lu}. Rejouer la démo`
      }
      className={cn(
        FORME,
        "flex items-center gap-1.5 transition-colors duration-150 ease-hal before:absolute before:-inset-3 before:content-[''] hover:text-on-surface disabled:opacity-50",
        arme && "text-on-surface ring-on-surface",
      )}
    >
      <RotateCcw className="size-3 shrink-0" strokeWidth={2.4} aria-hidden />
      {arme ? "Rejouer la démo ?" : libelle}
    </button>
  );
}
