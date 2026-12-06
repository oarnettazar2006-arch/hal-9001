"use client";

import Link from "next/link";

import { Extrait } from "@/components/hal/fil";
import {
  BoutonSource,
  ListeSources,
  TexteCite,
} from "@/components/hal/source";
import type { SourceOuverte } from "@/components/hal/coque";
import type { Fiche, Source } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * O34 : la Relève ne montre plus aucune vidéo de formation.
 * Une source vidéo devient une ligne de texte qui renvoie vers Formation ;
 * les autres sources (fiches, photos, documents) gardent leur bouton d'origine.
 */

const estVideo = (s: Source) => s.type === "video";

/** « Vidéo de Michel, 12:34 · voir dans Formation » : texte discret, lien vers /formation. */
export function LigneVideo({
  source,
  className,
}: {
  source: Source;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-1.5 text-sm text-teal-text [overflow-wrap:anywhere]",
        className,
      )}
    >
      <span>
        Vidéo de {source.auteur},{" "}
        <span className="font-mono">{source.minute ?? "00:00"}</span>
      </span>
      <span aria-hidden className="hidden sm:inline">
        ·
      </span>
      <Link
        href="/formation"
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
      >
        voir dans Formation
      </Link>
    </p>
  );
}

/** Bouton de source, sauf pour une vidéo : une ligne de texte. */
export function BoutonSourceReleve(props: SourceOuverte) {
  if (estVideo(props.source)) return <LigneVideo source={props.source} />;
  return <BoutonSource {...props} />;
}

/** Liste des sources d'une réponse : les vidéos passent en lignes de texte, sans lecteur. */
export function ListeSourcesReleve({
  sources,
  ficheDe,
}: {
  sources: Source[];
  ficheDe?: (id: string) => Fiche | undefined;
}) {
  const vues = new Set<string>();
  const uniques = sources.filter((s) => {
    const cle = `${s.id}-${s.minute ?? ""}-${s.page ?? ""}`;
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  if (uniques.length === 0) return null;
  // Sans vidéo, la liste d'origine garde exactement son rendu.
  if (!uniques.some(estVideo)) {
    return <ListeSources sources={uniques} ficheDe={ficheDe} />;
  }
  return (
    <ol aria-label="Sources" className="mt-3.5 grid grid-cols-1 gap-2.5">
      {uniques.map((s) => (
        <li
          key={`${s.id}-${s.minute ?? ""}-${s.page ?? ""}`}
          className="min-w-0"
        >
          {estVideo(s) ? (
            <LigneVideo source={s} />
          ) : (
            <div className="max-w-[360px]">
              <BoutonSource source={s} fiche={ficheDe?.(s.id)} />
            </div>
          )}
          <Extrait texte={s.extrait} />
        </li>
      ))}
    </ol>
  );
}

/**
 * Texte d'une réponse. Un « [1] » qui cite une vidéo mène à Formation ;
 * les autres numéros ouvrent la source comme avant.
 */
export function TexteCiteReleve({
  texte,
  sources,
  ficheDe,
}: {
  texte: string;
  sources: Source[];
  ficheDe?: (id: string) => Fiche | undefined;
}) {
  if (!sources.some(estVideo)) {
    return <TexteCite texte={texte} sources={sources} ficheDe={ficheDe} />;
  }
  const morceaux = texte.split(/(\[\d+\][.,;:!?»)]*)/g);
  // Les numéros de vidéo sont rendus ici ; le reste est délégué, numéro par numéro.
  return (
    <>
      {morceaux.map((m, i) => {
        const cite = /^\[(\d+)\](.*)$/.exec(m);
        const source = cite ? sources[Number(cite[1]) - 1] : undefined;
        // Texte simple, ou numéro sans source : même rendu que TexteCite.
        if (!cite) return <span key={i}>{m}</span>;
        if (!source) return <span key={i}>{cite[2]}</span>;
        // Numéro d'une source non vidéo : TexteCite le rend comme avant.
        if (!estVideo(source)) {
          return (
            <TexteCite key={i} texte={m} sources={sources} ficheDe={ficheDe} />
          );
        }
        return (
          <span key={i} className="whitespace-nowrap">
            <Link
              href="/formation"
              aria-label={`Source ${cite[1]} : ${source.titre}, voir dans Formation`}
              className="relative mx-0.5 inline-grid h-6 min-w-6 place-items-center rounded-[7px] bg-teal-bg px-1.5 align-[2px] font-mono text-[13px] leading-none text-teal-text transition-colors duration-150 ease-hal before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:bg-teal hover:text-surface"
            >
              {cite[1]}
            </Link>
            {cite[2]}
          </span>
        );
      })}
    </>
  );
}
