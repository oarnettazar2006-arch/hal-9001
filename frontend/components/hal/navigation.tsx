"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ClipboardList, PenLine } from "lucide-react";

import { useCoque, type Contexte } from "@/components/hal/coque";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { MenuCompte } from "@/components/hal/menu-compte";
import { cn } from "@/lib/utils";

// Noms et ordre de la vitrine V2-4. Les adresses gardent les noms d'origine :
// les liens de scène des battles ne changent pas.
// Un signe par onglet, repris en gris devant le champ de la barre (J21, choix de Josué) :
// stylo pour noter, livre pour apprendre, presse-papiers pour le brief.
const ONGLETS = [
  { href: "/journal", libelle: "Informer", Signe: PenLine },
  { href: "/formation", libelle: "Formation", Signe: BookOpen },
  { href: "/direct", libelle: "Relève", Signe: ClipboardList },
] as const;

/** Le signe de l'onglet courant, repris devant le champ de la barre. */
export function SigneOnglet({ className }: { className?: string }) {
  const chemin = usePathname();
  const onglet = ONGLETS.find(
    ({ href }) => chemin === href || chemin.startsWith(`${href}/`),
  );
  if (onglet?.href === "/journal")
    return <PenLine className={className} aria-hidden />;
  if (onglet?.href === "/formation")
    return <BookOpen className={className} aria-hidden />;
  if (onglet?.href === "/direct")
    return <ClipboardList className={className} aria-hidden />;
  return null;
}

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
        className="dock-onglets min-[1100px]:shrink-0"
        data-plie={ecoute}
        inert={ecoute}
      >
        <div>
          {/* Les onglets prennent la taille de leur texte sur ordinateur, à la hauteur du champ.
              L'actif est une pilule pâle, ton sur ton, partout : le micro reste le seul rond plein (J21). */}
          <ul className="relative grid grid-cols-3 gap-1 pb-2 min-[1100px]:flex min-[1100px]:pr-2 min-[1100px]:pb-0">
            {/* Pastille de l'onglet actif sur téléphone : elle glisse d'un onglet à l'autre. */}
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 left-0 h-12 w-[calc((100%-8px)/3)] rounded-full bg-teal-bg transition-[transform,opacity] duration-300 ease-hal motion-reduce:transition-none min-[1100px]:hidden"
              style={{
                transform: `translateX(calc(${Math.max(indexActif, 0)} * (100% + 4px)))`,
                opacity: indexActif < 0 ? 0 : 1,
              }}
            />
            {ONGLETS.map(({ href, libelle, Signe }, i) => {
              const actif = chemin === href || chemin.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    // Sens du glissement de page sur ordinateur : vers la droite des onglets,
                    // la page part à gauche ; vers la gauche, elle part à droite (J21).
                    transitionTypes={
                      actif
                        ? undefined
                        : [i > indexActif ? "onglet-avant" : "onglet-arriere"]
                    }
                    aria-current={actif ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-12 items-center justify-center gap-1.5 rounded-full text-[15px] font-semibold transition-colors duration-300 ease-hal min-[1100px]:min-h-14 min-[1100px]:px-5",
                      actif
                        ? "text-teal-text min-[1100px]:bg-teal-bg"
                        : "text-muted-foreground hover:bg-ink/6 hover:text-ink",
                    )}
                  >
                    <Signe className="size-4 shrink-0" aria-hidden />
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
