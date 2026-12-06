"use client";

import { usePathname } from "next/navigation";

import { PanneauSource } from "@/components/hal/source";
import { cn } from "@/lib/utils";

// Informer n'ouvre aucune source : il garde la grille, avec une colonne vide (J21).
const SANS_SOURCES = ["/journal"];

/**
 * Le cadre du contenu. Sur ordinateur, Formation et Relève gardent toujours la colonne
 * des sources (380 px) à droite : leur contenu part du même bord gauche, la page ne saute
 * pas d'un onglet à l'autre (J21). Sans source, la colonne dit où elle s'ouvrira.
 * Le contenu garde sous lui la hauteur du dock : il défile sous le verre.
 */
export function Cadre({ children }: { children: React.ReactNode }) {
  const chemin = usePathname();
  const colonne = !SANS_SOURCES.some(
    (c) => chemin === c || chemin.startsWith(`${c}/`),
  );

  return (
    <div
      className={cn(
        "mx-auto w-full flex-1 px-4 pt-1 pb-[calc(var(--dock)+28px)] min-[1100px]:px-8 min-[1100px]:pt-2 min-[1100px]:pb-[calc(var(--dock)+36px)]",
        // Même grille sur les trois onglets : le titre part du même bord, la page ne saute pas.
        "max-w-[1304px] items-start gap-8 min-[1100px]:grid min-[1100px]:grid-cols-[minmax(0,1fr)_380px]",
      )}
    >
      <main id="contenu" className="min-w-0">
        {children}
      </main>
      {/* Toujours monté : sur téléphone, la source s'ouvre en fenêtre depuis lui.
          Informer n'ouvre aucune source : sa colonne reste vide. */}
      {colonne ? <PanneauSource /> : <div aria-hidden />}
    </div>
  );
}
