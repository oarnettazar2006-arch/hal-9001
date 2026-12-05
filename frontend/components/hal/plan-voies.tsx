"use client";

import type { Fiche } from "@/lib/hal/types";
import { cn } from "@/lib/utils";

// Schéma fixe de la gare de démo (fictif) : chaque voie a sa ligne.
const VOIES: Record<string, number> = {
  4: 30,
  9: 60,
  11: 90,
  13: 120,
  15: 150,
};
const DEBUT = 204;
const FIN = 300;
const COULEUR = {
  haute: "var(--danger)",
  moyenne: "var(--warning)",
  basse: "var(--muted-foreground)",
};

/** Numéro de voie lu dans le lieu d'une fiche : « Gare de Lyon, voie 11 » donne « 11 ». */
export function voieDe(lieu: string) {
  return lieu.match(/voie\s*(\d+)/i)?.[1] ?? null;
}

/** « Rame 63B » devient « 63B » : le nom court tient sur le plan. */
function nomCourt(materiel: string) {
  return materiel.replace(/^Rame\s+/i, "");
}

/** Plan des voies : chaque note du jour s'allume sur sa voie, dans la couleur de sa gravité. */
export function PlanVoies({
  gare,
  notes,
  choisie,
  onChoisir,
}: {
  gare: string;
  notes: Fiche[];
  choisie: string | null;
  onChoisir: (id: string) => void;
}) {
  // Une note par voie : la plus récente (les notes arrivent de la plus récente à la plus ancienne).
  const parVoie = new Map<string, Fiche>();
  for (const n of notes) {
    const v = voieDe(n.lieu);
    if (v && v in VOIES && !parVoie.has(v)) parVoie.set(v, n);
  }
  // La note choisie se dessine en dernier : sa bulle passe au-dessus des autres.
  const marques = [...parVoie].sort(
    ([, a], [, b]) => Number(a.id === choisie) - Number(b.id === choisie),
  );

  return (
    <section
      aria-label={`Plan des voies, ${gare}`}
      className="rounded-[20px] bg-surface-raised px-3 pt-4 pb-3 shadow-[inset_0_0.5px_0_rgb(255_255_255/0.14)]"
    >
      <h2 className="flex items-baseline justify-between px-2 text-[17px] font-semibold tracking-[-0.01em]">
        {gare}
        <span className="text-[15px] font-normal tracking-normal text-muted-foreground">
          Plan des voies
        </span>
      </h2>
      <svg viewBox="0 -16 358 184" className="block h-auto w-full">
        <path
          d="M6 90H326M6 120H326M28 120L52 90M70 90L100 60H326M122 60L152 30H326M72 120L102 150H326"
          fill="none"
          stroke="var(--on-surface)"
          strokeOpacity="0.24"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {Object.entries(VOIES).map(([v, y]) => (
          <g key={v}>
            <path
              d={`M326 ${y - 5}v10`}
              stroke="var(--on-surface)"
              strokeOpacity="0.4"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <text
              x="350"
              y={y + 4}
              textAnchor="end"
              className="fill-muted-foreground text-[12px] font-medium tabular-nums"
            >
              {v}
            </text>
          </g>
        ))}
        {marques.map(([v, n]) => {
          const y = VOIES[v];
          const actif = n.id === choisie;
          const couleur = COULEUR[n.gravite] ?? COULEUR.basse;
          // La rame choisie devient une pastille qui porte son nom, sur sa voie.
          const bulle = `${nomCourt(n.materiel)} · ${n.organe}`;
          const largeur = Math.max(bulle.length * 6.9 + 24, FIN - DEBUT + 12);
          const centre = (DEBUT + FIN) / 2;
          const gauche = Math.min(
            Math.max(centre - largeur / 2, 4),
            354 - largeur,
          );
          return (
            <g
              key={n.id}
              role="button"
              tabIndex={0}
              aria-pressed={actif}
              aria-label={`${n.materiel}, ${n.organe}, voie ${v}`}
              onClick={() => onChoisir(n.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onChoisir(n.id);
                }
              }}
              className="plan-marque cursor-pointer outline-none"
            >
              {/* Zone de toucher de 44 px de haut. */}
              <rect
                x={DEBUT - 14}
                y={y - 15}
                width={FIN - DEBUT + 28}
                height="30"
                rx="15"
                className="plan-focus"
                fill="transparent"
              />
              <path
                d={`M${DEBUT} ${y}H${FIN}`}
                stroke={couleur}
                strokeLinecap="round"
                className={cn(
                  "plan-rame",
                  n.gravite === "haute" && "plan-allume",
                )}
                style={{ strokeWidth: 6 }}
              />
              {!actif && (
                <text
                  x={DEBUT}
                  y={y - 9}
                  fill={couleur}
                  className="text-[11px] font-semibold"
                >
                  {nomCourt(n.materiel)}
                </text>
              )}
              {actif && (
                <g
                  className="plan-bulle"
                  style={{ transformOrigin: `${centre}px ${y}px` }}
                >
                  <rect
                    x={gauche}
                    y={y - 12}
                    width={largeur}
                    height="24"
                    rx="12"
                    fill={couleur}
                  />
                  <text
                    x={gauche + largeur / 2}
                    y={y + 4.5}
                    textAnchor="middle"
                    fill="var(--surface)"
                    className="text-[12px] font-bold"
                  >
                    {bulle}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </section>
  );
}
