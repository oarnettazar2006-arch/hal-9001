// Demo helpers for Relève (O28): the replayed card that can be resolved,
// the pre-generated brief PDFs, and the passwordless demo sign-in.
import {
  ApiError,
  getDemoState,
  type BriefResponse,
  type SessionResponse,
} from "@/lib/api";
// The replay recording of PATCH /signalements/<id> (statut "resolu"). Whatever the id,
// the replay answers with this card, resolved by Marc, and sets the `resolu` step.
import resoluRejoue from "@/lib/api/replay/signalement-resolu.json";

/** Relève's demo persona and sector (one person per feature). */
export const QUI_RELEVE = "Quentin";
export const SECTEUR_RELEVE = "gare-de-lyon-suisse";

/** The only card the replay can resolve, read from the recording itself. */
export const FICHE_REGLABLE_REJOUEE =
  resoluRejoue.chemin.split("/").pop() ?? "";

/** What the replay sends and shows for that card: Marc's repair, as recorded. */
export const REPARATION_REJOUEE: { par: string; note: string } = {
  par: resoluRejoue.envoye.par,
  note: resoluRejoue.envoye.note,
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

/**
 * POST /api/auth/demo (O27 contract): passwordless session limited to the replay,
 * no write access to the Python server. Stand-in until O27 adds loginDemo() to @/lib/api.
 */
export async function loginDemo(): Promise<SessionResponse> {
  let response: Response;
  try {
    response = await fetch("/api/auth/demo", {
      method: "POST",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "RESEAU_INDISPONIBLE",
      "Impossible de joindre le serveur. Vérifie ta connexion.",
    );
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    const erreur =
      typeof body === "object" && body !== null && "error" in body
        ? (body as { error: { code?: string; message?: string } }).error
        : null;
    throw new ApiError(
      response.status,
      erreur?.code ?? "REPONSE_ILLISIBLE",
      erreur?.message ?? `La démo ne s'ouvre pas (${response.status}). Réessaie.`,
    );
  }
  return body as SessionResponse;
}
