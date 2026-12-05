import { cn } from "@/lib/utils";

export type Gravite = "grave" | "a_surveiller" | "info" | "resolu";

const GRAVITES: Record<Gravite, { mot: string; classe: string }> = {
  grave: { mot: "Grave", classe: "text-danger ring-danger/60" },
  a_surveiller: { mot: "À surveiller", classe: "text-warning ring-warning/60" },
  info: { mot: "Info", classe: "text-muted-foreground ring-outline" },
  resolu: { mot: "Résolu", classe: "text-success ring-success/60" },
};

/** Gravité de l'API (haute, moyenne, basse) vers le badge. */
export function graviteDepuisApi(g: string): Gravite {
  if (g === "haute") return "grave";
  if (g === "moyenne") return "a_surveiller";
  return "info";
}

/** Badge de gravité : toujours le mot et la couleur, jamais la couleur seule. */
export function BadgeGravite({ gravite }: { gravite: Gravite }) {
  const { mot, classe } = GRAVITES[gravite];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-2 py-0.5 text-sm font-semibold ring-1 ring-inset",
        classe,
      )}
    >
      {mot}
    </span>
  );
}

/** Étiquette de source : personne et heure, ou vidéo et minute. */
export function EtiquetteSource({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-sm bg-surface px-2 py-0.5 font-mono text-sm text-muted-foreground">
      {children}
    </span>
  );
}
