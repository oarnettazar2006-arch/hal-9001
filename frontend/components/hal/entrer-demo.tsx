"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { loginDemo } from "@/lib/hal/demo";
import { cn } from "@/lib/utils";

/**
 * « Entrer en démo » : une session sans mot de passe, limitée aux réponses enregistrées
 * (O27, POST /api/auth/demo). Aucun compte précis : chaque écran garde sa personne
 * de démo (Léna et Marc dans Informer, Quentin dans Relève, Camille et Nadia dans Formation).
 */
export function EntrerEnDemo({
  onEntre,
  className,
}: {
  onEntre: () => void;
  className?: string;
}) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const idNote = useId();

  async function entrer() {
    setEnCours(true);
    setErreur(null);
    try {
      await loginDemo();
      onEntre();
    } catch (cause) {
      setErreur(
        cause instanceof ApiError && cause.status > 0
          ? cause.message
          : "La démo ne s'ouvre pas. Vérifie la connexion, puis réessaie.",
      );
      setEnCours(false);
    }
  }

  return (
    <div className={cn("flex flex-col items-start gap-2", className)}>
      <Button
        variant="outline"
        onClick={entrer}
        disabled={enCours}
        aria-describedby={idNote}
        className="h-11 px-4 text-[15px]"
      >
        Entrer en démo
      </Button>
      <p id={idNote} className="text-sm text-pretty text-muted-foreground">
        Sans mot de passe. Tu vois la démo enregistrée, rien n&apos;est écrit
        sur le serveur.
      </p>
      {erreur && (
        <p role="alert" className="text-sm font-medium text-haute-text">
          {erreur}
        </p>
      )}
    </div>
  );
}
