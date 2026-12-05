// Types des écrans : ceux du client de l'API d'Oscar (@/lib/api), plus un outil d'affichage.
export type {
  BriefProbleme as Probleme,
  BriefResponse as Brief,
  Fiche,
  Source,
} from "@/lib/api";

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
