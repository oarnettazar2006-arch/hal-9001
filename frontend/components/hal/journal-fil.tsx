"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  Pencil,
  Square,
  X,
} from "lucide-react";

import { PlanVoies, voieDe } from "@/components/hal/plan-voies";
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

/** Un échange du fil : les mots de l'agent, puis la fiche enregistrée. */
type Echange = {
  cle: string;
  texte: string;
  photo: string | null;
  fiche: Fiche;
};

/** L'échange en cours : la note part, puis la fiche proposée attend la validation. */
type EnCours =
  | { etape: "envoi"; texte: string | null; duree: number; photo: Photo | null }
  | {
      etape: "brouillon";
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
 * Journal en conversation : l'agent parle, écrit ou photographie ;
 * la note devient une fiche de données, à valider dans le fil.
 */
export function JournalFil({
  auteur,
  poste,
  lieu,
  secteurParDefaut,
  notesInitiales,
}: {
  auteur: string;
  poste: string;
  lieu: string;
  secteurParDefaut: string;
  notesInitiales: Fiche[];
}) {
  // Le fil se lit comme une conversation : la note la plus récente en bas.
  const [notes, setNotes] = useState<Echange[]>(() =>
    [...notesInitiales]
      .sort((a, b) => new Date(a.heure).getTime() - new Date(b.heure).getTime())
      .map((fiche, i) => ({
        cle: `debut-${i}`,
        texte: fiche.transcription || fiche.description,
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
  // Sans choix, le plan montre la note grave la plus récente.
  const choisie =
    choix ??
    [...notes].reverse().find((n) => n.fiche.gravite === "haute")?.cle ??
    null;
  const gare = lieu.split(",")[0].trim();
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

  // Le fil suit la dernière ligne, comme une conversation.
  useEffect(() => {
    const doux =
      !premierRendu.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    premierRendu.current = false;
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: doux ? "smooth" : "auto",
    });
  }, [notes.length, enCours?.etape, ecoute, photo, hauteurSaisie]);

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
    setEnCours({ etape: "envoi", texte, duree: 0, photo: jointe });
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

  async function envoyerAudio(audio: Blob, duree: number) {
    const jointe = photo;
    setEcoute(false);
    setPhoto(null);
    setErreur(null);
    setEnCours({ etape: "envoi", texte: null, duree, photo: jointe });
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
    const { fiche, texte, photo: jointe } = enCours;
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
          texte,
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
      {/* Téléphone : titre, puis plan. Ordinateur : titre à gauche, plan à droite, sous les onglets. */}
      <header className="verre sticky top-0 z-10 -mx-4 -mt-6 flex flex-col gap-2 px-4 pt-4 pb-1 shadow-[inset_0_-1px_0_var(--filet)] md:top-16 md:-mx-8 md:-mt-8 md:flex-row md:items-center md:gap-8 md:px-8 md:py-3">
        <div className="min-w-0 md:flex-1">
          <h1 className="text-2xl leading-[1.2] font-semibold tracking-[-0.04em]">
            Journal
          </h1>
          <p className="flex items-baseline justify-between gap-3 text-sm text-muted-foreground md:flex-col md:gap-0">
            <span className="truncate md:max-w-full">
              {auteur}
              <span className="hidden md:inline"> · {poste}</span>
              <span className="md:hidden"> · {lieu}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="hidden md:inline">{lieu} · </span>
              {notes.length} {notes.length > 1 ? "notes" : "note"}
              {graves > 0 && (
                <span className="text-danger">
                  {" "}
                  · {graves} {graves > 1 ? "graves" : "grave"}
                </span>
              )}
            </span>
          </p>
        </div>
        <div className="md:w-[320px] md:shrink-0">
          <PlanVoies gare={gare} notes={notes} choisie={choisie} />
        </div>
      </header>

      <ol
        aria-label="Notes du jour"
        className="flex flex-1 flex-col justify-end gap-7 pt-6"
      >
        {notes.length === 0 && !enCours && (
          <li className="flex flex-col gap-1">
            <p className="font-semibold">Aucune note aujourd&apos;hui.</p>
            <p className="text-pretty text-muted-foreground">
              Parlez, écrivez ou prenez une photo. La note devient une fiche.
            </p>
          </li>
        )}
        {notesInitiales.length > 0 && (
          <li className="text-sm text-muted-foreground">
            Notes de ce matin : exemples, données simulées.
          </li>
        )}
        {notes.map((e) => (
          <li key={e.cle} className="flex flex-col gap-2.5">
            <Bulle texte={e.texte} photo={e.photo} />
            <CarteFiche
              fiche={e.fiche}
              nouvelle={e.cle === nouvelle}
              choisie={e.cle === choisie}
              onChoisir={() => setChoix(e.cle)}
            />
          </li>
        ))}
        {enCours && (
          <li className="flex flex-col gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-250 ease-hal">
            <Bulle
              texte={enCours.texte}
              duree={enCours.etape === "envoi" ? enCours.duree : 0}
              photo={enCours.photo?.url ?? null}
            />
            {enCours.etape === "envoi" ? (
              <MiseEnFiche />
            ) : (
              <FicheProposee
                fiche={enCours.fiche}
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
      </ol>

      {erreur && saisieVisible && (
        <p role="alert" className="pt-4 text-sm text-danger">
          {erreur}
        </p>
      )}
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

/** Les mots de l'agent, à droite. Une note vocale s'affiche avec sa durée, le temps de l'écrire. */
function Bulle({
  texte,
  duree = 0,
  photo,
}: {
  texte: string | null;
  duree?: number;
  photo: string | null;
}) {
  return (
    <div className="flex flex-col items-end gap-1.5 pl-12">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt="Photo jointe à la note"
          // Photo absente du serveur (mode rejoué) : la note reste lisible sans elle.
          onError={(e) => e.currentTarget.remove()}
          className="max-h-52 max-w-full rounded-lg object-cover ring-1 ring-border"
        />
      )}
      {texte === null ? (
        <p className="flex items-center gap-2 rounded-lg rounded-br-sm bg-muted px-3.5 py-2.5">
          <AudioLines className="size-5" strokeWidth={2} aria-hidden />
          Note vocale
          <span className="font-mono text-sm text-muted-foreground tabular-nums">
            0:{deuxChiffres(duree)}
          </span>
        </p>
      ) : (
        <p className="rounded-lg rounded-br-sm bg-muted px-3.5 py-2.5 text-pretty">
          {texte}
        </p>
      )}
    </div>
  );
}

/** Une donnée de la fiche : son nom, puis sa valeur en Geist Mono. */
function Donnee({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="flex min-w-0 flex-col px-3.5 py-2">
      <dt className="text-sm text-muted-foreground">{libelle}</dt>
      <dd className="truncate font-mono text-sm tabular-nums">{valeur}</dd>
    </div>
  );
}

/** La fiche enregistrée : gravité, titre, description, puis la ligne de données. */
function CarteFiche({
  fiche,
  nouvelle,
  choisie,
  onChoisir,
}: {
  fiche: Fiche;
  nouvelle: boolean;
  choisie: boolean;
  onChoisir: () => void;
}) {
  const g = GRAVITES.find((x) => x.valeur === fiche.gravite) ?? GRAVITES[0];
  const voie = voieDe(fiche.lieu);
  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-md bg-surface-raised ring-1 ring-border transition-shadow duration-150 ease-hal has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-primary",
        choisie && "ring-outline",
      )}
    >
      <div className="flex h-10 items-center justify-between gap-3 px-3.5">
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
      <div className="flex flex-col gap-0.5 px-3.5 pb-3.5">
        <h2 className="font-semibold">
          {/* Toute la carte montre la note sur le plan des voies. */}
          <button
            type="button"
            aria-pressed={choisie}
            onClick={onChoisir}
            className="text-left outline-none after:absolute after:inset-0 after:content-['']"
          >
            {fiche.materiel} · {fiche.organe}
          </button>
        </h2>
        <p className="text-pretty text-on-surface/75">{fiche.description}</p>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-border border-t">
        <Donnee
          libelle={voie ? "Voie" : "Lieu"}
          valeur={voie ? `V${voie}` : fiche.lieu || "Non noté"}
        />
        <Donnee libelle="Heure" valeur={heureCourte(fiche.heure)} />
        <Donnee libelle="Fiche" valeur={numero(fiche.id)} />
      </dl>
    </article>
  );
}

/** La note part : la fiche se prépare, à la forme de la carte qui arrive. */
function MiseEnFiche() {
  return (
    <div
      role="status"
      className="overflow-hidden rounded-md bg-surface-raised ring-1 ring-border"
    >
      <p className="flex h-10 items-center gap-2 px-3.5 text-sm font-semibold text-muted-foreground">
        <Barres niveau={3} className="barres-attente" />
        Mise en fiche
      </p>
      <div className="flex flex-col gap-2.5 px-3.5 pb-4" aria-hidden>
        <span className="h-4 w-2/5 animate-pulse rounded-sm bg-muted" />
        <span className="h-4 w-4/5 animate-pulse rounded-sm bg-muted" />
        <span className="h-4 w-3/5 animate-pulse rounded-sm bg-muted" />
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
  luSurPhoto,
  textePhoto,
  erreur,
  envoi,
  onChange,
  onValider,
  onAnnuler,
}: {
  fiche: FicheBrouillon;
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
    <section
      aria-label="Fiche proposée"
      className="overflow-hidden rounded-md bg-surface-raised ring-1 ring-border"
    >
      <div className="flex h-10 items-center justify-between gap-3 px-3.5">
        <h2 className="text-sm font-semibold">Fiche proposée</h2>
        <p className="text-sm text-muted-foreground">À valider</p>
      </div>

      <div className="border-t">
        {CHAMPS.map(({ cle, libelle }) => (
          <div
            key={cle}
            className={cn(
              "grid grid-cols-[84px_1fr] gap-3 border-b px-3.5",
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
        {textePhoto && (
          <div className="grid grid-cols-[84px_1fr] items-baseline gap-3 border-b px-3.5 py-2.5">
            <p className="text-sm text-muted-foreground">Sur la photo</p>
            <p className="font-mono text-sm">{textePhoto}</p>
          </div>
        )}
        <div className="grid grid-cols-[84px_1fr] items-baseline gap-3 px-3.5 py-2.5">
          <p className="text-sm text-muted-foreground">Heure</p>
          <p className="font-mono text-sm tabular-nums">
            {fiche.heure ? heureCourte(fiche.heure) : "À compléter"}
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-labelledby="fiche-gravite"
        className="flex flex-col gap-2 border-t px-3.5 pt-2.5 pb-3.5"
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

      <div className="flex flex-col gap-1.5 border-t p-3.5">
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
  onAudio: (audio: Blob, duree: number) => void;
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
        const debut = performance.now();
        r.ondataavailable = (e) =>
          e.data.size > 0 && morceaux.current.push(e.data);
        r.onstop = () => {
          flux?.getTracks().forEach((p) => p.stop());
          if (!annule.current)
            onAudio(
              new Blob(morceaux.current, { type: r.mimeType }),
              Math.min(
                DUREE_MAX,
                Math.round((performance.now() - debut) / 1000),
              ),
            );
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
