import { BandeauSimule } from "@/components/hal/bandeau-simule";
import { Navigation } from "@/components/hal/navigation";

/** Coque de l'app : bandeau, onglets, colonne de 680 px au plus. */
export default function CoqueApp({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <BandeauSimule />
      <Navigation />
      <main className="mx-auto flex w-full max-w-[680px] flex-1 flex-col px-4 pt-6 pb-28 md:px-8 md:pt-8 md:pb-12">
        {children}
      </main>
    </div>
  );
}
