"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Source } from "@/lib/hal/types";

/** Lecteur en feuille du bas : démarre à la bonne minute, son coupé. */
export function LecteurVideo({
  source,
  onFermer,
}: {
  source: Source;
  onFermer: () => void;
}) {
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center">
      <button
        type="button"
        aria-label="Fermer la vidéo"
        onClick={onFermer}
        className="absolute inset-0 bg-black/50 animate-in fade-in duration-250"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={source.titre}
        className="relative w-full max-w-[680px] rounded-t-lg bg-surface-raised p-4 pb-[calc(16px+env(safe-area-inset-bottom))] shadow-[0_8px_24px_rgba(0,0,0,0.35)] animate-in slide-in-from-bottom duration-250 ease-hal md:mb-8 md:rounded-lg md:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <p className="font-mono text-sm text-muted-foreground">
            {source.auteur} · démarre à {source.minute}
          </p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Fermer"
            onClick={onFermer}
          >
            <X aria-hidden />
          </Button>
        </div>
        {erreur || !source.url ? (
          <p className="text-danger">
            La vidéo ne se charge pas. La procédure écrite reste au-dessus.
          </p>
        ) : (
          <video
            src={source.url}
            controls
            autoPlay
            muted
            playsInline
            onError={() => setErreur(true)}
            className="aspect-video w-full rounded-md bg-surface"
          />
        )}
      </div>
    </div>
  );
}
