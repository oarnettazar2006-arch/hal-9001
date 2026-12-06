"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";

import {
  CarteEcho,
  EnAttente,
  Heures,
  Note,
  jourCourt,
} from "@/components/hal/fil";
import { BoutonSourceReleve as BoutonSource } from "@/components/hal/source-releve";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  getMetrics,
  getRecordingRequests,
  requestRecording,
  type DemandeEnregistrement,
  type BriefProbleme,
  type Fiche,
  type MetriqueCompte,
  type MetriquesResponse,
  type QuestionsMetriques,
} from "@/lib/api";
import { ajusterMetriques } from "@/lib/hal/semaine";
import { heureCourte } from "@/lib/hal/types";

type Etat =
  | { etat: "chargement" }
  | { etat: "erreur" }
  | { etat: "pret"; m: MetriquesResponse };

const JOUR_MS = 24 * 60 * 60 * 1000;

function majuscule(mot: string) {
  return mot.charAt(0).toUpperCase() + mot.slice(1);
}

/**
 * « 7 portes en 7 jours », ou « 7 des 8 portes de la semaine » quand le secteur en compte plus
 * que le lieu : le chiffre du titre égale ce qu'il compte, et celui des barres reste juste.
 */
function titreRecurrent(
  nombre: number,
  organe: string,
  totalOrgane: number | undefined,
  jours: number,
) {
  const mot = organe.toLowerCase();
  const pluriel = (n: number) => (n > 1 ? `${mot}s` : mot);
  if (totalOrgane !== undefined && totalOrgane > nombre)
    return `${nombre} des ${totalOrgane} ${pluriel(totalOrgane)} ${jours === 7 ? "de la semaine" : `des ${jours} jours`}`;
  return `${nombre} ${pluriel(nombre)} en ${jours} jours`;
}

/** « aujourd'hui 11h30 » ou « le 03/12 à 11h30 », par rapport à la fin de la période. */
function quand(iso: string, fin: string) {
  return jourCourt(iso) === jourCourt(fin)
    ? `aujourd'hui ${heureCourte(iso)}`
    : `le ${jourCourt(iso)} à ${heureCourte(iso)}`;
}

/**
 * Vue « Semaine » de la Relève : ce qui revient, organe par organe.
 * Tous les nombres viennent de GET /api/metriques : des comptes exacts, sans modèle de langage.
 */
