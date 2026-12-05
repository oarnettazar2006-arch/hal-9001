import type { Fiche } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

// Schéma fixe de la gare de démo (fictif) : chaque voie a sa ligne.
const VOIES: Record<string, number> = {
  4: 12,
  9: 32,
  11: 52,
  13: 72,
  15: 92,
};
const DEBUT = 196;
const FIN = 292;
const BUTOIR = 318;
const COULEUR = {
  haute: "var(--danger)",
  moyenne: "var(--warning)",
  basse: "var(--muted-foreground)",
};
const MOT = { haute: "grave", moyenne: "à surveiller", basse: "info" };

/** Numéro de voie lu dans le lieu d'une fiche : « Gare de Lyon, voie 11 » donne « 11 ». */
export function voieDe(lieu: string) {
  return lieu.match(/voie\s*(\d+)/i)?.[1] ?? null;
}

/** « Rame 63B » devient « 63B » : le nom court tient sur le plan. */
function nomCourt(materiel: string) {
  return materiel.replace(/^Rame\s+/i, "");
}

/**
 * Plan des voies : chaque note du jour s'allume sur sa voie, dans la couleur de sa gravité.
 * C'est une image d'état, sans geste : on choisit une note dans le fil.
 */
export function PlanVoies({
  gare,
  notes,
  choisie,
}: {
  gare: string;
  /** De la plus ancienne à la plus récente. */
  notes: { cle: string; fiche: Fiche }[];
  choisie: string | null;
}) {
  // Une note par voie : la plus récente gagne.
  const parVoie = new Map<string, { cle: string; fiche: Fiche }>();
  for (const n of notes) {
    const v = voieDe(n.fiche.lieu);
    if (v && v in VOIES) parVoie.set(v, n);
  }
  // La note choisie se dessine en dernier : sa pastille passe au-dessus.
  const marques = [...parVoie].sort(
    ([, a], [, b]) => Number(a.cle === choisie) - Number(b.cle === choisie),
  );
  const resume = marques.length
    ? marques
        .map(
          ([v, n]) =>
            `voie ${v}, ${n.fiche.materiel}, ${MOT[n.fiche.gravite] ?? "info"}`,
        )
        .join(" ; ")
    : "aucune note";

  return (
    <svg
      viewBox="0 0 358 104"
      role="img"
      aria-label={`Plan des voies, ${gare} : ${resume}`}
      className="block h-auto w-full"
    >
      <path
        d={`M6 52H${BUTOIR}M6 72H${BUTOIR}M28 72L48 52M70 52L90 32H${BUTOIR}M116 32L136 12H${BUTOIR}M72 72L92 92H${BUTOIR}`}
        fill="none"
        stroke="var(--outline)"
        strokeWidth="1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {Object.entries(VOIES).map(([v, y]) => (
        <g key={v}>
          <path
            d={`M${BUTOIR} ${y - 4}v8`}
            stroke="var(--muted-foreground)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <text
            x="352"
            y={y + 4}
            textAnchor="end"
            className="fill-muted-foreground font-mono text-[11px] tabular-nums"
          >
            V{v}
          </text>
        </g>
      ))}
      {marques.map(([v, n]) => {
        const y = VOIES[v];
        const actif = n.cle === choisie;
        const couleur = COULEUR[n.fiche.gravite] ?? COULEUR.basse;
        // La note choisie devient une pastille qui porte son nom, sur sa voie.
        const nom = `${nomCourt(n.fiche.materiel)} · ${n.fiche.organe}`;
        const largeur = Math.max(nom.length * 6.4 + 20, FIN - DEBUT + 8);
        const centre = (DEBUT + FIN) / 2;
        const gauche = Math.min(
          Math.max(centre - largeur / 2, 4),
          BUTOIR - 6 - largeur,
        );
        return (
          <g key={n.cle}>
            <path
              d={`M${DEBUT} ${y}H${FIN}`}
              stroke={couleur}
              strokeWidth="4"
              strokeLinecap="round"
              className={cn(n.fiche.gravite === "haute" && "plan-allume")}
            />
            {actif && (
              <g
                className="plan-bulle"
                style={{ transformOrigin: `${centre}px ${y}px` }}
              >
                <rect
                  x={gauche}
                  y={y - 9}
                  width={largeur}
                  height="18"
                  rx="9"
                  fill={couleur}
                />
                <text
                  x={gauche + largeur / 2}
                  y={y + 4}
                  textAnchor="middle"
                  fill="var(--on-primary)"
                  className="text-[11px] font-semibold"
                >
                  {nom}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}
