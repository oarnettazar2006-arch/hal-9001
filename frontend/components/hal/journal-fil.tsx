"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Camera,
  Check,
  Pencil,
  Square,
  X,
} from "lucide-react";

import { graviteDepuisApi } from "@/components/hal/etiquettes";
import { PlanVoies, voieDe } from "@/components/hal/plan-voies";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createReport,
  transcribeAudio,
  transcribeText,
  type FicheBrouillon,
  type Gravite,
  type TranscrireResponse,
} from "@/lib/api";
import { heureCourte, type Fiche } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

type Feuille =
  | { etape: "fermee" }
  | { etape: "ecoute" }
  | { etape: "ecriture" }
  | { etape: "redaction" }
  | { etape: "fiche"; transcription: string; fiche: FicheBrouillon };

const DUREE_MAX = 20;
const GRAVITES: {
  valeur: Gravite;
  mot: string;
  texte: string;
  fond: string;
  point: string;
}[] = [
  {
    valeur: "haute",
    mot: "Grave",
    texte: "text-danger",
    fond: "bg-danger/15 ring-danger",
    point: "bg-danger",
  },
  {
    valeur: "moyenne",
    mot: "À surveiller",
    texte: "text-warning",
    fond: "bg-warning/15 ring-warning",
    point: "bg-warning",
  },
  {
    valeur: "basse",
    mot: "Info",
    texte: "text-muted-foreground",
    fond: "bg-muted-foreground/15 ring-muted-foreground",
    point: "bg-muted-foreground",
  },
];
const STYLE_GRAVITE = {
  grave: GRAVITES[0],
  a_surveiller: GRAVITES[1],
  info: GRAVITES[2],
  resolu: GRAVITES[2],
};

