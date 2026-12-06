"use client";

import { useEffect, useRef } from "react";
import { Check, Mic } from "lucide-react";

import { duree } from "@/components/hal/barre";
import type { BriefMetriques, BriefProbleme, Calcul, Gravite } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Un texte dont les heures (« 9h04 », « 11h30 ») passent en Fragment Mono :
 * une heure a la même forme partout, dans une carte comme dans une phrase.
 */
export function Heures({ texte }: { texte: string }) {
  const morceaux = texte.split(/(\b\d{1,2}h\d{2}\b)/g);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <span key={i} className="font-mono">
            {m}
          </span>
        ) : (
          m
        ),
      )}
    </>
  );
}

/**
 * Une ligne de mots et de chiffres (« Vidéo, à 00:10 », « Réponse au niveau 1 ») : les mots en
 * Instrument Sans, seuls les chiffres en mono. Le mono ne porte jamais une phrase (DESIGN.md, J21).
 */
export function Chiffres({ texte }: { texte: string }) {
  const morceaux = texte.split(/(\d[\d:/]*)/g);
  return (
    <>
      {morceaux.map((m, i) =>
        i % 2 === 1 ? (
          <span key={i} className="font-mono">
            {m}
          </span>
        ) : (
          m
        ),
      )}
    </>
  );
}

/**
 * Une réponse s'affiche au plus tôt après 700 ms, comme dans demander.ts : en rejoué,
 * l'état « en cours » ne clignote pas. En direct, l'appel dure plus : rien ne change.
 * Une erreur arrive tout de suite (J21).
 */
export function auMoins<T>(appel: Promise<T>, ms = 700): Promise<T> {
  return Promise.all([appel, new Promise((fin) => setTimeout(fin, ms))]).then(
    ([valeur]) => valeur,
  );
}

