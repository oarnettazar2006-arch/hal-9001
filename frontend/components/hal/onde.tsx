import { cn } from "@/lib/utils";

const LARGEUR = 358;
const HAUTEUR = 96;

/** Une onde en paquet : elle naît au bord gauche, culmine au centre, s'éteint à droite. */
function courbe(amplitude: number, periode: number, phase: number) {
  const points: string[] = [];
  for (let x = 0; x <= LARGEUR; x += 3) {
    const enveloppe = Math.sin((Math.PI * x) / LARGEUR);
    const y =
      HAUTEUR / 2 +
      amplitude * enveloppe * Math.sin((2 * Math.PI * x) / periode + phase);
    points.push(`${x === 0 ? "M" : "L"}${x} ${y.toFixed(1)}`);
  }
  return points.join("");
}

const COURBES = [
  { d: courbe(30, 118, 0), opacite: 1 },
  { d: courbe(20, 90, 1.4), opacite: 0.45 },
  { d: courbe(12, 150, 2.6), opacite: 0.2 },
];

/**
 * Place de l'onde, en haut de l'onglet. Image fixe en attendant l'onde animée
 * de la session design, qui remplacera ce composant sans toucher à la page.
 * Active (écoute, mise en fiche) : elle passe du gris au blanc.
 */
export function Onde({ active = false }: { active?: boolean }) {
  return (
    <svg
      viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
      preserveAspectRatio="none"
      aria-hidden
      className={cn(
        "block h-24 w-full transition-colors duration-250 ease-hal",
        active ? "text-on-surface" : "text-muted-foreground",
      )}
    >
      {COURBES.map(({ d, opacite }) => (
        <path
          key={d}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          opacity={opacite}
        />
      ))}
    </svg>
  );
}
