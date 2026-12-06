"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Repeat } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte, useSourceDefaut } from "@/components/hal/coque";
import {
  BadgeCalcul,
  CarteEcho,
  Chiffres,
  auMoins,
  Compteur,
  EnAttente,
  Fait,
  Fil,
  Heures,
  MessageAgent,
  Note,
  Puce,
  jourCourt,
} from "@/components/hal/fil";
import { ListeSources, TexteCite } from "@/components/hal/source";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  getDemoState,
  getProposals,
  getSession,
  MESSAGE_QUESTION_TROP_LONGUE,
  questionTropLongue,
  validateProposal,
  type Proposition,
  type SessionResponse,
} from "@/lib/api";
import {
  demander,
  PRECISIONS_MAX,
  questionsCourantes,
  type Precision,
  type ReponseFormation,
} from "@/lib/formation/demander";
import { QUI_RELEVE, nomAffiche } from "@/lib/hal/demo";
import { cn } from "@/lib/utils";

/** Lecteurs de la démo : chaque bouton ouvre la scène de son compte (mode rejoué, docs/API.md O16). */
const LECTEURS = [
  {
    scene: "stagiaire",
    role: "stagiaire",
    libelle: "Camille, stagiaire",
    niveau: 1,
  },
  {
    scene: "referent",
    role: "referent",
    libelle: "Nadia, référente",
    niveau: 3,
  },
] as const;

// Données simulées : les questions du fichier de démo. Sinon : celles que le serveur connaît.
const QUESTIONS =
  process.env.NEXT_PUBLIC_USE_MOCKS === "1"
    ? questionsCourantes.map((q) => q.libelle)
    : [
        "Comment débloquer une porte qui ne se verrouille plus ?",
        "Que faire si un courriel me demande mon mot de passe ?",
        "Comment remplacer un pantographe ?",
      ];

type Tour = {
  cle: number;
  question: string;
  precisions: Precision[];
  /** Qui lisait, et à quel niveau, quand la question est partie. */
  lecteur: string;
  etat: "envoi" | "reponse" | "erreur";
  reponse?: ReponseFormation;
  erreur?: string;
};

function messageErreur(e: unknown) {
  // O29 : le plafond de la question, dit tel quel (ce qui ne va pas, puis quoi faire).
  if (e instanceof ApiError && e.code === "QUESTION_TROP_LONGUE")
    return e.message;
  if (
    e instanceof ApiError &&
    (e.code === "BACKEND_INDISPONIBLE" ||
      e.code === "MODELE_INDISPONIBLE" ||
      e.status >= 500)
  ) {
    return "Le serveur ne répond pas. Attends quelques secondes, puis réessaie.";
  }
  return "La réponse n'est pas arrivée. Vérifie la connexion, puis réessaie.";
}

/**
 * Formation : une question au savoir des anciens. Chaque réponse cite ses sources,
 * au niveau d'accès du lecteur. Sans source fiable : « Je ne sais pas. ».
 */
