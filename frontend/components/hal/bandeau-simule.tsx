"use client";

import { useEffect, useState } from "react";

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
  // T03 : en direct, la base peut être vierge (démo libre, tout métier) : aucun métier supposé.
  live: {
    titre: "En direct.",
    suite: "Secteurs fictifs ; réponses calculées en local sur notre machine.",
  },
};

/**
 * Bandeau du haut, sur chaque écran, jamais masqué.
 * Le mode vient de l'en-tête `x-echo-mode` de l'API (docs/API.md, « Modes du relais »).
 * Avant la réponse de l'API, il dit déjà que l'opérateur est fictif.
 * Remise à zéro de la démo (bouton retiré, décision de Josué, 05.12 20h29) :
 * ouvrir /api/demo/scene/depart.
 */
export function BandeauSimule() {
  const [mode, setMode] = useState<Mode>("mock");

  useEffect(() => {
    let actif = true;
    // Ne rejette jamais : l'échec du réseau donne null (premier .then).
    void fetch("/api/secteurs", { cache: "no-store" })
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

  const { titre, suite } = MODES[mode];

  // En haut de chaque écran, comme dans V2-4 : il défile avec la page,
  // pour ne jamais couvrir le haut d'une fiche ni la colonne des sources.
  return (
    <div className="border-b border-line bg-surface px-4 py-2 text-[13px] leading-[1.4] text-muted-foreground min-[1100px]:px-8">
      <p role="note" className="text-pretty">
        <b className="font-semibold text-ink">{titre}</b> {suite}
      </p>
    </div>
  );
}
