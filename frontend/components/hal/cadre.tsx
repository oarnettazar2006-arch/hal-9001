"use client";

import { usePathname } from "next/navigation";

import { PanneauSource } from "@/components/hal/source";
import { cn } from "@/lib/utils";

// Informer n'ouvre aucune source : une seule colonne, alignée sur le dock.
const SANS_SOURCES = ["/journal"];

/**
 * Le cadre du contenu. Sur ordinateur, les écrans qui citent des sources
 * gardent une colonne de 380 px à droite : la source s'y ouvre à côté de la réponse.
 */
export function Cadre({ children }: { children: React.ReactNode }) {
  const chemin = usePathname();
  const avecSources = !SANS_SOURCES.some(
    (c) => chemin === c || chemin.startsWith(`${c}/`),
  );

  return (
    <div
      className={cn(
        "mx-auto w-full flex-1 px-4 pt-1 pb-[calc(var(--dock)+28px)] min-[1100px]:px-8 min-[1100px]:pt-2 min-[1100px]:pb-[calc(var(--dock)+36px)]",
        avecSources
          ? "max-w-[1304px] items-start gap-8 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_380px]"
          : "max-w-[800px]",
      )}
    >
      <main id="contenu" className="min-w-0">
        {children}
      </main>
      {avecSources && <PanneauSource />}
    </div>
  );
}
