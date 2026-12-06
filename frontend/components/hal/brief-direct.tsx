"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Link2, TriangleAlert } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte } from "@/components/hal/coque";
import { EntrerEnDemo } from "@/components/hal/entrer-demo";
import {
  BadgeCalcul,
  CarteEcho,
  Compteur,
  EnAttente,
  Fil,
  Heures,
  MessageAgent,
  Note,
  PastilleGravite,
  Puce,
  jourCourt,
  alerteCourte,
  auMoins,
  lieuCourt,
  ordreRecit,
  titreFiche,
} from "@/components/hal/fil";
import { Semaine } from "@/components/hal/semaine";
import {
  BoutonSourceReleve as BoutonSource,
  ListeSourcesReleve as ListeSources,
  TexteCiteReleve as TexteCite,
} from "@/components/hal/source-releve";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ApiError,
  askBrief,
  getBrief,
  getSectors,
  getSession,
  login,
  MESSAGE_QUESTION_TROP_LONGUE,
  questionTropLongue,
  resolveReport,
  type BriefProbleme,
  type BriefResolu,
  type BriefResponse,
  type Fiche,
  type Reponse,
} from "@/lib/api";
import {
  FICHE_REGLABLE_REJOUEE,
  PDF_BRIEF,
  QUI_RELEVE,
  REPARATION_REJOUEE,
  briefRejoue,
  briefSimule,
  nomAffiche,
  pdfDuBrief,
} from "@/lib/hal/demo";
import questionInconnue from "@/lib/mocks/brief-question-inconnue.json";
import { heureCourte } from "@/lib/hal/types";
import {
  creneau,
  filtrerBrief,
  useMonService,
} from "@/lib/service/mon-service";
import { cn } from "@/lib/utils";

// Démo : Quentin prend son service à 19h00, secteur Gare de Lyon.
// Le créneau (Mon service) fixe la période : depuis la fin du service précédent
// jusqu'au départ.
const QUI = QUI_RELEVE;
const EXEMPLE = "Qu'est-ce qui s'est passé aujourd'hui sur les portes ?";

type Vue = "service" | "semaine";

type Etat =
  | { etat: "chargement" }
  | { etat: "connexion" }
  | { etat: "erreur" }
  | { etat: "pret"; brief: BriefResponse; nomSecteur: string };

type Tour = {
  cle: number;
  question: string;
  etat: "envoi" | "reponse" | "erreur";
  reponse?: Reponse;
};

/**
 * Relève : le brief de la prise de service. Vue Service : ce qui reste à surveiller,
 * ce qui est réglé, et le pont vers la procédure de l'expert. Vue Semaine : ce qui revient.
 * Une question sur la journée reçoit une réponse citée.
 */
