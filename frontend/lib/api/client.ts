// Typed client of the API, one function per route of docs/API.md v1.7.
// Always calls the Next.js routes under /api/...; they relay to the Python
// backend, or serve frontend/lib/mocks/ when NEXT_PUBLIC_USE_MOCKS=1.
import type {
  ApiErrorBody,
  BriefParams,
  BriefQuestionRequest,
  BriefResponse,
  FicheBase,
  FicheResponse,
  FormationQuestionRequest,
  PatchSignalementRequest,
  PropositionResponse,
  PropositionsResponse,
  RejeterPropositionRequest,
  Reponse,
  StatutProposition,
  ValiderPropositionRequest,
  SecteursResponse,
  TranscrireResponse,
  TranscrireTexteRequest,
} from "./types";

/** Error returned by a route: `{ error: { code, message } }` plus the HTTP status. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null || !("error" in value)) return false;
  const error = (value as { error: unknown }).error;
  return typeof error === "object" && error !== null && "code" in error && "message" in error;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, { cache: "no-store", ...init });
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: handled below.
  }
  if (!response.ok) {
    if (isErrorBody(body)) throw new ApiError(response.status, body.error.code, body.error.message);
    throw new ApiError(response.status, "REPONSE_ILLISIBLE", `Réponse inattendue du serveur (${response.status}).`);
  }
  if (body === null) {
    throw new ApiError(response.status, "REPONSE_ILLISIBLE", "Réponse vide ou illisible du serveur.");
  }
  return body as T;
}

function postJson<T>(path: string, payload: unknown, method = "POST"): Promise<T> {
  return request<T>(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** GET /api/secteurs */
export function getSectors(): Promise<SecteursResponse> {
  return request<SecteursResponse>("/secteurs");
}

/** POST /api/signalements/transcrire, written note. Returns a draft card, nothing saved. */
export function transcribeText(payload: TranscrireTexteRequest): Promise<TranscrireResponse> {
  return postJson<TranscrireResponse>("/signalements/transcrire", payload);
}

/**
 * POST /api/signalements/transcrire, voice note (multipart, fields `audio` and `auteur`).
 * `audio`: a Blob from MediaRecorder (webm/opus) or a File. 25 MB max.
 */
export function transcribeAudio(audio: Blob, auteur: string, fileName = "note.webm"): Promise<TranscrireResponse> {
  const form = new FormData();
  form.append("audio", audio, audio instanceof File ? audio.name : fileName);
  form.append("auteur", auteur);
  // No content-type header: the browser sets it with the multipart boundary.
  return request<TranscrireResponse>("/signalements/transcrire", { method: "POST", body: form });
}

/** POST /api/signalements: saves the validated card (always "ouvert"). 201. */
export function createReport(fiche: FicheBase): Promise<FicheResponse> {
  return postJson<FicheResponse>("/signalements", fiche);
}

/** PATCH /api/signalements/<id>: generic form, prefer resolveReport / reopenReport. */
export function patchReport(id: string, payload: PatchSignalementRequest): Promise<FicheResponse> {
  return postJson<FicheResponse>(`/signalements/${encodeURIComponent(id)}`, payload, "PATCH");
}

/** PATCH /api/signalements/<id> with statut "resolu". The server sets `resolution.le`. */
export function resolveReport(id: string, par: string, note: string): Promise<FicheResponse> {
  return patchReport(id, { statut: "resolu", par, note });
}

/** PATCH /api/signalements/<id> with statut "ouvert": `resolution` goes back to null. */
export function reopenReport(id: string): Promise<FicheResponse> {
  return patchReport(id, { statut: "ouvert" });
}

/** GET /api/brief?secteur=<id>&depuis=<heure>. Without `depuis`: last 12 hours. */
export function getBrief({ secteur, depuis }: BriefParams): Promise<BriefResponse> {
  const params = new URLSearchParams({ secteur });
  if (depuis) params.set("depuis", depuis);
  return request<BriefResponse>(`/brief?${params.toString()}`);
}

/** POST /api/brief/question: free question on the sector's reports and the Formation base. */
export function askBrief(payload: BriefQuestionRequest): Promise<Reponse> {
  return postJson<Reponse>("/brief/question", payload);
}

/** POST /api/formation/question: cited answer from the experts' videos and interviews. */
export function askFormation(payload: FormationQuestionRequest): Promise<Reponse> {
  return postJson<Reponse>("/formation/question", payload);
}

/**
 * GET /api/formation/propositions?statut=<statut>: training cards proposed by the loop.
 * Pending ones first, then the most recent. Without `statut`: all of them.
 */
export function getProposals(statut?: StatutProposition): Promise<PropositionsResponse> {
  const query = statut ? `?${new URLSearchParams({ statut }).toString()}` : "";
  return request<PropositionsResponse>(`/formation/propositions${query}`);
}

/**
 * POST /api/formation/propositions/<id>/valider: the card enters Formation and becomes citable.
 * `texte`: corrected text, optional. Errors: PROPOSITION_INCONNUE (404), PROPOSITION_TRAITEE (409).
 */
export function validateProposal(id: string, par: string, texte?: string): Promise<PropositionResponse> {
  const payload: ValiderPropositionRequest = texte ? { par, texte } : { par };
  return postJson<PropositionResponse>(`/formation/propositions/${encodeURIComponent(id)}/valider`, payload);
}

/** POST /api/formation/propositions/<id>/rejeter: nothing enters Formation. */
export function rejectProposal(id: string, par?: string): Promise<PropositionResponse> {
  const payload: RejeterPropositionRequest = par ? { par } : {};
  return postJson<PropositionResponse>(`/formation/propositions/${encodeURIComponent(id)}/rejeter`, payload);
}