export function Formation() {
  const [tours, setTours] = useState<Tour[]>([]);
  const [saisie, setSaisie] = useState("");
  const [erreurBarre, setErreurBarre] = useState<string | null>(null);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [scenes, setScenes] = useState<Partial<Record<string, string>>>({});
  const compteur = useRef(0);

  // Un seul nom selon le mode (O30) : le compte connecté, la session de démo, sinon Quentin.
  const nom = nomAffiche(session, QUI_RELEVE);
  const niveau = session?.niveau ?? 1;
  useContexte(nom, `Niveau ${niveau}`);

  useEffect(() => {
    let actif = true;
    getSession().then(
      (s) => actif && setSession(s),
      () => undefined,
    );
    // En mode rejoué, chaque lecteur de démo s'ouvre par le lien de sa scène.
    getDemoState().then(
      (d) =>
        actif &&
        d.scenes_actives &&
        setScenes(
          Object.fromEntries((d.scenes ?? []).map((s) => [s.nom, s.lien])),
        ),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  // Sur ordinateur, la colonne montre la vidéo citée par la dernière réponse.
  const derniereVideo = [...tours]
    .reverse()
    .flatMap((t) => t.reponse?.sources ?? [])
    .find((s) => s.type === "video");
  useSourceDefaut(derniereVideo ? { source: derniereVideo } : null);

  const occupe = tours.some((t) => t.etat === "envoi");

  function modifier(cle: number, patch: Partial<Tour>) {
    setTours((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
  }

  async function chercher(tour: Tour) {
    try {
      const reponse = await auMoins(demander(tour.question, tour.precisions));
      modifier(tour.cle, { etat: "reponse", reponse });
    } catch (e) {
      modifier(tour.cle, { etat: "erreur", erreur: messageErreur(e) });
    }
  }

  function poser(question: string, precisions: Precision[] = []) {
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
      precisions,
      lecteur: `Réponse au niveau ${niveau}, ${nom}`,
      etat: "envoi",
    };
    setTours((ts) => [...ts, tour]);
    setSaisie("");
    // Ne rejette jamais : chercher() passe le tour en erreur.
    void chercher(tour);
  }

  function reessayer(tour: Tour) {
    modifier(tour.cle, { etat: "envoi", erreur: undefined });
    void chercher(tour);
  }

  const lecteurs = LECTEURS.filter((l) => scenes[l.scene]);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="mb-1 text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance">
          Le savoir des experts
        </h1>
        {/* Accroche choisie par Josué (J21). */}
        <p className="max-w-[68ch] text-pretty text-muted-foreground">
          Écho garde le savoir des experts et le transmet à l&apos;équipe
          suivante. Chaque réponse cite sa source, la vidéo à la minute près.
          Sans source fiable, Écho dit : « Je ne sais pas. »
        </p>
      </header>

      {/* Ordre de V2-4 : le fil d'abord, puis le lecteur et les questions d'exemple. */}
      {tours.length > 0 && (
        <Fil
          nombre={tours.length + tours.filter((t) => t.etat !== "envoi").length}
        >
          {tours.map((t) => (
            <TourFormation
              key={t.cle}
              tour={t}
              occupe={occupe}
              onReessayer={() => reessayer(t)}
              onPreciser={(question, choix) =>
                poser(t.question, [...t.precisions, { question, choix }])
              }
            />
          ))}
        </Fil>
      )}

      <section
        aria-labelledby="titre-niveau"
        className="mt-1 rounded-lg border border-line bg-surface p-4"
      >
        <h2 id="titre-niveau" className="mb-1 text-lg font-bold">
          Niveau du lecteur
        </h2>
        <p className="mb-2.5 text-[15px] text-pretty text-muted-foreground">
          Tu lis au niveau <span className="font-mono">{niveau}</span>, {nom}.
          Une source au-dessus de ce niveau n&apos;est jamais lue.
          {lecteurs.length === 0 && " Change de compte en haut à droite."}
        </p>
        {lecteurs.length > 0 && (
          <ul
            aria-label="Lecteurs de la démo"
            className="mb-4 flex flex-wrap gap-2"
          >
            {lecteurs.map((l) => {
              const actif = session?.utilisateur?.role === l.role;
              return (
                <li key={l.scene}>
                  <a
                    href={`${scenes[l.scene]}?vers=${encodeURIComponent("/formation")}`}
                    aria-current={actif || undefined}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full border px-3.5 text-[15px] font-medium transition-colors duration-150 ease-hal",
                      actif
                        ? "border-teal-text bg-teal-text text-surface"
                        : "border-line bg-surface hover:bg-sunk",
                    )}
                  >
                    {l.libelle}
                    <span className="ml-1.5 font-mono text-[13px] opacity-80">
                      N{l.niveau}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        <div
          role="group"
          aria-label="Questions d'exemple"
          className="flex flex-wrap gap-2"
        >
          {QUESTIONS.map((q) => (
            <Puce key={q} question disabled={occupe} onClick={() => poser(q)}>
              {q}
            </Puce>
          ))}
        </div>
      </section>

      <Boucle />

      <BarreDock
        libelle="Ta question"
        placeholder="Pose ta question"
        valeur={saisie}
        onValeur={(valeur) => {
          setSaisie(valeur);
          if (!questionTropLongue(valeur)) setErreurBarre(null);
        }}
        onTexte={poser}
        occupe={occupe}
        erreur={erreurBarre}
        onErreur={setErreurBarre}
      />
    </div>
  );
}

function TourFormation({
  tour,
  occupe,
  onReessayer,
  onPreciser,
}: {
  tour: Tour;
  occupe: boolean;
  onReessayer: () => void;
  onPreciser: (question: string, choix: string) => void;
}) {
  const { reponse } = tour;
  const precision =
    reponse?.precision && tour.precisions.length < PRECISIONS_MAX
      ? reponse.precision
      : null;
  const etapes = reponse?.etapes ?? [];

  return (
    <>
      <MessageAgent>
        {tour.question}
        {tour.precisions.length > 0 &&
          ` (${tour.precisions.map((p) => p.choix).join(", ")})`}
      </MessageAgent>

      {tour.etat === "envoi" && (
        <EnAttente>Recherche dans les fiches et les documents</EnAttente>
      )}

      {tour.etat === "erreur" && (
        <CarteEcho>
          <p role="alert" className="font-medium text-haute-text">
            {tour.erreur}
          </p>
          <Button className="mt-3" onClick={onReessayer} disabled={occupe}>
            Réessayer
          </Button>
        </CarteEcho>
      )}

      {tour.etat === "reponse" && reponse && (
        <CarteEcho>
          <p className="mb-2 text-[13px] text-muted-foreground">
            <Chiffres texte={tour.lecteur} />
          </p>
          {precision ? (
            <fieldset>
              <legend className="mb-3 font-semibold text-pretty">
                {precision.question}
              </legend>
              <div className="flex flex-wrap gap-2">
                {precision.options.map((option) => (
                  <Puce
                    key={option}
                    question
                    disabled={occupe}
                    onClick={() => onPreciser(precision.question, option)}
                  >
                    {option}
                  </Puce>
                ))}
              </div>
            </fieldset>
          ) : !reponse.sait ? (
            <>
              <p className="text-[26px] leading-tight font-bold tracking-[-0.01em]">
                Je ne sais pas.
              </p>
              <Note className="mt-2">
                Aucune source fiable à ton niveau ne répond à cette question.
                Écho ne devine pas.
              </Note>
            </>
          ) : (
            <>
              <p className="max-w-[62ch] text-[17px] text-pretty">
                <TexteCite texte={reponse.reponse} sources={reponse.sources} />
              </p>
              {etapes.length > 0 && (
                <ol
                  aria-label="Étapes"
                  className="mt-3.5 flex flex-col gap-2.5"
                >
                  {etapes.map((etape, i) => (
                    <li key={i} className="flex gap-3">
                      <span
                        aria-hidden
                        className="grid size-7 shrink-0 place-items-center rounded-full bg-sunk font-mono text-[13px]"
                      >
                        {i + 1}
                      </span>
                      <p className="pt-0.5 text-pretty">
                        <TexteCite texte={etape} sources={reponse.sources} />
                      </p>
                    </li>
                  ))}
                </ol>
              )}
              <ListeSources sources={reponse.sources} />
            </>
          )}
          {!precision && <BadgeCalcul calcul={reponse.calcul} />}
        </CarteEcho>
      )}
    </>
  );
}

/** Début du paragraphe des solutions dans le texte d'une proposition (backend, formation/loop.py). */
const SOLUTIONS = "Solutions notées";

/** Les paragraphes d'une proposition, la solution notée en premier quand il y en a une. */
function conclusionDAbord(texte: string) {
  const paragraphes = texte.split("\n\n");
  const solution = paragraphes.findIndex((p) => p.startsWith(SOLUTIONS));
  if (solution <= 0) return paragraphes;
  return [
    paragraphes[solution],
    ...paragraphes.filter((_, i) => i !== solution),
  ];
}

/**
 * La boucle du terrain : après trois signalements proches, Écho propose une fiche.
 * La référente la valide ; elle devient alors une source de Formation.
 */
function Boucle() {
  const [proposition, setProposition] = useState<Proposition | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    getProposals().then(
      ({ propositions }) => {
        if (!actif) return;
        setProposition(
          propositions.find((p) => p.statut === "proposee") ??
            propositions.find((p) => p.statut === "validee") ??
            null,
        );
      },
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  if (!proposition) return null;
  const validee = proposition.statut === "validee" && proposition.decision;

  async function valider(p: Proposition) {
    setEnCours(true);
    setErreur(null);
    try {
      const r = await validateProposal(p.id, "Nadia");
      setProposition(r.proposition);
    } catch {
      setErreur(
        "La validation n'est pas partie. Vérifie la connexion, puis réessaie.",
      );
    } finally {
      setEnCours(false);
    }
  }

  return (
    <article className="rounded-lg border border-line bg-surface p-4">
      <header className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Repeat className="size-4" aria-hidden />
        <span>Proposée par la boucle</span>
        <span className="ml-auto flex items-center gap-1.5">
          <Compteur>{proposition.nombre}</Compteur>
          signalements
        </span>
      </header>
      <h2 className="my-1.5 text-[19px] leading-tight font-bold">
        {proposition.titre}
      </h2>
      {/* La conclusion d'abord (J21) : ce qui a marché, puis les signalements qui y ont mené. */}
      {conclusionDAbord(proposition.texte).map((p, i) => (
        <p
          key={i}
          className={cn(
            "mb-2 text-[15px] text-pretty",
            i > 0 && p.startsWith("Problème") && "text-muted-foreground",
            i === 0 && p.startsWith(SOLUTIONS) && "font-semibold",
          )}
        >
          <Heures texte={p} />
        </p>
      ))}
      {validee ? (
        <Fait>
          {/* Date seule, sans l'heure (décision d'Oscar, 23h16) : en rejoué, l'heure
              de validation enregistrée ne suit pas l'histoire de la démo. */}
          Validée par {validee.par}, le{" "}
          <span className="font-mono">{jourCourt(validee.le)}</span>. Elle est
          maintenant citée dans Formation.
        </Fait>
      ) : (
        <>
          {erreur && (
            <p role="alert" className="mb-2 font-medium text-haute-text">
              {erreur}
            </p>
          )}
          {/* À contour : l'action principale de l'écran reste la question (J21).
              La validation revient à la référente : le bouton le dit sans « en tant que ». */}
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Button
              variant="outline"
              disabled={enCours}
              onClick={() => valider(proposition)}
            >
              <Check aria-hidden />
              Valider la solution
            </Button>
            <span className="text-sm text-muted-foreground">
              Validation par Nadia, référente
            </span>
          </div>
        </>
      )}
    </article>
  );
}
