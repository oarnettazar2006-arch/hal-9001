// Demo helpers for Relève (O28): the replayed card that can be resolved,
// and the pre-generated brief PDFs. The passwordless sign-in is loginDemo() (O27).
import { getDemoState, type BriefResponse } from "@/lib/api";
// The replay recording of PATCH /signalements/<id> (statut "resolu"). Whatever the id,
// the replay answers with this card, resolved by Marc, and sets the `resolu` step.
import resoluRejoue from "@/lib/api/replay/signalement-resolu.json";

/** Relève's demo persona and sector (one person per feature). */
export const QUI_RELEVE = "Quentin";
export const SECTEUR_RELEVE = "gare-de-lyon-suisse";

/** The only card the replay can resolve, read from the recording itself. */
export const FICHE_REGLABLE_REJOUEE =
  resoluRejoue.chemin.split("/").pop() ?? "";

/** What the replay sends and shows for that card: Marc's repair, as recorded (O27: 14h10). */
export const REPARATION_REJOUEE: { par: string; note: string; heure?: string } =
  {
    par: resoluRejoue.envoye.par,
    note: resoluRejoue.envoye.note,
    heure: resoluRejoue.envoye.heure,
  };

/**
 * The brief comes from the replay when it holds the recorded card.
 * Live and mock briefs never carry ids from the recording.
 */
export function briefRejoue(brief: BriefResponse): boolean {
  return [...brief.problemes, ...brief.resolus].some(
    (p) => p.fiche.id === FICHE_REGLABLE_REJOUEE,
  );
}

/** Brief PDFs printed from /brief by headless Chrome (scripts/briefs-demo.mjs). */
export const PDF_BRIEF = {
  avant: "/briefs/brief-avant-marc.pdf",
  apres: "/briefs/brief-apres-marc.pdf",
} as const;

/** The PDF of the visitor's demo state: after Marc's repair once `resolu` is set. */
export async function pdfDuBrief(): Promise<string> {
  try {
    const { etapes } = await getDemoState();
    return etapes.includes("resolu") ? PDF_BRIEF.apres : PDF_BRIEF.avant;
  } catch {
    return PDF_BRIEF.avant;
  }
}
