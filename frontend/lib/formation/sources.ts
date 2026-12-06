// O33 : expiration des savoirs et dépôt de sources (niveau 3 seulement).
// Le contrat et les types viennent d'O32 (frontend/lib/api) : ce fichier ne garde que
// ce qui sert l'interface (contrôle du fichier avant envoi, messages en clair, date par défaut).
import {
  ApiError,
  SOURCE_MAX_OCTETS,
  depositSource,
  getSources,
  updateSource,
  type DepotSourceRequest,
  type PatchSourceRequest,
  type SourceFormation,
  type SourcesResponse,
} from "@/lib/api";

export const EXTENSIONS = [".pdf", ".txt", ".md"];

export const MESSAGE_413 =
  "Le fichier dépasse 4 Mo. Choisis un fichier plus léger, puis réessaie.";
export const MESSAGE_415 =
  "Ce format n'est pas lu. Choisis un PDF, un fichier .txt ou un fichier .md.";
export const MESSAGE_403 =
  "Ton niveau ne permet pas de déposer une source. Connecte-toi avec un compte de niveau 3.";
const MESSAGE_ILLISIBLE =
  "Ce fichier ne contient pas de texte lisible (un PDF scanné, par exemple). Choisis un fichier avec du texte.";

/** « 2026-12-06 » à partir d'une date et d'un nombre de mois. */
export function plusMois(depart: Date, mois: number) {
  const d = new Date(depart);
  d.setMonth(d.getMonth() + mois);
  return d.toISOString().slice(0, 10);
}

/** Vérifie le fichier avant tout envoi : le serveur dit la même chose, après coup. */
export function verifierFichier(f: File): string | null {
  const nom = f.name.toLowerCase();
  if (!EXTENSIONS.some((e) => nom.endsWith(e))) return MESSAGE_415;
  if (f.size > SOURCE_MAX_OCTETS) return MESSAGE_413;
  return null;
}

/** Dit en clair ce qui a échoué, puis quoi faire. */
export function messageDepot(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 413) return MESSAGE_413;
    if (e.status === 415) return MESSAGE_415;
    if (e.status === 403) return MESSAGE_403;
    if (e.code === "DOCUMENT_ILLISIBLE") return MESSAGE_ILLISIBLE;
    if (e.status === 0) return e.message;
  }
  return "Le serveur n'a pas pris la source. Attends quelques secondes, puis réessaie.";
}

/** GET /api/formation/sources (niveau 3). */
export function listerSources(): Promise<SourcesResponse> {
  return getSources();
}

/** PATCH /api/formation/sources/<media_id> : garder, remettre à revoir ou retirer. */
export async function changerStatut(
  mediaId: string,
  statut: PatchSourceRequest["statut"],
  motif?: string,
): Promise<SourceFormation> {
  const { source } = await updateSource(mediaId, motif ? { statut, motif } : { statut });
  return source;
}

/** POST /api/formation/sources (multipart) : la source publiée. */
export async function deposerSource(d: DepotSourceRequest): Promise<SourceFormation> {
  const { source } = await depositSource(d);
  return source;
}
