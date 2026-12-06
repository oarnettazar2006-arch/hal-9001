// Server-only helpers shared by the route handlers of app/api/.
// The "_lib" folder is private: Next.js does not turn it into a route.
//
// Three modes, chosen by the server variable ECHO_MODE (O06):
// - live (default): relay the request to the Python backend (BACKEND_URL)
//   and return its status and body untouched. With NEXT_PUBLIC_USE_MOCKS=1,
//   read frontend/lib/mocks/<name>.json instead (hand-written fake data).
// - replay: answer with the real answers recorded by hal-record
//   (frontend/lib/api/replay/, see replay.ts). No backend needed.
// - auto: try the backend (short health check); if it does not answer, or
//   fails, replay. The switch of the final.
// Every answer carries x-echo-mode: live | replay (mock for the fake data).
// Sign-in (O15): the session cookie hal_session goes to the backend, and its
// Set-Cookie comes back. The demo cookie hal_demo never leaves Next.js.
// Direct mode (O10): BACKEND_URL may be an ngrok tunnel to Oscar's Mac. Every
// call carries the shared key HAL_RELAY_KEY (x-hal-relay-key) and
// ngrok-skip-browser-warning. In auto mode, a closed tunnel (ngrok error),
// a refused key (401 with x-hal-relay: refuse), an HTML page or a 5xx all
// fall back to the replay: the jury never sees an error.
// O27, option B decided by Oscar:
// - a replay session (demo scenes, demo sign-in POST /api/auth/demo) is
//   answered from the recording in every mode, live included: it never
//   reaches the Python server (only a real sign-in, /auth/connexion, goes on,
//   without that session);
// - auto mode, no valid session: a 401 CONNEXION_REQUISE from the server
//   (field routes) is replayed instead (x-echo-repli: connexion), so the demo
//   scene links work with the tunnel open, while Formation questions, open
//   to everyone, are answered live.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { readRelayBody } from "./request-body";
import { replayResponse, type ReplayRequest } from "./replay";
import { cookieValue, hasReplaySession, readToken, requestIsHttps, SESSION_COOKIE, sessionCookieForBackend } from "./session";
import { trimEndChars } from "./trim-end";
import { changesFieldData, unknownWriteError, verificationCookie, verificationPath, VERIFY_COOKIE } from "../../../lib/api/write-outcome";

const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

// Long enough for Whisper + Ministral on a laptop, short enough to fail clearly.
const BACKEND_TIMEOUT_MS = 240_000;
// Auto mode: the backend must answer /health this fast, else we replay.
const AUTO_HEALTH_TIMEOUT_MS = 1_500;
// Auto mode: one Ministral answer takes 6 to 20 s; past this, we replay.
const AUTO_BACKEND_TIMEOUT_MS = 60_000;
// Auto mode: a health check result is reused this long.
const AUTO_HEALTH_CACHE_MS = 5_000;

export type EchoMode = "live" | "replay" | "auto";

export function echoMode(): EchoMode {
  const raw = process.env.ECHO_MODE?.trim().toLowerCase();
  return raw === "replay" || raw === "auto" ? raw : "live";
}

// Response headers worth passing back to the browser. Hop-by-hop headers
// (content-length, transfer-encoding, connection) are left to Next.js.
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control"];

/** Expected mock file names, one per route (see docs/API.md, "Fausses données"). */
export const MOCK_FILES = {
  secteurs: "secteurs.json",
  transcrire: "signalements-transcrire.json",
  signalements: "signalements.json",
  signalement: "signalement-patch.json",
  brief: "brief.json",
  briefQuestion: "brief-question.json",
  formationQuestion: "formation-question.json",
  propositions: "formation-propositions.json",
  propositionValider: "formation-proposition-valider.json",
  propositionRejeter: "formation-proposition-rejeter.json",
  metriques: "metriques.json",
  demande: "formation-demande.json",
  demandes: "formation-demandes.json",
  fil: "fil.json",
  // O32: sources of Formation, level 3.
  sources: "formation-sources.json",
  sourcePatch: "formation-source-patch.json",
  sourceDepot: "formation-source-depot.json",
} as const;

export type MockName = keyof typeof MOCK_FILES;

export function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

function backendUrl(): string {
  const raw = process.env.BACKEND_URL?.trim() || DEFAULT_BACKEND_URL;
  return trimEndChars(raw, "/");
}

/** O10: headers of every call to the backend (shared key, no ngrok warning page). */
function tunnelHeaders(): Headers {
  const headers = new Headers({ "ngrok-skip-browser-warning": "1" });
  const key = process.env.HAL_RELAY_KEY?.trim();
  if (key) headers.set("x-hal-relay-key", key);
  return headers;
}

/**
 * O10: an answer that does not come from a healthy Python server: ngrok error
 * (tunnel closed, Mac off), key refused, HTML page instead of JSON, or 5xx.
 */
