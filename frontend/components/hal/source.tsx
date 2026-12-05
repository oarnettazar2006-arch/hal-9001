"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ExternalLink, FileText, Lock, MapPin, Play, X } from "lucide-react";

import { useCoque, type SourceOuverte } from "@/components/hal/coque";
import { Champs, Note, jourCourt, titreFiche } from "@/components/hal/fil";
import type { Fiche, Source } from "@/lib/api";
import { heureCourte } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

/** Ce qu'on lit sous le titre d'une source. */
function detail(s: Source) {
  if (s.type === "video") return `Vidéo, à ${s.minute ?? "00:00"}`;
  if (s.type === "signalement")
    return s.date ? `Signalement, ${jourCourt(s.date)}` : "Signalement";
  if (s.auteur === "Retour terrain") return "Fiche validée, retour terrain";
  if (!s.url) return "Document sans fichier public";
  return s.page ? `Document, page ${s.page}` : "Document";
}

const ICONES = { video: Play, signalement: MapPin, document: FileText };

/**
 * Décision de Josué (05.12, 20h24) : aucune vidéo à l'écran.
 * Passer à true pour les remettre : boutons, citations et lecteur reviennent.
 */
export const VIDEOS_VISIBLES = false;

/** Une source que l'écran ne montre pas. */
export function cachee(s: Source) {
  return s.type === "video" && !VIDEOS_VISIBLES;
}

/**
 * Une source, en bouton : un appui l'ouvre dans la colonne (ordinateur) ou la fenêtre (téléphone).
 * Une vidéo de l'expert est en sarcelle : c'est le pont vers le savoir des anciens.
 */
export function BoutonSource({
  source,
  fiche,
  texte,
  className,
}: SourceOuverte & { className?: string }) {
  const { ouvrirSource } = useCoque();
  const Icone = ICONES[source.type] ?? FileText;
  const expert = source.type === "video";

  if (cachee(source)) return null;
  return (
    <button
      type="button"
      onClick={() => ouvrirSource({ source, fiche, texte })}
      className={cn(
        "grid min-h-12 w-full grid-cols-[auto_1fr] items-center gap-x-2.5 rounded-md border bg-surface px-3 py-2 text-left transition-colors duration-150 ease-hal hover:bg-sunk",
        expert ? "border-teal-line text-teal-text" : "border-line-strong",
        className,
      )}
    >
      <Icone
        className={cn("row-span-2 size-5", expert && "fill-current")}
        aria-hidden
      />
      <span className="min-w-0 text-[15px] font-semibold break-words">
        {source.titre}
      </span>
      <span
        className={cn(
          "text-[13px] tabular-nums",
          expert ? "text-teal-text" : "text-muted-foreground",
        )}
      >
        {detail(source)}
      </span>
    </button>
  );
}

/**
 * Texte d'une réponse : « [1] » devient une pastille qui ouvre la source citée.
 */
export function TexteCite({
  texte,
  sources,
  ficheDe,
}: {
  texte: string;
  sources: Source[];
  ficheDe?: (id: string) => Fiche | undefined;
}) {
  const { ouvrirSource } = useCoque();
  const morceaux = texte.split(/\s*(\[\d+\])/g);
  return (
    <>
      {morceaux.map((m, i) => {
        const n = /^\[(\d+)\]$/.exec(m)?.[1];
        const source = n ? sources[Number(n) - 1] : undefined;
        if (!n) return <span key={i}>{m}</span>;
        if (!source || cachee(source)) return null;
        return (
          <button
            key={i}
            type="button"
            aria-label={`Source ${n} : ${source.titre}`}
            onClick={() =>
              ouvrirSource({ source, fiche: ficheDe?.(source.id) })
            }
            className="relative mx-2 inline-grid h-7 min-w-7 place-items-center rounded-sm bg-teal-bg px-1.5 align-[1px] font-mono text-[13px] leading-none text-teal-text transition-colors duration-150 ease-hal before:absolute before:-inset-2 before:content-[''] hover:bg-teal hover:text-surface"
          >
            {n}
          </button>
        );
      })}
    </>
  );
}

