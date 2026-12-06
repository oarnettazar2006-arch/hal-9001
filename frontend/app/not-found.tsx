import Link from "next/link";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Page introuvable (404), à la charte d'Écho. */
export default function PageIntrouvable() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center text-ink">
      <div className="flex items-center gap-2" aria-label="Écho">
        <Symbole className="h-[15px]" />
        <MotEcho className="h-[24px]" />
      </div>
      <h1 className="mt-8 text-[clamp(26px,6vw,32px)] leading-[1.1] font-bold tracking-[-0.02em] text-balance">
        Cette page n’existe pas.
      </h1>
      <p className="mt-3 max-w-[34ch] text-muted-foreground">
        L’adresse est peut-être incomplète. Le journal reste à un clic.
      </p>
      <Link href="/" className={cn(buttonVariants(), "mt-8")}>
        Revenir à l’accueil
      </Link>
    </main>
  );
}
