import type { Metadata } from "next";

import { BandeauSimule } from "@/components/hal/bandeau-simule";
import { FormulaireConnexion } from "@/components/hal/formulaire-connexion";
import { MotEcho, Symbole } from "@/components/hal/logo";

export const metadata: Metadata = {
  title: "Connexion · Écho",
};

/** Page de connexion d'Écho : le logo, une phrase, deux champs. */
export default function PageConnexion() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <BandeauSimule />
      <main className="flex flex-1 items-start justify-center px-4 py-12 min-[700px]:items-center min-[700px]:py-16">
        <div className="flex w-full max-w-[400px] flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h1 className="flex items-center gap-3 text-ink">
              <Symbole className="h-[20px]" />
              <MotEcho className="h-[34px]" />
              <span className="sr-only">Écho</span>
            </h1>
            <p className="text-[17px] text-pretty text-ink-soft">
              Connecte-toi pour retrouver le savoir de ton équipe et la journée
              de tes collègues.
            </p>
          </div>
          <div className="rounded-lg border border-line bg-surface p-5">
            <FormulaireConnexion />
          </div>
        </div>
      </main>
    </div>
  );
}
