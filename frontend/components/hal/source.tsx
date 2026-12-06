"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ExternalLink, Lock, Play, X } from "lucide-react";

import { useCoque, type SourceOuverte } from "@/components/hal/coque";
import {
  Champs,
  Extrait,
  Heures,
  Note,
  jourCourt,
  titreFiche,
} from "@/components/hal/fil";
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

/** « 00:10 » en secondes. */
function secondes(minute: string | null) {
  const [m, s] = (minute ?? "00:00").split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
}

/** « 0:48 » à partir de secondes. */
function duree(s: number) {
  const n = Math.round(s);
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}

/**
 * Vignette d'une vidéo : un cadre neutre et un bouton de lecture.
 * Jamais une image tirée de la vidéo : le visage de l'expert ne s'affiche pas en vignette.
 */
function Vignette() {
  return (
    <span
      aria-hidden
      className="row-span-2 grid h-[62px] w-11 place-items-center rounded-[7px] bg-(--cadre)"
    >
      <span className="grid size-4 place-items-center rounded-full bg-ink text-surface">
        <Play className="ml-px size-2 fill-current" strokeWidth={0} />
      </span>
    </span>
  );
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
  const expert = source.type === "video";
  const suivi = source;
  const aRevoir = suivi.statut === "a_revoir";

  // Seule la vidéo porte une vignette : pas d'icône répétée sous chaque problème.
  return (
    <button
      type="button"
      onClick={() => ouvrirSource({ source, fiche, texte })}
      className={cn(
        "grid min-h-12 w-full grid-rows-[auto_auto] items-center gap-x-2.5 rounded-md border bg-surface px-3 py-2 text-left transition-colors duration-150 ease-hal hover:bg-sunk",
        expert
          ? "grid-cols-[auto_1fr] border-(--teal-edge) text-teal-text"
          : "grid-cols-1 border-line",
        className,
      )}
    >
      {expert && <Vignette />}
      <span className="min-w-0 self-end text-[15px] font-semibold [overflow-wrap:anywhere]">
        <Heures texte={source.titre} />
      </span>
      <span
        className={cn(
          "self-start font-mono text-xs",
          expert ? "text-teal-text" : "text-muted-foreground",
        )}
      >
        {detail(source)}
      </span>
      {(aRevoir || suivi.remplace) && (
        <span
          className={cn(
            "mt-1 flex flex-col items-start gap-0.5 text-[13px] leading-snug font-normal text-muted-foreground",
            expert ? "col-start-2" : "col-span-full",
          )}
        >
          {aRevoir && (
            // O33 : seule couleur vive de la carte, car c'est une alerte (jeton « moyenne »).
            <span className="rounded-full bg-moyenne-bg px-2 py-0.5 text-[13px] leading-tight font-semibold whitespace-nowrap text-moyenne-text">
              À revoir
            </span>
          )}
          {aRevoir && suivi.avertissement && (
            <span className="text-pretty text-moyenne-text">
              {suivi.avertissement}
            </span>
          )}
          {suivi.remplace && <span>Remplace : {suivi.remplace.titre}</span>}
        </span>
      )}
    </button>
  );
}

/**
 * Texte d'une réponse : « [1] » devient un numéro qui ouvre la source citée.
 * Le numéro reste collé à la ponctuation qui le suit (« porte 1. »).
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
  const morceaux = texte.split(/(\[\d+\][.,;:!?»)]*)/g);
  return (
    <>
      {morceaux.map((m, i) => {
        const cite = /^\[(\d+)\](.*)$/.exec(m);
        if (!cite) return <span key={i}>{m}</span>;
        const [, n, suite] = cite;
        const source = sources[Number(n) - 1];
        if (!source) return <span key={i}>{suite}</span>;
        return (
          <span key={i} className="whitespace-nowrap">
            <button
              type="button"
              aria-label={`Source ${n} : ${source.titre}`}
              onClick={() =>
                ouvrirSource({ source, fiche: ficheDe?.(source.id) })
              }
              className="relative mx-0.5 inline-grid h-6 min-w-6 place-items-center rounded-[7px] bg-teal-bg px-1.5 align-[2px] font-mono text-[13px] leading-none text-teal-text transition-colors duration-150 ease-hal before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] hover:bg-teal hover:text-surface"
            >
              {n}
            </button>
            {suite}
          </span>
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
    const cle = `${s.id}-${s.minute ?? ""}-${s.page ?? ""}`;
    if (vues.has(cle)) return false;
    vues.add(cle);
    return true;
  });
  if (uniques.length === 0) return null;
  // Avec les extraits (O25), les sources passent en colonne : chacune garde ses mots dessous.
  // O33 : une source à revoir passe aussi en colonne, pour que son avertissement tienne sur une ligne.
  const extraits = uniques.some(
    (s) => s.extrait || s.statut === "a_revoir",
  );
  return (
    <ol
      aria-label="Sources"
      className={cn(
        "mt-3.5 grid gap-2.5",
        extraits
          ? "grid-cols-1"
          : "grid-cols-[repeat(auto-fill,minmax(220px,1fr))]",
      )}
    >
      {uniques.map((s) => (
        <li
          key={`${s.id}-${s.minute ?? ""}-${s.page ?? ""}`}
          className="min-w-0"
        >
          <div className={cn(extraits && "max-w-[360px]")}>
            <BoutonSource source={s} fiche={ficheDe?.(s.id)} />
          </div>
          <Extrait texte={s.extrait} />
        </li>
      ))}
    </ol>
  );
}

/** Durée d'une vidéo, lue dans ses métadonnées seules : aucune image n'est chargée. */
function useDuree(url: string | null) {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    if (!url) return;
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () =>
      Number.isFinite(v.duration) && setTotal(v.duration);
    v.src = url.split("#")[0];
    return () => {
      v.onloadedmetadata = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [url]);
  return total;
}

