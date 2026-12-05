"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GraduationCap, NotebookPen, Radio, TrendingUp } from "lucide-react";

import { cn } from "@/lib/utils";

// Vocabulaire de l'onde : les adresses gardent les anciens noms.
const ONGLETS = [
  { href: "/journal", libelle: "Émettre", Icone: NotebookPen },
  { href: "/direct", libelle: "Réception", Icone: Radio },
  { href: "/formation", libelle: "Résonance", Icone: GraduationCap },
  { href: "/tendances", libelle: "Fréquences", Icone: TrendingUp },
] as const;

/** Quatre onglets fixes : en bas sur téléphone, collés en haut sur ordinateur (64 px). */
export function Navigation() {
  const chemin = usePathname();

  return (
    <nav
      aria-label="Onglets"
      className="verre fixed inset-x-0 bottom-0 z-10 shadow-[inset_0_1px_0_var(--filet)] pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:bottom-auto md:z-20 md:shadow-[inset_0_-1px_0_var(--filet)] md:pb-0"
    >
      <ul className="mx-auto grid max-w-[680px] grid-cols-4 gap-1 px-2 pt-1.5 pb-2 md:gap-2 md:px-8 md:py-2">
        {ONGLETS.map(({ href, libelle, Icone }) => {
          const actif = chemin === href || chemin.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={actif ? "page" : undefined}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 text-[11px] tracking-[0.01em] transition-colors duration-150 ease-hal md:flex-row md:gap-2 md:text-sm",
                  actif
                    ? "font-semibold text-primary"
                    : "font-medium text-muted-foreground hover:text-on-surface",
                )}
              >
                <Icone
                  className="size-6 shrink-0 md:size-5"
                  strokeWidth={actif ? 2.2 : 1.8}
                  aria-hidden
                />
                <span>{libelle}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
