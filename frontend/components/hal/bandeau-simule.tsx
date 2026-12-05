"use client";

import { useEffect, useState } from "react";

import { resetDemo } from "@/lib/api";
import { cn } from "@/lib/utils";

type Mode = "mock" | "replay" | "live";

const MODES: Record<Mode, { titre: string; suite: string }> = {
  mock: {
    titre: "Données simulées.",
    suite: "Opérateur ferroviaire fictif.",
  },
  replay: {
    titre: "Données simulées.",
    suite:
      "Opérateur ferroviaire fictif ; réponses calculées en local sur notre machine, puis rejouées ici.",
  },
  live: {
    titre: "En direct.",
    suite:
      "Opérateur ferroviaire fictif ; réponses calculées en local sur notre machine.",
  },
};

/**
 * Bandeau du haut, sur chaque écran, jamais masqué.
 * Le mode vient de l'en-tête `x-echo-mode` de l'API (docs/API.md, « Modes du relais »).
 * Avant la réponse de l'API, il dit déjà que l'opérateur est fictif.
 * En mode rejoué, deux appuis sur « Rejouer la démo » la relancent.
 */
export function BandeauSimule() {
  const [mode, setMode] = useState<Mode>("mock");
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
        if (actif && (m === "mock" || m === "replay" || m === "live"))
          setMode(m);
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

  const { titre, suite } = MODES[mode];

  return (
    <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface px-4 py-2 text-[13px] leading-[1.4] text-muted-foreground min-[1100px]:px-8">
      <p role="note" className="min-w-0 flex-1 text-pretty">
        <b className="font-semibold text-ink">{titre}</b> {suite}
      </p>
      {mode === "replay" && (
        <button
          type="button"
          onClick={rejouer}
          disabled={remise}
          className={cn(
            "-my-2 inline-flex min-h-11 shrink-0 items-center rounded-sm px-1 font-semibold underline underline-offset-2 transition-colors duration-150 ease-hal hover:text-ink disabled:opacity-50",
            arme && "text-ink",
          )}
        >
          {arme ? "Confirmer ?" : "Rejouer la démo"}
        </button>
      )}
    </div>
  );
}