export function Semaine({
  secteur,
  problemes,
  reglees = [],
}: {
  secteur: string;
  /** Problèmes du brief : on y prend le pont vers la procédure de l'expert. */
  problemes: BriefProbleme[];
  /**
   * Fiches passées en réglé dans le Service, que les comptes reçus ne voient pas encore
   * (données simulées seulement : en direct et en rejoué, le serveur recompte).
   */
  reglees?: Fiche[];
}) {
  const [etat, setEtat] = useState<Etat>({ etat: "chargement" });
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    getMetrics({ secteur }).then(
      (m) => actif && setEtat({ etat: "pret", m }),
      () => actif && setEtat({ etat: "erreur" }),
    );
    return () => {
      actif = false;
    };
  }, [secteur, essai]);

  if (etat.etat === "chargement")
    return <EnAttente>Compte des fiches de la semaine</EnAttente>;

  if (etat.etat === "erreur")
    return (
      <CarteEcho>
        <p role="alert" className="font-medium text-haute-text">
          Les chiffres de la semaine ne se chargent pas. Vérifie la connexion,
          puis réessaie.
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
    );

  const m = ajusterMetriques(etat.m, reglees);
  const jours = Math.round(
    (Date.parse(m.jusqua) - Date.parse(m.depuis)) / JOUR_MS,
  );
  const revient = m.recurrents[0];
  const pont = revient
    ? problemes.find(
        (p) =>
          p.pont &&
          p.fiche.organe.toLowerCase() === revient.organe.toLowerCase(),
      )?.pont
    : undefined;
  // Les barres comptent l'organe sur tout le secteur, le titre sur un seul lieu :
  // quand les deux diffèrent, le titre le dit au lieu de laisser deux chiffres se contredire.
  const totalOrgane = revient
    ? m.par_organe.find((o) => o.cle === revient.organe.toLowerCase())?.nombre
    : undefined;
  const ouverts = m.par_organe.filter((o) => o.ouverts > 0);
  const regles = m.par_organe.filter((o) => o.ouverts === 0);
  const max = Math.max(1, ...m.par_organe.map((o) => o.nombre));

  if (m.total === 0)
    return (
      <div className="rounded-lg bg-sunk p-4">
        <p className="font-semibold">
          Aucune fiche sur ce secteur depuis {jours} jours.
        </p>
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="titre-revient">
        <h2
          id="titre-revient"
          className="text-[22px] leading-tight font-bold tracking-[-0.01em] text-balance"
        >
          {revient
            ? `${majuscule(revient.lieu)} : ${titreRecurrent(revient.nombre, revient.organe, totalOrgane, jours)}, sur ${revient.materiels} matériels différents.`
            : "Aucun problème ne revient au même endroit cette semaine."}
        </h2>
        {revient && (
          <>
            {revient.materiels > 1 && (
              <p className="mt-1.5 text-pretty text-muted-foreground">
                Le problème suit le lieu, pas le matériel. À vérifier sur place.
              </p>
            )}
            <p className="mt-1.5 text-sm text-muted-foreground">
              Dernier signalement :{" "}
              <Heures texte={quand(revient.dernier, m.jusqua)} />.
            </p>
            {pont && (
              <div className="mt-3 max-w-[360px]">
                <BoutonSource source={pont.source} />
              </div>
            )}
          </>
        )}
      </section>

      <section
        aria-labelledby="titre-organes"
        className="rounded-lg border border-line bg-surface p-4"
      >
        <h2 id="titre-organes" className="text-xl font-bold">
          Fiches par organe
        </h2>
        {ouverts.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3.5">
            {ouverts.map((o) => (
              <BarreOrgane key={o.cle} organe={o} max={max} />
            ))}
          </ul>
        ) : (
          <Note className="mt-2">Aucun problème ouvert.</Note>
        )}
        {regles.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-sm text-pretty text-muted-foreground">
            Tout réglé :{" "}
            {regles
              .map((o) => `${o.libelle.toLowerCase()} (${o.nombre})`)
              .join(", ")}
            .
          </p>
        )}
      </section>

      {m.questions && m.questions.total > 0 && (
        <Questions questions={m.questions} />
      )}

      <div className="flex flex-col gap-1">
        {m.resolution_moyenne.minutes !== null && (
          <p>Réglé en {m.resolution_moyenne.texte} en moyenne.</p>
        )}
        {m.precedente.total === 0 && (
          <Note>Première semaine de données : pas de comparaison.</Note>
        )}
        <Note>
          Comptes exacts sur les fiches du secteur, sans modèle de langue, le{" "}
          <span className="font-mono">{jourCourt(m.jusqua)}</span> à{" "}
          <span className="font-mono">{heureCourte(m.jusqua)}</span>.
          {m.simulees > 0 &&
            ` ${m.simulees} fiches d'historique sont simulées.`}
        </Note>
      </div>
    </div>
  );
}

/**
 * Questions posées à Écho (O23). Le titre porte les questions restées sans réponse :
 * chacune est un savoir à enregistrer avec l'expert. Comptes exacts, thème trouvé sans IA.
 */
