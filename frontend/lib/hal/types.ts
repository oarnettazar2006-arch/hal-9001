// Types du contrat docs/API.md v1.4, côté écran.
// À remplacer par ceux du client d'Oscar (frontend/lib/api/, O01) dès qu'il existe.

export type Source = {
  type: "signalement" | "video" | "document";
  id: string;
  titre: string;
  auteur: string;
  date: string | null;
  minute: string | null;
  page: number | null;
  url: string | null;
};

export type Fiche = {
  id?: string;
  materiel: string;
  organe: string;
  heure: string;
  lieu: string;
  secteur: string;
  gravite: "haute" | "moyenne" | "basse" | "";
  description: string;
  statut: "ouvert" | "resolu";
  auteur: string;
  transcription: string;
  resolution: { par: string; le: string; note: string } | null;
};

export type Probleme = {
  fiche: Fiche;
  source: Source;
  pont: { texte: string; source: Source } | null;
};

export type Brief = {
  secteur: string;
  depuis: string;
  problemes: Probleme[];
  resolus: { fiche: Fiche; source: Source; texte: string }[];
};

/** « 9h04 » à partir d'une heure ISO, en heure de Paris. */
export function heureCourte(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Europe/Paris",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.hour}h${p.minute}`;
}
