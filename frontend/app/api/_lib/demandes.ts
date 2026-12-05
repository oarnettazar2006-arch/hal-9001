// Recording requests in replay mode (O25): /formation/demandes without the backend.
//
// hal-record keeps one real POST answer per theme (demande-<theme>.json).
// Each visitor asks on their own: the cookie hal_demandes keeps the themes
// asked for, oldest first, with no personal data and no server storage.
// - POST: the recorded answer of the theme; 201 the first time, 200 after.
//   A theme never recorded: 400 THEME_INCONNU, as the backend says it.
// - GET: { demandes } built from the visitor's themes, latest first.
// POST /api/demo/reset and every demo scene clear the cookie.
import { readFile } from "node:fs/promises";
import path from "node:path";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export const DEMANDES_COOKIE = "hal_demandes";
const DEMANDES_COOKIE_MAX_AGE = 24 * 60 * 60;
const DEMANDES_ROUTE = "/formation/demandes";
const REPLAY_DIR = path.join(process.cwd(), "lib", "api", "replay");

type IndexEntry = { methode: string; route: string; corps: Json; fichier: string };

/** « Pantographe », " PANTOGRAPHE " -> "pantographe" (accents and case ignored). */
export function themeKey(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Themes asked for by this visitor, oldest first. */
export function readRequestedThemes(cookieHeader: string | null): string[] {
  for (const part of (cookieHeader ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name !== DEMANDES_COOKIE) continue;
    const themes: string[] = [];
    for (const value of rest.join("=").split(".")) {
      try {
        const theme = themeKey(decodeURIComponent(value));
        if (theme && !themes.includes(theme)) themes.push(theme);
      } catch {
        // a malformed value is ignored
      }
    }
    return themes;
  }
  return [];
}

/** Set-Cookie value: the themes, or an expired cookie when there are none. */
export function demandesCookieHeader(themes: string[]): string {
  const value = themes.map(encodeURIComponent).join(".");
  const maxAge = value ? DEMANDES_COOKIE_MAX_AGE : 0;
  return `${DEMANDES_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly`;
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** Recorded POST answers by theme: { pantographe: "demande-pantographe", ... }. */
async function recordedThemes(): Promise<Map<string, string>> {
  const index = await readJson<{ entrees?: IndexEntry[] }>(path.join(REPLAY_DIR, "index.json"));
  const files = new Map<string, string>();
  for (const entry of index?.entrees ?? []) {
    if (entry.methode !== "POST" || entry.route !== DEMANDES_ROUTE) continue;
    const corps = entry.corps;
    const theme = corps !== null && typeof corps === "object" && !Array.isArray(corps) ? themeKey(corps.theme) : "";
    if (theme && !files.has(theme)) files.set(theme, path.basename(entry.fichier, ".json"));
  }
  return files;
}

async function recordedDemande(nom: string): Promise<Json | null> {
  const record = await readJson<{ statut?: number; reponse?: Json }>(path.join(REPLAY_DIR, `${path.basename(nom)}.json`));
  return record && typeof record.statut === "number" && record.statut < 300 ? (record.reponse ?? null) : null;
}

function answer(status: number, body: unknown, nom: string | null, cookie?: string): Response {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "x-echo-mode": "replay" });
  if (nom) headers.set("x-echo-rejoue", nom);
  if (cookie) headers.set("set-cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function error(status: number, code: string, message: string): Response {
  return answer(status, { error: { code, message } }, null);
}

/** Replay of GET and POST /formation/demandes. `body`: the raw JSON body of a POST. */
export async function demandesReplay(method: string, cookieHeader: string | null, body: ArrayBuffer | undefined): Promise<Response> {
  const asked = readRequestedThemes(cookieHeader);
  const files = await recordedThemes();

  if (method === "GET") {
    const demandes: Json[] = [];
    for (const theme of [...asked].reverse()) {
      const nom = files.get(theme);
      const demande = nom ? await recordedDemande(nom) : null;
      if (demande) demandes.push(demande);
    }
    return answer(200, { demandes }, "demandes (cookie hal_demandes)");
  }

  let raw: unknown;
  try {
    raw = body && body.byteLength ? (JSON.parse(new TextDecoder().decode(body)) as { theme?: unknown })?.theme : undefined;
  } catch {
    return error(400, "REQUETE_INVALIDE", "Corps JSON mal formé.");
  }
  const theme = themeKey(raw);
  if (!theme) return error(400, "CHAMP_MANQUANT", "Champ à remplir : theme.");
  const nom = files.get(theme) ?? files.get(theme.replace(/s$/, ""));
  const demande = nom ? await recordedDemande(nom) : null;
  if (!nom || !demande) {
    return error(400, "THEME_INCONNU", `Thème inconnu : ${String(raw).trim()}. Prends une clé de metriques.questions.par_theme.`);
  }
  const key = files.has(theme) ? theme : theme.replace(/s$/, "");
  const already = asked.includes(key);
  return answer(already ? 200 : 201, demande, nom, already ? undefined : demandesCookieHeader([...asked, key]));
}
