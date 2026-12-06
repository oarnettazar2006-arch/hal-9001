// Replay mode (O06): answers a request with a real backend answer recorded
// beforehand by `uv run --project backend hal-record`.
//
// Files: frontend/lib/api/replay/<nom>.json (status and body) and index.json
// (method, path, normalized query and body -> file).
// O12, first: POST /signalements/transcrire and POST /signalements give the
// recording of the person named in `auteur` (unknown: Léna), and the demo
// state cookie switches GET /brief to the brief after the repair.
// Matching order for every other request:
//   1. a voice note (multipart) -> the recorded voice note of that route;
//   2. the same path, query and body, once normalized (case, spaces, final ?!.);
//   3. otherwise the closest recording of the same route (most equal fields),
//      ties going to the step marked "repli" (e.g. « Je ne sais pas. »).
// Never a 5xx: nothing recorded for the route gives 404 REJOUE_ABSENT.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { demandesReplay } from "./demandes";
import { cookieValue, PUBLIC_LEVEL, readerLevel, readToken, SESSION_COOKIE } from "./session";
import { trimEndChars } from "./trim-end";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

type IndexEntry = {
  nom: string;
  methode: string;
  chemin: string;
  route: string;
  requete: Record<string, string>;
  corps: Json;
  champs: Record<string, string> | null;
  audio: boolean;
  repli: boolean;
  fichier: string;
  statut: number;
  /** O15: level of the account the answer was recorded with. Absent: 1. */
  niveau?: number;
};

type ReplayIndex = { version: number; enregistre_le: string; entrees: IndexEntry[] };

type RecordedAnswer = { statut: number; reponse: Json };

export type ReplayRequest = {
  method: string;
  /** Backend path, without /api and without the query string. */
  backendPath: string;
  search: string;
  contentType: string | null;
  body: ArrayBuffer | undefined;
  /** Incoming Cookie header: carries the demo state (O12). */
  cookie: string | null;
  /** O19: the browser reached the site over HTTPS (session cookie marked Secure). */
  https: boolean;
};

// --- Demo state (O12) -------------------------------------------------------
// Each visitor replays the demo on their own: a cookie keeps the steps done,
// with no personal data and no server storage.
//   lena   : Léna's card was validated (POST /signalements, auteur Léna);
//   resolu : Marc's repair was validated, or a card was marked resolved
//            (POST /signalements by Marc, or PATCH statut "resolu").
//   boucle : the "Retour terrain" card of the loop was validated (O16,
//            POST /formation/propositions/[id]/valider).
// GET /brief then gives the brief after the repair (Léna in "resolus").
//   revoir : O32, the sources carry their status: Michel's door video shows
//            « à revoir » (set by the scene « depot » only);
//   depot  : O32, « Procédure porte, version 2 » was uploaded and replaces it
//            (POST /formation/sources).
// POST /api/demo/reset clears the cookie. No cookie: the starting state.
// O16: GET /api/demo/scene/<nom> sets a whole state at once (see scenes.ts).
export const DEMO_COOKIE = "hal_demo";
export const DEMO_STEPS = ["lena", "resolu", "boucle", "revoir", "depot"] as const;
export type DemoStep = (typeof DEMO_STEPS)[number];
const DEMO_COOKIE_MAX_AGE = 24 * 60 * 60;

export function readDemoSteps(cookieHeader: string | null): Set<DemoStep> {
  const steps = new Set<DemoStep>();
  for (const part of (cookieHeader ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== DEMO_COOKIE) continue;
    for (const value of rest.join("=").split(".")) {
      if ((DEMO_STEPS as readonly string[]).includes(value)) steps.add(value as DemoStep);
    }
  }
  return steps;
}

/** Steps in a fixed order, for the cookie value and the JSON of /api/demo. */
export function demoStepList(steps: Set<DemoStep>): DemoStep[] {
  return DEMO_STEPS.filter((step) => steps.has(step));
}

/** Set-Cookie value: the steps, or an expired cookie when there are none. */
export function demoCookieHeader(steps: Set<DemoStep>): string {
  const value = demoStepList(steps).join(".");
  const maxAge = value ? DEMO_COOKIE_MAX_AGE : 0;
  return `${DEMO_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly`;
}

