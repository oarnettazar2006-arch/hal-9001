"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link2, TriangleAlert, Volume2 } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte } from "@/components/hal/coque";
import {
  CarteEcho,
  Compteur,
  EnAttente,
  Fil,
  MessageAgent,
  Note,
  PastilleGravite,
  Puce,
  jourCourt,
  titreFiche,
} from "@/components/hal/fil";
import { BoutonMonService } from "@/components/hal/mon-service";
import { Semaine } from "@/components/hal/semaine";
import {
  BoutonSource,
  ListeSources,
  TexteCite,
  VIDEOS_VISIBLES,
} from "@/components/hal/source";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ApiError,
  askBrief,
  getBrief,
  getSectors,
  login,
  type BriefProbleme,
  type BriefResolu,
  type BriefResponse,
  type Fiche,
  type Reponse,
} from "@/lib/api";
import { heureCourte } from "@/lib/hal/types";
import {
  creneau,
  filtrerBrief,
  useMonService,
} from "@/lib/service/mon-service";

// Démo : Quentin prend son service à 19h00, secteur Gare de Lyon.
// Le créneau (Mon service) fixe la période : depuis la fin du service précédent
// jusqu'au départ.
const QUI = "Quentin";
const EXEMPLE = "Qu'est-ce qui s'est passé aujourd'hui sur les portes ?";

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

