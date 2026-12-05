// Server-only helpers shared by the route handlers of app/api/.
// The "_lib" folder is private: Next.js does not turn it into a route.
//
// Each route either relays the request to the Python backend (BACKEND_URL)
// and returns its status and body untouched, or, when
// NEXT_PUBLIC_USE_MOCKS=1, reads frontend/lib/mocks/<name>.json instead.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";

// Long enough for Whisper + Ministral on a laptop, short enough to fail clearly.
const BACKEND_TIMEOUT_MS = 240_000;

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
} as const;

export type MockName = keyof typeof MOCK_FILES;

export function errorResponse(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

function backendUrl(): string {
  const raw = process.env.BACKEND_URL?.trim() || DEFAULT_BACKEND_URL;
  return raw.replace(/\/+$/, "");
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
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

type RelayOptions = {
  /** Backend path, without the /api prefix, e.g. "/formation/question". */
  backendPath: string;
  /** Mock read instead of the backend when NEXT_PUBLIC_USE_MOCKS=1. */
  mock: MockName;
  /** Status of the mock response (201 for a created report). */
  mockStatus?: number;
};

/**
 * Relays the incoming request to the backend and returns its status and body
 * as they are, `{ error: { code, message } }` included.
 * Backend unreachable: 503 BACKEND_INDISPONIBLE.
 */
export async function relay(request: Request, options: RelayOptions): Promise<Response> {
  // Route handlers must run per request, never at build time.
  await connection();

  if (mocksEnabled()) {
    return mockResponse(options.mock, options.mockStatus);
  }

  const incoming = new URL(request.url);
  const target = `${backendUrl()}${options.backendPath}${incoming.search}`;

  const headers = new Headers({ accept: "application/json" });
  const contentType = request.headers.get("content-type");
  // The multipart boundary lives in this header: forward it unchanged.
  if (contentType) headers.set("content-type", contentType);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return errorResponse(
      503,
      "BACKEND_INDISPONIBLE",
      timedOut
        ? `Le serveur Python n'a pas répondu en ${BACKEND_TIMEOUT_MS / 1000} s. Réessaie.`
        : "Le serveur Python ne répond pas. Lance-le : uv run --project backend hal-serve",
    );
  }

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: responseHeaders,
  });
}
