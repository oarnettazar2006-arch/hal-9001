"use client";

import { useEffect, useState } from "react";

import { CarteEcho, EnAttente, Note, jourCourt } from "@/components/hal/fil";
import { BoutonSource, cachee } from "@/components/hal/source";
import { Button } from "@/components/ui/button";
import {
  getMetrics,
  type BriefProbleme,
  type MetriqueCompte,
  type MetriquesResponse,
} from "@/lib/api";
import { heureCourte } from "@/lib/hal/types";

type Etat =
  | { etat: "chargement" }
  | { etat: "erreur" }
  | { etat: "pret"; m: MetriquesResponse };

const JOUR_MS = 24 * 60 * 60 * 1000;

function majuscule(mot: string) {
  return mot.charAt(0).toUpperCase() + mot.slice(1);
}

/** « aujourd'hui 11h30 » ou « le 03/12 à 11h30 », par rapport à la fin de la période. */
function quand(iso: string, fin: string) {
  return jourCourt(iso) === jourCourt(fin)
    ? `aujourd'hui ${heureCourte(iso)}`
    : `le ${jourCourt(iso)} à ${heureCourte(iso)}`;
}

/**
 * Vue « Semaine » de la Relève : ce qui revient, organe par organe.
 * Tous les nombres viennent de GET /api/metriques : des comptes exacts, sans modèle de langage.
 */
export function Semaine({
  secteur,
  problemes,
}: {
  secteur: string;
  /** Problèmes du brief : on y prend le pont vers la procédure de l'expert. */
  problemes: BriefProbleme[];
}) {
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    getMetrics({ secteur }).then(
      (m) => actif && setEtat({ etat: "pret", m }),
      () => actif && setEtat({ etat: "erreur" }),
    );
    return () => {
      actif = false;
    };
  }, [secteur, essai]);

  if (etat.etat === "chargement")
    return <EnAttente>Compte des fiches de la semaine</EnAttente>;

  if (etat.etat === "erreur")
    return (
      <CarteEcho>
        <p role="alert" className="font-medium text-haute-text">
          Les chiffres de la semaine ne se chargent pas. Vérifie la connexion,
          puis réessaie.
        </p>
        <Button
          className="mt-3"
          onClick={() => {
            setEtat({ etat: "chargement" });
            setEssai((n) => n + 1);
          }}
        >
          Réessayer
        </Button>
      </CarteEcho>
    );

  const { m } = etat;
  const jours = Math.round(
    (Date.parse(m.jusqua) - Date.parse(m.depuis)) / JOUR_MS,
  );
  const revient = m.recurrents[0];
  const pont = revient
    ? problemes.find(
        (p) =>
          p.pont &&
          p.fiche.organe.toLowerCase() === revient.organe.toLowerCase(),
      )?.pont
    : undefined;
  const ouverts = m.par_organe.filter((o) => o.ouverts > 0);
  const regles = m.par_organe.filter((o) => o.ouverts === 0);
  const max = Math.max(1, ...m.par_organe.map((o) => o.nombre));

  if (m.total === 0)
    return (
      <div className="rounded-lg bg-sunk p-4">
        <p className="font-semibold">
          Aucune fiche sur ce secteur depuis {jours} jours.
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="titre-revient">
        <h2
          id="titre-revient"
          className="text-[22px] leading-tight font-bold tracking-[-0.01em] text-balance"
        >
          {revient
            ? `${majuscule(revient.lieu)} : ${revient.nombre} ${revient.organe.toLowerCase()}s en ${jours} jours, sur ${revient.materiels} matériels différents.`
            : "Aucun problème ne revient au même endroit cette semaine."}
        </h2>
        {revient && (
          <>
            {revient.materiels > 1 && (
              <p className="mt-1.5 text-pretty text-muted-foreground">
                Le problème suit le lieu, pas le matériel. À vérifier sur place.
              </p>
            )}
            <p className="mt-1.5 text-sm text-muted-foreground">
              Dernier signalement : {quand(revient.dernier, m.jusqua)}.
            </p>
            {pont && !cachee(pont.source) && (
              <div className="mt-3 max-w-[360px]">
                <BoutonSource source={pont.source} />
              </div>
            )}
          </>
        )}
      </section>

      <section
        aria-labelledby="titre-organes"
        className="rounded-lg border border-line bg-surface p-4"
      >
        <h2 id="titre-organes" className="text-xl font-bold">
          Fiches par organe
        </h2>
        {ouverts.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3.5">
            {ouverts.map((o) => (
              <BarreOrgane key={o.cle} organe={o} max={max} />
            ))}
          </ul>
        ) : (
          <Note className="mt-2">Aucun problème ouvert.</Note>
        )}
        {regles.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-pretty text-muted-foreground">
            Tout réglé :{" "}
            {regles
              .map((o) => `${o.libelle.toLowerCase()} (${o.nombre})`)
              .join(", ")}
            .
          </p>
        )}
      </section>

      <div className="flex flex-col gap-1">
        {m.resolution_moyenne.minutes !== null && (
          <p>Réglé en {m.resolution_moyenne.texte} en moyenne.</p>
        )}
        {m.precedente.total === 0 && (
          <Note>Première semaine de données : pas de comparaison.</Note>
        )}
        <Note>
          Calculé sans IA sur les fiches du secteur, le {jourCourt(m.jusqua)} à{" "}
          {heureCourte(m.jusqua)}.
          {m.simulees > 0 &&
            ` ${m.simulees} fiches d'historique sont simulées.`}
        </Note>
      </div>
    </div>
  );
}

/** Une barre en deux parts : ouverts en rouge, réglés en gris. Le mot accompagne la couleur. */
function BarreOrgane({ organe, max }: { organe: MetriqueCompte; max: number }) {
  return (
    <li>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{organe.libelle}</span>
        <span className="text-sm text-muted-foreground">
          <span className="font-semibold text-haute-text">
            {organe.ouverts} {organe.ouverts > 1 ? "ouverts" : "ouvert"}
          </span>
          {organe.regles > 0 &&
            `, ${organe.regles} ${organe.regles > 1 ? "réglés" : "réglé"}`}
        </span>
      </p>
      <div
        aria-hidden
        className="mt-1.5 flex h-2.5 gap-0.5"
        style={{ width: `${(organe.nombre / max) * 100}%` }}
      >
        <span
          className="rounded-full bg-haute"
          style={{ flexGrow: organe.ouverts }}
        />
        {organe.regles > 0 && (
          <span
            className="rounded-full bg-line-strong"
            style={{ flexGrow: organe.regles }}
          />
        )}
      </div>
    </li>
  );
}
