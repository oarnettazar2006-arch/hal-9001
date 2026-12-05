"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Repeat } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte } from "@/components/hal/coque";
import {
  CarteEcho,
  Compteur,
  EnAttente,
  Fait,
  Fil,
  MessageAgent,
  Note,
  Puce,
} from "@/components/hal/fil";
import { ListeSources, TexteCite } from "@/components/hal/source";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  getProposals,
  getSession,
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
import { heureCourte } from "@/lib/hal/types";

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
  const [session, setSession] = useState<SessionResponse | null>(null);
  const compteur = useRef(0);

  const nom = session?.utilisateur?.nom ?? "Sans compte";
  const niveau = session?.niveau ?? 1;
  useContexte(nom, `Niveau ${niveau}`);

  useEffect(() => {
    let actif = true;
    getSession().then(
      (s) => actif && setSession(s),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  const occupe = tours.some((t) => t.etat === "envoi");

  function modifier(cle: number, patch: Partial<Tour>) {
    setTours((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
  }

  async function chercher(tour: Tour) {
    try {
      const reponse = await demander(tour.question, tour.precisions);
      modifier(tour.cle, { etat: "reponse", reponse });
    } catch (e) {
      modifier(tour.cle, { etat: "erreur", erreur: messageErreur(e) });
    }
  }

  function poser(question: string, precisions: Precision[] = []) {
    const texte = question.trim();
    if (!texte || occupe) return;
    const role = session?.utilisateur
      ? `, ${session.utilisateur.nom}`
      : ", sans compte";
    const tour: Tour = {
      cle: ++compteur.current,
      question: texte,
      precisions,
      lecteur: `Réponse au niveau ${niveau}${role}`,
      etat: "envoi",
    };
    setTours((ts) => [...ts, tour]);
    setSaisie("");
    chercher(tour);
  }

  function reessayer(tour: Tour) {
    modifier(tour.cle, { etat: "envoi", erreur: undefined });
    chercher(tour);
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-balance">
          La mémoire des anciens
        </h1>
        <p className="mt-1.5 max-w-[68ch] text-pretty text-muted-foreground">
          Chaque réponse cite sa source. Sans source fiable, Écho dit « Je ne
          sais pas. ».
        </p>
      </header>

      <section aria-labelledby="titre-frequentes">
        <h2
          id="titre-frequentes"
          className="mb-2 text-[13px] text-muted-foreground"
        >
          Questions fréquentes
        </h2>
        <div className="flex flex-wrap gap-2">
          {QUESTIONS.map((q) => (
            <Puce key={q} question disabled={occupe} onClick={() => poser(q)}>
              {q}
            </Puce>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="titre-niveau"
        className="rounded-lg border border-line bg-surface p-4"
      >
        <h2 id="titre-niveau" className="text-[13px] text-muted-foreground">
          Niveau du lecteur
        </h2>
        <p className="mt-0.5 font-semibold">
          {session?.utilisateur?.nom ?? "Sans compte"}
          <span className="ml-2 font-mono text-sm font-normal text-muted-foreground">
            N{niveau}
          </span>
        </p>
        <Note className="mt-1">
          Une source au-dessus de ton niveau n&apos;est jamais citée. Change de
          compte dans les paramètres, en haut à droite.
        </Note>
      </section>

      <Boucle />

      {/* Le fil s'écrit sous les questions fréquentes : elles restent en haut, comme les premiers messages. */}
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

      <BarreDock
        libelle="Ta question"
        placeholder="Pose ta question"
        valeur={saisie}
        onValeur={setSaisie}
        onTexte={poser}
        occupe={occupe}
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
          <p className="mb-1.5 text-[13px] text-muted-foreground">
            {tour.lecteur}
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
              <p className="text-[26px] leading-tight font-bold">
                Je ne sais pas.
              </p>
              <Note className="mt-1.5">
                Aucune source fiable ne répond à cette question. Écho ne devine
                pas.
              </Note>
            </>
          ) : (
            <>
              <p className="text-pretty">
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
        </CarteEcho>
      )}
    </>
  );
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
      {proposition.texte.split("\n\n").map((p, i) => (
        <p key={i} className="mb-2 text-[15px] text-pretty">
          {p}
        </p>
      ))}
      {validee ? (
        <Fait>
          Validée par {validee.par} à {heureCourte(validee.le)}. Elle est
          maintenant citée dans Questions.
        </Fait>
      ) : (
        <>
          {erreur && (
            <p role="alert" className="mb-2 font-medium text-haute-text">
              {erreur}
            </p>
          )}
          <Button
            className="mt-1"
            disabled={enCours}
            onClick={() => valider(proposition)}
          >
            <Check aria-hidden />
            Valider en tant que Nadia
          </Button>
        </>
      )}
    </article>
  );
}