/** Liste des sources d'une réponse, sans doublon. */
export function ListeSources({
  sources,
  ficheDe,
}: {
  sources: Source[];
  ficheDe?: (id: string) => Fiche | undefined;
}) {
  const vues = new Set<string>();
  const uniques = sources.filter((s) => {
    if (cachee(s)) return false;
    const cle = `${s.id}-${s.minute ?? ""}-${s.page ?? ""}`;
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  if (uniques.length === 0) return null;
  return (
    <ol
      aria-label="Sources"
      className="mt-3.5 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5"
    >
      {uniques.map((s) => (
        <li key={`${s.id}-${s.minute ?? ""}-${s.page ?? ""}`}>
          <BoutonSource source={s} fiche={ficheDe?.(s.id)} />
        </li>
      ))}
    </ol>
  );
}

function ContenuSource({ source, fiche, texte }: SourceOuverte) {
  const [erreur, setErreur] = useState(false);

  if (source.type === "video") {
    return (
      <>
        {erreur || !source.url ? (
          <p className="rounded-md bg-haute-bg p-3.5 font-medium text-haute-text">
            La vidéo ne se charge pas. La procédure écrite reste dans la
            réponse.
          </p>
        ) : (
          <video
            src={source.url}
            controls
            autoPlay
            muted
            playsInline
            onError={() => setErreur(true)}
            className="mx-auto block max-h-[52dvh] w-full rounded-md bg-sunk"
          />
        )}
        <p className="mt-2.5 flex items-baseline justify-between gap-3">
          <strong className="font-semibold">{source.titre}</strong>
          <span className="shrink-0 text-teal-text">
            Ouverte à{" "}
            <span className="font-mono">{source.minute ?? "00:00"}</span>
          </span>
        </p>
        <Note className="mt-2">
          Vidéo de {source.auteur}, lancée à la minute citée. Le son est coupé
          au départ.
        </Note>
      </>
    );
  }

  if (source.type === "signalement") {
    return (
      <>
        {fiche?.transcription && (
          <blockquote className="mb-3 text-pretty">
            « {fiche.transcription} »
          </blockquote>
        )}
        {fiche ? (
          <>
            <p className="mb-3 font-semibold">
              {titreFiche(fiche.materiel, fiche.organe)}
            </p>
            <Champs
              lignes={[
                ["Lieu", fiche.lieu || "Non précisé"],
                ["Heure", heureCourte(fiche.heure)],
                [
                  "Gravité",
                  fiche.gravite
                    ? fiche.gravite.charAt(0).toUpperCase() +
                      fiche.gravite.slice(1)
                    : "Réparation",
                ],
                ["Statut", fiche.statut === "resolu" ? "Réglé" : "Ouvert"],
              ]}
            />
          </>
        ) : (
          <div className="rounded-md bg-sunk p-3.5">
            <p className="font-semibold">{source.titre}</p>
            {source.date && (
              <p className="font-mono text-sm text-muted-foreground">
                {jourCourt(source.date)} à {heureCourte(source.date)}
              </p>
            )}
          </div>
        )}
        <Note className="mt-3">
          Note de {source.auteur}, transcrite en local puis validée par son
          auteur.
        </Note>
      </>
    );
  }

  const terrain = source.auteur === "Retour terrain";
  return (
    <>
      <div className="rounded-md bg-sunk p-3.5">
        <p className="font-semibold">{source.titre}</p>
        {texte ? (
          texte.split("\n\n").map((p, i) => (
            <p key={i} className="mt-1.5 text-pretty">
              {p}
            </p>
          ))
        ) : (
          <p className="text-muted-foreground">
            {source.auteur}
            {source.page ? `, page ${source.page}` : ""}
          </p>
        )}
      </div>
      {source.url ? (
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-ink px-4 font-semibold text-surface transition-colors duration-150 ease-hal hover:bg-ink-soft"
        >
          <ExternalLink className="size-5" aria-hidden />
          {source.page
            ? `Ouvrir le document à la page ${source.page}`
            : "Ouvrir le document"}
        </a>
      ) : terrain ? (
        <Note className="mt-3">
          Fiche née de la boucle du terrain : trois signalements proches, puis
          la validation de la référente.
        </Note>
      ) : (
        <Note className="mt-3 flex gap-1.5">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Document réservé à un niveau d&apos;accès. Aucun fichier public.
        </Note>
      )}
    </>
  );
}

const LARGE = "(min-width: 1100px)";

function useEcranLarge() {
  return useSyncExternalStore(
    (rappel) => {
      const m = window.matchMedia(LARGE);
      m.addEventListener("change", rappel);
      return () => m.removeEventListener("change", rappel);
    },
    () => window.matchMedia(LARGE).matches,
    () => false,
  );
}

/**
 * La source ouverte. Sur ordinateur : une colonne à droite, à côté de la réponse.
 * Sur téléphone : une fenêtre par-dessus l'écran.
 */
export function PanneauSource() {
  const { ouverte, fermerSource } = useCoque();
  const large = useEcranLarge();
  const fenetre = useRef<HTMLDialogElement>(null);
  const cle = ouverte
    ? `${ouverte.source.id}-${ouverte.source.minute ?? ""}-${ouverte.source.url ?? ""}`
    : "";

  useEffect(() => {
    const d = fenetre.current;
    if (!d) return;
    if (ouverte && !large && !d.open) d.showModal();
    if ((!ouverte || large) && d.open) d.close();
  }, [ouverte, large]);

  return (
    <>
      <aside
        aria-label="Source consultée"
        className="sticky top-5 hidden rounded-lg border border-line bg-surface p-[18px] min-[1100px]:block"
      >
        <p className="text-[13px] text-muted-foreground">Source ouverte</p>
        {ouverte ? (
          <>
            <div className="mt-0.5 mb-3 flex items-start justify-between gap-2">
              <h2 className="text-xl leading-tight font-bold">
                {ouverte.source.titre}
              </h2>
              <button
                type="button"
                aria-label="Fermer la source"
                onClick={fermerSource}
                className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-150 ease-hal hover:bg-sunk hover:text-ink"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            {large && <ContenuSource key={cle} {...ouverte} />}
          </>
        ) : (
          <>
            <h2 className="mt-0.5 mb-2 text-xl leading-tight font-bold">
              Aucune pour l&apos;instant
            </h2>
            <Note>
              Touche une source ou un numéro de citation pour l&apos;ouvrir ici.
            </Note>
          </>
        )}
      </aside>

      <dialog
        ref={fenetre}
        aria-labelledby="titre-source-ouverte"
        onClose={fermerSource}
        onClick={(e) => {
          // Un appui sur le fond ferme la fenêtre.
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
        className="m-auto max-h-[88dvh] w-[min(92vw,440px)] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-ink"
      >
        {ouverte && !large && (
          <>
            <div className="flex items-center gap-2 border-b border-line py-1.5 pr-1.5 pl-4">
              <h2
                id="titre-source-ouverte"
                className="min-w-0 flex-1 text-xl leading-tight font-bold"
              >
                {ouverte.source.titre}
              </h2>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => fenetre.current?.close()}
                className="grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-150 ease-hal hover:bg-sunk"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <div className="p-4">
              <ContenuSource key={cle} {...ouverte} />
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
