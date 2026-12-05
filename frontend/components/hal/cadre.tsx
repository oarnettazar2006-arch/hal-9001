"use client";

import { usePathname } from "next/navigation";

import { useCoque } from "@/components/hal/coque";
import { PanneauSource } from "@/components/hal/source";
import { cn } from "@/lib/utils";

// Informer n'ouvre aucune source : une seule colonne, alignée sur le dock.
const SANS_SOURCES = ["/journal"];

/**
 * Le cadre du contenu. Sur ordinateur, quand une source est ouverte (ou proposée par l'écran),
 * une colonne de 380 px s'ouvre à droite de la réponse. Sans source, pas de colonne vide :
 * le fil prend la largeur. Le contenu garde sous lui la hauteur du dock : il défile sous le verre.
 */
export function Cadre({ children }: { children: React.ReactNode }) {
  const chemin = usePathname();
  const { ouverte, sourceDefaut } = useCoque();
  const avecSources = !SANS_SOURCES.some(
    (c) => chemin === c || chemin.startsWith(`${c}/`),
  );
  const colonne = avecSources && !!(ouverte ?? sourceDefaut);

  return (
    <div
      className={cn(
        "mx-auto w-full flex-1 px-4 pt-1 pb-[calc(var(--dock)+28px)] min-[1100px]:px-8 min-[1100px]:pt-2 min-[1100px]:pb-[calc(var(--dock)+36px)]",
        colonne
          ? "max-w-[1304px] items-start gap-8 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_380px]"
          : avecSources
            ? "max-w-[880px]"
            : "max-w-[800px]",
      )}
    >
      <main id="contenu" className="min-w-0">
        {children}
      </main>
      {/* Toujours monté : sur téléphone, la source s'ouvre en fenêtre depuis lui. */}
      {avecSources && <PanneauSource />}
    </div>
  );
}
