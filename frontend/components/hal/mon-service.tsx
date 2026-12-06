"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  enregistrerService,
  heureValide,
  useMonService,
  type MonService,
} from "@/lib/service/mon-service";

/** « 19h00 » à partir de « 19:00 », « 7h00 » à partir de « 07:00 » : un seul format d'heure. */
function heure(h: string) {
  return h.replace(/^0(\d)/, "$1").replace(":", "h");
}

/**
 * Réglage « Mon service », dans le panneau Compte : les horaires changent rarement,
 * ils n'ont pas leur place dans la Relève (choix de Josué, J21).
 */
export function ReglageService() {
  const service = useMonService();
  const [ouvert, setOuvert] = useState(false);

  return (
    <section aria-labelledby="titre-reglage-service">
      <h3 id="titre-reglage-service" className="mb-1 text-[15px] font-semibold">
        Mon service
      </h3>
      <p className="text-sm text-pretty text-muted-foreground">
        De <span className="font-mono">{heure(service.arrivee)}</span> à{" "}
        <span className="font-mono">{heure(service.depart)}</span>. Le brief
        part de la fin de ton service précédent.
      </p>
      <Button
        variant="outline"
        onClick={() => setOuvert(true)}
        aria-haspopup="dialog"
        className="mt-3 h-11"
      >
        Modifier les horaires
      </Button>
      {ouvert && (
        <FeuilleService service={service} onFermer={() => setOuvert(false)} />
      )}
    </section>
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
  const fenetre = useRef<HTMLDialogElement>(null);

  // Fenêtre native : elle passe au-dessus du dock, garde le focus et le rend en se fermant.
  useEffect(() => {
    const d = fenetre.current;
    if (d && !d.open) d.showModal();
  }, []);

  const deNuit =
    heureValide(arrivee) && heureValide(depart) && depart < arrivee;

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!heureValide(arrivee) || !heureValide(depart)) {
      setErreur(
        "Une heure manque. Indique l'arrivée et le départ, puis enregistre.",
      );
      return;
    }
    if (arrivee === depart) {
      setErreur(
        "L'arrivée et le départ sont à la même heure. Corrige le départ.",
      );
      return;
    }
    enregistrerService({ arrivee, depart });
    fenetre.current?.close();
  }

  return (
    <dialog
      ref={fenetre}
      aria-labelledby="titre-mon-service"
      onClose={onFermer}
      onClick={(e) => {
        // Un appui sur le fond ferme la fenêtre.
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      className="fenetre m-auto w-[min(92vw,440px)] rounded-xl border border-line bg-surface p-0 text-ink"
    >
      <form
        onSubmit={enregistrer}
        noValidate
        className="flex flex-col gap-5 p-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2
              id="titre-mon-service"
              className="text-xl leading-tight font-bold"
            >
              Mon service
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              Le brief part de la fin de ton service précédent et s&apos;arrête
              à ton départ.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer"
            onClick={() => fenetre.current?.close()}
            className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 ease-hal hover:bg-sunk"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <ChampHeure
            id="arrivee"
            libelle="Arrivée"
            valeur={arrivee}
            onChange={setArrivee}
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

        {deNuit && (
          <p className="-mt-2 text-sm text-muted-foreground">
            Service de nuit : départ le lendemain.
          </p>
        )}

        {erreur && (
          <p
            id="service-erreur"
            role="alert"
            className="-mt-2 font-medium text-haute-text"
          >
            {erreur}
          </p>
        )}

        <Button
          type="submit"
          className="w-full min-[1100px]:w-auto min-[1100px]:self-start"
        >
          Enregistrer
        </Button>
      </form>
    </dialog>
  );
}

function ChampHeure({
  id,
  libelle,
  valeur,
  onChange,
  invalide,
  onSaisie,
}: {
  id: string;
  libelle: string;
  valeur: string;
  onChange: (v: string) => void;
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
        type="time"
        step={300}
        value={valeur}
        onChange={(e) => {
          onChange(e.target.value);
          onSaisie();
        }}
        aria-invalid={invalide || undefined}
        aria-describedby={invalide ? "service-erreur" : undefined}
        className="font-mono"
      />
    </div>
  );
}
