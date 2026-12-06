"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { BandeauSimule } from "@/components/hal/bandeau-simule";
import {
  Compteur,
  Heures,
  PastilleGravite,
  jourCourt,
  titreFiche,
} from "@/components/hal/fil";
import { MotEcho, Symbole } from "@/components/hal/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  ApiError,
  getBriefWithMode,
  getSectors,
  type BriefProbleme,
  type BriefResolu,
  type BriefResponse,
  type Gravite,
  type Source,
} from "@/lib/api";
import { QUI_RELEVE, SECTEUR_RELEVE } from "@/lib/hal/demo";
import { heureCourte } from "@/lib/hal/types";
import {
  creneau,
  creneauSelonMode,
  filtrerBrief,
  useMonService,
  type Creneau,
} from "@/lib/service/mon-service";
import { cn } from "@/lib/utils";

type Etat =
  | { etat: "chargement" }
  | { etat: "connexion" }
  | { etat: "erreur" }
  | {
      etat: "pret";
      brief: BriefResponse;
      nomSecteur: string;
      /** T03 : du jour réel en direct, du jour de la démo sinon. */
      plage: Creneau;
    };

const RANG: Record<Gravite, number> = { haute: 0, moyenne: 1, basse: 2 };

/** Une source citée sur la page : son numéro vient de l'ordre d'apparition. */
function cleSource(s: Source) {
  return [s.type, s.id, s.minute ?? "", s.page ?? ""].join("|");
}

/** Les sources dans l'ordre où la page les cite : problème, pont, puis réglés. */
function sourcesCitees(problemes: BriefProbleme[], resolus: BriefResolu[]) {
  const liste: Source[] = [];
  const vues = new Set<string>();
  const ajouter = (s: Source) => {
    const cle = cleSource(s);
    if (vues.has(cle)) return;
    vues.add(cle);
    liste.push(s);
  };
  for (const p of problemes) {
    ajouter(p.source);
    if (p.pont) ajouter(p.pont.source);
  }
  for (const r of resolus) ajouter(r.source);
  return liste;
}

/** Ce qu'on lit avant le titre d'une source, sur papier (aucune adresse : elle ne se clique pas). */
function genre(s: Source) {
  if (s.type === "video") return `Vidéo, à ${s.minute ?? "00:00"}`;
  if (s.type === "signalement")
    return s.date ? `Signalement du ${jourCourt(s.date)}` : "Signalement";
  return s.page ? `Document, page ${s.page}` : "Document";
}

function Renvoi({ n }: { n: number }) {
  return (
    <span className="ml-1 inline-grid h-5 min-w-5 place-items-center rounded-[6px] bg-teal-bg px-1 align-[1px] font-mono text-xs leading-none text-teal-text">
      <span className="sr-only">source </span>
      {n}
    </span>
  );
}

/**
 * Brief A4 de la prise de service : la journée d'Informer, sans rédaction.
 * Problèmes ouverts par gravité, réglés avec qui et quand, pont vers l'expert, sources.
 * En direct : « Enregistrer en PDF » (impression du navigateur). En rejoué, la Relève
 * ouvre le PDF déjà imprimé de cette page pour l'état de la démo.
 */