function Questions({ questions: q }: { questions: QuestionsMetriques }) {
  const toutes = q.simulees >= q.total;
  const [demandes, setDemandes] = useState<
    Partial<Record<string, DemandeEnregistrement>>
  >({});
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<{ cle: string; message: string } | null>(
    null,
  );

  // Les thèmes déjà demandés (O25) : leur bouton laisse place à la demande faite.
  useEffect(() => {
    let actif = true;
    getRecordingRequests().then(
      ({ demandes }) =>
        actif &&
        setDemandes(Object.fromEntries(demandes.map((d) => [d.theme, d]))),
      () => undefined,
    );
    return () => {
      actif = false;
    };
  }, []);

  async function demander(cle: string) {
    setEnCours(cle);
    setErreur(null);
    try {
      const d = await requestRecording({ theme: cle });
      setDemandes((ds) => ({ ...ds, [cle]: d }));
    } catch (e) {
      setErreur({
        cle,
        message:
          e instanceof ApiError && e.code === "CONNEXION_REQUISE"
            ? "Connecte-toi pour demander un enregistrement, en haut à droite."
            : "La demande n'est pas partie. Vérifie la connexion, puis réessaie.",
      });
    } finally {
      setEnCours(null);
    }
  }

  return (
    <section
      aria-labelledby="titre-questions"
      className="rounded-lg border border-line bg-surface p-4"
    >
      <h2
        id="titre-questions"
        className="text-xl leading-tight font-bold text-balance"
      >
        {q.sans_reponse === 0
          ? "Toutes les questions ont trouvé une réponse"
          : `${q.sans_reponse} ${q.sans_reponse > 1 ? "questions" : "question"} sans réponse`}
      </h2>
      <p className="mt-1 text-pretty text-muted-foreground">
        Sur {q.total} questions posées à Écho.{" "}
        {q.sans_reponse > 0 &&
          "Une question sans réponse, c'est un savoir à enregistrer avec Michel."}
      </p>
      <ul className="mt-3.5 flex flex-col gap-3">
        {q.par_theme.map((t) => (
          <li key={t.cle} className="min-w-0 [overflow-wrap:anywhere]">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold">{t.libelle}</span>
              <span className="text-sm text-muted-foreground">
                {t.nombre} {t.nombre > 1 ? "posées" : "posée"}
                {t.sans_reponse > 0 && (
                  <>
                    ,{" "}
                    <span className="font-semibold text-ink">
                      {t.sans_reponse} sans réponse
                    </span>
                  </>
                )}
              </span>
            </p>
            {t.sans_reponse > 0 && t.exemple && (
              <p className="mt-0.5 text-sm text-pretty text-muted-foreground">
                « {t.exemple} »
              </p>
            )}
            {t.sans_reponse > 0 &&
              (demandes[t.cle] ? (
                <p className="mt-1.5 flex items-start gap-2 text-sm font-semibold text-pretty">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>Enregistrement demandé à Michel.</span>
                </p>
              ) : (
                <Button
                  variant="outline"
                  className="mt-2 h-11 px-4 text-[15px]"
                  disabled={enCours !== null}
                  aria-describedby={
                    erreur?.cle === t.cle ? `erreur-demande-${t.cle}` : undefined
                  }
                  onClick={() => demander(t.cle)}
                >
                  Demander un enregistrement
                </Button>
              ))}
            {erreur?.cle === t.cle && (
              <p
                id={`erreur-demande-${t.cle}`}
                role="alert"
                className="mt-1.5 text-sm font-medium text-haute-text"
              >
                {erreur.message}
              </p>
            )}
          </li>
        ))}
      </ul>
      {q.simulees > 0 && (
        <Note className="mt-3.5">
          {toutes
            ? "Données simulées : ces questions sont inventées pour la démo."
            : `Données simulées : ${q.simulees} de ces questions sont inventées pour la démo.`}
        </Note>
      )}
    </section>
  );
}

/** Organes féminins connus : « ouvertes », « réglées ». Les autres restent au masculin. */
const ORGANES_FEMININS = new Set([
  "porte",
  "climatisation",
  "toilette",
  "sonorisation",
  "imprimante",
  "vitre",
  "lumière",
  "caméra",
  "prise",
  "valise",
  "marche",
  "batterie",
  "suspension",
  "ventilation",
  "banquette",
  "barrière",
  "serrure",
  "alarme",
]);

/** Accorde « ouvert » ou « réglé » avec le nom de l'organe et avec le nombre. */
function accord(mot: "ouvert" | "réglé", organe: MetriqueCompte, n: number) {
  const feminin = ORGANES_FEMININS.has(organe.cle.toLowerCase());
  return `${mot}${feminin ? "e" : ""}${n > 1 ? "s" : ""}`;
}

/** Une barre en deux parts : ouverts en rouge, réglés en gris. Le mot accompagne la couleur. */
function BarreOrgane({ organe, max }: { organe: MetriqueCompte; max: number }) {
  return (
    <li>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">{organe.libelle}</span>
        <span className="text-sm text-muted-foreground">
          <span className="font-semibold text-haute-text">
            {organe.ouverts} {accord("ouvert", organe, organe.ouverts)}
          </span>
          {organe.regles > 0 &&
            `, ${organe.regles} ${accord("réglé", organe, organe.regles)}`}
        </span>
      </p>
      <div
        aria-hidden
        className="mt-1.5 flex h-2.5 gap-0.5"
        style={{ width: `${(organe.nombre / max) * 100}%` }}
      >
        <span
          className="rounded-full bg-haute"
          style={{ flexGrow: organe.ouverts }}
        />
        {organe.regles > 0 && (
          <span
            className="rounded-full bg-line-strong"
            style={{ flexGrow: organe.regles }}
          />
        )}
      </div>
    </li>
  );
}
