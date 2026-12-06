// Typed client of the API, one function per route of docs/API.md v1.9.
// Always calls the Next.js routes under /api/...; they relay to the Python
// backend, or serve frontend/lib/mocks/ when NEXT_PUBLIC_USE_MOCKS=1.
import { changesFieldData, unknownWriteError, verificationCookie, verificationPath } from "./write-outcome";
import type {
  ApiErrorBody,
  BriefParams,
  BriefQuestionRequest,
  BriefResponse,
  ConnexionRequest,
  DemandeEnregistrement,
  DemandeEnregistrementRequest,
  DemandesResponse,
  DemoStateResponse,
  DepotSourceRequest,
  DepotSourceResponse,
  FicheBase,
  FilParams,
  FilResponse,
  MetriquesParams,
  MetriquesResponse,
  FicheResponse,
  FormationQuestionRequest,
  PatchSignalementRequest,
  PatchSourceRequest,
  PropositionResponse,
  PropositionsResponse,
  RejeterPropositionRequest,
  Reponse,
  StatutProposition,
  ValiderPropositionRequest,
  SecteursResponse,
  SessionResponse,
  SourceResponse,
  SourcesResponse,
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

function uncertainWrite(status: number, path: string): ApiError {
  // The network may have dropped the relay response, including Set-Cookie.
  if (typeof document !== "undefined") {
    try {
      document.cookie = verificationCookie(verificationPath(path));
    } catch {
      // The explicit verification URL also works when cookie storage is blocked.
    }
  }
  const { code, message } = unknownWriteError(path);
  return new ApiError(status, code, message);
}

/** Where an answer comes from: the `x-echo-mode` header of the relay (docs/API.md, « Modes du relais »). */
export type ModeEcho = "live" | "replay" | "mock";

function readMode(response: Response): ModeEcho | null {
  const mode = response.headers.get("x-echo-mode");
  return mode === "live" || mode === "replay" || mode === "mock" ? mode : null;
}

async function request<T>(path: string, init?: RequestInit, onMode?: (mode: ModeEcho | null) => void): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { cache: "no-store", ...init });
  } catch {
    if (changesFieldData(init?.method, path)) throw uncertainWrite(0, path);
    throw new ApiError(0, "RESEAU_INDISPONIBLE", "Impossible de joindre le serveur. Vérifie ta connexion.");
  }
  onMode?.(readMode(response));
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: handled below.
  }
  if (!response.ok) {
    if (isErrorBody(body)) {
      if (body.error.code === "ECRITURE_A_VERIFIER" && changesFieldData(init?.method, path)) {
        throw uncertainWrite(response.status, path);
      }
      throw new ApiError(response.status, body.error.code, body.error.message);
    }
    if (response.status >= 500 && changesFieldData(init?.method, path)) {
      throw uncertainWrite(response.status, path);
    }
    throw new ApiError(response.status, "REPONSE_ILLISIBLE", `Réponse inattendue du serveur (${response.status}).`);
  }
  if (body === null) {
    if (changesFieldData(init?.method, path)) throw uncertainWrite(response.status, path);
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

/**
 * GET /api/secteurs, with the mode of this very answer (T03): in `auto`, a live list
 * means the Python server of the free demo answers.
 */
export async function getSectorsWithMode(): Promise<{ secteurs: SecteursResponse; mode: ModeEcho | null }> {
  let mode: ModeEcho | null = null;
  const secteurs = await request<SecteursResponse>("/secteurs", undefined, (m) => {
    mode = m;
  });
  return { secteurs, mode };
}

function appendPhoto(form: FormData, photo: Blob): void {
  form.append("photo", photo, photo instanceof File ? photo.name : "photo.jpg");
}

/**
 * POST /api/signalements/transcrire, written note. Returns a draft card, nothing saved.
 * `photo` (O11, optional): JPEG, PNG or HEIC, 10 MB max, read by the local AI in the same call.
 * Keep the photo on screen: send it again to createReport() after validation.
 */
export function transcribeText(payload: TranscrireTexteRequest, photo?: Blob | null): Promise<TranscrireResponse> {
  if (!photo) return postJson<TranscrireResponse>("/signalements/transcrire", payload);
  const form = new FormData();
  form.append("texte", payload.texte);
  form.append("auteur", payload.auteur);
  appendPhoto(form, photo);
  // No content-type header: the browser sets it with the multipart boundary.
  return request<TranscrireResponse>("/signalements/transcrire", { method: "POST", body: form });
}

/**
 * POST /api/signalements/transcrire, voice note (multipart, fields `audio` and `auteur`).
 * `audio`: a Blob from MediaRecorder (webm/opus) or a File. 25 MB max.
 * `photo` (O11, optional): JPEG, PNG or HEIC, 10 MB max.
 */
export function transcribeAudio(
  audio: Blob,
  auteur: string,
  fileName = "note.webm",
  photo?: Blob | null,
): Promise<TranscrireResponse> {
  const form = new FormData();
  form.append("audio", audio, audio instanceof File ? audio.name : fileName);
  form.append("auteur", auteur);
  if (photo) appendPhoto(form, photo);
  // No content-type header: the browser sets it with the multipart boundary.
  return request<TranscrireResponse>("/signalements/transcrire", { method: "POST", body: form });
}

/**
 * POST /api/signalements: saves the validated card (always "ouvert"). 201.
 * With `photo` (O11): multipart, fields `fiche` (JSON) and `photo`. The photo is
 * stored with the card and `fiche.photo_url` points to it.
 */
export function createReport(fiche: FicheBase, photo?: Blob | null): Promise<FicheResponse> {
  if (!photo) return postJson<FicheResponse>("/signalements", fiche);
  const form = new FormData();
  form.append("fiche", JSON.stringify(fiche));
  appendPhoto(form, photo);
  return request<FicheResponse>("/signalements", { method: "POST", body: form });
}

/** PATCH /api/signalements/<id>: generic form, prefer resolveReport / reopenReport. */
export function patchReport(id: string, payload: PatchSignalementRequest): Promise<FicheResponse> {
  return postJson<FicheResponse>(`/signalements/${encodeURIComponent(id)}`, payload, "PATCH");
}

/**
 * PATCH /api/signalements/<id> with statut "resolu".
 * `heure` (O27, optional): the `fiche.heure` of the repair draft that offered the
 * closing (« il est 14h10 »). The server keeps it as `resolution.le` when it lies
 * between the report and now; otherwise, or without it, `resolution.le` is the server time.
 */
export function resolveReport(id: string, par: string, note: string, heure?: string): Promise<FicheResponse> {
  return patchReport(id, heure ? { statut: "resolu", par, note, heure } : { statut: "resolu", par, note });
}

/** PATCH /api/signalements/<id> with statut "ouvert": `resolution` goes back to null. */
export function reopenReport(id: string): Promise<FicheResponse> {
  return patchReport(id, { statut: "ouvert" });
}

/** GET /api/brief?secteur=<id>&depuis=<heure>. Without `depuis`: last 12 hours. */
export function getBrief({ secteur, depuis }: BriefParams): Promise<BriefResponse> {
  return request<BriefResponse>(briefPath({ secteur, depuis }));
}

function briefPath({ secteur, depuis }: BriefParams): string {
  const params = new URLSearchParams({ secteur });
  if (depuis) params.set("depuis", depuis);
  return `/brief?${params.toString()}`;
}

/**
 * GET /api/brief, with the mode of this very answer (T03). In `auto`, each request
 * picks live or replay: a live brief is dated today, a replayed one the demo day.
 */
export async function getBriefWithMode(params: BriefParams): Promise<{ brief: BriefResponse; mode: ModeEcho | null }> {
  let mode: ModeEcho | null = null;
  const brief = await request<BriefResponse>(briefPath(params), undefined, (m) => {
    mode = m;
  });
  return { brief, mode };
}

/**
 * GET /api/metriques?secteur=<id>&depuis=<heure>&jusqua=<heure> (O14): exact counts, no language model.
 * Without dates: the last 7 days, until now (Europe/Paris).
 */
export function getMetrics({ secteur, depuis, jusqua }: MetriquesParams): Promise<MetriquesResponse> {
  const params = new URLSearchParams({ secteur });
  if (depuis) params.set("depuis", depuis);
  if (jusqua) params.set("jusqua", jusqua);
  return request<MetriquesResponse>(`/metriques?${params.toString()}`);
}

/** GET /api/fil (O10): latest reports of every sector, newest first. Poll every 5 s at most. */
export function getFeed({ depuis, limite }: FilParams = {}): Promise<FilResponse> {
  const params = new URLSearchParams();
  if (depuis) params.set("depuis", depuis);
  if (limite) params.set("limite", String(limite));
  const query = params.toString();
  return request<FilResponse>(query ? `/fil?${query}` : "/fil");
}

/** O29: a Formation or brief question is 500 characters at most (same cap as the server). */
export const QUESTION_MAX_CARACTERES = 500;
/** The server's message for QUESTION_TROP_LONGUE, word for word. */
export const MESSAGE_QUESTION_TROP_LONGUE = "Question trop longue : 500 caractères au plus. Raccourcis-la.";

/** True above the cap. Counts characters (not UTF-16 units), without the spaces around, like Python. */
export function questionTropLongue(question: string): boolean {
  return [...question.trim()].length > QUESTION_MAX_CARACTERES;
}

/** O29: refused before any request, in every mode (the replay does not check it). */
function checkQuestion(question: string | undefined): void {
  if (questionTropLongue(question ?? "")) {
    throw new ApiError(400, "QUESTION_TROP_LONGUE", MESSAGE_QUESTION_TROP_LONGUE);
  }
}

/** POST /api/brief/question: free question on the sector's reports and the Formation base. */
export async function askBrief(payload: BriefQuestionRequest): Promise<Reponse> {
  checkQuestion(payload.question);
  return postJson<Reponse>("/brief/question", payload);
}

/** POST /api/formation/question: cited answer from the experts' videos and interviews. */
export async function askFormation(payload: FormationQuestionRequest): Promise<Reponse> {
  checkQuestion(payload.question);
  return postJson<Reponse>("/formation/question", payload);
}

/**
 * POST /api/formation/demandes (O25): ask the expert to record a theme left without answers.
 * `theme`: a key of `metriques.questions.par_theme`. 201 when created, 200 with the existing
 * request when the theme was already asked for. Error: THEME_INCONNU (400).
 */
export function requestRecording({ theme }: DemandeEnregistrementRequest): Promise<DemandeEnregistrement> {
  return postJson<DemandeEnregistrement>("/formation/demandes", { theme });
}

/** GET /api/formation/demandes (O25): the recording requests, latest first. */
export function getRecordingRequests(): Promise<DemandesResponse> {
  return request<DemandesResponse>("/formation/demandes");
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

/** GET /api/demo (O12, replay mode): demo steps done by this visitor, read from its cookie. */
export function getDemoState(): Promise<DemoStateResponse> {
  return request<DemoStateResponse>("/demo");
}

/** POST /api/demo/reset (O12): clears the demo cookie, the replay starts again from the beginning. */
export function resetDemo(): Promise<DemoStateResponse> {
  return request<DemoStateResponse>("/demo/reset", { method: "POST" });
}

/** POST /api/formation/propositions/<id>/rejeter: nothing enters Formation. */
export function rejectProposal(id: string, par?: string): Promise<PropositionResponse> {
  const payload: RejeterPropositionRequest = par ? { par } : {};
  return postJson<PropositionResponse>(`/formation/propositions/${encodeURIComponent(id)}/rejeter`, payload);
}

// ---- Sources of Formation (O32), level 3 only ----
// Errors: CONNEXION_REQUISE (401), ACCES_REFUSE (403, below level 3), SOURCE_INCONNUE (404).

/** GET /api/formation/sources: every source with its status, the ones to review first. */
export function getSources(): Promise<SourcesResponse> {
  return request<SourcesResponse>("/formation/sources");
}

/**
 * PATCH /api/formation/sources/<media_id>: en_vigueur, a_revoir or retiree, with an optional
 * reason and review date (AAAA-MM-JJ). Back « en_vigueur » without a date: reviewed today,
 * next review in 12 months. A withdrawn source is never cited again.
 */
export function updateSource(mediaId: string, payload: PatchSourceRequest): Promise<SourceResponse> {
  return postJson<SourceResponse>(`/formation/sources/${encodeURIComponent(mediaId)}`, payload, "PATCH");
}

/** Largest written source accepted (4 MiB): Vercel cuts a request at 4.5 MB. */
export const SOURCE_MAX_OCTETS = 4 * 1024 * 1024;

/**
 * POST /api/formation/sources: upload a written source (PDF, .txt or .md, 4 Mo at most),
 * indexed at once. With `remplace`, that source becomes « remplacee » and is never cited again.
 * Errors: FORMAT_REFUSE (415, video, audio or other format), FICHIER_TROP_LOURD (413),
 * DOCUMENT_ILLISIBLE (400, e.g. a scanned PDF without text), MODELE_INDISPONIBLE (503: nothing changed).
 */
export function depositSource(payload: DepotSourceRequest): Promise<DepotSourceResponse> {
  const form = new FormData();
  const name = payload.nomFichier ?? (payload.fichier instanceof File ? payload.fichier.name : "source.txt");
  form.append("fichier", payload.fichier, name);
  form.append("titre", payload.titre);
  form.append("auteur", payload.auteur);
  if (payload.date) form.append("date", payload.date);
  if (payload.niveau) form.append("niveau", String(payload.niveau));
  if (payload.revoir_le) form.append("revoir_le", payload.revoir_le);
  if (payload.remplace) form.append("remplace", payload.remplace);
  return request<DepotSourceResponse>("/formation/sources", { method: "POST", body: form });
}

// ---- Sign-in and access levels (O15) ----
// The session lives in the HttpOnly cookie hal_session: the browser sends it
// with every /api call, the front never reads it. Formation, the brief bridge
// and the brief question then answer at the signed-in level (1 without session).

/**
 * POST /api/auth/connexion. Errors: IDENTIFIANTS_INVALIDES (401, same message for an
 * unknown account and a wrong password), CHAMP_MANQUANT (400).
 */
export function login(identifiant: string, motDePasse: string): Promise<SessionResponse> {
  const payload: ConnexionRequest = { identifiant, mot_de_passe: motDePasse };
  return postJson<SessionResponse>("/auth/connexion", payload);
}

/**
 * POST /api/auth/demo (O27), « Entrer en démo »: no password, no account.
 * Returns `{ utilisateur: null, niveau: 1, voit_tout: false, demo: true }` and sets a
 * replay session: every later call is answered from the recording (x-echo-mode: replay),
 * never by the Python server, whatever ECHO_MODE. Each feature keeps its own person
 * (Léna's note, Marc's closing): send `auteur` / `par` as in the demo buttons.
 * logout() ends it.
 */
export function loginDemo(): Promise<SessionResponse> {
  return request<SessionResponse>("/auth/demo", { method: "POST" });
}

/** POST /api/auth/deconnexion: back to level 1. */
export function logout(): Promise<SessionResponse> {
  return request<SessionResponse>("/auth/deconnexion", { method: "POST" });
}

/**
 * GET /api/auth/moi: `utilisateur` null without session. Error SESSION_INVALIDE (401):
 * forged or expired cookie, cleared by the server; show the sign-in screen again.
 */
export function getSession(): Promise<SessionResponse> {
  return request<SessionResponse>("/auth/moi");
}
