"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Pencil } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte } from "@/components/hal/coque";
import {
  BadgeCalcul,
  CarteEcho,
  Champs,
  EnAttente,
  Fait,
  Fil,
  Heures,
  MessageAgent,
  Note,
  PastilleGravite,
  Puce,
  auMoins,
  lieuAffiche,
  lieuCourt,
  titreFiche,
} from "@/components/hal/fil";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ApiError,
  createReport,
  getSectors,
  getSession,
  resolveReport,
  transcribeAudio,
  transcribeText,
  type Calcul,
  type ChampLuSurPhoto,
  type CloturePossible,
  type Fiche,
  type FicheBrouillon,
  type Gravite,
  type Secteur,
  type TranscrireResponse,
} from "@/lib/api";
import { SECTEUR_RELEVE, nomAffiche } from "@/lib/hal/demo";

/** Le nom du secteur de la démo, tel que getSectors le donne. */
const NOM_SECTEUR_DEMO = "Gare de Lyon · trains vers la Suisse";
import { NOTES_DEMO, type NoteDemo } from "@/lib/hal/notes-demo";
import { heureCourte } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

const PHOTO_MAX = 10 * 1024 * 1024;

// Plafonds du serveur (O24, docs/API.md v1.18) : son message dit quoi faire, on l'affiche tel quel.
const CODES_PLAFOND = [
  "NOTE_TROP_LONGUE",
  "PHOTO_TROP_GRANDE",
  "REQUETE_TROP_LOURDE",
] as const;

/** Le message du serveur pour une note ou une photo au-dessus des plafonds, sinon null. */
function messagePlafond(e: unknown) {
  return e instanceof ApiError &&
    (CODES_PLAFOND as readonly string[]).includes(e.code) &&
    e.message
    ? e.message
    : null;
}

const GRAVITES: { valeur: Gravite; mot: string }[] = [
  { valeur: "basse", mot: "Basse" },
  { valeur: "moyenne", mot: "Moyenne" },
  { valeur: "haute", mot: "Haute" },
];

type Photo = { url: string; fichier: File };

/** Une note et ce qu'Écho en fait : la fiche proposée, puis validée ou close. */
type Tour = {
  cle: string;
  auteur: string;
  /** Les mots écrits ; pour une note vocale, sa transcription quand elle arrive. */
  texte: string | null;
  /** Durée de la note vocale, sinon null. */
  voix: number | null;
  photo: Photo | null;
  /** Note de démo rejouée par un bouton, sans micro. */
  demo: boolean;
  /** Où la fiche a été calculée (O25), si le serveur le dit. */
  calcul: Calcul | null;
  etape: "envoi" | "cloture" | "brouillon" | "validee" | "close";
  fiche: FicheBrouillon | null;
  /** Champs lus sur la photo seule : l'agent les confirme. */
  luSurPhoto: ChampLuSurPhoto[];
  /** Inscriptions lues sur la photo, par exemple « RAME 63B ». */
  textePhoto: string;
  reparation: boolean;
  /** L'IA locale n'a pas répondu : la fiche est presque vide, à remplir à la main. */
  sansIA: boolean;
  /** Fiche ouverte que cette réparation peut clore. */
  cloture: CloturePossible | null;
  /** La fiche close, avec qui l'a réglée et comment. */
  reglee: Fiche | null;
  /** L'agent a répondu non : la fiche d'origine reste ouverte. */
  gardee: boolean;
  correction: boolean;
  enCours: boolean;
  erreur: string | null;
};

const PHOTO_REFUSEE =
  "Photo illisible ou trop lourde (10 Mo au plus). Reprends-la, ou retire-la.";

// La réponse du serveur s'est perdue : la fiche est peut-être déjà enregistrée.
const ENVOI_INCERTAIN =
  "Pas sûr que la fiche soit partie. Regarde dans Relève avant de renvoyer.";

function incertain(e: unknown) {
  return e instanceof ApiError && e.code === "ECRITURE_A_VERIFIER";
}

function photoRefusee(e: unknown) {
  return e instanceof ApiError && e.code === "PHOTO_ILLISIBLE";
}