// --- Recorded answer chosen by author (O12) ----------------------------------
// The recorder keeps one voice note and one card per person. These files are
// read by name, even when index.json does not list them (indexer: false).
// Unknown author: Léna's.
const AUTHOR_FILES: Record<string, Record<string, string>> = {
  "POST /signalements/transcrire": {
    lena: "transcrire-lena",
    sami: "transcrire-sami",
    ines: "transcrire-ines",
    leo: "transcrire-leo",
    marc: "transcrire-reparation",
  },
  "POST /signalements": {
    lena: "signalement-lena",
    sami: "signalement-sami",
    ines: "signalement-ines",
    leo: "signalement-leo",
  },
};
const DEFAULT_AUTHOR = "lena";
// Whisper wrote "Samy" in the recording: same person.
const AUTHOR_ALIASES: Record<string, string> = { samy: "sami" };

/** "Léna", " LENA ", "Inès Dupont" -> "lena", "ines". Accents and case ignored. */
export function authorKey(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const word = raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .split(/[^a-z]+/)[0];
  return AUTHOR_ALIASES[word] ?? word;
}

function isMultipart(request: ReplayRequest): boolean {
  return (request.contentType?.toLowerCase() ?? "").startsWith("multipart/form-data");
}

/** The JSON body as an object, or null (empty, multipart, not JSON). */
function jsonObject(request: ReplayRequest): Record<string, unknown> | null {
  if (isMultipart(request) || !request.body || request.body.byteLength === 0) return null;
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(request.body));
    return value !== null && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Field `auteur` of a JSON body, of a multipart form, or of its `fiche` field (JSON text). */
async function requestAuthor(request: ReplayRequest): Promise<unknown> {
  if (!isMultipart(request)) return jsonObject(request)?.auteur;
  if (!request.body) return undefined;
  let form: FormData;
  try {
    form = await new Response(request.body, { headers: { "content-type": request.contentType ?? "" } }).formData();
  } catch {
    return undefined;
  }
  const auteur = form.get("auteur");
  if (typeof auteur === "string" && auteur.trim()) return auteur;
  const fiche = form.get("fiche");
  if (typeof fiche !== "string") return undefined;
  try {
    return (JSON.parse(fiche) as { auteur?: unknown }).auteur;
  } catch {
    return undefined;
  }
}

const REPLAY_DIR = path.join(process.cwd(), "lib", "api", "replay");

/**
 * The recording that matches the visitor's demo state (O12, O16). The files
 * named here are not in index.json: they replace the indexed one.
 * - before the repair: the loop's proposal without « Solutions notées »;
 * - after the repair: the brief and the metrics with Léna resolved;
 * - before the loop is validated: the door answer without the "Retour terrain" card;
 * - after it: no pending proposal, and the brief recorded at that moment.
 * O32 (scene « depot »): the door answer citing Michel « à revoir », then, once
 * version 2 is uploaded, the answer citing it and the sources list after the upload.
 * Without these steps nothing changes: the battle 1 answers stay the recorded ones.
 */
export function recordingForState(nom: string, steps: Set<DemoStep>): string {
  const resolu = steps.has("resolu");
  const boucle = steps.has("boucle");
  if (nom === "formation-question" && steps.has("depot")) return "formation-question-depot";
  if (nom === "formation-question" && steps.has("revoir")) return "formation-question-revoir";
  switch (nom) {
    case "sources-avant":
      return steps.has("depot") ? "sources-apres" : nom;
    case "brief-gare":
      return boucle ? "brief-gare-boucle" : resolu ? "brief-gare-apres" : nom;
    case "metriques-gare":
      return resolu || boucle ? "metriques-gare-apres" : nom;
    case "propositions":
      return boucle ? "propositions-boucle" : resolu ? nom : "propositions-depart";
    case "propositions-toutes":
      return boucle ? nom : resolu ? "propositions" : "propositions-depart";
    case "formation-question":
      return boucle ? nom : "formation-question-depart";
    default:
      return nom;
  }
}

// Generated ids in a path: sig_3f9a1c2b7d4e, prop_375196cd3d1c (same rule as backend/hal/record.py).
// O32: Formation source ids too (vid_michel_portes, doc_3f9a1c2b7d4e, ret_6aa6a21362d1).
const ID_SEGMENT = /^(sig|prop|vid|aud|doc|ret)_[A-Za-z0-9_]+$/;

