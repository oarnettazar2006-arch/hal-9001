"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useCoque, type Contexte } from "@/components/hal/coque";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { MenuCompte } from "@/components/hal/menu-compte";
import { cn } from "@/lib/utils";

// Noms et ordre de la vitrine V2-4. Les adresses gardent les noms d'origine :
// les liens de scène des battles ne changent pas.
const ONGLETS = [
  { href: "/journal", libelle: "Informer" },
  { href: "/formation", libelle: "Formation" },
  { href: "/direct", libelle: "Relève" },
] as const;

const SECTEUR = "Gare de Lyon, trains vers la Suisse";

// Avant que l'écran ne donne son contexte : celui de la démo, sans compte (O30 : un seul nom).
const CONTEXTES: Record<string, Contexte> = {
  "/journal": { qui: "Léna", ou: SECTEUR },
  "/formation": { qui: "Quentin", ou: "Niveau 1" },
  "/direct": { qui: "Quentin", ou: "Technicien, prise de service" },
};

/** En-tête : le logo à gauche ; qui tient l'écran et où, à droite (un appui ouvre le compte). */
export function EnTete() {
  const chemin = usePathname();
  const { contexte } = useCoque();
  const { qui, ou } = contexte ??
    CONTEXTES[chemin] ?? { qui: "Écho", ou: SECTEUR };

  return (
    <header className="mx-auto flex w-full max-w-[1304px] items-center gap-3 px-4 py-3.5 min-[1100px]:px-8 min-[1100px]:py-4">
      <Link
        href="/journal"
        aria-label="Écho, accueil"
        className="flex min-h-11 items-center gap-2 rounded-sm text-ink"
      >
        <Symbole />
        <MotEcho />
      </Link>
      <MenuCompte qui={qui} ou={ou} />
    </header>
  );
}

/**
 * Le dock : le seul verre de l'app. Il porte les trois onglets et la barre de chat
 * de l'écran courant. Le contenu défile dessous : on le voit flou à travers.
 * Pendant la dictée, les onglets se replient et la barre grandit.
 */
export function Dock() {
  const chemin = usePathname();
  const { setEmplacementBarre, ecoute } = useCoque();
  const dock = useRef<HTMLDivElement>(null);
  const indexActif = ONGLETS.findIndex(
    ({ href }) => chemin === href || chemin.startsWith(`${href}/`),
  );

  // Les écrans gardent la place du dock, même quand il grandit (photo, erreur, dictée).
  useEffect(() => {
    const el = dock.current;
    if (!el) return;
    const mesurer = () =>
      document.documentElement.style.setProperty(
        "--dock",
        `${el.offsetHeight + 12}px`,
      );
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => {
      observateur.disconnect();
      document.documentElement.style.removeProperty("--dock");
    };
  }, []);

  return (
    <div
      ref={dock}
      className="verre-dock fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-[768px] rounded-2xl p-2 min-[1100px]:flex min-[1100px]:items-end"
    >
      {/* Sur ordinateur (dès 1100 px), une seule ligne : les onglets à gauche, la barre prend le reste. */}
      <nav
        aria-label="Onglets"
        className="dock-onglets min-[1100px]:mb-1.5 min-[1100px]:shrink-0"
        data-plie={ecoute}
        inert={ecoute}
      >
        <div>
          {/* Sur ordinateur, les onglets prennent la taille de leur texte
              et l'actif passe en pilule pâle, ton sur ton : le micro reste le seul plein. */}
          <ul className="relative grid grid-cols-3 gap-1 pb-2 min-[1100px]:flex min-[1100px]:pr-2 min-[1100px]:pb-0">
            {/* Pastille de l'onglet actif sur téléphone : elle glisse d'un onglet à l'autre. */}
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 h-12 w-[calc((100%-8px)/3)] rounded-full bg-teal-text transition-[transform,opacity] duration-300 ease-hal motion-reduce:transition-none min-[1100px]:hidden"
              style={{
                transform: `translateX(calc(${Math.max(indexActif, 0)} * (100% + 4px)))`,
                opacity: indexActif < 0 ? 0 : 1,
              }}
            />
            {ONGLETS.map(({ href, libelle }) => {
              const actif = chemin === href || chemin.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={actif ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-12 items-center justify-center rounded-full text-[15px] font-semibold transition-colors duration-300 ease-hal min-[1100px]:min-h-11 min-[1100px]:px-5",
                      actif
                        ? "text-surface min-[1100px]:bg-teal-bg min-[1100px]:text-teal-text"
                        : "text-muted-foreground hover:bg-ink/6 hover:text-ink",
                    )}
                  >
                    {libelle}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
      <div
        ref={setEmplacementBarre}
        className="min-[1100px]:min-w-0 min-[1100px]:flex-1"
      />
    </div>
  );
}
