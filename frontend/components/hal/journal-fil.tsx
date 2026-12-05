"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  Pencil,
  Square,
  X,
} from "lucide-react";

import { voieDe } from "@/components/hal/plan-voies";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  createReport,
  transcribeAudio,
  transcribeText,
  type ChampLuSurPhoto,
  type FicheBrouillon,
  type Gravite,
  type TranscrireResponse,
} from "@/lib/api";
import { heureCourte, type Fiche } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

const DUREE_MAX = 20;
const PHOTO_MAX = 10 * 1024 * 1024;

const GRAVITES: {
  valeur: Gravite;
  mot: string;
  barres: 1 | 2 | 3;
  texte: string;
  choisi: string;
}[] = [
  {
    valeur: "basse",
    mot: "Info",
    barres: 1,
    texte: "text-muted-foreground",
    choisi: "text-on-surface",
  },
  {
    valeur: "moyenne",
    mot: "À surveiller",
    barres: 2,
    texte: "text-warning",
    choisi: "text-warning",
  },
  {
    valeur: "haute",
    mot: "Grave",
    barres: 3,
    texte: "text-danger",
    choisi: "text-danger",
  },
];

type Photo = { url: string; fichier: File };

/** Une note du jour : sa fiche enregistrée, et sa photo s'il y en a une. */
type Note = {
  cle: string;
  photo: string | null;
  fiche: Fiche;
};

/** La note en cours : elle part, puis la fiche proposée attend la validation. */
type EnCours =
  | { etape: "envoi"; photo: Photo | null }
  | {
      etape: "brouillon";
      /** Les mots de l'agent : jamais affichés, rendus à la barre s'il annule. */
      texte: string;
      photo: Photo | null;
      fiche: FicheBrouillon;
      /** Champs que l'app a lus sur la photo seule : l'agent les confirme. */
      luSurPhoto: ChampLuSurPhoto[];
      /** Inscriptions lues sur la photo, par exemple « RAME 63B ». */
      textePhoto: string;
    };

const PHOTO_REFUSEE =
  "Photo illisible ou trop lourde (10 Mo au plus). Reprenez-la, ou retirez-la.";

function photoRefusee(e: unknown) {
  return e instanceof ApiError && e.code === "PHOTO_ILLISIBLE";
}

/** « sig_7e1b0c5a2f93 » devient « 2F93 » : le numéro court de la fiche. */
function numero(id: string) {
  return id.slice(-4).toUpperCase();
}

