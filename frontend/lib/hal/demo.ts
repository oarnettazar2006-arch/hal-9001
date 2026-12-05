// Demo helpers for Relève (O28): the replayed card that can be resolved,
// and the pre-generated brief PDFs. The passwordless sign-in is loginDemo() (O27).
import {
  getDemoState,
  type BriefResponse,
  type SessionResponse,
} from "@/lib/api";
// The replay recording of PATCH /signalements/<id> (statut "resolu"). Whatever the id,
// the replay answers with this card, resolved by Marc, and sets the `resolu` step.
import resoluRejoue from "@/lib/api/replay/signalement-resolu.json";
// The fake brief (NEXT_PUBLIC_USE_MOCKS=1): its card ids never come from the server.
import briefMock from "@/lib/mocks/brief.json";

/** Relève's demo persona and sector (one person per feature). */
export const QUI_RELEVE = "Quentin";
export const SECTEUR_RELEVE = "gare-de-lyon-suisse";

/** Name shown for the passwordless demo session (O27): never a first name. */
export const NOM_SESSION_DEMO = "Session de démo";

/**
 * The one name shown at the top right and in the account panel (O30), by mode:
 * the signed-in account, else the demo session, else the screen's demo persona
 * (Léna on Informer, Quentin on Formation and Relève).
 */
export function nomAffiche(
  session: SessionResponse | null | undefined,
  personne: string,
): string {
  if (session?.utilisateur) return session.utilisateur.nom;
  if (session?.demo) return NOM_SESSION_DEMO;
  return personne;
}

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

const IDS_SIMULES = new Set(
  [...briefMock.problemes, ...briefMock.resolus].map((p) => p.fiche.id),
);

/**
 * The brief comes from the fake data (O30). Their metrics are a fixed file: the
 * screen recounts a card resolved with « C'est réglé » (lib/hal/semaine.ts).
 */
export function briefSimule(brief: BriefResponse): boolean {
  return [...brief.problemes, ...brief.resolus].some((p) =>
    IDS_SIMULES.has(p.fiche.id),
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
