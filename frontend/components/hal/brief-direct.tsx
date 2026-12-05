"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { Link2, TriangleAlert, Volume2 } from "lucide-react";

import { BarreDock } from "@/components/hal/barre";
import { useContexte, useSourceDefaut } from "@/components/hal/coque";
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
  titreFiche,
} from "@/components/hal/fil";
import { BoutonMonService } from "@/components/hal/mon-service";
import { Semaine } from "@/components/hal/semaine";
import {
  BoutonSource,
  ListeSources,
  TexteCite,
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
import { cn } from "@/lib/utils";

// Démo : Quentin prend son service à 19h00, secteur Gare de Lyon.
// Le créneau (Mon service) fixe la période : depuis la fin du service précédent
// jusqu'au départ.
const QUI = "Quentin";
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
  const compteur = useRef(0);

  const nomSecteur = etat.etat === "pret" ? etat.nomSecteur : "";
  useContexte(`${QUI}, technicien`, "Prise de service");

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

  // Sur ordinateur, la colonne montre d'emblée la vidéo de l'expert reliée au brief.
  const premierPont = brief?.problemes.find((p) => p.pont)?.pont ?? null;
  useSourceDefaut(premierPont ? { source: premierPont.source } : null);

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

  const rien =
    brief && brief.problemes.length === 0 && brief.resolus.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-muted-foreground">
            Brief de {QUI}, prise de service à{" "}
            <span className="font-mono">{heureCourte(plage.debut)}</span>
          </p>
          <div className="flex items-center gap-2">
            {brief && <BoutonEcouter brief={brief} />}
            <BoutonMonService />
          </div>
        </div>
        <h1 className="mt-1 mb-0.5 text-[clamp(26px,7vw,36px)] leading-[1.08] font-bold tracking-[-0.02em] text-balance">
          {nomSecteur.replace(" · ", ", ") || "Relève"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Tout depuis{" "}
          <span className="font-mono">{heureCourte(plage.finPrecedent)}</span>,
          le <span className="font-mono">{jourCourt(plage.finPrecedent)}</span>
        </p>
        <nav aria-label="Vue de la relève" className="mt-4 flex gap-2">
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
                  ? "border-ink bg-ink text-surface"
                  : "border-line bg-surface hover:bg-sunk",
              )}
            >
              {libelle}
            </Link>
          ))}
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
        <Semaine secteur={secteur} problemes={brief.problemes} />
      )}

      {brief && vue === "service" && (
        <>
          {brief.metriques && (
            <div className="rounded-lg border border-line bg-surface p-3.5">
              <p className="text-pretty">{brief.metriques.texte}</p>
              {brief.metriques.alerte && (
                <p className="mt-2.5 flex gap-2 rounded-[10px] bg-haute-bg px-3 py-2.5 font-semibold text-pretty text-haute-text">
                  <TriangleAlert
                    className="mt-0.5 size-5 shrink-0 text-haute"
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
                Change la période avec « Mon service », en haut.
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
                  className="mb-2.5 flex items-center gap-2 text-xl font-bold text-balance"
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
                    dans Informer clôt la fiche du problème.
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
        onValeur={setSaisie}
        onTexte={poser}
        occupe={occupe || !brief}
      />
    </div>
  );
}

/** La présence de la synthèse vocale ne change pas pendant la visite. */
const rienAEcouter = () => () => {};

/** Le brief lu à voix haute par le navigateur : chiffres, problèmes, ponts, réglés. */
function BoutonEcouter({ brief }: { brief: BriefResponse }) {
  const [parle, setParle] = useState(false);
  const possible = useSyncExternalStore(
    rienAEcouter,
    () => "speechSynthesis" in window,
    () => false,
  );

  // En quittant la Relève, la lecture s'arrête.
  useEffect(
    () => () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    },
    [],
  );

  if (!possible) return null;

  function lire() {
    const voix = window.speechSynthesis;
    if (parle) {
      voix.cancel();
      setParle(false);
      return;
    }
    const parties = [
      brief.metriques?.texte ?? "",
      brief.metriques?.alerte ?? "",
      ...brief.problemes.map(
        (p) =>
          `${titreFiche(p.fiche.materiel, p.fiche.organe)}. ${p.fiche.description} ${p.pont?.texte ?? ""}`,
      ),
      ...brief.resolus.map((r) => r.texte),
    ];
    voix.cancel();
    const u = new SpeechSynthesisUtterance(parties.join(" "));
    u.lang = "fr-FR";
    u.onend = () => setParle(false);
    u.onerror = () => setParle(false);
    voix.speak(u);
    setParle(true);
  }

  return (
    <Button
      variant="outline"
      onClick={lire}
      aria-pressed={parle}
      className="h-11 px-3.5 text-[15px]"
    >
      <Volume2 aria-hidden />
      {parle ? "Arrêter" : "Écouter"}
    </Button>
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
      <span className="font-mono text-[15px] tabular-nums">
        {heureCourte(heure)}
      </span>
    </header>
  );
}

/** Carte d'un problème (V2-4 : .e-prob) : gravité et heure, titre, lieu, description, pont, source. */
function CarteProbleme({ probleme }: { probleme: BriefProbleme }) {
  const { fiche, source, pont } = probleme;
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
            {fiche.lieu}
          </span>
        )}
      </h3>
      <p className="text-pretty">{fiche.description}</p>
      {pont && (
        <div className="mt-3 rounded-md bg-teal-bg px-3.5 py-3">
          <p className="mb-1 flex items-center gap-1.5 text-[13px] font-bold text-teal-text">
            <Link2 className="size-4" aria-hidden />
            Pont vers la procédure
          </p>
          <p className="mb-2.5 text-pretty text-(--teal-ink)">
            <Heures texte={pont.texte} />
          </p>
          <div className="max-w-[320px]">
            <BoutonSource source={pont.source} />
          </div>
          {pont.source.extrait && (
            <p className="mt-2 text-sm text-pretty text-(--teal-ink) [overflow-wrap:anywhere]">
              « {pont.source.extrait} »
            </p>
          )}
        </div>
      )}
      <footer className="mt-2.5 max-w-[320px]">
        <BoutonSource source={source} fiche={fiche} />
      </footer>
    </article>
  );
}

/** Carte d'un problème réglé : en creux, avec qui l'a réglé et comment. */
function CarteReglee({ resolu }: { resolu: BriefResolu }) {
  const { fiche, source, texte } = resolu;
  return (
    <article className="min-w-0 rounded-lg border border-line bg-sunk p-4 [overflow-wrap:anywhere]">
      <EnTeteCarte heure={fiche.resolution?.le ?? fiche.heure}>
        <PastilleGravite gravite="regle" surFondCreux />
      </EnTeteCarte>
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
                Aucune fiche du secteur ne parle de ça : Écho ne répond pas.
              </Note>
            </>
          )}
          <BadgeCalcul calcul={reponse.calcul} />
        </CarteEcho>
      )}
    </>
  );
}