/**
 * La vidéo de l'expert : un cadre neutre et un bouton de lecture.
 * Un appui lance la vraie vidéo, son coupé, à la minute citée.
 */
function Video({ source, lancer }: { source: Source; lancer: boolean }) {
  // O37 : un clic sur une citation ouvre la source ET lance la vidéo (`lancer`), avec le son.
  const [appui, setAppui] = useState(false);
  const lancee = appui || lancer;
  const [erreur, setErreur] = useState(false);
  const [sonCoupe, setSonCoupe] = useState(false);
  const lecteur = useRef<HTMLVideoElement>(null);
  const debut = secondes(source.minute);
  const total = useDuree(source.url);
  const part = total ? Math.min(100, Math.round((debut / total) * 100)) : null;
  const cadre =
    "mx-auto block aspect-[300/530] max-h-[52dvh] w-full max-w-[236px] rounded-md";

  // Le clic de l'utilisateur autorise le son. Si le navigateur refuse quand même,
  // la vidéo part son coupé et un bouton rend le son.
  useEffect(() => {
    const v = lecteur.current;
    if (!lancee || !v) return;
    v.muted = false;
    v.play().catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "NotAllowedError") {
        v.muted = true;
        setSonCoupe(true);
        v.play().catch(() => {});
      }
    });
  }, [lancee]);

  if (erreur || !source.url)
    return (
      <p className="rounded-md bg-haute-bg p-3.5 font-medium text-haute-text">
        La vidéo ne se charge pas. La procédure écrite reste dans la réponse.
      </p>
    );

  return (
    <figure>
      {lancee ? (
        <video
          ref={lecteur}
          src={source.url}
          controls
          playsInline
          onLoadedMetadata={(e) => {
            if (e.currentTarget.currentTime < debut - 0.5)
              e.currentTarget.currentTime = debut;
          }}
          onError={() => setErreur(true)}
          className={cn(
            cadre,
            // O38 : en plein écran la vidéo portrait reste entière (bandes noires), pas recadrée.
            "bg-ink object-cover [&:-webkit-full-screen]:max-h-none [&:-webkit-full-screen]:max-w-none [&:-webkit-full-screen]:object-contain [&:fullscreen]:max-h-none [&:fullscreen]:max-w-none [&:fullscreen]:object-contain",
          )}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAppui(true)}
          aria-label={`Lire la vidéo ${source.titre} à ${source.minute ?? "00:00"}`}
          className={cn(
            cadre,
            "group grid place-items-center bg-(--cadre) transition-colors duration-150 ease-hal hover:bg-line",
          )}
        >
          <span className="grid size-[54px] place-items-center rounded-full bg-ink text-surface transition-transform duration-150 ease-hal group-active:scale-[0.94]">
            <Play className="ml-1 size-6 fill-current" strokeWidth={0} />
          </span>
        </button>
      )}
      <figcaption className="mt-2.5 flex items-baseline justify-between gap-3">
        <strong className="font-semibold">{source.titre}</strong>
        <span className="shrink-0 text-teal-text">
          Ouverte à{" "}
          <span className="font-mono">{source.minute ?? "00:00"}</span>
        </span>
      </figcaption>
      {part !== null && total !== null && (
        <>
          <div
            role="img"
            aria-label={`Position ${source.minute ?? "00:00"} sur ${duree(total)}`}
            className="relative mt-2 h-1.5 rounded-full bg-line"
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-teal"
              style={{ width: `${part}%` }}
            />
            <span
              className="absolute top-1/2 -mt-2 -ml-2 size-4 rounded-full border-[3px] border-teal bg-surface"
              style={{ left: `${part}%` }}
            />
          </div>
          <p className="mt-1 flex justify-between font-mono text-xs text-muted-foreground">
            <span>{source.minute ?? "00:00"}</span>
            <span>{duree(total)}</span>
          </p>
        </>
      )}
      {source.extrait && (
        <blockquote className="mt-3 rounded-md bg-sunk px-3.5 py-3 text-pretty">
          <p className="mb-1 text-[13px] font-semibold text-muted-foreground">
            Ce que dit {source.auteur} à{" "}
            <span className="font-mono">{source.minute ?? "00:00"}</span>
          </p>
          « {source.extrait} »
        </blockquote>
      )}
      {lancee && sonCoupe && (
        <button
          type="button"
          onClick={() => {
            if (lecteur.current) lecteur.current.muted = false;
            setSonCoupe(false);
          }}
          className="mx-auto mt-2 flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-4 text-[15px] font-semibold transition-colors duration-150 ease-hal hover:bg-sunk"
        >
          Activer le son
        </button>
      )}
      <Note className="mt-2">
        Vidéo de {source.auteur}. La lecture part de la minute citée.
      </Note>
    </figure>
  );
}

