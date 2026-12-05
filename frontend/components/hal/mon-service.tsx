"use client";

import { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  enregistrerService,
  heureValide,
  useMonService,
  type MonService,
} from "@/lib/service/mon-service";

/** "Mon service" button: shows the current shift, opens the settings sheet. */
export function BoutonMonService() {
  const service = useMonService();
  const [ouvert, setOuvert] = useState(false);

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOuvert(true)}
        aria-haspopup="dialog"
        aria-label={`Mon service, de ${service.arrivee} à ${service.depart}. Modifier`}
        className="gap-2 px-3"
      >
        <Clock aria-hidden />
        <span className="font-mono text-sm">
          {service.arrivee} à {service.depart}
        </span>
      </Button>
      {ouvert && (
        <FeuilleService service={service} onFermer={() => setOuvert(false)} />
      )}
    </>
  );
}

function FeuilleService({
  service,
  onFermer,
}: {
  service: MonService;
  onFermer: () => void;
}) {
  const [arrivee, setArrivee] = useState(service.arrivee);
  const [depart, setDepart] = useState(service.depart);
  const [erreur, setErreur] = useState<string | null>(null);
  const premierChamp = useRef<HTMLInputElement>(null);

  useEffect(() => {
    premierChamp.current?.focus();
    const touche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [onFermer]);

  const deNuit =
    heureValide(arrivee) && heureValide(depart) && depart < arrivee;

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!heureValide(arrivee) || !heureValide(depart)) {
      setErreur(
        "Une heure manque. Indiquez l'arrivée et le départ, puis enregistrez.",
      );
      return;
    }
    if (arrivee === depart) {
      setErreur(
        "L'arrivée et le départ sont à la même heure. Corrigez le départ.",
      );
      return;
    }
    enregistrerService({ arrivee, depart });
    onFermer();
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center md:items-center">
      <button
        type="button"
        aria-label="Fermer"
        onClick={onFermer}
        className="absolute inset-0 bg-black/50 animate-in fade-in duration-250"
      />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-mon-service"
        onSubmit={enregistrer}
        noValidate
        className="relative flex w-full max-w-[480px] flex-col gap-6 rounded-t-lg bg-surface-raised p-6 pb-[calc(24px+env(safe-area-inset-bottom))] shadow-[0_8px_24px_rgba(0,0,0,0.35)] animate-in slide-in-from-bottom duration-250 ease-hal md:rounded-lg md:pb-6 md:fade-in md:slide-in-from-bottom-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2
              id="titre-mon-service"
              className="text-2xl font-semibold leading-tight"
            >
              Mon service
            </h2>
            <p className="text-sm text-muted-foreground">
              Le brief part de la fin de votre service précédent et
              s&apos;arrête à votre départ.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-2 -mr-3"
            aria-label="Fermer"
            onClick={onFermer}
          >
            <X aria-hidden />
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <ChampHeure
            id="arrivee"
            libelle="Arrivée"
            valeur={arrivee}
            onChange={setArrivee}
            refChamp={premierChamp}
            invalide={!!erreur}
            onSaisie={() => setErreur(null)}
          />
          <ChampHeure
            id="depart"
            libelle="Départ"
            valeur={depart}
            onChange={setDepart}
            invalide={!!erreur}
            onSaisie={() => setErreur(null)}
          />
        </div>

        <p
          className="-mt-2 min-h-5 text-sm text-muted-foreground"
          aria-live="polite"
        >
          {deNuit && "Service de nuit : départ le lendemain."}
        </p>

        {erreur && (
          <p id="service-erreur" className="-mt-4 text-sm text-danger">
            {erreur}
          </p>
        )}

        <Button type="submit" className="w-full">
          Enregistrer
        </Button>
      </form>
    </div>
  );
}

function ChampHeure({
  id,
  libelle,
  valeur,
  onChange,
  refChamp,
  invalide,
  onSaisie,
}: {
  id: string;
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
  refChamp?: React.Ref<HTMLInputElement>;
  invalide: boolean;
  onSaisie: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {libelle}
      </label>
      <Input
        id={id}
        ref={refChamp}
        type="time"
        step={300}
        value={valeur}
        onChange={(e) => {
          onChange(e.target.value);
          onSaisie();
        }}
        aria-invalid={invalide || undefined}
        aria-describedby={invalide ? "service-erreur" : undefined}
        className="font-mono [color-scheme:dark]"
      />
    </div>
  );
}