export function BriefImprimable() {
  const service = useMonService();
  const plage = useMemo(() => creneau(service), [service]);
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    // Même règle que la Relève (T03) : la demande part du jour de la démo, le tri suit le mode.
    Promise.all([
      getBriefWithMode({ secteur: SECTEUR_RELEVE, depuis: plage.finPrecedent }),
      getSectors(),
    ])
      .then(([{ brief, mode }, { secteurs }]) => {
        if (!actif) return;
        const vue = creneauSelonMode(service, mode);
        setEtat({
          etat: "pret",
          brief: filtrerBrief(brief, vue),
          nomSecteur:
            secteurs.find((s) => s.id === brief.secteur)?.nom ?? brief.secteur,
          plage: vue,
        });
      })
      .catch((e: unknown) => {
        if (!actif) return;
        const connexion =
          e instanceof ApiError && e.code === "CONNEXION_REQUISE";
        setEtat({ etat: connexion ? "connexion" : "erreur" });
      });
    return () => {
      actif = false;
    };
  }, [essai, plage, service]);

  const brief = etat.etat === "pret" ? etat.brief : null;
  const periode = etat.etat === "pret" ? etat.plage : plage;
  const problemes = useMemo(
    () =>
      [...(brief?.problemes ?? [])].sort(
        (a, b) =>
          (RANG[a.fiche.gravite] ?? 3) - (RANG[b.fiche.gravite] ?? 3),
      ),
    [brief],
  );
  const resolus = useMemo(() => brief?.resolus ?? [], [brief]);
  const sources = useMemo(
    () => sourcesCitees(problemes, resolus),
    [problemes, resolus],
  );
  const numero = (s: Source) =>
    sources.findIndex((x) => cleSource(x) === cleSource(s)) + 1;

  return (
    <div className="flex min-h-dvh flex-col bg-mist print:min-h-0 print:bg-transparent">
      <BandeauSimule />

      <div className="mx-auto flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-2 px-4 py-4 print:hidden">
        <Link
          href="/direct"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "h-11 px-4 text-[15px]",
          )}
        >
          Retour à la relève
        </Link>
        <Button
          onClick={() => window.print()}
          disabled={!brief}
          className="h-11 px-4 text-[15px]"
        >
          Enregistrer en PDF
        </Button>
      </div>

      <article
        data-brief={brief ? "pret" : etat.etat}
        aria-labelledby="titre-brief"
        className="feuille mx-auto mb-10 w-full max-w-[210mm] border-y border-line bg-surface px-4 py-6 [overflow-wrap:anywhere] sm:rounded-lg sm:border sm:px-[14mm] sm:py-[12mm] print:m-0 print:max-w-none print:rounded-none print:border-0 print:bg-transparent print:p-0"
      >
        <header className="flex items-center justify-between gap-4 border-b border-line pb-4">
          <span className="flex items-center gap-2 text-ink">
            <Symbole className="h-[15px]" />
            <MotEcho className="h-[20px]" />
            <span className="sr-only">Écho</span>
          </span>
          <p className="text-right text-[13px] leading-[1.35] text-muted-foreground">
            Brief de prise de service
            <br />
            <span className="font-mono">{jourCourt(periode.debut)}</span>
          </p>
        </header>

        <h1
          id="titre-brief"
          className="mt-5 text-[clamp(26px,6vw,32px)] leading-[1.1] font-bold tracking-[-0.02em] text-balance"
        >
          {etat.etat === "pret"
            ? etat.nomSecteur.replace(" · ", ", ")
            : "Brief de la relève"}
        </h1>
        <p className="mt-1 text-pretty text-muted-foreground">
          Brief de {QUI_RELEVE}, technicien. Prise de service à{" "}
          <span className="font-mono">{heureCourte(periode.debut)}</span>. Tout
          depuis{" "}
          <span className="font-mono">{heureCourte(periode.finPrecedent)}</span>,
          le <span className="font-mono">{jourCourt(periode.finPrecedent)}</span>.
        </p>

        {etat.etat === "chargement" && (
          <div aria-busy="true" className="mt-6 flex flex-col gap-3">
            <p role="status" className="text-sm text-muted-foreground">
              Lecture des fiches du secteur
            </p>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 rounded-md bg-sunk" />
            ))}
          </div>
        )}

        {etat.etat === "connexion" && (
          <div className="mt-6 rounded-md bg-sunk p-4">
            <p className="font-semibold">Connecte-toi pour lire ton brief.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Ouvre la Relève : tu peux te connecter ou entrer en démo, puis
              revenir ici.
            </p>
            <Link
              href="/direct"
              className={cn(buttonVariants(), "mt-3 h-11 px-4 text-[15px]")}
            >
              Ouvrir la Relève
            </Link>
          </div>
        )}

        {etat.etat === "erreur" && (
          <div className="mt-6">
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
          </div>
        )}

        {brief && (
          <>
            {brief.metriques && (
              <div className="mt-5 rounded-md bg-sunk px-3.5 py-3">
                <p className="text-pretty">{brief.metriques.texte}</p>
                {brief.metriques.alerte && (
                  <p className="mt-2 rounded-[10px] bg-haute-bg px-3 py-2 font-semibold text-pretty text-haute-text">
                    {brief.metriques.alerte}
                  </p>
                )}
              </div>
            )}

            <section aria-labelledby="titre-ouverts" className="mt-7">
              <h2
                id="titre-ouverts"
                className="flex items-center gap-2 text-xl font-bold"
              >
                À surveiller
                <Compteur>{problemes.length}</Compteur>
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Du plus grave au moins grave.
              </p>
              {problemes.length > 0 ? (
                <ol className="mt-2">
                  {problemes.map((p) => (
                    <Probleme
                      key={p.source.id}
                      probleme={p}
                      numero={numero}
                    />
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-muted-foreground">
                  Plus rien à surveiller. Tout est réglé.
                </p>
              )}
            </section>

            <section aria-labelledby="titre-regles" className="mt-7">
              <h2
                id="titre-regles"
                className="flex items-center gap-2 text-xl font-bold text-balance"
              >
                Réglé depuis ta dernière prise de service
                <Compteur>{resolus.length}</Compteur>
              </h2>
              {resolus.length > 0 ? (
                <ol className="mt-2">
                  {resolus.map((r) => (
                    <Regle key={r.source.id} resolu={r} numero={numero} />
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-muted-foreground">
                  Rien de réglé pour l&apos;instant.
                </p>
              )}
            </section>

            {sources.length > 0 && (
              <section aria-labelledby="titre-sources" className="mt-7">
                <h2 id="titre-sources" className="text-xl font-bold">
                  Sources
                </h2>
                <ol className="mt-2">
                  {sources.map((s, i) => (
                    <li
                      key={cleSource(s)}
                      className="grid grid-cols-[auto_1fr] gap-x-2 border-t border-line py-2.5 break-inside-avoid"
                    >
                      <Renvoi n={i + 1} />
                      <div className="min-w-0">
                        <p className="text-[15px]">
                          <span className="font-semibold">
                            <Heures texte={s.titre} />
                          </span>
                          <span className="text-muted-foreground">
                            {" "}
                            · {genre(s)}
                          </span>
                        </p>
                        {s.extrait && (
                          <p className="mt-0.5 text-sm text-pretty text-muted-foreground">
                            « {s.extrait} »
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <footer className="mt-8 border-t border-line pt-3 text-[13px] text-pretty text-muted-foreground">
              Fait sans rédaction : chaque phrase vient d&apos;une fiche
              validée par un agent du secteur, d&apos;un décompte des fiches
              ou d&apos;une source citée.
            </footer>
          </>
        )}
      </article>
    </div>
  );
}

function Probleme({
  probleme,
  numero,
}: {
  probleme: BriefProbleme;
  numero: (s: Source) => number;
}) {
  const { fiche, source, pont } = probleme;
  return (
    <li className="border-t border-line py-3.5 break-inside-avoid">
      <div className="flex items-center justify-between gap-3">
        <PastilleGravite gravite={fiche.gravite} />
        <span className="font-mono text-[15px] tabular-nums">
          {heureCourte(fiche.heure)}
        </span>
      </div>
      <h3 className="mt-2 text-[18px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
        {fiche.lieu && (
          <span className="ml-2 text-[15px] font-normal text-muted-foreground">
            {fiche.lieu}
          </span>
        )}
      </h3>
      <p className="mt-0.5 text-pretty">{fiche.description}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        <Heures
          texte={`Signalé${fiche.auteur ? ` par ${fiche.auteur}` : ""} à ${heureCourte(fiche.heure)}`}
        />
        <Renvoi n={numero(source)} />
      </p>
      {pont && (
        <div className="mt-2.5 rounded-md bg-teal-bg px-3.5 py-3">
          <p className="text-[13px] font-bold text-teal-text">
            Pont vers {pont.source.auteur ?? "l'expert"}
          </p>
          <p className="mt-0.5 text-pretty text-(--teal-ink)">
            <Heures texte={pont.texte} />
            <Renvoi n={numero(pont.source)} />
          </p>
        </div>
      )}
    </li>
  );
}

function Regle({
  resolu,
  numero,
}: {
  resolu: BriefResolu;
  numero: (s: Source) => number;
}) {
  const { fiche, source, texte } = resolu;
  return (
    <li className="border-t border-line py-3.5 break-inside-avoid">
      <div className="flex items-center justify-between gap-3">
        <PastilleGravite gravite="regle" />
        <span className="font-mono text-[15px] tabular-nums">
          {heureCourte(fiche.resolution?.le ?? fiche.heure)}
        </span>
      </div>
      <h3 className="mt-2 text-[18px] leading-tight font-bold">
        {titreFiche(fiche.materiel, fiche.organe)}
        {fiche.lieu && (
          <span className="ml-2 text-[15px] font-normal text-muted-foreground">
            {fiche.lieu}
          </span>
        )}
      </h3>
      <p className="mt-0.5 text-pretty text-muted-foreground">
        <Heures texte={texte} />
        <Renvoi n={numero(source)} />
      </p>
    </li>
  );
}