function ContenuSource({
  source,
  fiche,
  texte,
  lancer,
}: SourceOuverte & { lancer: boolean }) {
  if (source.type === "video") return <Video source={source} lancer={lancer} />;

  if (source.type === "signalement") {
    return (
      <>
        {fiche?.transcription && (
          <blockquote className="mb-3 text-[17px] text-pretty">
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
                [
                  "Heure",
                  <span key="h" className="font-mono">
                    {heureCourte(fiche.heure)}
                  </span>,
                ],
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
              <p className="text-sm text-muted-foreground">
                Le {jourCourt(source.date)} à{" "}
                <span className="font-mono">{heureCourte(source.date)}</span>
              </p>
            )}
          </div>
        )}
        <Note className="mt-3">
          Note de {source.auteur}, transcrite sur notre machine puis validée par
          son auteur.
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
          className="mt-3 inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-4 font-semibold text-surface transition-colors duration-150 ease-hal hover:bg-ink-soft"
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

function cleDe(s: SourceOuverte | null) {
  return s ? `${s.source.id}-${s.source.minute ?? ""}-${s.source.url ?? ""}` : "";
}

/**
 * La source ouverte. Sur ordinateur : une colonne à droite, à côté de la réponse ;
 * sans choix, elle montre la vidéo de l'expert citée par l'écran.
 * Sur téléphone : une fenêtre par-dessus l'écran, seulement sur demande.
 */
export function PanneauSource() {
  const { ouverte, fermerSource, sourceDefaut } = useCoque();
  const large = useEcranLarge();
  const fenetre = useRef<HTMLDialogElement>(null);
  const colonne = useRef<HTMLElement>(null);
  const montree = ouverte ?? sourceDefaut;
  const avecColonne = !!montree && large;

  useEffect(() => {
    const d = fenetre.current;
    if (!d) return;
    if (ouverte && !large && !d.open) d.showModal();
    if ((!ouverte || large) && d.open) d.close();
  }, [ouverte, large]);

  // O30 : la colonne s'arrête 28 px au-dessus du dock (DESIGN.md, Layout), sous l'en-tête
  // comme une fois collée en haut.
  // Sa hauteur suit sa position à l'écran (--colonne-haut) ; le reste défile dans la colonne.
  useEffect(() => {
    const el = colonne.current;
    if (!avecColonne || !el) return;
    let image = 0;
    const caler = () => {
      image = 0;
      const haut = Math.max(0, Math.round(el.getBoundingClientRect().top));
      el.style.setProperty("--colonne-haut", `${haut}px`);
    };
    const demander = () => {
      if (!image) image = requestAnimationFrame(caler);
    };
    caler();
    window.addEventListener("scroll", demander, { passive: true });
    window.addEventListener("resize", demander);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener("scroll", demander);
      window.removeEventListener("resize", demander);
    };
  }, [avecColonne]);

  return (
    <>
      {/* Sans source, pas de colonne vide : le fil prend la largeur (Cadre). */}
      {/* Le dock passe devant la colonne : elle s'arrête au-dessus de lui et défile seule (O30, 1280 x 800). */}
      {montree && (
        <aside
          ref={colonne}
          aria-label="Source consultée"
          className="sticky top-5 hidden max-h-[calc(100dvh-var(--colonne-haut,20px)-var(--dock)-28px)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface p-[18px] min-[1100px]:block"
        >
          <p className="text-[13px] text-muted-foreground">Source ouverte</p>
          <div className="mt-0.5 mb-3 flex items-start justify-between gap-2">
            <h2 className="text-xl leading-tight font-bold">
              <Heures texte={montree.source.titre} />
            </h2>
            {ouverte && (
              <button
                type="button"
                aria-label="Fermer la source"
                onClick={fermerSource}
                className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-150 ease-hal hover:bg-sunk hover:text-ink"
              >
                <X className="size-5" aria-hidden />
              </button>
            )}
          </div>
          {large && (
            <ContenuSource
              key={cleDe(montree)}
              {...montree}
              lancer={!!ouverte}
            />
          )}
        </aside>
      )}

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
                className="min-w-0 flex-1 text-[17px] leading-tight font-bold"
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
              <ContenuSource key={cleDe(ouverte)} {...ouverte} lancer />
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
