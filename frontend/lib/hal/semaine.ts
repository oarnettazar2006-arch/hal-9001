// Vue Semaine with the fake data (O30). The mock of GET /api/metriques is a fixed file:
// it never sees a card marked resolved with « C'est réglé ». These counts follow the
// server's rules (backend/hal/metriques/service.py) so that Service and Semaine agree:
// door, 3 open before Marc, 2 after. The live server and the replay count by themselves.
// Type-only imports: this file also runs under plain Node (proof script of O30).
import type { Fiche, MetriqueCompte, MetriquesResponse } from "@/lib/api/types";

/** Same text as the server: 312 -> « 5 h 12 min », 45 -> « 45 min », 3000 -> « 2 j 2 h ». */
export function duree(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const jours = Math.floor(total / 1440);
  const heures = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (jours) return heures ? `${jours} j ${heures} h` : `${jours} j`;
  if (heures)
    return mins ? `${heures} h ${String(mins).padStart(2, "0")} min` : `${heures} h`;
  return `${mins} min`;
}

/** « voie 11 » in « gare de Lyon, voie 11 », as a whole word (« voie 1 » does not match). */
function contient(texte: string, cle: string): boolean {
  const echappee = cle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${echappee}($|[^\\p{L}\\p{N}])`, "u").test(
    texte.toLowerCase(),
  );
}

/** One open card of the period becomes resolved in a count. */
function regler(compte: MetriqueCompte): MetriqueCompte {
  if (compte.ouverts === 0) return compte;
  return { ...compte, ouverts: compte.ouverts - 1, regles: compte.regles + 1 };
}

/**
 * The week's counts once the given cards are resolved. Only cards of the period that
 * the counts still hold as open move: a card counted twice never moves twice.
 */
export function ajusterMetriques(
  m: MetriquesResponse,
  reglees: Fiche[],
): MetriquesResponse {
  let suite = m;
  const vues = new Set<string>();
  for (const fiche of reglees) {
    if (!fiche.resolution || fiche.secteur !== m.secteur || vues.has(fiche.id)) continue;
    vues.add(fiche.id);
    const signalee = Date.parse(fiche.heure);
    if (signalee < Date.parse(m.depuis) || signalee > Date.parse(m.jusqua)) continue;
    const organe = fiche.organe.toLowerCase();
    const materiel = fiche.materiel.toLowerCase();
    if (!suite.par_organe.some((o) => o.cle === organe && o.ouverts > 0)) continue;
    const lieu = suite.par_lieu
      .filter((l) => contient(fiche.lieu, l.cle))
      .sort((a, b) => b.cle.length - a.cle.length)[0]?.cle;

    const r = suite.resolution_moyenne;
    const minutes = Math.max(0, (Date.parse(fiche.resolution.le) - signalee) / 60000);
    const nombre = r.nombre + 1;
    const moyenne = ((r.minutes ?? 0) * r.nombre + minutes) / nombre;

    suite = {
      ...suite,
      ouverts: suite.ouverts - 1,
      regles: suite.regles + 1,
      resolution_moyenne: { nombre, minutes: Math.round(moyenne), texte: duree(moyenne) },
      par_organe: suite.par_organe.map((o) => (o.cle === organe ? regler(o) : o)),
      par_materiel: suite.par_materiel.map((o) =>
        o.cle === materiel ? regler(o) : o,
      ),
      par_lieu: suite.par_lieu.map((o) => (o.cle === lieu ? regler(o) : o)),
      recurrents: suite.recurrents.map((rec) => {
        if (rec.organe.toLowerCase() !== organe || rec.lieu !== lieu || rec.ouverts === 0)
          return rec;
        const ouverts = rec.ouverts - 1;
        const encore = ouverts
          ? `, ${ouverts} encore ouvert${ouverts > 1 ? "s" : ""}`
          : "";
        return {
          ...rec,
          ouverts,
          texte: `${rec.organe}, ${rec.lieu} : ${rec.nombre} signalements${encore}.`,
        };
      }),
    };
  }
  return suite;
}
