"use client";

import Link from "next/link";

import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Page d'erreur : sobre, en français, au style du site. Aucun détail technique à l'écran. */
export default function Erreur({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-3 px-4 py-16">
      <h1 className="text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance">
        Quelque chose s&apos;est mal passé.
      </h1>
      <p role="alert" className="text-pretty text-muted-foreground">
        La page ne s&apos;affiche pas. Vérifie la connexion, puis réessaie.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={() => reset()}>Réessayer</Button>
        <Link
          href="/direct"
          className={cn(buttonVariants({ variant: "outline" }))}
        >
          Retour à la relève
        </Link>
      </div>
    </main>
  );
}
