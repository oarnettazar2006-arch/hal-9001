import { BandeauSimule } from "@/components/hal/bandeau-simule";
import { Cadre } from "@/components/hal/cadre";
import { CoqueProvider } from "@/components/hal/coque";
import { Dock, EnTete } from "@/components/hal/navigation";

/** Coque de l'app : bandeau, en-tête, contenu et colonne des sources, dock en verre. */
export default function CoqueApp({ children }: { children: React.ReactNode }) {
  return (
    <CoqueProvider>
      <div className="flex min-h-full flex-1 flex-col">
        <a
          href="#contenu"
          className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-50 focus-visible:rounded-full focus-visible:bg-ink focus-visible:px-4 focus-visible:py-2.5 focus-visible:font-semibold focus-visible:text-surface"
        >
          Aller au contenu
        </a>
        <BandeauSimule />
        <EnTete />
        <Cadre>{children}</Cadre>
        <Dock />
      </div>
    </CoqueProvider>
  );
}