export function Releve({ secteur, vue }: { secteur: string; vue: Vue }) {
  const service = useMonService();
  const plage = useMemo(() => creneau(service), [service]);
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);
  const [tours, setTours] = useState<Tour[]>([]);
  const [saisie, setSaisie] = useState("");
  const [erreurBarre, setErreurBarre] = useState<string | null>(null);
  const [signataire, setSignataire] = useState(QUI);
  const [annonce, setAnnonce] = useState("");
  // Fiches passées en réglé sur cet écran : la vue Semaine les compte (données simulées).
  const [reglees, setReglees] = useState<Fiche[]>([]);
  // Les réglés sont repliés : on les ouvre quand une fiche vient d'y passer.
  const [regleOuvert, setRegleOuvert] = useState(false);
  // Fiche réglée à l'instant : sa carte arrive avec une coche et un liseré bleu.
  const [vientDeRegler, setVientDeRegler] = useState<string | null>(null);
  const titreRegle = useRef<HTMLHeadingElement>(null);
  const compteur = useRef(0);

  const nomSecteur = etat.etat === "pret" ? etat.nomSecteur : "";
  // Un seul nom selon le mode (O30) : le compte connecté, la session de démo, sinon Quentin.
  const [qui, setQui] = useState(QUI);
  useContexte(qui, "Technicien, prise de service");

  // « C'est réglé » signe du compte connecté ; sans compte, de la personne de la Relève.
  useEffect(() => {
    let actif = true;
    getSession().then(
      (s) => {
        if (!actif) return;
        setQui(nomAffiche(s, QUI));
        if (s.utilisateur) setSignataire(s.utilisateur.nom);
      },
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, [essai]);

  useEffect(() => {
    let actif = true;
    Promise.all([
      getBrief({ secteur, depuis: plage.finPrecedent }),
      getSectors(),
    ])
      .then(([brief, { secteurs }]) => {
        if (!actif) return;
        setEtat({
          etat: "pret",
          brief: filtrerBrief(brief, plage),
          nomSecteur:
            secteurs.find((s) => s.id === brief.secteur)?.nom ?? brief.secteur,
        });
      })
      .catch((e: unknown) => {
        if (!actif) return;
        // En direct, le brief demande un compte (docs/API.md, PR #42).
        const connexion =
          e instanceof ApiError && e.code === "CONNEXION_REQUISE";
        setEtat({ etat: connexion ? "connexion" : "erreur" });
      });
    return () => {
      actif = false;
    };
  }, [essai, plage, secteur]);

  const brief = etat.etat === "pret" ? etat.brief : null;
  const fiches = useMemo(() => {
    const parSource = new Map<string, Fiche>();
    for (const p of brief?.problemes ?? []) parSource.set(p.source.id, p.fiche);
    for (const r of brief?.resolus ?? []) parSource.set(r.source.id, r.fiche);
    return parSource;
  }, [brief]);
  const ficheDe = (id: string) => fiches.get(id);

  // La gravité d'abord, puis le premier signalement en tête : Léna avant Inès (J21).
  const problemes = useMemo(() => ordreRecit(brief?.problemes ?? []), [brief]);

  // O34 : la Relève n'ouvre plus la colonne sur la vidéo de l'expert. Le pont la cite en texte.

  // Un pont déjà montré plus haut (même vidéo, même minute) tient en une ligne.
  const pontsCourts = useMemo(() => pontsRepetes(problemes), [problemes]);

  const occupe = tours.some((t) => t.etat === "envoi");

  // En rejoué, seule la fiche dont la réparation est enregistrée peut passer en réglé :
  // le relais rejoue toujours cette réponse-là (étape `resolu` de la démo).
  const rejoue = brief ? briefRejoue(brief) : false;
  const reglable = (p: BriefProbleme) =>
    !rejoue || p.fiche.id === FICHE_REGLABLE_REJOUEE;
  // Données simulées : un fichier fixe ne voit pas « C'est réglé ». En direct et en
  // rejoué, le serveur recompte la semaine lui-même (O30).
  const simule = brief ? briefSimule(brief) : false;

  /** La fiche passe de « À surveiller » à « Réglé », avec qui, quand et comment. */
  function regler(probleme: BriefProbleme, fiche: Fiche) {
    setEtat((e) => {
      if (e.etat !== "pret") return e;
      const id = probleme.fiche.id;
      return {
        ...e,
        brief: {
          ...e.brief,
          problemes: e.brief.problemes.filter((p) => p.fiche.id !== id),
          resolus: [
            {
              fiche,
              source: probleme.source,
              texte: texteRegle(fiche),
            },
            ...e.brief.resolus.filter((r) => r.fiche.id !== id),
          ],
        },
      };
    });
    setReglees((rs) => [...rs.filter((r) => r.id !== fiche.id), fiche]);
    setAnnonce(
      `${titreFiche(fiche.materiel, fiche.organe)} passe dans « Réglé ».`,
    );
    // La carte quitte la liste : le focus va au titre de la partie où elle arrive.
    setRegleOuvert(true);
    setVientDeRegler(probleme.source.id);
    requestAnimationFrame(() => {
      titreRegle.current?.focus({ preventScroll: true });
      document
        .getElementById(`regle-${probleme.source.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function modifier(cle: number, patch: Partial<Tour>) {
    setTours((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
  }

  async function chercher(tour: Tour) {
    try {
      // Données simulées : seule la question enregistrée a sa réponse citée ; une autre
      // reçoit « Je ne sais pas. », comme en rejoué (O30).
      const inconnue =
        simule && tour.question.trim().toLowerCase() !== EXEMPLE.toLowerCase();
      const reponse = await auMoins(
        inconnue
          ? Promise.resolve(questionInconnue as Reponse)
          : askBrief({
              secteur,
              depuis: plage.finPrecedent,
              question: tour.question,
            }),
      );
      modifier(tour.cle, { etat: "reponse", reponse });
    } catch {
      modifier(tour.cle, { etat: "erreur" });
    }
  }

  function poser(question: string) {
    const texte = question.trim();
    if (!texte || occupe) return;
    // O29 : 500 caractères au plus. La question reste dans le champ pour être raccourcie.
    if (questionTropLongue(texte)) {
      setErreurBarre(MESSAGE_QUESTION_TROP_LONGUE);
      return;
    }
    setErreurBarre(null);
    const tour: Tour = {
      cle: ++compteur.current,
      question: texte,
      etat: "envoi",
    };
    setTours((ts) => [...ts, tour]);
    setSaisie("");
    // Ne rejette jamais : chercher() passe le tour en erreur.
    void chercher(tour);
  }

  const rien =
    brief && brief.problemes.length === 0 && brief.resolus.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <header>
        {/* Sur téléphone, cette ligne disparaît et « Voir mon brief » rejoint Service / Semaine :
            le premier problème se voit dès le premier écran (J21). */}
        <div className="hidden flex-wrap items-center justify-between gap-x-4 gap-y-2 min-[1100px]:flex">
          <p className="text-sm text-muted-foreground">
            Brief de {QUI}, prise de service à{" "}
            <span className="font-mono">{heureCourte(plage.debut)}</span>
          </p>
          <div className="flex items-center gap-2">
            {brief && <BoutonBrief brief={brief} rejoue={rejoue} />}
          </div>
        </div>
        <h1 className="mt-1 mb-0.5 text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance">
          {nomSecteur.replace(" · ", ", ") || "Relève"}
        </h1>
        {/* La vue Semaine dit sa propre période (7 jours) : pas « Tout depuis 7h00 » (J21). */}
        {vue === "service" && (
          <p className="text-sm text-muted-foreground">
            Tout depuis{" "}
            <span className="font-mono">{heureCourte(plage.finPrecedent)}</span>
            , le{" "}
            <span className="font-mono">{jourCourt(plage.finPrecedent)}</span>
          </p>
        )}
        <nav
          aria-label="Vue de la relève"
          className="mt-4 flex items-center gap-2"
        >
          {(
            [
              ["service", "Service", "/direct"],
              ["semaine", "Semaine", "/direct?vue=semaine"],
            ] as const
          ).map(([cle, libelle, href]) => (
            <Link
              key={cle}
              href={href}
              scroll={false}
              aria-current={vue === cle ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-medium transition-colors duration-150 ease-hal",
                vue === cle
                  ? "border-teal-text bg-teal-text text-surface"
                  : "border-line bg-surface hover:bg-sunk",
              )}
            >
              {libelle}
            </Link>
          ))}
          {brief && (
            <div className="ml-auto min-[1100px]:hidden">
              <BoutonBrief brief={brief} rejoue={rejoue} />
            </div>
          )}
        </nav>
      </header>

      {etat.etat === "chargement" && (
        <div aria-busy="true" className="flex flex-col gap-3">
          <EnAttente>Lecture des fiches du secteur</EnAttente>
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-lg bg-sunk" />
          ))}
        </div>
      )}

      {etat.etat === "connexion" && (
        <Connexion
          onConnecte={() => {
            setEtat({ etat: "chargement" });
            setEssai((n) => n + 1);
          }}
        />
      )}

      {etat.etat === "erreur" && (
        <CarteEcho>
          <p role="alert" className="font-medium text-haute-text">
            Le brief ne se charge pas. Vérifie la connexion, puis réessaie.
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
      )}

      {brief && vue === "semaine" && (
        <Semaine
          secteur={secteur}
          problemes={brief.problemes}
          reglees={simule ? reglees : []}
        />
      )}

      {brief && vue === "service" && (
        <>
          {brief.metriques && (
            <div className="rounded-lg border border-line bg-surface p-3.5">
              {/* Sur téléphone, le résumé garde seulement « Problème qui revient » ; les
                  chiffres de la semaine restent dans la vue Semaine (J21). */}
              <p
                className={cn(
                  "text-pretty",
                  brief.metriques.alerte && "hidden min-[1100px]:block",
                )}
              >
                {brief.metriques.texte}
              </p>
              {brief.metriques.alerte && (
                // Rouge calmé (J21) : l'icône seule est rouge, le texte reste en encre, sans aplat rose.
                <p className="flex gap-2 font-semibold text-pretty min-[1100px]:mt-2.5 min-[1100px]:border-t min-[1100px]:border-line min-[1100px]:pt-2.5">
                  <TriangleAlert
                    className="mt-0.5 size-5 shrink-0 text-haute"
                    aria-hidden
                  />
                  {alerteCourte(brief.metriques)}
                </p>
              )}
            </div>
          )}

          {rien ? (
            <div className="rounded-lg bg-sunk p-4">
              <p className="font-semibold">
                Rien de signalé depuis ta dernière prise de service.
              </p>
              <Note className="mt-1">
                Tes horaires de service se changent dans ton compte, en haut à
                droite.
              </Note>
            </div>
          ) : (
            <>
              <section aria-labelledby="titre-surveiller">
                <h2
                  id="titre-surveiller"
                  className="mb-2.5 flex items-center gap-2 text-xl font-bold"
                >
                  À surveiller
                  <Compteur>{brief.problemes.length}</Compteur>
                </h2>
                {brief.problemes.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {problemes.map((p) => (
                      <CarteProbleme
                        key={p.source.id}
                        probleme={p}
                        pontCourt={pontsCourts.has(p.source.id)}
                        reglage={
                          reglable(p)
                            ? {
                                rejoue,
                                signataire,
                                onReglee: (fiche) => regler(p, fiche),
                              }
                            : null
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <Note>Plus rien à surveiller. Tout est réglé.</Note>
                )}
              </section>

              {brief.resolus.length > 0 ? (
                <section aria-labelledby="titre-regle">
                  {/* Les réglés, repliés : les problèmes ouverts passent d'abord. */}
                  <details
                    open={regleOuvert}
                    onToggle={(e) => setRegleOuvert(e.currentTarget.open)}
                    className="group"
                  >
                    <summary className="mb-2.5 flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sm [&::-webkit-details-marker]:hidden">
                      <h2
                        id="titre-regle"
                        ref={titreRegle}
                        tabIndex={-1}
                        className="flex scroll-mt-4 items-center gap-2 text-xl font-bold text-balance"
                      >
                        Réglé depuis ta dernière prise de service
                        <Compteur>{brief.resolus.length}</Compteur>
                      </h2>
                      <ChevronDown
                        aria-hidden
                        className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 ease-hal group-open:rotate-180 motion-reduce:transition-none"
                      />
                    </summary>
                    <div className="flex flex-col gap-3">
                      {brief.resolus.map((r) => (
                        <CarteReglee
                          key={r.source.id}
                          resolu={r}
                          nouvelle={r.source.id === vientDeRegler}
                        />
                      ))}
                    </div>
                  </details>
                </section>
              ) : (
                <Note>
                  Rien de réglé depuis ta dernière prise de service. Une
                  réparation dictée dans Informer clôt la fiche du problème.
                </Note>
              )}
            </>
          )}
        </>
      )}

      <p role="status" className="sr-only">
        {annonce}
      </p>

      {brief && (
        <>
          {tours.length > 0 && (
            <Fil
              nombre={
                tours.length + tours.filter((t) => t.etat !== "envoi").length
              }
            >
              {tours.map((t) => (
                <TourReleve
                  key={t.cle}
                  tour={t}
                  ficheDe={ficheDe}
                  occupe={occupe}
                  onReessayer={() => {
                    modifier(t.cle, { etat: "envoi" });
                    void chercher(t);
                  }}
                />
              ))}
            </Fil>
          )}

          <div className="flex flex-wrap gap-2">
            <Puce question disabled={occupe} onClick={() => poser(EXEMPLE)}>
              {EXEMPLE}
            </Puce>
          </div>
        </>
      )}

      <BarreDock
        libelle="Ta question sur la journée"
        placeholder="Question sur la journée"
        valeur={saisie}
        onValeur={(valeur) => {
          setSaisie(valeur);
          if (!questionTropLongue(valeur)) setErreurBarre(null);
        }}
        onTexte={poser}
        occupe={occupe || !brief}
        erreur={erreurBarre}
        onErreur={setErreurBarre}
      />
    </div>
  );
}

/**
 * Cartes dont le pont cite la même source qu'une carte plus haut (même vidéo, même minute) :
 * elles disent « même procédure » en une ligne au lieu de répéter le bloc entier.
 */
function pontsRepetes(problemes: BriefProbleme[]) {
  const vus = new Set<string>();
  const repetes = new Set<string>();
  for (const p of problemes) {
    if (!p.pont) continue;
    const cle = `${p.pont.source.titre}|${p.pont.source.minute ?? ""}`;
    if (vus.has(cle)) repetes.add(p.source.id);
    vus.add(cle);
  }
  return repetes;
}

/** « Réglé à 19h20 par Quentin : capteur remplacé. Signalé à 9h04 par Léna. » (format du brief). */
function texteRegle(fiche: Fiche) {
  const r = fiche.resolution;
  if (!r) return "Réglé.";
  const note = r.note.trim();
  const comment = note
    ? ` : ${note.charAt(0).toLowerCase()}${note.slice(1)}${/[.!?]$/.test(note) ? "" : "."}`
    : ".";
  const signale = fiche.auteur
    ? ` Signalé à ${heureCourte(fiche.heure)} par ${fiche.auteur}.`
    : "";
  return `Réglé à ${heureCourte(r.le)} par ${r.par}${comment}${signale}`;
}

const BOUTON_ENTETE = cn(
  buttonVariants({ variant: "outline" }),
  "h-11 px-4 text-[15px]",
);

/**
 * « Voir mon brief » : la journée d'Informer sur une page A4.
 * En rejoué, le PDF déjà imprimé pour l'état de la démo (avant ou après Marc), choisi
 * par getDemoState() ; en direct, la page imprimable (« Enregistrer en PDF »).
 */
function BoutonBrief({
  brief,
  rejoue,
}: {
  brief: BriefResponse;
  rejoue: boolean;
}) {
  const [pdf, setPdf] = useState<string>(PDF_BRIEF.avant);

  // Une fiche passée en réglé change l'état de la démo : le PDF suit le brief.
  useEffect(() => {
    if (!rejoue) return;
    let actif = true;
    // Ne rejette jamais : pdfDuBrief() rend le PDF « avant » en cas d'échec.
    void pdfDuBrief().then((p) => actif && setPdf(p));
    return () => {
      actif = false;
    };
  }, [rejoue, brief]);

  if (!rejoue)
    return (
      <Link href="/brief" className={BOUTON_ENTETE}>
        Voir mon brief
      </Link>
    );
  return (
    <a href={pdf} target="_blank" rel="noopener" className={BOUTON_ENTETE}>
      Voir mon brief
      <span className="sr-only">, PDF, s&apos;ouvre dans un nouvel onglet</span>
    </a>
  );
}

/** En direct, le brief se lit avec un compte : identifiant et mot de passe (PR #42). */
function Connexion({ onConnecte }: { onConnecte: () => void }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function connecter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const champs = new FormData(e.currentTarget);
    setEnCours(true);
    setErreur(null);
    try {
      await login(
        String(champs.get("identifiant")),
        String(champs.get("mot_de_passe")),
      );
      onConnecte();
    } catch (cause) {
      setErreur(
        cause instanceof ApiError
          ? cause.message
          : "La connexion a échoué. Vérifie l'identifiant, puis réessaie.",
      );
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="flex max-w-sm flex-col gap-4 rounded-lg border border-line bg-surface p-4">
      <h2 className="text-xl leading-tight font-bold">
        Connecte-toi pour lire ton brief
      </h2>
      <form onSubmit={connecter} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor="identifiant" className="text-sm font-semibold">
            Identifiant
          </label>
          <Input
            id="identifiant"
            name="identifiant"
            autoComplete="username"
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="mot-de-passe" className="text-sm font-semibold">
            Mot de passe
          </label>
          <Input
            id="mot-de-passe"
            name="mot_de_passe"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {erreur && (
          <p role="alert" className="font-medium text-haute-text">
            {erreur}
          </p>
        )}
        <Button type="submit" disabled={enCours}>
          Se connecter
        </Button>
      </form>
      <div className="border-t border-line pt-4">
        <EntrerEnDemo onEntre={onConnecte} />
      </div>
    </div>
  );
}

function EnTeteCarte({
  children,
  heure,
}: {
  children: React.ReactNode;
  heure: string;
}) {
  return (
    <header className="flex items-center justify-between gap-3">
      {children}
      <span className="font-mono text-[15px] tabular-nums">
        {heureCourte(heure)}
      </span>
    </header>
  );
}

type Reglage = {
  /** Brief rejoué : la réparation enregistrée de la démo, sans saisie. */
  rejoue: boolean;
  signataire: string;
  onReglee: (fiche: Fiche) => void;
};

/**
 * Carte d'un problème (V2-4 : .e-prob) : gravité et heure, titre, lieu, description, pont,
 * source, puis « C'est réglé » (PATCH statut résolu, après confirmation dans la carte).
 */
function CarteProbleme({
  probleme,
  pontCourt = false,
  reglage,
}: {
  probleme: BriefProbleme;
  /** Même procédure qu'une carte plus haut : une ligne au lieu du bloc. */
  pontCourt?: boolean;
  reglage: Reglage | null;
}) {
  const { fiche, source, pont } = probleme;
  const [confirmer, setConfirmer] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  return (
    <article className="min-w-0 rounded-lg border border-line bg-surface p-4 [overflow-wrap:anywhere]">
      <EnTeteCarte heure={fiche.heure}>
        <PastilleGravite gravite={fiche.gravite} />
      </EnTeteCarte>
      <h3 className="mt-2 mb-0.5 text-[19px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
        {fiche.lieu && <span className="sr-only">, </span>}
        {fiche.lieu && (
          <span className="ml-2 text-[15px] font-normal text-muted-foreground">
            {lieuCourt(fiche.lieu)}
          </span>
        )}
      </h3>
      <p className="text-pretty">{fiche.description}</p>
      {pont && pontCourt && (
        <p className="mt-2.5 flex items-start gap-1.5 border-l-[3px] border-teal pl-2.5 text-sm font-medium text-pretty text-muted-foreground">
          <Link2
            className="mt-0.5 size-4 shrink-0 text-teal-text"
            aria-hidden
          />
          <span>
            Même procédure que plus haut : {pont.source.titre}
            {pont.source.minute && (
              <>
                , à <span className="font-mono">{pont.source.minute}</span>
              </>
            )}
          </span>
        </p>
      )}
      {pont && !pontCourt && (
        <div className="mt-3 rounded-md rounded-l-sm border-l-[3px] border-teal bg-sunk px-3.5 py-3">
          <p className="mb-1 flex items-center gap-1.5 text-[13px] font-bold text-teal-text">
            <Link2 className="size-4" aria-hidden />
            {/* Le même libellé que le brief imprimé (J21). */}
            Pont vers {pont.source.auteur ?? "l'expert"}
          </p>
          <p className="mb-2.5 text-pretty text-(--teal-ink)">
            <Heures texte={pont.texte} />
          </p>
          <div className="max-w-[320px]">
            <BoutonSource source={pont.source} />
          </div>
          {/* Sur téléphone, l'extrait reste dans la fenêtre de la source, à un appui :
              la carte tient sur l'écran (J21). */}
          {pont.source.extrait && (
            <p className="mt-2 hidden text-sm text-pretty text-(--teal-ink) [overflow-wrap:anywhere] min-[1100px]:block">
              « {pont.source.extrait} »
            </p>
          )}
        </div>
      )}
      <footer className="mt-2.5 flex flex-wrap items-center gap-2">
        <div className="max-w-[320px] min-w-0 flex-[1_1_180px]">
          <BoutonSource source={source} fiche={fiche} />
        </div>
        {reglage && !confirmer && (
          <Button
            ref={bouton}
            variant="outline"
            onClick={() => setConfirmer(true)}
            className="h-11 px-4 text-[15px]"
          >
            C&apos;est réglé
          </Button>
        )}
      </footer>
      {reglage && confirmer && (
        <ConfirmerReglage
          fiche={fiche}
          reglage={reglage}
          onAnnuler={() => {
            setConfirmer(false);
            requestAnimationFrame(() => bouton.current?.focus());
          }}
        />
      )}
    </article>
  );
}

function erreurReglage(cause: unknown) {
  if (cause instanceof ApiError && cause.code === "ECRITURE_A_VERIFIER")
    return "Pas sûr que la fiche soit passée en réglé. Recharge la relève avant de réessayer.";
  if (cause instanceof ApiError && cause.status >= 400 && cause.status < 500)
    return cause.message;
  return "La fiche reste ouverte. Vérifie la connexion, puis réessaie.";
}

/** Confirmation dans la carte : ce qui a été fait, qui signe, puis le PATCH. */
function ConfirmerReglage({
  fiche,
  reglage,
  onAnnuler,
}: {
  fiche: Fiche;
  reglage: Reglage;
  onAnnuler: () => void;
}) {
  const [note, setNote] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const id = useId();
  // En direct, pas d'heure envoyée : le serveur prend la sienne (docs/API.md, O27).
  const envoi: { par: string; note: string; heure?: string } = reglage.rejoue
    ? REPARATION_REJOUEE
    : { par: reglage.signataire, note: note.trim() };

  async function valider(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!envoi.note) {
      setErreur("Dis en une phrase ce qui a été fait, puis valide.");
      return;
    }
    setEnCours(true);
    setErreur(null);
    try {
      const { fiche: reglee } = await resolveReport(
        fiche.id,
        envoi.par,
        envoi.note,
        envoi.heure,
      );
      reglage.onReglee(
        reglee.resolution
          ? reglee
          : {
              ...fiche,
              statut: "resolu",
              resolution: {
                par: envoi.par,
                note: envoi.note,
                le: envoi.heure ?? new Date().toISOString(),
              },
            },
      );
    } catch (cause) {
      setErreur(erreurReglage(cause));
      setEnCours(false);
    }
  }

  return (
    <form
      onSubmit={valider}
      aria-labelledby={`${id}-question`}
      className="entree mt-3 rounded-md bg-sunk p-3.5"
    >
      <p id={`${id}-question`} className="font-semibold text-pretty">
        Passer « {titreFiche(fiche.materiel, fiche.organe)} » en réglé ?
      </p>
      {reglage.rejoue ? (
        <p className="mt-1 text-sm text-pretty text-muted-foreground">
          {`Démo rejouée : la réparation enregistrée de ${envoi.par}, « ${envoi.note} »`}
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-1.5">
          <label htmlFor={`${id}-note`} className="text-sm font-semibold">
            Ce qui a été fait
          </label>
          <Input
            id={`${id}-note`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
            autoComplete="off"
            aria-describedby={`${id}-signe`}
            aria-invalid={erreur !== null && !envoi.note}
          />
          <p id={`${id}-signe`} className="text-sm text-muted-foreground">
            Signé {envoi.par}, à l&apos;heure du serveur.
          </p>
        </div>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2">
        <Button type="submit" disabled={enCours} autoFocus={reglage.rejoue}>
          Oui, c&apos;est réglé
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={enCours}
          onClick={onAnnuler}
        >
          Annuler
        </Button>
      </div>
      {erreur && (
        <p role="alert" className="mt-3 text-sm font-medium text-haute-text">
          {erreur}
        </p>
      )}
    </form>
  );
}

/** Carte d'un problème réglé : en creux, avec qui l'a réglé et comment. */
function CarteReglee({
  resolu,
  nouvelle = false,
}: {
  resolu: BriefResolu;
  nouvelle?: boolean;
}) {
  const { fiche, source, texte } = resolu;
  return (
    <article
      id={`regle-${source.id}`}
      className={`min-w-0 scroll-mt-4 rounded-lg border border-line bg-sunk p-4 [overflow-wrap:anywhere] ${nouvelle ? "reglee-arrivee" : ""}`}
    >
      <EnTeteCarte heure={fiche.resolution?.le ?? fiche.heure}>
        <PastilleGravite gravite="regle" surFondCreux />
      </EnTeteCarte>
      {nouvelle ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-teal-text">
          <span className="coche-arrivee flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check aria-hidden className="size-3.5" strokeWidth={3} />
          </span>
          Validé à l’instant
        </p>
      ) : null}
      <h3 className="mt-2 mb-0.5 text-[19px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
      </h3>
      <p className="text-pretty text-muted-foreground">
        <Heures texte={texte} />
      </p>
      <footer className="mt-2.5 max-w-[320px]">
        <BoutonSource source={source} fiche={fiche} />
      </footer>
    </article>
  );
}

function TourReleve({
  tour,
  ficheDe,
  occupe,
  onReessayer,
}: {
  tour: Tour;
  ficheDe: (id: string) => Fiche | undefined;
  occupe: boolean;
  onReessayer: () => void;
}) {
  const { reponse } = tour;
  return (
    <>
      <MessageAgent>{tour.question}</MessageAgent>

      {tour.etat === "envoi" && (
        <EnAttente>Lecture des fiches du secteur</EnAttente>
      )}

      {tour.etat === "erreur" && (
        <CarteEcho>
          <p role="alert" className="font-medium text-haute-text">
            La réponse n&apos;est pas arrivée. Vérifie la connexion, puis
            réessaie.
          </p>
          <Button className="mt-3" onClick={onReessayer} disabled={occupe}>
            Réessayer
          </Button>
        </CarteEcho>
      )}

      {tour.etat === "reponse" && reponse && (
        <CarteEcho>
          {reponse.sait ? (
            <>
              <p className="max-w-[62ch] text-[17px] text-pretty">
                <TexteCite
                  texte={reponse.reponse}
                  sources={reponse.sources}
                  ficheDe={ficheDe}
                />
              </p>
              <ListeSources sources={reponse.sources} ficheDe={ficheDe} />
            </>
          ) : (
            <>
              <p className="text-[26px] leading-tight font-bold tracking-[-0.01em]">
                Je ne sais pas.
              </p>
              <Note className="mt-2">
                Aucune fiche ne répond à cette question : Écho ne répond pas.
              </Note>
            </>
          )}
          <BadgeCalcul calcul={reponse.calcul} />
        </CarteEcho>
      )}
    </>
  );
}