/** Ce que la voix lit : les chiffres, puis chaque problème, puis ce qui est réglé. */
function texteParle(brief: BriefResponse) {
  return [
    brief.metriques?.texte,
    brief.metriques?.alerte,
    ...brief.problemes.map(
      (p) =>
        `${titreFiche(p.fiche.materiel, p.fiche.organe)}. ${p.fiche.description} ${VIDEOS_VISIBLES ? (p.pont?.texte ?? "") : ""}`,
    ),
    ...brief.resolus.map((r) => r.texte),
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Relève : le brief de la prise de service. Ce qui reste à surveiller, ce qui est réglé,
 * et le pont vers la procédure de l'expert. Une question sur la journée reçoit une réponse citée.
 */
export function Releve({ secteur }: { secteur: string }) {
  const service = useMonService();
  const plage = useMemo(() => creneau(service), [service]);
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);
  const [tours, setTours] = useState<Tour[]>([]);
  const [saisie, setSaisie] = useState("");
  const [lecture, setLecture] = useState(false);
  const [vue, setVue] = useState<"service" | "semaine">("service");
  const compteur = useRef(0);

  const nomSecteur = etat.etat === "pret" ? etat.nomSecteur : "";
  useContexte(QUI, "Prise de service");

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
        // En direct, le brief demande un compte (docs/API.md).
        const connexion =
          e instanceof ApiError && e.code === "CONNEXION_REQUISE";
        setEtat({ etat: connexion ? "connexion" : "erreur" });
      });
    return () => {
      actif = false;
    };
  }, [essai, plage, secteur]);

  // La voix s'arrête quand on quitte l'écran.
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const brief = etat.etat === "pret" ? etat.brief : null;
  const fiches = useMemo(() => {
    const parSource = new Map<string, Fiche>();
    for (const p of brief?.problemes ?? []) parSource.set(p.source.id, p.fiche);
    for (const r of brief?.resolus ?? []) parSource.set(r.source.id, r.fiche);
    return parSource;
  }, [brief]);
  const ficheDe = (id: string) => fiches.get(id);

  const occupe = tours.some((t) => t.etat === "envoi");

  function modifier(cle: number, patch: Partial<Tour>) {
    setTours((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
  }

  async function chercher(tour: Tour) {
    try {
      const reponse = await askBrief({
        secteur,
        depuis: plage.finPrecedent,
        question: tour.question,
      });
      modifier(tour.cle, { etat: "reponse", reponse });
    } catch {
      modifier(tour.cle, { etat: "erreur" });
    }
  }

  function poser(question: string) {
    const texte = question.trim();
    if (!texte || occupe) return;
    const tour: Tour = {
      cle: ++compteur.current,
      question: texte,
      etat: "envoi",
    };
    setTours((ts) => [...ts, tour]);
    setSaisie("");
    chercher(tour);
  }

  function ecouter() {
    const voix = window.speechSynthesis;
    if (!voix || !brief) return;
    voix.cancel();
    if (lecture) {
      setLecture(false);
      return;
    }
    const phrase = new SpeechSynthesisUtterance(texteParle(brief));
    phrase.lang = "fr-FR";
    phrase.onend = () => setLecture(false);
    phrase.onerror = () => setLecture(false);
    setLecture(true);
    voix.speak(phrase);
  }

  const rien =
    brief && brief.problemes.length === 0 && brief.resolus.length === 0;

  return (
    <div className="fondu flex flex-col gap-5">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-[15px] text-muted-foreground">
            Brief de {QUI}, prise de service à {heureCourte(plage.debut)}
          </p>
          <div className="flex items-center gap-2">
            {brief && !rien && (
              <Button
                variant="outline"
                onClick={ecouter}
                aria-pressed={lecture}
                className="h-11"
              >
                <Volume2 aria-hidden />
                {lecture ? "Arrêter" : "Écouter"}
              </Button>
            )}
            <BoutonMonService />
          </div>
        </div>
        <h1 className="mt-2 text-[28px] leading-[1.15] font-bold tracking-[-0.01em] text-balance">
          {nomSecteur.replace(" · ", ", ") || "Relève"}
        </h1>
        <p className="mt-1 text-muted-foreground">
          Tout depuis {heureCourte(plage.finPrecedent)}, le{" "}
          {jourCourt(plage.finPrecedent)}
        </p>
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

      {brief && (
        <div
          role="group"
          aria-label="Période affichée"
          className="flex self-start rounded-full bg-sunk p-1"
        >
          {(["service", "semaine"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vue === v}
              onClick={() => setVue(v)}
              className={`h-11 rounded-full px-5 text-[15px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                vue === v
                  ? "bg-surface text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {v === "service" ? "Service" : "Semaine"}
            </button>
          ))}
        </div>
      )}

      {brief && vue === "semaine" && (
        <Semaine secteur={secteur} problemes={brief.problemes} />
      )}

      {brief && vue === "service" && (
        <>
          {brief.metriques && (
            <div className="rounded-lg border border-line bg-surface p-4">
              <p className="text-pretty">{brief.metriques.texte}</p>
              {brief.metriques.alerte && (
                <p className="mt-2.5 flex items-start gap-2 border-t border-line pt-2.5 font-semibold text-pretty text-haute-text">
                  <TriangleAlert
                    className="mt-0.5 size-5 shrink-0"
                    aria-hidden
                  />
                  {brief.metriques.alerte}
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
                Change la période avec le bouton de ton service, en haut.
              </Note>
            </div>
          ) : (
            <>
              <section aria-labelledby="titre-surveiller">
                <h2
                  id="titre-surveiller"
                  className="mb-3 flex items-center gap-2 text-xl font-bold"
                >
                  À surveiller
                  <Compteur>{brief.problemes.length}</Compteur>
                </h2>
                {brief.problemes.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {brief.problemes.map((p) => (
                      <CarteProbleme key={p.source.id} probleme={p} />
                    ))}
                  </div>
                ) : (
                  <Note>Plus rien à surveiller. Tout est réglé.</Note>
                )}
              </section>

              <section aria-labelledby="titre-regle">
                <h2
                  id="titre-regle"
                  className="mb-3 flex items-center gap-2 text-xl font-bold text-balance"
                >
                  Réglé depuis ta dernière prise de service
                  <Compteur>{brief.resolus.length}</Compteur>
                </h2>
                {brief.resolus.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {brief.resolus.map((r) => (
                      <CarteReglee key={r.source.id} resolu={r} />
                    ))}
                  </div>
                ) : (
                  <Note>
                    Rien de réglé pour l&apos;instant. Une réparation dictée
                    dans Rapport clôt la fiche du problème.
                  </Note>
                )}
              </section>
            </>
          )}
        </>
      )}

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
                    chercher(t);
                  }}
                />
              ))}
            </Fil>
          )}

          <div>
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
        onValeur={setSaisie}
        onTexte={poser}
        occupe={occupe || !brief}
      />
    </div>
  );
}

/** En direct, le brief se lit avec un compte : identifiant et mot de passe. */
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
    <form
      onSubmit={connecter}
      className="flex max-w-sm flex-col gap-4 rounded-lg border border-line bg-surface p-4"
    >
      <h2 className="text-xl leading-tight font-bold">
        Connecte-toi pour lire ton brief
      </h2>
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
      <span className="font-mono text-sm text-muted-foreground tabular-nums">
        {heureCourte(heure)}
      </span>
    </header>
  );
}

function CarteProbleme({ probleme }: { probleme: BriefProbleme }) {
  const { fiche, source, pont } = probleme;
  return (
    <article className="rounded-lg border border-line bg-surface p-4">
      <EnTeteCarte heure={fiche.heure}>
        <PastilleGravite gravite={fiche.gravite} />
      </EnTeteCarte>
      <h3 className="mt-2 text-[19px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
        {fiche.lieu && <span className="sr-only">, </span>}
        {fiche.lieu && (
          <span className="ml-2 text-[15px] font-normal text-muted-foreground">
            {fiche.lieu}
          </span>
        )}
      </h3>
      <p className="mt-1.5 text-pretty">{fiche.description}</p>
      {pont && VIDEOS_VISIBLES && (
        <div className="mt-3 border-l-2 border-teal-line pl-3">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
            <Link2 className="size-4" aria-hidden />
            Pont vers la procédure
          </p>
          <p className="mt-1 mb-2.5 text-pretty">{pont.texte}</p>
          <BoutonSource source={pont.source} />
        </div>
      )}
      <footer className="mt-3 max-w-[320px]">
        <BoutonSource source={source} fiche={fiche} />
      </footer>
    </article>
  );
}

function CarteReglee({ resolu }: { resolu: BriefResolu }) {
  const { fiche, source, texte } = resolu;
  return (
    <article className="rounded-lg bg-sunk p-4">
      <EnTeteCarte heure={fiche.resolution?.le ?? fiche.heure}>
        <PastilleGravite gravite="regle" surFondCreux />
      </EnTeteCarte>
      <h3 className="mt-2 text-[19px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
      </h3>
      <p className="mt-1.5 text-pretty">{texte}</p>
      <footer className="mt-3 max-w-[320px]">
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
              <p className="text-pretty">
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
              <p className="text-[26px] leading-tight font-bold">
                Je ne sais pas.
              </p>
              <Note className="mt-1.5">
                Aucune fiche du secteur ne répond à cette question. Écho ne
                devine pas.
              </Note>
            </>
          )}
        </CarteEcho>
      )}
    </>
  );
}