/** Same rules as normalize() in backend/hal/record.py. */
export function normalize(value: unknown): Json {
  if (typeof value === "string") {
    const text = value.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
    return trimEndChars(text, " ?!.");
  }
  if (Array.isArray(value)) return value.map(normalize);
  if (value !== null && typeof value === "object") {
    const out: { [key: string]: Json } = {};
    for (const [key, item] of Object.entries(value)) out[key] = normalize(item);
    return out;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  return null;
}

/**
 * UTF-16 code unit order: the order of a sort() without comparator, written out (R02).
 * Not localeCompare: it would reorder keys ("B" < "a" here, as before).
 */
export function compareCodeUnits(a: string, b: string): number {
  return Number(a > b) - Number(a < b);
}

/** Stable text of a JSON value: object keys sorted. */
export function canonical(value: Json | undefined): string {
  if (value === undefined) return "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value).sort(compareCodeUnits);
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function routePattern(backendPath: string): string {
  return backendPath
    .split("/")
    .map((segment) => (ID_SEGMENT.test(segment) ? "[id]" : segment))
    .join("/");
}

function replayError(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status, headers: { "x-echo-mode": "replay" } });
}

/** O32: same rule as the Python server (sources_account): 401 without a session, 403 below level 3. */
const SOURCES_LEVEL = 3;