/** « 55 ms » ou « 16,4 s ». */
function dureeCalcul(ms: number) {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s`;
}

/** Ce que fait chaque modèle local (noms de docs/API.md, « Calcul ») : on voit qu'il y en a un par tâche (J21). */
const ROLES: Record<string, string> = {
  "whisper-small": "écoute",
  "bge-m3": "cherche",
  "ministral-3:14b": "rédige",
};

/**
 * Où la réponse a été calculée (O25) : sur notre machine, avec les modèles locaux
 * vraiment appelés et le rôle de chacun, en combien de temps.
 * Jamais « rien ne sort du site » (docs/API.md).
 */
export function BadgeCalcul({ calcul }: { calcul?: Calcul | null }) {
  if (!calcul) return null;
  return (
    <p className="mt-3 text-[13px] text-pretty text-muted-foreground">
      Calculé sur notre machine, un modèle par tâche :{" "}
      {calcul.modeles.map((m, i) => (
        <span key={m}>
          {i > 0 && ", "}
          <span className="font-mono">{m}</span>
          {ROLES[m] && ` ${ROLES[m]}`}
        </span>
      ))}{" "}
      · <span className="font-mono">{dureeCalcul(calcul.duree_ms)}</span> ·
      aucune IA externe
    </p>
  );
}

/** Les mots exacts du passage cité (O25), sous sa source : le jury vérifie sans ouvrir la vidéo. */
export function Extrait({ texte }: { texte?: string | null }) {
  if (!texte) return null;
  return (
    <p className="mt-1.5 px-1 text-sm text-pretty text-muted-foreground [overflow-wrap:anywhere]">
      « {texte} »
    </p>
  );
}

/**
 * Le fil d'un écran : les messages de l'agent à droite, les réponses d'Écho en cartes plates.
 * Un message qui arrive est amené à l'écran, au-dessus du dock.
 */
export function Fil({
  nombre,
  children,
  className,
}: {
  /** Nombre de messages : quand il grandit, le dernier est amené à l'écran. */
  nombre: number;
  children: React.ReactNode;
  className?: string;
}) {
  const fil = useRef<HTMLDivElement>(null);
  const precedent = useRef(nombre);

  useEffect(() => {
    const plus = nombre > precedent.current;
    precedent.current = nombre;
    if (!plus) return;
    const doux = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    fil.current?.lastElementChild?.scrollIntoView({
      block: "nearest",
      behavior: doux ? "smooth" : "auto",
    });
  }, [nombre]);

  return (
    <div
      ref={fil}
      aria-live="polite"
      className={cn("fil flex flex-col gap-3.5", className)}
    >
      {children}
    </div>
  );
}

/** Ce que l'agent a dit ou écrit : bulle d'encre, à droite. */
export function MessageAgent({
  children,
  voix,
  etiquette,
  photo,
}: {
  children?: React.ReactNode;
  /** Note vocale : qui parle, et combien de temps. */
  voix?: { qui: string; ms: number };
  /** Petite ligne au-dessus du texte, par exemple « Note de démo de Léna ». */
  etiquette?: string;
  photo?: string | null;
}) {
  return (
    // La bulle prend l'ardoise des boutons et du micro : une seule couleur pour tout plein (J21, version B de Josué).
    <div className="entree max-w-[88%] self-end [overflow-wrap:anywhere] rounded-[18px_18px_6px_18px] bg-teal-text px-3.5 py-3 text-surface">
      {etiquette && (
        <p className="mb-1 text-[13px] font-semibold text-surface/80">
          {etiquette}
        </p>
      )}
      {voix && (
        <p className="mb-1 flex items-center gap-2 text-[13px] text-surface/80">
          <Mic className="size-4 shrink-0" aria-hidden />
          <span className="font-semibold text-surface">{voix.qui}</span>
          <span className="font-mono tabular-nums">{duree(voix.ms)}</span>
        </p>
      )}
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt="Photo jointe à la note"
          className="mb-2 size-20 rounded-md object-cover"
        />
      )}
      {children && <p className="text-pretty">{children}</p>}
    </div>
  );
}

/** Ce qu'Écho répond : une carte plate, jamais une bulle. */
export function CarteEcho({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // Un mot très long passe à la ligne au lieu de sortir de la carte.
        "entree min-w-0 rounded-lg border border-line bg-surface p-4 [overflow-wrap:anywhere]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Une demande est en route. */
export function EnAttente({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="status"
      className="entree flex items-center gap-2.5 p-1 text-sm text-muted-foreground"
    >
      <span aria-hidden className="bat size-2 rounded-full bg-teal" />
      {children}
    </p>
  );
}

/** Petite note sous un contenu. */
export function Note({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("text-sm text-pretty text-muted-foreground", className)}>
      {children}
    </p>
  );
}

/** Une action faite : coche et phrase. */
export function Fait({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 font-semibold text-pretty">
      <Check className="mt-0.5 size-5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

const GRAVITES: Record<Gravite, { mot: string; classe: string }> = {
  haute: { mot: "Gravité haute", classe: "bg-haute-bg text-haute-text" },
  moyenne: {
    mot: "Gravité moyenne",
    classe: "bg-moyenne-bg text-moyenne-text",
  },
  basse: { mot: "Gravité basse", classe: "bg-sunk text-ink" },
};

const PASTILLE =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-[3px] text-[13px] font-semibold";

/** Gravité : toujours le mot avec la couleur. La couleur vive sert à la gravité haute. */
export function PastilleGravite({
  gravite,
  surFondCreux = false,
}: {
  gravite: Gravite | "" | "regle" | "reparation";
  /** Sur une carte en creux, la pastille neutre prend le fond clair. */
  surFondCreux?: boolean;
}) {
  const neutre = surFondCreux ? "bg-surface text-ink" : "bg-sunk text-ink";
  if (gravite === "regle")
    return (
      <span className={cn(PASTILLE, neutre)}>
        <Check className="size-[15px]" aria-hidden />
        Réglé
      </span>
    );
  if (gravite === "reparation")
    return <span className={cn(PASTILLE, neutre)}>Réparation</span>;
  if (gravite === "")
    return <span className={cn(PASTILLE, neutre)}>Gravité à choisir</span>;
  const { mot, classe } = GRAVITES[gravite];
  return (
    <span
      className={cn(
        PASTILLE,
        classe,
        gravite === "basse" && surFondCreux && neutre,
      )}
    >
      {mot}
    </span>
  );
}

/** Compteur à côté d'un titre. À zéro, il reste gris : rien à signaler, pas de bleu (J21). */
export function Compteur({ children }: { children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-grid h-[26px] min-w-[26px] place-items-center rounded-full px-[7px] font-mono text-[13px] leading-none",
        children === 0
          ? "border border-line bg-sunk text-muted-foreground"
          : "bg-teal-text text-surface",
      )}
    >
      {children}
    </span>
  );
}

/** Liste « libellé, valeur » d'une fiche, sur deux colonnes. */
export function Champs({
  lignes,
  className,
}: {
  lignes: [string, React.ReactNode][];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-line pt-3",
        className,
      )}
    >
      {lignes.map(([libelle, valeur]) => (
        <div key={libelle} className="min-w-0">
          <dt className="text-[13px] text-muted-foreground">{libelle}</dt>
          <dd className="font-medium [overflow-wrap:anywhere]">{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Pastille cliquable : question d'exemple, personne, niveau. */
export function Puce({
  children,
  active,
  question = false,
  className,
  ...props
}: React.ComponentProps<"button"> & {
  /** Choix courant d'un groupe (aria-pressed). */
  active?: boolean;
  /** Question d'exemple : texte à gauche, sur plusieurs lignes. */
  question?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        // Recette de .chip (V2-4) : pilule claire, bordure fine ; choisie, elle passe au bleu profond.
        // Un appui se sent : la puce rétrécit à 97 % (J21).
        "min-h-11 border border-line bg-surface px-3.5 text-[15px] font-medium transition duration-150 ease-hal hover:bg-sunk active:scale-[0.97] disabled:opacity-50 motion-reduce:active:scale-100",
        question ? "rounded-lg py-2.5 text-left leading-[1.3]" : "rounded-full",
        active &&
          "border-teal-text bg-teal-text text-surface hover:bg-(--teal-hover)",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** « Rame 63B, porte » : le titre d'une fiche. */
export function titreFiche(materiel: string, organe: string) {
  if (!materiel) return organe || "Fiche à compléter";
  if (!organe) return materiel;
  return `${materiel}, ${organe.charAt(0).toLowerCase()}${organe.slice(1)}`;
}

/** Le lieu tel que dicté, avec une majuscule : « gare de Lyon » et « Gare de Lyon » s'écrivent pareil (J21). */
export function lieuAffiche(lieu: string) {
  return lieu.charAt(0).toUpperCase() + lieu.slice(1);
}

/**
 * Le lieu sur une carte de la Relève : la gare est déjà dans le titre de la page,
 * la carte garde la voie. « gare de Lyon, voie 11 » et « voie 11 » s'écrivent pareil (J21).
 */
export function lieuCourt(lieu: string) {
  return lieuAffiche(lieu.replace(/^.*?,\s*(?=voie\b)/i, ""));
}

/**
 * « Problème qui revient : porte de la voie 11, 7 fois cette semaine. »
 * Moins de chiffres que la phrase du serveur (« 7 fois en 7 jours ») ; la ligne du dessus
 * dit déjà « Cette semaine » pour la même période (J21). Sans correspondance : la phrase du serveur.
 */
export function alerteCourte(metriques: BriefMetriques) {
  const { alerte, detail } = metriques;
  if (!alerte) return null;
  const r = detail.recurrents.find((x) =>
    alerte.includes(`${x.lieu}, ${x.nombre} fois`),
  );
  if (!r) return alerte;
  const lieu = r.lieu.replace(/^.*?,\s*(?=voie\b)/i, "");
  const ou = /^voie\b/i.test(lieu) ? ` de la ${lieu}` : `, ${lieu}`;
  return `Problème qui revient : ${r.organe.toLowerCase()}${ou}, ${r.nombre} fois cette semaine.`;
}

const RANG_GRAVITE: Record<Gravite, number> = {
  haute: 0,
  moyenne: 1,
  basse: 2,
};

/**
 * Ordre des problèmes : la gravité d'abord, puis le premier signalement en tête.
 * Le brief se lit comme la journée : Léna à 9h04 avant Inès à 11h30 (J21).
 */
export function ordreRecit(problemes: BriefProbleme[]) {
  return [...problemes].sort(
    (a, b) =>
      (RANG_GRAVITE[a.fiche.gravite] ?? 3) -
        (RANG_GRAVITE[b.fiche.gravite] ?? 3) ||
      Date.parse(a.fiche.heure) - Date.parse(b.fiche.heure),
  );
}

/** « 05/12 » à partir d'une date ISO, en heure de Paris. */
export function jourCourt(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Europe/Paris",
  }).format(new Date(iso));
}
