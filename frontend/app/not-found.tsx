import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Page 404 : sobre, en français, au style du site. */
export default function NonTrouvee() {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-3 px-4 py-16">
      <p className="text-sm text-muted-foreground">Erreur 404</p>
      <h1 className="text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance">
        Cette page n&apos;existe pas.
      </h1>
      <p className="text-pretty text-muted-foreground">
        Le lien est peut-être ancien ou mal recopié. Reviens à la relève.
      </p>
      <div className="mt-2">
        <Link href="/direct" className={cn(buttonVariants())}>
          Retour à la relève
        </Link>
      </div>
    </main>
  );
}