/** Journal, modèle « Fil d'abord » : le fil horaire du poste, une barre de saisie, et la dictée en feuille du bas. */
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
  const [notes, setNotes] = useState<Fiche[]>(notesInitiales);
  const [feuille, setFeuille] = useState<Feuille>({ etape: "fermee" });
  const [erreur, setErreur] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState("");
  const [choix, setChoisie] = useState<string | null>(null);
  const graves = notes.filter((n) => n.gravite === "haute").length;
  // Sans choix, le plan montre la note grave la plus récente.
  const choisie = choix ?? notes.find((n) => n.gravite === "haute")?.id ?? null;
  const [gare, emplacement] = lieu.split(",").map((s) => s.trim());

  // La coche de la nouvelle note s'efface après 1,8 s.
  useEffect(() => {
    if (!nouvelle) return;
    const t = setTimeout(() => setNouvelle(null), 1800);
    return () => clearTimeout(t);
  }, [nouvelle]);

  const recevoir = useCallback(
    (r: TranscrireResponse) => {
      setFeuille({
        etape: "fiche",
        transcription: r.transcription,
        fiche: { ...r.fiche, secteur: r.fiche.secteur || secteurParDefaut },
      });
    },
    [secteurParDefaut],
  );

  const envoyerAudio = useCallback(
    async (audio: Blob) => {
      setFeuille({ etape: "redaction" });
      setErreur(null);
      try {
        recevoir(await transcribeAudio(audio, auteur));
      } catch {
        setErreur("Le son n'est pas clair. Réessayez, ou écrivez.");
        setFeuille({ etape: "ecriture" });
      }
    },
    [auteur, recevoir],
  );

  async function envoyerTexte(texte: string) {
    setFeuille({ etape: "redaction" });
    setErreur(null);
    try {
      recevoir(await transcribeText({ texte, auteur }));
    } catch {
      setErreur(
        "Connexion perdue. Votre note est gardée sur ce téléphone. Réessayez.",
      );
      setFeuille({ etape: "ecriture" });
    }
  }

  async function valider(fiche: FicheBrouillon) {
    if (!fiche.gravite) {
      setErreur("Choisissez la gravité.");
      return;
    }
    setErreur(null);
    try {
      const { fiche: enregistree } = await createReport({
        ...fiche,
        gravite: fiche.gravite,
      });
      setNotes((n) => [enregistree, ...n]);
      setNouvelle(enregistree.id);
      setChoisie(enregistree.id);
      setFeuille({ etape: "fermee" });
    } catch (e) {
      setErreur(
        e instanceof Error && e.message
          ? e.message
          : "L'envoi a échoué. Votre note est gardée. Réessayez.",
      );
    }
  }

  function fermer() {
    setErreur(null);
    setFeuille({ etape: "fermee" });
  }

  // Échap ferme la feuille.
  const ouverte = feuille.etape !== "fermee";
  useEffect(() => {
    if (!ouverte) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setErreur(null);
        setFeuille({ etape: "fermee" });
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [ouverte]);

  const texteSaisi = brouillon.trim();

  return (
    <div className="flex flex-col gap-5 pb-28">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-[-0.022em]">
          Journal
        </h1>
        <p className="text-muted-foreground">
          {auteur} · {poste}
          {emplacement ? ` · ${emplacement}` : ""}
        </p>
        <p className="font-medium">
          {notes.length} {notes.length > 1 ? "notes" : "note"} aujourd&apos;hui
          {graves > 0 && (
            <span className="text-danger">
              , dont {graves} {graves > 1 ? "graves" : "grave"}
            </span>
          )}
        </p>
      </header>

      <PlanVoies
        gare={gare}
        notes={notes}
        choisie={choisie}
        onChoisir={(id) => {
          setChoisie(id);
          document
            .getElementById(`note-${id}`)
            ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }}
      />

      {notes.length === 0 ? (
        <p className="text-muted-foreground">Rien noté aujourd&apos;hui.</p>
      ) : (
        <ol aria-label="Notes du jour" className="-mx-4 flex flex-col md:-mx-8">
          {notes.map((n) => {
            const g = STYLE_GRAVITE[graviteDepuisApi(n.gravite)];
            const estNouvelle = n.id === nouvelle;
            const voie = voieDe(n.lieu);
            return (
              <li
                key={n.id}
                id={`note-${n.id}`}
                onClick={() => setChoisie(n.id)}
                className={cn(
                  "grid cursor-pointer grid-cols-[52px_18px_1fr] items-start gap-2.5 px-4 py-3.5 transition-colors duration-150 not-first:shadow-[inset_0_1px_0_rgb(117_134_170/0.25)] active:bg-on-surface/10 md:px-8",
                  n.id === choisie && "bg-on-surface/[0.06]",
                  estNouvelle &&
                    "ligne-ok animate-in fade-in slide-in-from-top-2 duration-250 ease-hal",
                )}
              >
                <time
                  dateTime={n.heure}
                  className="pt-0.5 font-mono text-sm text-muted-foreground tabular-nums"
                >
                  {heureCourte(n.heure)}
                </time>
                <span
                  aria-hidden
                  className="mt-[3px] grid size-[18px] place-items-center rounded-full bg-black/60"
                >
                  <span className={cn("size-2.5 rounded-full", g.point)} />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[17px] leading-[1.3] font-semibold">
                      {n.materiel} · {n.organe}
                    </p>
                    {estNouvelle && (
                      <span className="vu" role="img" aria-label="Enregistré">
                        <svg
                          width="24"
                          height="24"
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
                  <p className="text-on-surface/85">{n.description}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    <span className={cn("font-semibold", g.texte)}>
                      {g.mot}
                    </span>
                    {voie ? ` · voie ${voie}` : ""} · {n.auteur}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {feuille.etape === "fermee" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!texteSaisi) return;
            setBrouillon("");
            envoyerTexte(texteSaisi);
          }}
          className="verre-carte fixed inset-x-2 bottom-[calc(74px+env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-[664px] flex-col gap-1 rounded-[24px] py-3 pr-2.5 pl-4 shadow-[inset_0_0.5px_0_rgb(255_255_255/0.18),0_8px_24px_rgb(0_0_0/0.4)] md:bottom-6"
        >
          <label htmlFor="saisie-note" className="sr-only">
            Note écrite
          </label>
          <textarea
            id="saisie-note"
            rows={1}
            value={brouillon}
            onChange={(e) => {
              setBrouillon(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(96, e.target.scrollHeight)}px`;
            }}
            placeholder="Noter ce que vous avez vu…"
            className="h-6 max-h-24 w-full resize-none bg-transparent text-[17px] leading-6 text-on-surface outline-none placeholder:text-muted-foreground"
          />
          <div className="flex items-center justify-end">
            {texteSaisi ? (
              <button
                type="submit"
                className="flex h-11 items-center gap-2 rounded-full bg-primary pr-5 pl-4 font-semibold text-on-primary shadow-[0_4px_14px_rgb(0_0_0/0.35)] transition-[background-color,transform] duration-100 ease-out hover:bg-primary-hover active:scale-[0.97]"
              >
                <ArrowUp className="size-5" strokeWidth={2.6} aria-hidden />
                Envoyer
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setErreur(null);
                  setFeuille({ etape: "ecoute" });
                }}
                className="flex h-11 items-center gap-2 rounded-full bg-primary pr-5 pl-4 font-semibold text-on-primary shadow-[0_4px_14px_rgb(0_0_0/0.35)] transition-[background-color,transform] duration-100 ease-out hover:bg-primary-hover active:scale-[0.97]"
              >
                <AudioLines className="size-5" strokeWidth={2.4} aria-hidden />
                Parler
              </button>
            )}
          </div>
        </form>
      )}

      {feuille.etape !== "fermee" && (
        <div className="fixed inset-0 z-30 flex items-end justify-center">
          <button
            type="button"
            aria-label="Fermer"
            onClick={fermer}
            className="absolute inset-0 bg-black/50 animate-in fade-in duration-250"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Nouvelle note"
            className="relative flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-y-auto rounded-t-[22px] bg-surface-raised px-6 pt-2 pb-[calc(32px+env(safe-area-inset-bottom))] shadow-[0_8px_24px_rgba(0,0,0,0.35)] animate-in slide-in-from-bottom duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)] md:mb-8 md:rounded-[22px]"
          >
            <span
              aria-hidden
              className="mb-4 h-[5px] w-9 self-center rounded-full bg-muted-foreground/45"
            />
            {feuille.etape === "ecoute" && (
              <Ecoute
                onAudio={envoyerAudio}
                onEcrire={() => setFeuille({ etape: "ecriture" })}
                onAnnuler={fermer}
                onMicroBloque={() => {
                  setErreur(
                    "Le micro est bloqué. Écrivez votre note, ou autorisez-le dans les réglages.",
                  );
                  setFeuille({ etape: "ecriture" });
                }}
              />
            )}
            {feuille.etape === "ecriture" && (
              <Ecriture
                erreur={erreur}
                onEnvoyer={envoyerTexte}
                onAnnuler={fermer}
              />
            )}
            {feuille.etape === "redaction" && (
              <div className="flex flex-col gap-4" aria-busy="true">
                <p className="text-muted-foreground" aria-live="polite">
                  J&apos;écris votre fiche
                </p>
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-12 animate-pulse rounded-md bg-surface"
                  />
                ))}
              </div>
            )}
            {feuille.etape === "fiche" && (
              <FicheProposee
                transcription={feuille.transcription}
                fiche={feuille.fiche}
                erreur={erreur}
                onChange={(fiche) => setFeuille({ ...feuille, fiche })}
                onValider={valider}
                onAnnuler={fermer}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Écoute : le micro enregistre jusqu'à 20 s, puis envoie la note vocale. */
function Ecoute({
  onAudio,
  onEcrire,
  onAnnuler,
  onMicroBloque,
}: {
  onAudio: (audio: Blob) => void;
  onEcrire: () => void;
  onAnnuler: () => void;
  onMicroBloque: () => void;
}) {
  const [secondes, setSecondes] = useState(0);
  const [pret, setPret] = useState(false);
  const enregistreur = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const annule = useRef(false);

  useEffect(() => {
    let flux: MediaStream | null = null;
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
      } catch {
        if (actif) onMicroBloque();
      }
    })();
    return () => {
      actif = false;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondes]);

  function arreter() {
    if (enregistreur.current?.state === "recording")
      enregistreur.current.stop();
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <button
        type="button"
        onClick={arreter}
        disabled={!pret}
        aria-label="Arrêter et envoyer"
        className="flex size-[96px] items-center justify-center rounded-full bg-primary text-on-primary animate-respire disabled:opacity-50"
      >
        <Square className="size-7 fill-current" aria-hidden />
      </button>
      <p className="font-semibold" aria-live="polite">
        {pret ? "J'écoute" : "J'allume le micro"}
      </p>
      <p className="font-mono text-sm text-muted-foreground">
        0:{String(secondes).padStart(2, "0")} / 0:{DUREE_MAX}
      </p>
      <p className="text-muted-foreground">
        Dites ce que vous avez fait ou vu, où, sur quel matériel.
      </p>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onEcrire}>
          Écrire plutôt
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            annule.current = true;
            onAnnuler();
          }}
        >
          Annuler
        </Button>
      </div>
    </div>
  );
}

function Ecriture({
  erreur,
  onEnvoyer,
  onAnnuler,
}: {
  erreur: string | null;
  onEnvoyer: (texte: string) => void;
  onAnnuler: () => void;
}) {
  const [texte, setTexte] = useState("");
  const [vide, setVide] = useState(false);
  const message = vide ? "Écrivez votre note." : erreur;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!texte.trim()) return setVide(true);
        onEnvoyer(texte.trim());
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <label
          htmlFor="note-ecrite"
          className="text-2xl font-semibold leading-tight"
        >
          Votre note
        </label>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Fermer"
          onClick={onAnnuler}
        >
          <X aria-hidden />
        </Button>
      </div>
      <textarea
        id="note-ecrite"
        value={texte}
        onChange={(e) => {
          setTexte(e.target.value);
          setVide(false);
        }}
        rows={4}
        aria-invalid={!!message}
        aria-describedby={message ? "erreur-ecriture" : undefined}
        placeholder="Rame 63B, voie 11, la porte ne se verrouille plus."
        className="w-full rounded-md border border-outline bg-surface p-4 text-base text-on-surface placeholder:text-muted-foreground aria-invalid:border-danger"
      />
      {message && (
        <p id="erreur-ecriture" className="text-sm text-danger">
          {message}
        </p>
      )}
      <Button type="submit" className="w-full">
        Envoyer
      </Button>
    </form>
  );
}

function FicheProposee({
  transcription,
  fiche,
  erreur,
  onChange,
  onValider,
  onAnnuler,
}: {
  transcription: string;
  fiche: FicheBrouillon;
  erreur: string | null;
  onChange: (f: FicheBrouillon) => void;
  onValider: (f: FicheBrouillon) => void;
  onAnnuler: () => void;
}) {
  const [correction, setCorrection] = useState(false);
  const [mots, setMots] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const liste = transcription.split(" ");

  // « Ce que vous avez dit » s'écrit mot à mot.
  useEffect(() => {
    if (mots >= liste.length) return;
    const t = setTimeout(() => setMots((n) => n + 1), 50);
    return () => clearTimeout(t);
  }, [mots, liste.length]);

  const champs: {
    cle: "materiel" | "organe" | "lieu" | "description";
    libelle: string;
  }[] = [
    { cle: "materiel", libelle: "Matériel" },
    { cle: "organe", libelle: "Organe" },
    { cle: "lieu", libelle: "Lieu" },
    { cle: "description", libelle: "Problème" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Ce que vous avez dit</p>
        <p className="text-muted-foreground">
          {liste.slice(0, mots).join(" ")}
        </p>
      </div>

      <h2 className="text-2xl font-semibold leading-tight">Fiche proposée</h2>

      <dl className="flex flex-col gap-4">
        {champs.map(({ cle, libelle }) => (
          <div key={cle} className="flex flex-col gap-1">
            {correction ? (
              <>
                <label
                  htmlFor={`f-${cle}`}
                  className="text-sm text-muted-foreground"
                >
                  {libelle}
                </label>
                <Input
                  id={`f-${cle}`}
                  value={fiche[cle]}
                  onChange={(e) =>
                    onChange({ ...fiche, [cle]: e.target.value })
                  }
                  className="bg-surface"
                />
              </>
            ) : (
              <>
                <dt className="text-sm text-muted-foreground">{libelle}</dt>
                <dd>
                  {fiche[cle] || (
                    <span className="text-warning">À compléter</span>
                  )}
                </dd>
              </>
            )}
          </div>
        ))}
        <div className="flex flex-col gap-1">
          <dt className="text-sm text-muted-foreground">Heure</dt>
          <dd className="font-mono">
            {fiche.heure ? heureCourte(fiche.heure) : "À compléter"}
          </dd>
        </div>
      </dl>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">Gravité</legend>
        <div className="flex flex-wrap gap-2">
          {GRAVITES.map((g) => (
            <button
              key={g.valeur}
              type="button"
              aria-pressed={fiche.gravite === g.valeur}
              onClick={() => onChange({ ...fiche, gravite: g.valeur })}
              className={cn(
                "flex min-h-12 items-center gap-2 rounded-full pr-[18px] pl-3.5 ring-inset transition-[background-color,transform] duration-100 ease-out active:scale-[0.97]",
                fiche.gravite === g.valeur
                  ? cn("font-semibold ring-[1.5px]", g.fond, g.texte)
                  : "text-on-surface ring-1 ring-outline/60",
              )}
            >
              <span
                aria-hidden
                className={cn("size-2.5 rounded-full", g.point)}
              />
              {g.mot}
            </button>
          ))}
        </div>
      </fieldset>

      {erreur && <p className="text-sm text-danger">{erreur}</p>}

      {/* Photo : aperçu sur l'écran seulement, pas encore envoyée (O11 en préparation). */}
      <div className="flex items-center gap-3">
        <label className="relative flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-primary/15 font-semibold text-primary-hover transition-[background-color,transform] duration-100 ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary hover:bg-primary/25 active:scale-[0.97]">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPhoto(URL.createObjectURL(f));
            }}
          />
          <Camera className="size-[18px]" aria-hidden />
          {photo ? "Changer la photo" : "Ajouter une photo"}
        </label>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt="Photo jointe"
            className="size-12 rounded-md object-cover"
          />
        )}
      </div>

      <div className="sticky bottom-0 -mx-6 flex flex-col gap-2 bg-surface-raised px-6 pt-3 pb-3 shadow-[0_-1px_0_rgb(117_134_170/0.25)]">
        <Button
          className="h-14 w-full rounded-full text-[17px] shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_18px_rgb(0_0_0/0.35)] hover:bg-primary-hover active:scale-[0.97]"
          disabled={envoi}
          onClick={async () => {
            setEnvoi(true);
            await onValider(fiche);
            setEnvoi(false);
          }}
        >
          <Check className="size-5" strokeWidth={2.5} aria-hidden />
          Valider la fiche
        </Button>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            className="flex-1 rounded-full bg-primary/15 text-primary-hover hover:bg-primary/25 active:scale-[0.97]"
            onClick={() => setCorrection((c) => !c)}
          >
            <Pencil className="size-[18px]" aria-hidden />
            {correction ? "Terminer" : "Corriger"}
          </Button>
          <Button
            variant="ghost"
            className="flex-1 rounded-full active:scale-[0.97]"
            onClick={onAnnuler}
          >
            Annuler
          </Button>
        </div>
      </div>
    </div>
  );
}