function notFromBackend(upstream: Response): boolean {
  if (upstream.status >= 500) return true;
  if (upstream.headers.get("ngrok-error-code")) return true;
  if (upstream.headers.get("x-hal-relay") === "refuse") return true;
  return (upstream.headers.get("content-type") ?? "").toLowerCase().includes("text/html");
}

/**
 * O27, option B: the server refused because nobody is signed in (field routes
 * of PR #42). It answered before writing anything, so replaying is safe.
 */
async function signInRequired(response: Response): Promise<boolean> {
  if (response.status !== 401) return false;
  try {
    const body = (await response.clone().json()) as { error?: { code?: unknown } } | null;
    return body?.error?.code === "CONNEXION_REQUISE";
  } catch {
    return false;
  }
}

export function mocksEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_MOCKS === "1";
}

/** Reads frontend/lib/mocks/<file>. Missing file: 503 MOCK_ABSENT. */
export async function mockResponse(name: MockName, status = 200): Promise<Response> {
  const file = MOCK_FILES[name];
  const fullPath = path.join(process.cwd(), "lib", "mocks", file);
  let text: string;
  try {
    text = await readFile(fullPath, "utf8");
  } catch {
    return errorResponse(
      503,
      "MOCK_ABSENT",
      `Fausse donnée absente : frontend/lib/mocks/${file}. Ajoute-la (J02) ou mets NEXT_PUBLIC_USE_MOCKS=0.`,
    );
  }
  try {
    JSON.parse(text);
  } catch {
    return errorResponse(500, "MOCK_INVALIDE", `Fausse donnée mal formée : frontend/lib/mocks/${file} n'est pas du JSON.`);
  }
  return new Response(text, {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "x-echo-mode": "mock" },
  });
}

let lastHealth: { at: number; ok: boolean } | null = null;

/** Auto mode: does the backend answer /health quickly? Cached a few seconds. */
async function backendAlive(): Promise<boolean> {
  const now = Date.now();
  if (lastHealth && now - lastHealth.at < AUTO_HEALTH_CACHE_MS) return lastHealth.ok;
  let ok = false;
  try {
    const response = await fetch(`${backendUrl()}/health`, {
      headers: tunnelHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(AUTO_HEALTH_TIMEOUT_MS),
    });
    // O10: an ngrok error page or a warning page is not the Mac answering.
    const body: unknown = response.ok && !notFromBackend(response) ? await response.json() : null;
    ok = typeof body === "object" && body !== null && (body as { statut?: unknown }).statut === "ok";
  } catch {
    ok = false;
  }
  lastHealth = { at: now, ok };
  return ok;
}

/**
 * Sends the request to the backend. Throws if it cannot be reached in time.
 * `failed` (O10): the answer came from the tunnel or the key check, not from the server's logic.
 */
async function forward(request: ReplayRequest, timeoutMs: number): Promise<{ response: Response; failed: boolean }> {
  const target = `${backendUrl()}${request.backendPath}${request.search}`;
  const headers = tunnelHeaders();
  headers.set("accept", "application/json");
  // The multipart boundary lives in this header: forward it unchanged.
  if (request.contentType) headers.set("content-type", request.contentType);
  // O15: the session decides the Formation level. Only this cookie is sent.
  const session = sessionCookieForBackend(request.cookie);
  if (session) headers.set("cookie", session);
  // O19: tell Python how the browser came in, so it marks hal_session Secure over HTTPS.
  headers.set("x-forwarded-proto", request.https ? "https" : "http");

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.body,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const responseHeaders = new Headers({ "x-echo-mode": "live" });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  // O15: sign-in and sign-out set or clear hal_session.
  for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
  const response = new Response(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: responseHeaders,
  });
  return { response, failed: notFromBackend(upstream) };
}

/** Lists read live after a lost write confirmation (?verification=direct). O32: the sources too. */
const VERIFIED_COLLECTIONS = new Set(["/fil", "/formation/propositions", "/formation/sources"]);

type RelayOptions = {
  /** Backend path, without the /api prefix, e.g. "/formation/question". */
  backendPath: string;
  /** Mock read instead of the backend when NEXT_PUBLIC_USE_MOCKS=1. */
  mock?: MockName;
  /** Status of the mock response (201 for a created report). */
  mockStatus?: number;
  /**
   * Answer computed in Next.js when the backend is not used (replay mode,
   * auto without backend, NEXT_PUBLIC_USE_MOCKS=1). Replaces the recording
   * and the mock. Used by the sign-in routes (O15).
   */
  offline?: (request: ReplayRequest) => Promise<Response>;
};

/**
 * Relays the incoming request to the backend and returns its status and body
 * as they are, `{ error: { code, message } }` included.
 * Live mode, backend unreachable: 503 BACKEND_INDISPONIBLE.
 * Replay mode: the recorded answer (never a 5xx). Auto mode: live, else replay.
 */
