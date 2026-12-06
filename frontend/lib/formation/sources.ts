// O33 : expiration des savoirs et dépôt de sources (niveau 3 seulement).
// Contrat d'O32 : GET /api/formation/sources, PATCH /api/formation/sources/<media_id>,
// POST /api/formation/sources (multipart). Tant que la PR d'O32 n'est pas sur main, ce
// fichier est la seule couture : avec NEXT_PUBLIC_USE_MOCKS=1 il lit
// frontend/lib/mocks/formation-sources.json (état gardé en mémoire), sinon il appelle les
// routes. Quand O32 est fusionnée, seules les trois fonctions de la fin changent.
import { ApiError, type Source } from "@/lib/api";
import fausses from "@/lib/mocks/formation-sources.json";

export type StatutSource = "en_vigueur" | "a_revoir" | "remplacee" | "retiree";

/** Une ligne de la liste du niveau 3. */
export type SourceSuivie = {
  media_id: string;
  titre: string;
  auteur: string;
  type: "video" | "document" | "signalement";
  date: string | null;
  niveau: 1 | 2 | 3;
  statut: StatutSource;
  revoir_le: string | null;
  motif: string | null;
  remplace_par: { media_id: string; titre: string } | null;
};

export type SourcesReponse = { sources: SourceSuivie[]; a_revoir: number };

/** Ce que porte en plus une source citée dans une réponse (champs facultatifs d'O32). */
export type SourceCitee = Source & {
  statut?: "en_vigueur" | "a_revoir" | null;
  avertissement?: string | null;
  remplace?: { media_id: string; titre: string } | null;
};

export type Depot = {
  fichier: File;
  titre: string;
  auteur: string;
  date: string;
  niveau: 1 | 2 | 3;
  revoir_le: string;
  remplace: string;
};

/** 4 Mo, comme le serveur. */
export const TAILLE_MAX = 4 * 1024 * 1024;
export const EXTENSIONS = [".pdf", ".txt", ".md"];

export const MESSAGE_413 =
  "Le fichier dépasse 4 Mo. Choisis un fichier plus léger, puis réessaie.";
export const MESSAGE_415 =
  "Ce format n'est pas lu. Choisis un PDF, un fichier .txt ou un fichier .md.";
export const MESSAGE_403 =
  "Ton niveau ne permet pas de déposer une source. Connecte-toi avec un compte de niveau 3.";

// NEXT_PUBLIC_SOURCES_MOCK=1 : fausses données de cette seule partie, en gardant le rejoué
// (les scènes de niveau 3 n'existent pas en mode données simulées). À retirer avec O32.
const enMock =
  process.env.NEXT_PUBLIC_USE_MOCKS === "1" ||
  process.env.NEXT_PUBLIC_SOURCES_MOCK === "1";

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
  if (f.size > TAILLE_MAX) return MESSAGE_413;
  return null;
}

function attendre(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function compter(sources: SourceSuivie[]): SourcesReponse {
  return {
    sources,
    a_revoir: sources.filter((s) => s.statut === "a_revoir").length,
  };
}

// État des fausses données : il vit le temps de la page, comme un serveur de démonstration.
let memoire: SourceSuivie[] | null = null;
function sourcesFausses() {
  memoire ??= (fausses.sources as SourceSuivie[]).map((s) => ({ ...s }));
  return memoire;
}

async function appeler<T>(chemin: string, init?: RequestInit): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, { cache: "no-store", ...init });
  } catch {
    throw new ApiError(
      0,
      "RESEAU_INDISPONIBLE",
      "Impossible de joindre le serveur. Vérifie ta connexion.",
    );
  }
  let corps: unknown = null;
  try {
    corps = await reponse.json();
  } catch {
    // Pas de JSON : traité plus bas.
  }
  if (!reponse.ok) {
    const e = (corps as { error?: { code?: string; message?: string } } | null)
      ?.error;
    throw new ApiError(
      reponse.status,
      e?.code ?? "REPONSE_ILLISIBLE",
      e?.message ?? `Réponse inattendue du serveur (${reponse.status}).`,
    );
  }
  return corps as T;
}

/** Dit en clair ce qui a échoué, puis quoi faire. */
export function messageDepot(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 413) return MESSAGE_413;
    if (e.status === 415) return MESSAGE_415;
    if (e.status === 403) return MESSAGE_403;
    if (e.status === 0) return e.message;
  }
  return "Le serveur n'a pas pris la source. Attends quelques secondes, puis réessaie.";
}

/** GET /api/formation/sources (niveau 3). */
export async function listerSources(): Promise<SourcesReponse> {
  if (enMock) {
    await attendre(250);
    return compter(sourcesFausses());
  }
  return appeler<SourcesReponse>("/formation/sources");
}

/** PATCH /api/formation/sources/<media_id> : garder, remettre à revoir ou retirer. */
export async function changerStatut(
  mediaId: string,
  statut: "en_vigueur" | "a_revoir" | "retiree",
  motif?: string,
): Promise<SourceSuivie> {
  if (enMock) {
    await attendre(250);
    const s = sourcesFausses().find((x) => x.media_id === mediaId);
    if (!s) throw new ApiError(404, "SOURCE_INCONNUE", "Source inconnue.");
    s.statut = statut;
    s.motif = statut === "en_vigueur" ? null : (motif ?? s.motif);
    return { ...s };
  }
  return appeler<SourceSuivie>(
    `/formation/sources/${encodeURIComponent(mediaId)}`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(motif ? { statut, motif } : { statut }),
    },
  );
}

/** POST /api/formation/sources (multipart) : 201 avec la source publiée. */
export async function deposerSource(d: Depot): Promise<SourceSuivie> {
  if (enMock) {
    await attendre(500);
    const liste = sourcesFausses();
    const nouvelle: SourceSuivie = {
      media_id: `doc_depot_${liste.length + 1}`,
      titre: d.titre,
      auteur: d.auteur,
      type: "document",
      date: d.date,
      niveau: d.niveau,
      statut: "en_vigueur",
      revoir_le: d.revoir_le,
      motif: null,
      remplace_par: null,
    };
    const ancienne = liste.find((s) => s.media_id === d.remplace);
    if (ancienne) {
      ancienne.statut = "remplacee";
      ancienne.remplace_par = { media_id: nouvelle.media_id, titre: d.titre };
    }
    liste.push(nouvelle);
    return { ...nouvelle };
  }
  const forme = new FormData();
  forme.append("fichier", d.fichier, d.fichier.name);
  forme.append("titre", d.titre);
  forme.append("auteur", d.auteur);
  forme.append("date", d.date);
  forme.append("niveau", String(d.niveau));
  forme.append("revoir_le", d.revoir_le);
  if (d.remplace) forme.append("remplace", d.remplace);
  return appeler<SourceSuivie>("/formation/sources", {
    method: "POST",
    body: forme,
  });
}