function deuxChiffres(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * Journal : l'agent parle, écrit ou photographie. Ses mots ne s'affichent pas :
 * la page montre la fiche qui en sort, et le plan des voies réagit.
 */
export function JournalFil({
  auteur,
  poste,
  lieu,
  destinataire,
  secteurParDefaut,
  notesInitiales,
}: {
  auteur: string;
  poste: string;
  lieu: string;
  /** Qui reçoit les notes : l'équipe du service suivant. */
  destinataire: string;
  secteurParDefaut: string;
  notesInitiales: Fiche[];
}) {
  // La fiche la plus récente est en bas, près de la barre de saisie.
  const [notes, setNotes] = useState<Note[]>(() =>
    [...notesInitiales]
      .sort((a, b) => new Date(a.heure).getTime() - new Date(b.heure).getTime())
      .map((fiche, i) => ({
        cle: `debut-${i}`,
        photo: fiche.photo_url ?? null,
        fiche,
      })),
  );
  const [enCours, setEnCours] = useState<EnCours | null>(null);
  const [ecoute, setEcoute] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [nouvelle, setNouvelle] = useState<string | null>(null);
  const [choix, setChoix] = useState<string | null>(null);
  const [hauteurSaisie, setHauteurSaisie] = useState(60);
  const compteur = useRef(0);
  const premierRendu = useRef(true);
  const saisie = useRef<HTMLFormElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);

  const graves = notes.filter((n) => n.fiche.gravite === "haute").length;
  // La fiche courante s'affiche en entier ; les autres tiennent sur une ligne.
  // Pendant une note, toutes se replient : la fiche proposée prend la place.
  const courante = enCours
    ? null
    : (choix ?? notes[notes.length - 1]?.cle ?? null);
  // La plus récente en haut, juste sous l'onde.
  const ordre = [...notes].reverse();
  const premierExemple = ordre.findIndex((n) => n.cle.startsWith("debut-"));
  const saisieVisible = enCours === null;
  const texteSaisi = brouillon.trim();

  // La coche de la nouvelle fiche s'efface après 1,8 s.
  useEffect(() => {
    if (!nouvelle) return;
    const t = setTimeout(() => setNouvelle(null), 1800);
    return () => clearTimeout(t);
  }, [nouvelle]);

  // Le fil garde la place de la barre de saisie, même quand elle grandit.
  useEffect(() => {
    const barre = saisie.current;
    if (!barre) return;
    const observateur = new ResizeObserver(() =>
      setHauteurSaisie(barre.offsetHeight),
    );
    observateur.observe(barre);
    return () => observateur.disconnect();
  }, [saisieVisible]);

  // Un texte remis dans la barre (annulation, erreur) retrouve sa hauteur.
  useLayoutEffect(() => {
    if (saisieVisible && champ.current) ajusterHauteur(champ.current);
  }, [saisieVisible]);

  // Une note qui part, une fiche qui arrive : la page remonte sous l'onde.
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    const doux = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: doux ? "smooth" : "auto" });
  }, [notes.length, enCours?.etape]);

  // Une note écrite garde les mots de l'agent ; une note vocale prend sa transcription.
  function recevoir(
    r: TranscrireResponse,
    jointe: Photo | null,
    ecrit: string | null,
  ) {
    setEnCours({
      etape: "brouillon",
      texte: ecrit ?? r.transcription,
      photo: jointe,
      fiche: { ...r.fiche, secteur: r.fiche.secteur || secteurParDefaut },
      luSurPhoto: r.lu_sur_photo ?? [],
      textePhoto: r.texte_photo ?? "",
    });
  }

  async function envoyerTexte(texte: string) {
    const jointe = photo;
    setBrouillon("");
    setPhoto(null);
    setErreur(null);
    setEnCours({ etape: "envoi", photo: jointe });
    try {
      recevoir(
        await transcribeText({ texte, auteur }, jointe?.fichier),
        jointe,
        texte,
      );
    } catch (e) {
      setEnCours(null);
      setBrouillon(texte);
      setPhoto(jointe);
      setErreur(
        photoRefusee(e)
          ? PHOTO_REFUSEE
          : "Connexion perdue. Votre note est gardée ici. Réessayez.",
      );
    }
  }

  async function envoyerAudio(audio: Blob) {
    const jointe = photo;
    setEcoute(false);
    setPhoto(null);
    setErreur(null);
    setEnCours({ etape: "envoi", photo: jointe });
    try {
      recevoir(
        await transcribeAudio(audio, auteur, "note.webm", jointe?.fichier),
        jointe,
        null,
      );
    } catch (e) {
      setEnCours(null);
      setPhoto(jointe);
      setErreur(
        photoRefusee(e)
          ? PHOTO_REFUSEE
          : "Le son n'est pas clair. Réessayez, ou écrivez.",
      );
    }
  }

  async function valider() {
    if (enCours?.etape !== "brouillon") return;
    const { fiche, photo: jointe } = enCours;
    if (!fiche.gravite) {
      setErreur("Choisissez la gravité.");
      return;
    }
    setErreur(null);
    setEnvoi(true);
    try {
      const { fiche: enregistree } = await createReport(
        { ...fiche, gravite: fiche.gravite },
        jointe?.fichier,
      );
      compteur.current += 1;
      const cle = `note-${compteur.current}`;
      setNotes((n) => [
        ...n,
        {
          cle,
          // La photo déjà à l'écran reste affichée ; sinon, celle gardée par le serveur.
          photo: jointe?.url ?? enregistree.photo_url ?? null,
          fiche: enregistree,
        },
      ]);
      setNouvelle(cle);
      setChoix(cle);
      setEnCours(null);
    } catch (e) {
      setErreur(
        photoRefusee(e)
          ? PHOTO_REFUSEE
          : e instanceof ApiError && e.code === "CHAMP_MANQUANT"
            ? e.message
            : "L'envoi a échoué. Votre note est gardée. Réessayez.",
      );
    } finally {
      setEnvoi(false);
    }
  }

  // Annuler ne perd rien : le texte et la photo reviennent dans la barre.
  function annuler() {
    if (enCours?.etape === "brouillon") {
      setBrouillon(enCours.texte);
      setPhoto(enCours.photo);
    }
    setErreur(null);
    setEnCours(null);
  }

  function joindrePhoto(fichier: File | undefined) {
    if (!fichier) return;
    if (fichier.size > PHOTO_MAX) {
      setErreur("Photo illisible ou trop lourde (10 Mo au plus). Reprenez-la.");
      return;
    }
    setErreur(null);
    setPhoto((ancienne) => {
      if (ancienne) URL.revokeObjectURL(ancienne.url);
      return { url: URL.createObjectURL(fichier), fichier };
    });
  }

  function retirerPhoto() {
    setPhoto((ancienne) => {
      if (ancienne) URL.revokeObjectURL(ancienne.url);
      return null;
    });
  }

  return (
    <div
      className="flex flex-1 flex-col"
      style={{
        paddingBottom: saisieVisible ? Math.max(0, hauteurSaisie - 8) : 0,
      }}
    >
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl leading-[1.2] font-semibold tracking-[-0.04em]">
          Émettre
        </h1>
        <p className="text-sm text-muted-foreground">
          {auteur}
          <span className="hidden md:inline"> · {poste}</span> · {lieu}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {notes.length} {notes.length > 1 ? "notes" : "note"} pour{" "}
          {destinataire}
          {graves > 0 && (
            <span className="text-danger">
              {" "}
              · {graves} {graves > 1 ? "graves" : "grave"}
            </span>
          )}
        </p>
      </header>

      {/* Le fil de relais : chaque information y est accrochée par un point, sans boîte. */}
      <div className="relative mt-8 pl-7">
        <span
          aria-hidden
          className="absolute top-2 bottom-4 left-[7px] w-px bg-border"
        />
        <ol aria-label="Notes du jour" className="flex flex-col">
          {notes.length === 0 && !enCours && (
            <li className="relative flex flex-col gap-1 py-3">
              <Point couleur="bg-outline" />
              <p className="font-semibold">Aucune note aujourd&apos;hui.</p>
              <p className="text-pretty text-muted-foreground">
                Parlez, écrivez ou prenez une photo. La note devient une fiche.
              </p>
            </li>
          )}
          {enCours && (
            <li className="relative pb-6 animate-in fade-in slide-in-from-top-2 duration-250 ease-hal">
              <Point
                couleur="bg-on-surface"
                className={cn(
                  "top-[7px]",
                  enCours.etape === "envoi" && "animate-pulse",
                )}
              />
              {enCours.etape === "envoi" ? (
                <MiseEnFiche photo={enCours.photo?.url ?? null} />
              ) : (
                <FicheProposee
                  fiche={enCours.fiche}
                  photo={enCours.photo?.url ?? null}
                  luSurPhoto={enCours.luSurPhoto}
                  textePhoto={enCours.textePhoto}
                  erreur={erreur}
                  envoi={envoi}
                  onChange={(fiche) => setEnCours({ ...enCours, fiche })}
                  onValider={valider}
                  onAnnuler={annuler}
                />
              )}
            </li>
          )}
          {ordre.map((e, i) => (
            <Fragment key={e.cle}>
              {i === premierExemple && (
                <li className="pt-4 pb-1 text-sm text-muted-foreground">
                  Notes de ce matin : exemples, données simulées.
                </li>
              )}
              {e.cle === courante ? (
                <li className="relative pb-8 animate-in fade-in duration-250 ease-hal">
                  <Point
                    couleur={couleurDe(e.fiche.gravite)}
                    className="top-[7px]"
                  />
                  <RelaisOuvert
                    fiche={e.fiche}
                    photo={e.photo}
                    nouvelle={e.cle === nouvelle}
                    destinataire={destinataire}
                  />
                </li>
              ) : (
                <li className="relative">
                  <Point
                    couleur={couleurDe(e.fiche.gravite)}
                    className="top-[19px]"
                  />
                  <RelaisLigne
                    fiche={e.fiche}
                    destinataire={destinataire}
                    onOuvrir={() => setChoix(e.cle)}
                  />
                </li>
              )}
            </Fragment>
          ))}
        </ol>
      </div>
      <p role="status" className="sr-only">
        {nouvelle ? "Fiche enregistrée." : ""}
      </p>

      {saisieVisible && (
        <form
          ref={saisie}
          onSubmit={(e) => {
            e.preventDefault();
            if (texteSaisi) envoyerTexte(texteSaisi);
          }}
          className="verre-carte fixed inset-x-2 bottom-[calc(74px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[664px] rounded-[28px] md:max-w-[616px] p-1.5 ring-1 ring-border transition-shadow duration-150 ease-hal has-[textarea:focus-visible]:ring-muted-foreground md:bottom-6"
        >
          {erreur && (
            <p role="alert" className="px-3 pt-2 pb-1 text-sm text-danger">
              {erreur}
            </p>
          )}
          {photo && (
            <div className="flex items-center gap-3 p-1.5 pb-2.5">
              <span className="relative shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt="Photo à joindre à la note"
                  className="size-16 rounded-md object-cover ring-1 ring-border"
                />
                <button
                  type="button"
                  aria-label="Retirer la photo"
                  onClick={retirerPhoto}
                  className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-on-surface text-surface transition-transform duration-100 ease-out before:absolute before:-inset-2.5 before:content-[''] active:scale-[0.94]"
                >
                  <X className="size-4" strokeWidth={2.5} aria-hidden />
                </button>
              </span>
              <p className="text-sm text-pretty text-muted-foreground">
                Photographiez le matériel, pas les personnes.
              </p>
            </div>
          )}
          {ecoute ? (
            <Ecoute
              onAudio={envoyerAudio}
              onAnnuler={() => setEcoute(false)}
              onMicroBloque={() => {
                setEcoute(false);
                setErreur(
                  "Le micro est bloqué. Écrivez votre note, ou autorisez-le dans les réglages.",
                );
              }}
            />
          ) : (
            <div className="flex items-end gap-1.5">
              <label className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-on-surface/80 transition-[background-color,transform] duration-100 ease-out hover:bg-muted active:scale-[0.94] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    joindrePhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <Camera className="size-[22px]" strokeWidth={1.8} aria-hidden />
                <span className="sr-only">
                  {photo ? "Changer la photo" : "Joindre une photo"}
                </span>
              </label>
              <label htmlFor="saisie-note" className="sr-only">
                Note écrite
              </label>
              <textarea
                id="saisie-note"
                ref={champ}
                rows={1}
                value={brouillon}
                onChange={(e) => {
                  setBrouillon(e.target.value);
                  ajusterHauteur(e.target);
                }}
                onKeyDown={(e) => {
                  // Sur ordinateur, Entrée envoie ; Maj + Entrée passe à la ligne.
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    window.matchMedia("(pointer: fine)").matches
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Écrire une note"
                className="h-12 max-h-[120px] min-w-0 flex-1 resize-none bg-transparent py-3 leading-6 text-on-surface outline-none placeholder:text-muted-foreground"
              />
              {texteSaisi ? (
                <button
                  type="submit"
                  aria-label="Envoyer"
                  className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-[background-color,transform] duration-100 ease-out hover:bg-primary-hover active:scale-[0.94]"
                >
                  <ArrowUp
                    className="size-[22px]"
                    strokeWidth={2.4}
                    aria-hidden
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setErreur(null);
                    setEcoute(true);
                  }}
                  className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-primary pr-5 pl-4 font-semibold text-on-primary transition-[background-color,transform] duration-100 ease-out hover:bg-primary-hover active:scale-[0.97]"
                >
                  <AudioLines
                    className="size-5"
                    strokeWidth={2.2}
                    aria-hidden
                  />
                  Parler
                </button>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  );
}

function ajusterHauteur(champ: HTMLTextAreaElement) {
  champ.style.height = "auto";
  champ.style.height = `${Math.min(120, champ.scrollHeight)}px`;
}

/** Gravité en trois barres : une pour « info », trois pour « grave ». Jamais la couleur seule. */
function Barres({
  niveau,
  className,
}: {
  niveau: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 14 12"
      width="14"
      height="12"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={i * 5}
          y={8 - i * 4}
          width="4"
          height={4 + i * 4}
          rx="1"
          fill="currentColor"
          opacity={i < niveau ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}

/** La photo jointe à la note, en vignette dans sa fiche. */
function Vignette({ photo }: { photo: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photo}
      alt="Photo jointe à la note"
      // Photo absente du serveur (mode rejoué) : la fiche reste lisible sans elle.
      onError={(e) => e.currentTarget.remove()}
      className="size-16 shrink-0 rounded-md object-cover ring-1 ring-border"
    />
  );
}

/** Qui a donné l'information, et à qui elle va. */
function Relais({ de, vers }: { de: string; vers: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="truncate">{de}</span>
      <ArrowRight className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
      <span className="sr-only">pour</span>
      <span className="truncate">{vers}</span>
    </span>
  );
}

const POINT: Record<Gravite, string> = {
  haute: "bg-danger",
  moyenne: "bg-warning",
  basse: "bg-muted-foreground",
};

function couleurDe(g: Gravite) {
  return POINT[g] ?? POINT.basse;
}

/** Le point qui accroche une fiche au fil. Le contour noir coupe le fil autour de lui. */
function Point({
  couleur,
  className,
}: {
  couleur: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute -left-[26px] size-[11px] rounded-full ring-4 ring-background",
        couleur,
        className,
      )}
    />
  );
}

/** Une information passée : titre et barres de gravité, puis le relais et l'heure. Un appui l'ouvre. */
function RelaisLigne({
  fiche,
  destinataire,
  onOuvrir,
}: {
  fiche: Fiche;
  destinataire: string;
  onOuvrir: () => void;
}) {
  const g = GRAVITES.find((x) => x.valeur === fiche.gravite) ?? GRAVITES[0];
  return (
    <button
      type="button"
      onClick={onOuvrir}
      className="group flex w-full flex-col gap-0.5 py-3 text-left"
    >
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1 truncate font-semibold transition-colors duration-150 ease-hal group-hover:text-primary-hover">
          {fiche.materiel} · {fiche.organe}
        </span>
        <span className="sr-only">, {g.mot}</span>
        <Barres niveau={g.barres} className={g.texte} />
      </span>
      <span className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <Relais de={fiche.auteur || "Équipe"} vers={destinataire} />
        <span className="shrink-0 font-mono tabular-nums">
          {heureCourte(fiche.heure)}
        </span>
      </span>
    </button>
  );
}

/** L'information du moment, en entier : gravité, titre, description, puis le relais et les données. */
function RelaisOuvert({
  fiche,
  photo,
  nouvelle,
  destinataire,
}: {
  fiche: Fiche;
  photo: string | null;
  nouvelle: boolean;
  destinataire: string;
}) {
  const g = GRAVITES.find((x) => x.valeur === fiche.gravite) ?? GRAVITES[0];
  const voie = voieDe(fiche.lieu);
  return (
    <article className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between gap-3">
        <p
          className={cn(
            "flex items-center gap-2 text-sm font-semibold",
            g.texte,
          )}
        >
          <Barres niveau={g.barres} />
          {g.mot}
        </p>
        {nouvelle && (
          <span className="vu" role="img" aria-label="Enregistré">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 className="text-xl leading-tight font-semibold tracking-[-0.02em]">
            {fiche.materiel} · {fiche.organe}
          </h2>
          <p className="text-pretty text-on-surface/75">{fiche.description}</p>
        </div>
        {photo && <Vignette photo={photo} />}
      </div>
      <p className="flex items-center justify-between gap-3 pt-1 text-sm text-muted-foreground">
        <Relais de={fiche.auteur || "Équipe"} vers={destinataire} />
        <span className="shrink-0 font-mono tabular-nums">
          {voie ? `V${voie} · ` : ""}
          {heureCourte(fiche.heure)} · {numero(fiche.id)}
        </span>
      </p>
    </article>
  );
}

/** La note part : l'information se prépare, à la forme de celle qui arrive. */
function MiseEnFiche({ photo }: { photo: string | null }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <p className="flex h-6 items-center gap-2 text-sm font-semibold text-muted-foreground">
        <Barres niveau={3} className="barres-attente" />
        Mise en fiche
      </p>
      <div className="flex items-start gap-4">
        <div className="flex flex-1 flex-col gap-2.5" aria-hidden>
          <span className="h-4 w-2/5 animate-pulse rounded-sm bg-muted" />
          <span className="h-4 w-4/5 animate-pulse rounded-sm bg-muted" />
          <span className="h-4 w-3/5 animate-pulse rounded-sm bg-muted" />
        </div>
        {photo && <Vignette photo={photo} />}
      </div>
    </div>
  );
}

const CHAMPS: {
  cle: "materiel" | "organe" | "lieu" | "description";
  libelle: string;
}[] = [
  { cle: "materiel", libelle: "Matériel" },
  { cle: "organe", libelle: "Organe" },
  { cle: "lieu", libelle: "Lieu" },
  { cle: "description", libelle: "Problème" },
];

/** La fiche proposée : l'agent relit, corrige sur place, choisit la gravité, valide. */
function FicheProposee({
  fiche,
  photo,
  luSurPhoto,
  textePhoto,
  erreur,
  envoi,
  onChange,
  onValider,
  onAnnuler,
}: {
  fiche: FicheBrouillon;
  photo: string | null;
  luSurPhoto: ChampLuSurPhoto[];
  textePhoto: string;
  erreur: string | null;
  envoi: boolean;
  onChange: (f: FicheBrouillon) => void;
  onValider: () => void;
  onAnnuler: () => void;
}) {
  const [correction, setCorrection] = useState(false);
  const champ =
    "w-full rounded-sm bg-muted px-2.5 text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <section aria-label="Fiche proposée" className="flex flex-col">
      <div className="flex h-6 items-center justify-between gap-3 mb-2">
        <h2 className="text-sm font-semibold">Fiche proposée</h2>
        <p className="text-sm text-muted-foreground">À valider</p>
      </div>

      <div className="border-t">
        {CHAMPS.map(({ cle, libelle }) => (
          <div
            key={cle}
            className={cn(
              "grid grid-cols-[84px_1fr] gap-3 border-b",
              correction ? "items-center py-1.5" : "items-baseline py-2.5",
            )}
          >
            {correction ? (
              <>
                <label
                  htmlFor={`fiche-${cle}`}
                  className="text-sm text-muted-foreground"
                >
                  {libelle}
                </label>
                {cle === "description" ? (
                  <textarea
                    id={`fiche-${cle}`}
                    rows={3}
                    value={fiche[cle]}
                    onChange={(e) =>
                      onChange({ ...fiche, [cle]: e.target.value })
                    }
                    className={cn(champ, "resize-none py-2.5 leading-6")}
                  />
                ) : (
                  <input
                    id={`fiche-${cle}`}
                    value={fiche[cle]}
                    onChange={(e) =>
                      onChange({ ...fiche, [cle]: e.target.value })
                    }
                    className={cn(champ, "h-11")}
                  />
                )}
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{libelle}</p>
                <div className="flex flex-col gap-0.5">
                  <p className="text-pretty">
                    {fiche[cle] || (
                      <span className="text-muted-foreground">À compléter</span>
                    )}
                  </p>
                  {(luSurPhoto as string[]).includes(cle) && (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Camera className="size-3.5 shrink-0" aria-hidden />
                      Lu sur la photo, à confirmer
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        {photo && (
          <div className="grid grid-cols-[84px_1fr] items-center gap-3 border-b py-2.5">
            <p className="text-sm text-muted-foreground">Photo</p>
            <Vignette photo={photo} />
          </div>
        )}
        {textePhoto && (
          <div className="grid grid-cols-[84px_1fr] items-baseline gap-3 border-b py-2.5">
            <p className="text-sm text-muted-foreground">Sur la photo</p>
            <p className="font-mono text-sm">{textePhoto}</p>
          </div>
        )}
        <div className="grid grid-cols-[84px_1fr] items-baseline gap-3 py-2.5">
          <p className="text-sm text-muted-foreground">Heure</p>
          <p className="font-mono text-sm tabular-nums">
            {fiche.heure ? heureCourte(fiche.heure) : "À compléter"}
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-labelledby="fiche-gravite"
        className="flex flex-col gap-2 border-t pt-2.5 pb-4"
      >
        <p id="fiche-gravite" className="text-sm text-muted-foreground">
          Gravité
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {GRAVITES.map((g) => {
            const choisi = fiche.gravite === g.valeur;
            return (
              <button
                key={g.valeur}
                type="button"
                aria-pressed={choisi}
                onClick={() => onChange({ ...fiche, gravite: g.valeur })}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-1.5 rounded-sm text-sm ring-1 ring-inset transition-[background-color,color,transform] duration-100 ease-out active:scale-[0.97]",
                  choisi
                    ? cn("bg-muted font-semibold ring-current", g.choisi)
                    : "text-muted-foreground ring-border hover:text-on-surface",
                )}
              >
                <Barres niveau={g.barres} />
                {g.mot}
              </button>
            );
          })}
        </div>
        {erreur && (
          <p role="alert" className="text-sm text-danger">
            {erreur}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5 border-t pt-4">
        <Button
          className="h-13 w-full rounded-full active:scale-[0.98]"
          disabled={envoi}
          onClick={onValider}
        >
          <Check className="size-5" strokeWidth={2.5} aria-hidden />
          Valider la fiche
        </Button>
        <div className="flex gap-1.5">
          <Button
            variant="ghost"
            className="flex-1 rounded-full"
            onClick={() => setCorrection((c) => !c)}
          >
            <Pencil className="size-[18px]" aria-hidden />
            {correction ? "Terminer" : "Corriger"}
          </Button>
          <Button
            variant="ghost"
            className="flex-1 rounded-full text-muted-foreground"
            onClick={onAnnuler}
          >
            Annuler
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Écoute, dans la barre de saisie : le micro enregistre 20 s au plus, les barres suivent la voix. */
function Ecoute({
  onAudio,
  onAnnuler,
  onMicroBloque,
}: {
  onAudio: (audio: Blob) => void;
  onAnnuler: () => void;
  onMicroBloque: () => void;
}) {
  const [secondes, setSecondes] = useState(0);
  const [pret, setPret] = useState(false);
  const enregistreur = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const annule = useRef(false);
  const niveau = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let flux: MediaStream | null = null;
    let contexte: AudioContext | null = null;
    let image = 0;
    let actif = true;
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!actif) return flux.getTracks().forEach((p) => p.stop());
        const r = new MediaRecorder(flux);
        r.ondataavailable = (e) =>
          e.data.size > 0 && morceaux.current.push(e.data);
        r.onstop = () => {
          flux?.getTracks().forEach((p) => p.stop());
          if (!annule.current)
            onAudio(new Blob(morceaux.current, { type: r.mimeType }));
        };
        r.start();
        enregistreur.current = r;
        setPret(true);

        // Les barres suivent le niveau du micro : l'agent voit qu'il est entendu.
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          contexte = new AudioContext();
          const analyseur = contexte.createAnalyser();
          analyseur.fftSize = 64;
          contexte.createMediaStreamSource(flux).connect(analyseur);
          const niveaux = new Uint8Array(analyseur.frequencyBinCount);
          const dessiner = () => {
            analyseur.getByteFrequencyData(niveaux);
            const traits = niveau.current?.children;
            if (traits) {
              for (let i = 0; i < traits.length; i++) {
                const hauteur = 0.12 + (niveaux[i + 1] / 255) * 0.88;
                (traits[i] as HTMLElement).style.transform =
                  `scaleY(${hauteur})`;
              }
            }
            image = requestAnimationFrame(dessiner);
          };
          dessiner();
        }
      } catch {
        if (actif) onMicroBloque();
      }
    })();
    return () => {
      actif = false;
      cancelAnimationFrame(image);
      contexte?.close();
      if (enregistreur.current?.state === "recording") {
        annule.current = true;
        enregistreur.current.stop();
      }
      flux?.getTracks().forEach((p) => p.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pret) return;
    const t = setInterval(() => setSecondes((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [pret]);

  useEffect(() => {
    if (secondes >= DUREE_MAX) arreter();
  }, [secondes]);

  // Échap annule la note vocale.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      annule.current = true;
      onAnnuler();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function arreter() {
    if (enregistreur.current?.state === "recording")
      enregistreur.current.stop();
  }

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label="Annuler la note vocale"
        onClick={() => {
          annule.current = true;
          onAnnuler();
        }}
        className="grid size-12 shrink-0 place-items-center rounded-full text-on-surface/80 transition-[background-color,transform] duration-100 ease-out hover:bg-muted active:scale-[0.94]"
      >
        <X className="size-[22px]" strokeWidth={1.8} aria-hidden />
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-3 pr-1.5">
        <p role="status" className="sr-only">
          {pret ? "J'écoute." : "J'allume le micro."}
        </p>
        {pret ? (
          <span
            ref={niveau}
            aria-hidden
            className="flex h-8 min-w-0 flex-1 items-center gap-[3px] overflow-hidden"
          >
            {Array.from({ length: 24 }, (_, i) => (
              <span
                key={i}
                className="h-full w-[3px] shrink-0 rounded-full bg-on-surface"
                style={{ transform: "scaleY(0.12)" }}
              />
            ))}
          </span>
        ) : (
          <span aria-hidden className="flex-1 truncate text-muted-foreground">
            J&apos;allume le micro
          </span>
        )}
        <span className="shrink-0 font-mono text-sm text-muted-foreground tabular-nums">
          0:{deuxChiffres(secondes)} / 0:{DUREE_MAX}
        </span>
      </div>
      <button
        type="button"
        onClick={arreter}
        disabled={!pret}
        className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-primary pr-5 pl-4 font-semibold text-on-primary transition-[background-color,transform,opacity] duration-100 ease-out hover:bg-primary-hover active:scale-[0.97] disabled:opacity-50"
      >
        <Square className="size-4 fill-current" aria-hidden />
        Terminer
      </button>
    </div>
  );
}
