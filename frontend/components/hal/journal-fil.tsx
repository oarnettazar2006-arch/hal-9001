"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";

import {
  BadgeGravite,
  EtiquetteSource,
  graviteDepuisApi,
} from "@/components/hal/etiquettes";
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
const GRAVITES: { valeur: Gravite; mot: string }[] = [
  { valeur: "haute", mot: "Grave" },
  { valeur: "moyenne", mot: "À surveiller" },
  { valeur: "basse", mot: "Info" },
];

/** Journal, modèle « Fil d'abord » : le fil du poste, et la dictée en feuille du bas. */
export function JournalFil({
  auteur,
  contexte,
  secteurParDefaut,
  notesInitiales,
}: {
  auteur: string;
  contexte: string;
  secteurParDefaut: string;
  notesInitiales: Fiche[];
}) {
  const [notes, setNotes] = useState<Fiche[]>(notesInitiales);
  const [feuille, setFeuille] = useState<Feuille>({ etape: "fermee" });
  const [erreur, setErreur] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [nouvelle, setNouvelle] = useState<string | null>(null);

  // Le message « Noté » s'efface après 4 s.
  useEffect(() => {
    if (!confirmation) return;
    const t = setTimeout(() => setConfirmation(false), 4000);
    return () => clearTimeout(t);
  }, [confirmation]);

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
      setFeuille({ etape: "fermee" });
      setConfirmation(true);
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

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold leading-tight">
          Journal du poste
        </h1>
        <p className="font-mono text-sm text-muted-foreground">{contexte}</p>
      </header>

      <div aria-live="polite">
        {confirmation && (
          <p className="rounded-md bg-surface-raised p-4 text-success animate-in fade-in duration-250">
            Noté. Visible dans le Direct des prochaines équipes du secteur.
          </p>
        )}
      </div>

      {notes.length === 0 ? (
        <p className="text-muted-foreground">Rien noté aujourd&apos;hui.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {notes.map((n) => (
            <li
              key={n.id}
              className={cn(
                "flex flex-col gap-2 rounded-lg bg-surface-raised p-6",
                n.id === nouvelle &&
                  "animate-in fade-in slide-in-from-top-4 duration-250 ease-hal",
              )}
            >
              <div>
                <BadgeGravite gravite={graviteDepuisApi(n.gravite)} />
              </div>
              <p className="font-semibold">
                {n.materiel} · {n.organe}
              </p>
              <p className="text-muted-foreground">{n.description}</p>
              <div>
                <EtiquetteSource>
                  {n.auteur} · {heureCourte(n.heure)}
                </EtiquetteSource>
              </div>
            </li>
          ))}
        </ul>
      )}

      {feuille.etape === "fermee" && (
        <button
          type="button"
          aria-label="Noter à la voix"
          onClick={() => {
            setErreur(null);
            setFeuille({ etape: "ecoute" });
          }}
          className="fixed right-4 bottom-[calc(88px+env(safe-area-inset-bottom))] z-20 flex size-[72px] items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors duration-150 ease-hal hover:bg-primary-hover md:right-[max(2rem,calc(50vw-340px+2rem))] md:bottom-8"
        >
          <Mic className="size-7" aria-hidden />
        </button>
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
            className="relative max-h-[90vh] w-full max-w-[680px] overflow-y-auto rounded-t-lg bg-surface-raised p-6 pb-[calc(24px+env(safe-area-inset-bottom))] shadow-[0_8px_24px_rgba(0,0,0,0.35)] animate-in slide-in-from-bottom duration-250 ease-hal md:mb-8 md:rounded-lg"
          >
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
                "min-h-12 rounded-md px-4 ring-1 ring-inset transition-colors duration-150 ease-hal",
                fiche.gravite === g.valeur
                  ? "bg-surface font-semibold text-on-surface ring-on-surface"
                  : "text-muted-foreground ring-outline hover:text-on-surface",
              )}
            >
              {g.mot}
            </button>
          ))}
        </div>
      </fieldset>

      {erreur && <p className="text-sm text-danger">{erreur}</p>}

      <div className="flex flex-col gap-2">
        <Button
          className="w-full"
          disabled={envoi}
          onClick={async () => {
            setEnvoi(true);
            await onValider(fiche);
            setEnvoi(false);
          }}
        >
          Valider
        </Button>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            className="flex-1"
            onClick={() => setCorrection((c) => !c)}
          >
            {correction ? "Terminer" : "Corriger"}
          </Button>
          <Button variant="ghost" className="flex-1" onClick={onAnnuler}>
            Annuler
          </Button>
        </div>
      </div>
    </div>
  );
}