/**
 * Informer : l'agent dicte, écrit ou photographie. Écho propose une fiche,
 * l'agent la valide. Une réparation peut clore la fiche du problème, à la voix.
 */
export function JournalFil({
  auteurParDefaut,
  secteurParDefaut,
}: {
  /** Prénom envoyé avec chaque note quand personne n'est connecté. */
  auteurParDefaut: string;
  secteurParDefaut: string;
}) {
  // On parle sous son compte : le prénom vient de la session, pas d'un choix à l'écran.
  const [auteur, setAuteur] = useState(auteurParDefaut);
  // Nom en haut à droite (O30) : le même partout selon le mode ; la note garde son prénom.
  const [qui, setQui] = useState(auteurParDefaut);
  const [tours, setTours] = useState<Tour[]>([]);
  const [secteurs, setSecteurs] = useState<Secteur[]>([]);
  const [saisie, setSaisie] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const compteur = useRef(0);

  // Avant la réponse de getSectors, le nom de la gare de la démo, jamais l'identifiant
  // (« gare-de-lyon-suisse ») (J21).
  const nomSecteur = (id: string) =>
    secteurs.find((s) => s.id === id)?.nom ??
    (id === SECTEUR_RELEVE ? NOM_SECTEUR_DEMO : id);
  useContexte(qui, nomSecteur(secteurParDefaut).replace(" · ", ", "));

  useEffect(() => {
    let actif = true;
    getSectors().then(
      (r) => actif && setSecteurs(r.secteurs),
      () => undefined,
    );
    getSession().then(
      (s) => {
        if (!actif) return;
        setQui(nomAffiche(s, auteurParDefaut));
        const prenom = s.utilisateur?.nom.trim().split(/\s+/)[0];
        if (prenom) setAuteur(prenom);
      },
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, [auteurParDefaut]);

  const envoiEnCours = tours.some((t) => t.etape === "envoi");

  function modifier(cle: string, patch: Partial<Tour>) {
    setTours((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
  }

  function recevoir(cle: string, r: TranscrireResponse, ecrit: string | null) {
    const reparation = r.nature === "reparation";
    modifier(cle, {
      texte: ecrit ?? r.transcription,
      etape: reparation && r.cloture_possible ? "cloture" : "brouillon",
      fiche: { ...r.fiche, secteur: r.fiche.secteur || secteurParDefaut },
      luSurPhoto: r.lu_sur_photo ?? [],
      textePhoto: r.texte_photo ?? "",
      reparation,
      sansIA: !r.assistee,
      cloture: r.cloture_possible,
      calcul: r.calcul ?? null,
    });
  }

  async function envoyer(
    ecrit: string | null,
    audio?: Blob,
    ms?: number,
    demo?: NoteDemo,
  ) {
    const jointe = demo ? null : photo;
    // Une note de démo parle au nom de sa personne : en mode rejoué, ce prénom choisit l'enregistrement.
    const qui = demo?.auteur ?? auteur;
    compteur.current += 1;
    const cle = `note-${compteur.current}`;
    if (!demo) {
      setSaisie("");
      setPhoto(null);
    }
    setErreur(null);
    setTours((ts) => [
      ...ts,
      {
        cle,
        auteur: qui,
        texte: ecrit,
        voix: audio ? (ms ?? 0) : null,
        photo: jointe,
        demo: !!demo,
        calcul: null,
        etape: "envoi",
        fiche: null,
        luSurPhoto: [],
        textePhoto: "",
        reparation: false,
        sansIA: false,
        cloture: null,
        reglee: null,
        gardee: false,
        correction: false,
        enCours: false,
        erreur: null,
      },
    ]);
    try {
      const reponse = await auMoins(
        audio
          ? transcribeAudio(audio, qui, "note.webm", jointe?.fichier)
          : transcribeText(
              { texte: ecrit ?? "", auteur: qui },
              jointe?.fichier,
            ),
      );
      recevoir(cle, reponse, ecrit);
    } catch (e) {
      // Rien n'est perdu : le texte et la photo reviennent dans la barre.
      setTours((ts) => ts.filter((t) => t.cle !== cle));
      if (!demo) {
        if (ecrit) setSaisie(ecrit);
        setPhoto(jointe);
      }
      setErreur(
        messagePlafond(e) ??
          (photoRefusee(e)
            ? PHOTO_REFUSEE
            : audio
              ? "Le son n'est pas clair. Réessaie, ou écris ta note."
              : demo
                ? "La note de démo n'est pas partie. Vérifie la connexion, puis réessaie."
                : "Connexion perdue. Ta note est gardée ici. Réessaie."),
      );
    }
  }

  async function valider(t: Tour) {
    if (!t.fiche) return;
    if (!t.fiche.description.trim())
      return modifier(t.cle, {
        correction: true,
        erreur: "Le problème manque. Décris-le, puis valide.",
      });
    if (!t.fiche.gravite)
      return modifier(t.cle, { erreur: "Choisis la gravité, puis valide." });
    modifier(t.cle, { erreur: null, enCours: true });
    try {
      await createReport(
        { ...t.fiche, gravite: t.fiche.gravite },
        t.photo?.fichier,
      );
      modifier(t.cle, { etape: "validee", correction: false, enCours: false });
    } catch (e) {
      modifier(t.cle, {
        enCours: false,
        erreur: messagePlafond(e)
          ? messagePlafond(e)
          : photoRefusee(e)
            ? PHOTO_REFUSEE
            : e instanceof ApiError && e.code === "CHAMP_MANQUANT"
              ? `${e.message} Touche « Corriger » pour compléter la fiche.`
              : incertain(e)
                ? ENVOI_INCERTAIN
                : "L'envoi a échoué. Ta fiche est gardée. Réessaie.",
      });
    }
  }

  async function clore(t: Tour) {
    if (!t.cloture || !t.fiche) return;
    modifier(t.cle, { erreur: null, enCours: true });
    try {
      const { fiche } = await resolveReport(
        t.cloture.id,
        t.auteur,
        t.fiche.description,
      );
      modifier(t.cle, { etape: "close", reglee: fiche, enCours: false });
    } catch (e) {
      modifier(t.cle, {
        enCours: false,
        erreur: incertain(e)
          ? "Pas sûr que la clôture soit partie. Regarde dans Relève avant de réessayer."
          : "La clôture a échoué. La fiche reste ouverte. Réessaie.",
      });
    }
  }

  function joindrePhoto(fichier: File) {
    if (fichier.size > PHOTO_MAX) return setErreur(PHOTO_REFUSEE);
    setErreur(null);
    setPhoto((ancienne) => {
      if (ancienne) URL.revokeObjectURL(ancienne.url);
      return { url: URL.createObjectURL(fichier), fichier };
    });
  }

  /** Photo ajoutée depuis la fiche : elle part avec la fiche à la validation. */
  function joindrePhotoAFiche(t: Tour, fichier: File) {
    if (fichier.size > PHOTO_MAX)
      return modifier(t.cle, { erreur: PHOTO_REFUSEE });
    if (t.photo) URL.revokeObjectURL(t.photo.url);
    modifier(t.cle, {
      photo: { url: URL.createObjectURL(fichier), fichier },
      erreur: null,
    });
  }

  // La démo se joue dans l'ordre : Léna signale à 9h04, Marc répare à 14h10.
  const lenaValidee = tours.some(
    (t) => t.demo && t.auteur === "Léna" && t.etape === "validee",
  );
  const marcEnvoye = tours.some((t) => t.demo && t.auteur === "Marc");

  return (
    <div className="flex flex-col">
      <h1 className="mb-1 text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em]">
        Informer l&apos;équipe
      </h1>
      <p className="mb-4 text-pretty text-muted-foreground">
        Dicte vingt secondes. Écho propose une fiche, tu la valides.
      </p>

      <div
        role="group"
        aria-labelledby="titre-notes-demo"
        className="mb-4 flex flex-wrap gap-2"
      >
        <p
          id="titre-notes-demo"
          className="w-full text-[13px] font-semibold text-muted-foreground"
        >
          Notes de démo, sans micro
        </p>
        {NOTES_DEMO.map((n) => (
          <Puce
            key={n.cle}
            disabled={envoiEnCours}
            onClick={() => envoyer(n.texte, undefined, undefined, n)}
          >
            <Heures texte={n.libelle} />
          </Puce>
        ))}
      </div>

      <Fil
        nombre={tours.length + tours.filter((t) => t.etape !== "envoi").length}
      >
        {tours.flatMap((t) => [
          <MessageAgent
            key={`${t.cle}-note`}
            voix={t.voix === null ? undefined : { qui: t.auteur, ms: t.voix }}
            etiquette={t.demo ? `Note de démo de ${t.auteur}` : undefined}
            photo={t.photo?.url}
          >
            {t.texte}
          </MessageAgent>,
          t.etape === "envoi" ? (
            <EnAttente key={`${t.cle}-attente`}>
              Transcription et fiche en cours
            </EnAttente>
          ) : (
            <CarteEcho key={`${t.cle}-fiche`}>
              <FicheDuTour
                tour={t}
                onChange={(fiche) => modifier(t.cle, { fiche })}
                onCorrection={() =>
                  modifier(t.cle, { correction: !t.correction })
                }
                onValider={() => valider(t)}
                onAnnuler={() => {
                  setTours((ts) => ts.filter((x) => x.cle !== t.cle));
                  if (t.voix === null && t.texte) setSaisie(t.texte);
                  setPhoto(t.photo);
                }}
                onClore={() => clore(t)}
                onPhoto={(fichier) => joindrePhotoAFiche(t, fichier)}
                onGarder={() =>
                  modifier(t.cle, {
                    etape: "brouillon",
                    gardee: true,
                    erreur: null,
                  })
                }
              />
            </CarteEcho>
          ),
        ])}
        {lenaValidee && !marcEnvoye && (
          <p
            key="suite-demo"
            className="entree px-1 text-sm text-pretty text-muted-foreground"
          >
            <Heures texte="Suite de la démo : à 14h10, Marc dicte sa réparation. Choisis « Marc, 14h10 »." />
          </p>
        )}
      </Fil>

      <BarreDock
        libelle="Note pour l'équipe"
        placeholder="Écris ta note"
        valeur={saisie}
        onValeur={setSaisie}
        onTexte={(texte) => envoyer(texte)}
        onAudio={(audio, ms) => envoyer(null, audio, ms)}
        onPhoto={joindrePhoto}
        photo={photo?.url}
        onRetirerPhoto={() =>
          setPhoto((ancienne) => {
            if (ancienne) URL.revokeObjectURL(ancienne.url);
            return null;
          })
        }
        occupe={envoiEnCours}
        erreur={erreur}
        onErreur={setErreur}
      />
    </div>
  );
}

const CHAMPS: {
  cle: "materiel" | "organe" | "lieu";
  libelle: string;
}[] = [
  { cle: "materiel", libelle: "Matériel" },
  { cle: "organe", libelle: "Organe" },
  { cle: "lieu", libelle: "Lieu" },
];

const CHAMP =
  "w-full rounded-md border border-line-strong bg-surface px-3 text-base text-ink placeholder:text-muted-foreground";

/** La fiche d'une note : proposée, corrigée sur place, validée ; ou la clôture d'une réparation. */
function FicheDuTour({
  tour: t,
  onChange,
  onCorrection,
  onValider,
  onAnnuler,
  onClore,
  onGarder,
  onPhoto,
}: {
  tour: Tour;
  onChange: (f: FicheBrouillon) => void;
  onCorrection: () => void;
  onValider: () => void;
  onPhoto: (fichier: File) => void;
  onAnnuler: () => void;
  onClore: () => void;
  onGarder: () => void;
}) {
  const fiche = t.fiche;
  if (!fiche) return null;
  const fige = t.etape === "validee" || t.etape === "close";
  const idErreur = `${t.cle}-erreur`;
  const lu = (cle: string) => (t.luSurPhoto as string[]).includes(cle);

  return (
    <section aria-label={`Fiche de ${t.auteur}`}>
      {/* Fiche validée : la confirmation est dite une seule fois, sous la fiche. */}
      {t.etape !== "validee" && (
        <p className="mb-2.5 font-semibold text-pretty">
          {t.etape === "cloture" || t.etape === "close"
            ? "Réparation notée."
            : "Fiche proposée. Vérifie-la avant de valider."}
        </p>
      )}

      <article>
        <header className="flex flex-col items-start gap-1.5">
          <PastilleGravite
            gravite={
              t.reparation && !fiche.gravite ? "reparation" : fiche.gravite
            }
          />
          <h2 className="text-xl leading-tight font-bold tracking-[-0.01em]">
            {titreFiche(fiche.materiel, fiche.organe)}
          </h2>
        </header>

        {t.correction ? (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={`${t.cle}-description`}
                className="text-[13px] font-semibold text-muted-foreground"
              >
                Problème
              </label>
              <textarea
                id={`${t.cle}-description`}
                rows={3}
                value={fiche.description}
                onChange={(e) =>
                  onChange({ ...fiche, description: e.target.value })
                }
                className={cn(CHAMP, "resize-none py-2.5 leading-6")}
              />
            </div>
            {CHAMPS.map(({ cle, libelle }) => (
              <div key={cle} className="flex flex-col gap-1">
                <label
                  htmlFor={`${t.cle}-${cle}`}
                  className="text-[13px] font-semibold text-muted-foreground"
                >
                  {libelle}
                </label>
                <input
                  id={`${t.cle}-${cle}`}
                  value={fiche[cle]}
                  onChange={(e) =>
                    onChange({ ...fiche, [cle]: e.target.value })
                  }
                  className={cn(CHAMP, "h-12")}
                />
              </div>
            ))}
          </div>
        ) : (
          <>
            <p className="mt-2 mb-3 text-pretty">
              {fiche.description || (
                <span className="text-muted-foreground">
                  Problème à compléter
                </span>
              )}
            </p>
            <Champs
              lignes={[
                ...CHAMPS.map(({ cle, libelle }): [string, React.ReactNode] => [
                  libelle,
                  <>
                    {/* Le lieu court (« Voie 11 ») : la gare est déjà dans l'en-tête (J21). */}
                    {(cle === "lieu" ? lieuCourt : lieuAffiche)(fiche[cle]) || (
                      <span className="font-normal text-muted-foreground">
                        À compléter
                      </span>
                    )}
                    {lu(cle) && (
                      <span className="flex items-center gap-1 text-[13px] font-normal text-muted-foreground">
                        <Camera className="size-3.5 shrink-0" aria-hidden />
                        Lu sur la photo, à confirmer
                      </span>
                    )}
                  </>,
                ]),
                [
                  "Heure",
                  <span key="heure" className="font-mono">
                    {fiche.heure ? heureCourte(fiche.heure) : "À compléter"}
                  </span>,
                ],
                [
                  "Statut",
                  t.etape === "close"
                    ? "Réparation"
                    : t.reparation
                      ? "Réparation"
                      : "Ouvert",
                ],
                ...(t.textePhoto
                  ? [
                      [
                        "Sur la photo",
                        <span key="photo" className="font-mono text-sm">
                          {t.textePhoto}
                        </span>,
                      ] as [string, React.ReactNode],
                    ]
                  : []),
              ]}
            />
          </>
        )}

        {!fige &&
          t.etape === "brouillon" &&
          (t.correction || !fiche.gravite) && (
            <div
              role="group"
              aria-labelledby={`${t.cle}-gravite`}
              className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3"
            >
              <p
                id={`${t.cle}-gravite`}
                className="w-full text-[13px] font-semibold text-muted-foreground"
              >
                Gravité
              </p>
              {GRAVITES.map((g) => (
                <Puce
                  key={g.valeur}
                  active={fiche.gravite === g.valeur}
                  onClick={() => onChange({ ...fiche, gravite: g.valeur })}
                >
                  {g.mot}
                </Puce>
              ))}
            </div>
          )}

        {t.sansIA && t.etape === "brouillon" && (
          <p className="mt-3 rounded-md bg-sunk px-3 py-2.5 text-pretty">
            Le modèle local n&apos;a pas répondu. Remplis la fiche à la main
            avec « Corriger », puis valide.
          </p>
        )}

        {/* « Valider » juste sous les champs : sur téléphone, il reste au-dessus du dock.
            Sur toute la largeur, « Corriger » et « Annuler » côte à côte dessous (J21). */}
        {t.etape === "brouillon" && (
          <div className="mt-3.5 grid grid-cols-2 gap-2 min-[1100px]:flex min-[1100px]:flex-wrap">
            <Button
              className="col-span-2"
              disabled={t.enCours}
              aria-describedby={t.erreur ? idErreur : undefined}
              onClick={onValider}
            >
              <Check aria-hidden />
              Valider la fiche
            </Button>
            <Button
              variant="outline"
              disabled={t.enCours}
              onClick={onCorrection}
            >
              <Pencil aria-hidden />
              {t.correction ? "Terminer" : "Corriger"}
            </Button>
            <Button variant="ghost" disabled={t.enCours} onClick={onAnnuler}>
              Annuler
            </Button>
          </div>
        )}

        {/* La photo marche déjà dans la barre : la fiche la recommande, et la joint sans renvoyer la note (J21). */}
        {t.etape === "brouillon" && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
            <p className="flex min-w-0 flex-1 basis-56 items-start gap-2 text-sm text-pretty text-muted-foreground">
              <Camera
                className="mt-0.5 size-4 shrink-0 text-teal-text"
                aria-hidden
              />
              {t.photo
                ? "Photo jointe : elle part avec la fiche."
                : "Ajoute une photo de l'organe : le collègue qui passe après voit le problème."}
            </p>
            <label
              className={cn(
                buttonVariants({ variant: "outline" }),
                "cursor-pointer has-disabled:pointer-events-none has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink",
              )}
            >
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={t.enCours}
                onChange={(e) => {
                  const fichier = e.target.files?.[0];
                  if (fichier) onPhoto(fichier);
                  e.target.value = "";
                }}
              />
              <Camera aria-hidden />
              {t.photo ? "Changer la photo" : "Ajouter une photo"}
            </label>
          </div>
        )}
      </article>

      {t.gardee && t.etape === "brouillon" && (
        <Note className="mt-3">
          La fiche du problème reste ouverte dans le brief.
        </Note>
      )}

      {t.etape === "cloture" && t.cloture && (
        <div
          role="group"
          aria-label="Clôture"
          className="mt-3 rounded-md rounded-l-sm border-l-[3px] border-teal bg-sunk p-3.5"
        >
          <p className="font-semibold text-pretty">{t.cloture.texte}</p>
          <div className="mt-3.5 flex flex-wrap gap-2">
            <Button
              disabled={t.enCours}
              aria-describedby={t.erreur ? idErreur : undefined}
              onClick={onClore}
            >
              <Check aria-hidden />
              Oui, clore la fiche
            </Button>
            <Button variant="outline" disabled={t.enCours} onClick={onGarder}>
              Non
            </Button>
          </div>
        </div>
      )}

      {t.erreur && (
        <p
          id={idErreur}
          role="alert"
          className="mt-3 text-sm font-medium text-haute-text"
        >
          {t.erreur}
        </p>
      )}

      {t.etape === "validee" && (
        <div className="mt-3">
          <Fait>
            Fiche validée par {t.auteur}. Elle part dans le brief de la relève.
          </Fait>
        </div>
      )}
      {t.etape === "close" && (
        <div className="mt-3">
          <Fait>
            <Heures
              texte={`Fiche close. Réglé par ${t.reglee?.resolution?.par ?? t.auteur}${
                t.reglee?.resolution
                  ? ` à ${heureCourte(t.reglee.resolution.le)}`
                  : ""
              }. Le brief de la relève le dit.`}
            />
          </Fait>
        </div>
      )}
      <BadgeCalcul calcul={t.calcul} />
    </section>
  );
}