export async function relay(request: Request, options: RelayOptions): Promise<Response> {
  // Route handlers must run per request, never at build time.
  await connection();

  const mode = echoMode();
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const contentType = request.headers.get("content-type");
  const body = hasBody ? await readRelayBody(request, options.backendPath) : undefined;
  if (body instanceof Response) return body;
  const outgoing: ReplayRequest = {
    method: request.method,
    backendPath: options.backendPath,
    search: new URL(request.url).search,
    contentType,
    // Read once: auto mode may need it twice (backend, then replay).
    body,
    // The demo state (replay only) and the session (O15, the only cookie sent to the backend).
    cookie: request.headers.get("cookie"),
    https: requestIsHttps(request),
  };
  const url = new URL(request.url);
  const collection = options.backendPath;
  const explicitVerification = url.searchParams.get("verification") === "direct";
  const verify = request.method === "GET" && VERIFIED_COLLECTIONS.has(collection)
    && (explicitVerification || cookieValue(outgoing.cookie, VERIFY_COOKIE) === "1");
  if (verify) {
    url.searchParams.delete("verification");
    outgoing.search = url.search;
    const unavailable = () => Response.json({ error: {
      code: "VERIFICATION_DIRECT_INDISPONIBLE",
      message: "Vérification en direct indisponible. Garde la modification en attente.",
    } }, { status: 503, headers: { "cache-control": "no-store" } });
    if (mode === "replay" || (mode === "live" && mocksEnabled()) || readToken(cookieValue(outgoing.cookie, SESSION_COOKIE), "replay")) {
      return unavailable();
    }
    try {
      const { response, failed } = await forward(outgoing, AUTO_BACKEND_TIMEOUT_MS);
      if (failed) return unavailable();
      response.headers.set("cache-control", "no-store");
      return response;
    } catch {
      return unavailable();
    }
  }
  const offline = options.offline ?? replayResponse;

  // The hand-written fake data only apply to the default live mode:
  // ECHO_MODE=replay or auto wins over NEXT_PUBLIC_USE_MOCKS=1.
  if (mode === "live" && mocksEnabled()) {
    if (options.offline) return options.offline(outgoing);
    if (options.mock) return mockResponse(options.mock, options.mockStatus);
    return errorResponse(503, "MOCK_ABSENT", `Pas de fausse donnée pour ${options.backendPath}.`);
  }

  if (mode === "replay") return offline(outgoing);

  // O27: a replay session never reaches the Python server, whatever the mode.
  // A real sign-in (/auth/connexion) still goes on, without that session.
  if (outgoing.backendPath !== "/auth/connexion" && hasReplaySession(outgoing.cookie)) return offline(outgoing);

  // Once a write has been forwarded, an interrupted response cannot tell
  // us whether it was saved. Replaying a success would hide that uncertainty.
  const writes = changesFieldData(outgoing.method, outgoing.backendPath);
  const unknownWrite = () => Response.json({ error: unknownWriteError(outgoing.backendPath) }, {
    status: 503, headers: {
      "x-echo-mode": "live", "cache-control": "no-store",
      "set-cookie": verificationCookie(verificationPath(outgoing.backendPath)),
    },
  });

  if (mode === "auto") {
    if (!(await backendAlive())) return offline(outgoing);
    try {
      const { response: live, failed } = await forward(outgoing, AUTO_BACKEND_TIMEOUT_MS);
      // A backend error (Ollama off, model too slow), a closed tunnel or a
      // refused key (O10) must not reach the jury.
      if (failed) {
        lastHealth = null;
        if (writes) return unknownWrite();
        return offline(outgoing);
      }
      // O27, option B: no valid session and a sign-in required: the recording.
      // A signed-in visitor whose session the server refuses keeps the 401 (sign in again).
      if (!readToken(cookieValue(outgoing.cookie, SESSION_COOKIE)) && (await signInRequired(live))) {
        const replayed = await offline(outgoing);
        replayed.headers.set("x-echo-repli", "connexion");
        return replayed;
      }
      return live;
    } catch {
      lastHealth = null;
      if (writes) return unknownWrite();
      return offline(outgoing);
    }
  }

  try {
    const { response, failed } = await forward(outgoing, BACKEND_TIMEOUT_MS);
    return failed && writes ? unknownWrite() : response;
  } catch (error) {
    if (writes) return unknownWrite();
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    const response = errorResponse(
      503,
      "BACKEND_INDISPONIBLE",
      timedOut
        ? `Le serveur Python n'a pas répondu en ${BACKEND_TIMEOUT_MS / 1000} s. Réessaie.`
        : "Le serveur Python ne répond pas. Lance-le : uv run --project backend hal-serve",
    );
    response.headers.set("x-echo-mode", "live");
    return response;
  }
}