export async function sourcesRefused(cookieHeader: string | null): Promise<Response | null> {
  if ((await readerLevel(cookieHeader)) >= SOURCES_LEVEL) return null;
  if (!readToken(cookieValue(cookieHeader, SESSION_COOKIE))) {
    return replayError(401, "CONNEXION_REQUISE", "Connecte-toi pour accéder aux signalements en direct.");
  }
  return replayError(403, "ACCES_REFUSE", "Les sources de Formation sont réservées au niveau 3 (référent).");
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

function parseBody(request: ReplayRequest): { audio: boolean; body: Json } {
  const type = request.contentType?.toLowerCase() ?? "";
  if (type.startsWith("multipart/form-data")) return { audio: true, body: null };
  if (!request.body || request.body.byteLength === 0) return { audio: false, body: null };
  try {
    return { audio: false, body: JSON.parse(new TextDecoder().decode(request.body)) as Json };
  } catch {
    return { audio: false, body: null };
  }
}

/**
 * Query fields, then body fields (a body field wins over the query field of the same name).
 * R02: a Map, not Object.assign on an object: a request key such as "__proto__" or
 * "toString" stays a plain key and never reaches an object prototype.
 */
export function fields(query: Record<string, string>, body: Json | null): Map<string, Json> {
  const merged = new Map<string, Json>(Object.entries(query));
  if (body !== null && typeof body === "object" && !Array.isArray(body)) {
    for (const [key, value] of Object.entries(body)) merged.set(key, value);
  }
  return merged;
}

/**
 * Picks the recorded answer for this request, or null if the route was never recorded.
 * O15: only answers recorded at or below the reader's level are candidates; among
 * equal requests, the one of the highest such level wins (référente: the cited
 * answer; stagiaire: « Je ne sais pas. »).
 */
export function pickEntry(entries: IndexEntry[], request: ReplayRequest, level: number = PUBLIC_LEVEL): IndexEntry | null {
  const method = request.method.toUpperCase();
  const route = routePattern(request.backendPath);
  const candidates = entries
    .filter((entry) => entry.methode === method && entry.route === route && (entry.niveau ?? PUBLIC_LEVEL) <= level)
    .sort((a, b) => (b.niveau ?? PUBLIC_LEVEL) - (a.niveau ?? PUBLIC_LEVEL));
  if (candidates.length === 0) return null;

  const { audio, body } = parseBody(request);
  if (audio) {
    const voice = candidates.find((entry) => entry.audio);
    if (voice) return voice;
  }

  const query = normalize(Object.fromEntries(new URLSearchParams(request.search))) as Record<string, string>;
  const normalizedBody = audio ? null : normalize(body);

  const exact = candidates.find(
    (entry) =>
      !entry.audio &&
      entry.chemin === request.backendPath &&
      canonical(normalize(entry.requete)) === canonical(query) &&
      canonical(normalize(entry.corps)) === canonical(normalizedBody),
  );
  if (exact) return exact;

  const wanted = fields(query, normalizedBody);
  let best: IndexEntry | null = null;
  let bestScore = -1;
  for (const entry of candidates) {
    const recorded = fields(entry.requete, normalize(entry.corps ?? entry.champs));
    let score = entry.chemin === request.backendPath ? 1 : 0;
    for (const [key, value] of wanted) {
      if (recorded.has(key) && canonical(normalize(recorded.get(key))) === canonical(value)) score += 1;
    }
    if (score > bestScore || (score === bestScore && entry.repli && !best?.repli)) {
      best = entry;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Answers from the recording. Always a 2xx or a 4xx, with x-echo-mode: replay.
 * Follows the visitor's demo state (cookie hal_demo) and sends it back when a step is done.
 */
export async function replayResponse(request: ReplayRequest): Promise<Response> {
  const method = request.method.toUpperCase();
  const route = routePattern(request.backendPath);
  // O25: recording requests follow the visitor's own cookie (hal_demandes).
  if (route === "/formation/demandes" && (method === "GET" || method === "POST")) {
    return demandesReplay(method, request.cookie, request.body);
  }
  const steps = readDemoSteps(request.cookie);
  const stepsBefore = demoStepList(steps).join(".");

  // 1. Routes recorded once per person: the author's file.
  let nom: string | null = null;
  const byAuthor = AUTHOR_FILES[`${method} ${route}`];
  if (byAuthor) {
    const author = authorKey(await requestAuthor(request));
    nom = byAuthor[author] ?? byAuthor[DEFAULT_AUTHOR];
    if (route === "/signalements") {
      if (author === "lena") steps.add("lena");
      if (author === "marc") steps.add("resolu");
    }
  }
  // Resolve or reopen a card: the recorded answer stays the same, the state moves.
  if (method === "PATCH" && route === "/signalements/[id]") {
    const statut = jsonObject(request)?.statut;
    if (statut === "resolu") steps.add("resolu");
    if (statut === "ouvert") steps.delete("resolu");
  }
  // O16: validating the loop's card makes it citable in Formation.
  if (method === "POST" && route === "/formation/propositions/[id]/valider") steps.add("boucle");
  // O32: the sources are level 3 only, as on the Python server; an upload replaces Michel's video.
  if (route === "/formation/sources" || route === "/formation/sources/[id]") {
    const refused = await sourcesRefused(request.cookie);
    if (refused) return refused;
    if (method === "POST") steps.add("depot");
  }

  // 2. Every other route: the index (exact request, else the closest one).
  if (!nom) {
    const index = await readJson<ReplayIndex>(path.join(REPLAY_DIR, "index.json"));
    if (!index || !Array.isArray(index.entrees)) {
      return replayError(
        404,
        "REJOUE_ABSENT",
        "Aucune réponse enregistrée : lance l'enregistreur (uv run --project backend hal-record), ou mets ECHO_MODE=live.",
      );
    }
    // O15: the answer recorded for the reader's level (session cookie), never above it.
    const entry = pickEntry(index.entrees, request, await readerLevel(request.cookie));
    if (!entry) {
      return replayError(
        404,
        "REJOUE_ABSENT",
        `Aucune réponse enregistrée pour ${method} ${route} : ajoute une étape au scénario de démo.`,
      );
    }
    nom = path.basename(entry.fichier, ".json");
  }

  // 3. The recording of the visitor's state: after the repair, Léna in
  //    "resolus" (O12, O14); after the loop, the "Retour terrain" card cited (O16).
  nom = recordingForState(nom, steps);

  // basename: never read outside the replay folder.
  const file = `${path.basename(nom)}.json`;
  const answer = await readJson<RecordedAnswer>(path.join(REPLAY_DIR, file));
  if (!answer || typeof answer.statut !== "number") {
    return replayError(404, "REJOUE_ABSENT", `Réponse enregistrée absente ou illisible : frontend/lib/api/replay/${file}.`);
  }
  // The recorder keeps only successful answers; never pass on a 5xx anyway.
  const status = answer.statut >= 500 ? 200 : answer.statut;
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "x-echo-mode": "replay",
    "x-echo-rejoue": nom,
  });
  if (demoStepList(steps).join(".") !== stepsBefore) headers.set("set-cookie", demoCookieHeader(steps));
  return new Response(JSON.stringify(answer.reponse), { status, headers });
}
