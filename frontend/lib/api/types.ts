// TypeScript types of the API contract, docs/API.md v1.4.
// Field names stay in French: they are the JSON keys of the contract.

/** ISO 8601 date with time zone, e.g. "2026-12-05T09:04:00+01:00". */
export type IsoDateTime = string;

export type SourceType = "signalement" | "video" | "document";

/** Where a piece of information comes from. */
export type Source = {
  type: SourceType;
  id: string;
  /** "Léna, 9h04" for a report, "Michel · portes" for a video. */
  titre: string;
  auteur: string;
  date: IsoDateTime | null;
  /** "12:34" for a video, null otherwise. */
  minute: string | null;
  /** Cited page of a PDF (from 1), null otherwise. */
  page: number | null;
  /** "/media/<file>#t=<s>" or "/media/<file>#page=<n>", null for a report. */
  url: string | null;
};

export type Gravite = "haute" | "moyenne" | "basse";
export type Statut = "ouvert" | "resolu";

/** `resolution` field of a resolved report. */
export type Resolution = {
  par: string;
  /** Server time of the PATCH (Europe/Paris). */
  le: IsoDateTime;
  note: string;
};

/** Report card without id, as sent to POST /api/signalements. */
export type FicheBase = {
  materiel: string;
  organe: string;
  heure: IsoDateTime;
  /** Lieu may stay empty. */
  lieu: string;
  /** An id from GET /api/secteurs. */
  secteur: string;
  gravite: Gravite;
  description: string;
  auteur: string;
  transcription?: string;
};

/** Saved report card. */
export type Fiche = FicheBase & {
  id: string;
  statut: Statut;
  transcription: string;
  resolution: Resolution | null;
};

/**
 * Draft card returned by POST /api/signalements/transcrire. Nothing is saved.
 * Any field the note does not give is "" (to fill in on screen).
 */
export type FicheBrouillon = Omit<FicheBase, "secteur" | "gravite"> & {
  secteur: string;
  gravite: Gravite | "";
  statut: "ouvert";
  transcription: string;
  resolution?: null;
};

export type Secteur = { id: string; nom: string };

// ---- Requests ----

export type TranscrireTexteRequest = { texte: string; auteur: string };

export type ResoudreRequest = { statut: "resolu"; par: string; note: string };
export type RouvrirRequest = { statut: "ouvert" };
export type PatchSignalementRequest = ResoudreRequest | RouvrirRequest;

export type BriefParams = { secteur: string; depuis?: IsoDateTime };

export type BriefQuestionRequest = { secteur: string; depuis?: IsoDateTime; question: string };

export type FormationQuestionRequest = { question: string };

// ---- Responses ----

export type SecteursResponse = { secteurs: Secteur[] };

export type TranscrireResponse = {
  transcription: string;
  fiche: FicheBrouillon;
  /** false: the local AI (Ollama) did not answer; most fields are empty. */
  assistee: boolean;
};

export type FicheResponse = { fiche: Fiche };

/** Expert bridge: fill-in-the-blanks text, no language model. */
export type Pont = { texte: string; source: Source };

export type BriefProbleme = {
  fiche: Fiche;
  source: Source;
  /** null under the similarity threshold or when the local AI is off. */
  pont: Pont | null;
};

export type BriefResolu = {
  fiche: Fiche;
  source: Source;
  /** Ready to display. */
  texte: string;
};

export type BriefResponse = {
  secteur: string;
  depuis: IsoDateTime;
  problemes: BriefProbleme[];
  resolus: BriefResolu[];
};

/** Cited answer. `[n]` in `reponse` refers to `sources[n-1]`. */
export type Reponse = {
  reponse: string;
  sources: Source[];
  /** false: "Je ne sais pas.", no sources. */
  sait: boolean;
};

// ---- Errors ----

export type ApiErrorCode =
  | "REQUETE_INVALIDE"
  | "MODELE_INDISPONIBLE"
  | "AUDIO_ILLISIBLE"
  | "TRANSCRIPTION_VIDE"
  | "CHAMP_MANQUANT"
  | "SECTEUR_INCONNU"
  | "SIGNALEMENT_INCONNU"
  | "QUESTION_VIDE"
  // Added by the Next.js relay (frontend/app/api/):
  | "BACKEND_INDISPONIBLE"
  | "MOCK_ABSENT"
  | "MOCK_INVALIDE"
  // Added by the client when the answer is not the expected JSON:
  | "REPONSE_ILLISIBLE";

export type ApiErrorBody = { error: { code: ApiErrorCode | (string & {}); message: string } };
