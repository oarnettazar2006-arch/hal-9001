"use client";

import { useEffect, useMemo, useState } from "react";

import { BriefDirect } from "@/components/hal/brief-direct";
import { BoutonMonService } from "@/components/hal/mon-service";
import { Button } from "@/components/ui/button";
import { getBrief, getSectors, type BriefResponse } from "@/lib/api";
import {
  creneau,
  filtrerBrief,
  useMonService,
} from "@/lib/service/mon-service";

// Démo : Quentin prend son service à 19h00, secteur Gare de Lyon.
// Le créneau (Mon service) fixe la période : depuis la fin du service précédent
// jusqu'au départ. Les routes /api lisent le serveur d'Oscar, ou
// frontend/lib/mocks/ si NEXT_PUBLIC_USE_MOCKS=1.
const SECTEUR = "gare-de-lyon-suisse";

type Etat =
  | { etat: "chargement" }
  | { etat: "erreur" }
  | { etat: "pret"; brief: BriefResponse; nomSecteur: string };

export default function PageDirect() {
  const service = useMonService();
  const plage = useMemo(() => creneau(service), [service]);
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    Promise.all([
      getBrief({ secteur: SECTEUR, depuis: plage.finPrecedent }),
      getSectors(),
    ])
      .then(([brief, { secteurs }]) => {
        if (!actif) return;
        const nomSecteur =
          secteurs.find((s) => s.id === brief.secteur)?.nom ?? brief.secteur;
        setEtat({
          etat: "pret",
          brief: filtrerBrief(brief, plage),
          nomSecteur,
        });
      })
      .catch(() => actif && setEtat({ etat: "erreur" }));
    return () => {
      actif = false;
    };
  }, [essai, plage]);

  const enTete = (
    <div className="flex justify-end">
      <BoutonMonService />
    </div>
  );

  if (etat.etat === "chargement") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        {enTete}
        <p className="text-muted-foreground" aria-live="polite">
          Je prépare votre brief.
        </p>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-lg bg-surface-raised"
          />
        ))}
      </div>
    );
  }

  if (etat.etat === "erreur") {
    return (
      <div className="flex flex-col items-start gap-4">
        <div className="self-stretch">{enTete}</div>
        <p className="text-danger">
          Connexion perdue. Le brief ne se charge pas. Réessayez.
        </p>
        <Button
          onClick={() => {
            setEtat({ etat: "chargement" });
            setEssai((n) => n + 1);
          }}
        >
          Réessayer
        </Button>
      </div>
    );
  }

  return (
    <BriefDirect
      brief={etat.brief}
      nomSecteur={etat.nomSecteur}
      priseDeService={plage.debut}
      finPrecedent={plage.finPrecedent}
      actionService={<BoutonMonService />}
    />
  );
}
