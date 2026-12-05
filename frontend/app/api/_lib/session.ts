// Sign-in of the replay mode (O15): the demo accounts work without the Python server.
//
// Same formats as backend/hal/auth/:
// - password hash: scrypt$<n>$<r>$<p>$<salt base64>$<hash base64> (passwords.py);
// - session cookie hal_session = <payload>.<signature>, base64url without padding,
//   payload {"u": identifiant, "exp": unix seconds}, HMAC-SHA256 (sessions.py).
// The secret is HAL_SESSION_SECRET (server side, never NEXT_PUBLIC_). Empty: a
// random secret per server process. Give the Python server the same value and
// each side accepts the other's cookies (auto mode).
// Accounts: frontend/lib/api/replay/comptes.json, a copy of
// backend/config/comptes.json written by hal-record (hashes only).
//
// Audiences: "live" tokens are written by Python (a real sign-in), "replay"
// tokens by this file (demo scenes of O16, demo sign-in of O27). Python refuses
// "replay" tokens, and the relay never sends them to it (relay.ts).
// O27, demo sign-in (POST /api/auth/demo, no password): a "replay" token with
// the claim demo: true and no account behind it. Every feature keeps its own
// person (Léna's note, Marc's closing, Nadia's validation): no account name
// replaces them, and the reader has level 1.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const SESSION_COOKIE = "hal_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
// Without a session, a visitor reads level 1 only. The admin reads every level.
export const PUBLIC_LEVEL = 1;
export const ALL_LEVELS = Number.POSITIVE_INFINITY;
const ACCOUNTS_FILE = path.join(process.cwd(), "lib", "api", "replay", "comptes.json");

type Role = "stagiaire" | "technicien" | "referent" | "admin";

type Account = { identifiant: string; nom: string; role: Role; niveau: number; hash: string };

let randomSecret: Buffer | null = null;

function secret(): Buffer {
  const fromEnv = process.env.HAL_SESSION_SECRET?.trim();
  if (fromEnv) return Buffer.from(fromEnv, "utf8");
  randomSecret ??= randomBytes(32);
  return randomSecret;
}

function b64url(raw: Buffer): string {
  return raw.toString("base64url");
}

function sign(payload: string): string {
  return b64url(createHmac("sha256", secret()).update(payload).digest());
}

/** O27: identifiant written in a demo token. Never looked up among the accounts. */
export const DEMO_SESSION = "demo";

function createReplayToken(identifiant: string, demo = false): string {
  const claims = {
    u: identifiant,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    aud: "replay",
    ...(demo ? { demo: true } : {}),
  };
  const payload = b64url(Buffer.from(JSON.stringify(claims), "utf8"));
  return `${payload}.${sign(payload)}`;
}

type Claims = { u: string; aud: "live" | "replay"; demo: boolean };

/** The claims of a valid token; null if absent, forged, altered or expired. */
function readClaims(token: string | null | undefined): Claims | null {
  if (!token) return null;
  const [payload, signature, ...rest] = token.split(".");
  if (!payload || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      u?: unknown;
      exp?: unknown;
      aud?: unknown;
      demo?: unknown;
    };
    if (claims.aud !== "live" && claims.aud !== "replay") return null;
    if (typeof claims.u !== "string" || !claims.u || typeof claims.exp !== "number") return null;
    if (Date.now() / 1000 >= claims.exp) return null;
    // A demo token is a replay token only: a "live" token claiming demo is refused.
    const demo = claims.demo === true;
    if (demo && claims.aud !== "replay") return null;
    return { u: claims.u, aud: claims.aud, demo };
  } catch {
    return null;
  }
}

/** The identifiant of a valid token; null if forged, altered or expired. */
export function readToken(token: string | null | undefined, audience?: "live" | "replay"): string | null {
  const claims = readClaims(token);
  if (!claims || (audience && claims.aud !== audience)) return null;
  return claims.u;
}

/**
 * O27: the visitor holds a replay session (a demo scene's account, or the demo
 * sign-in). Its requests are answered from the recording, in every mode.
 */
export function hasReplaySession(cookieHeader: string | null): boolean {
  return readClaims(cookieValue(cookieHeader, SESSION_COOKIE))?.aud === "replay";
}

/** O27: the visitor entered through POST /api/auth/demo (no account). */
export function hasDemoSession(cookieHeader: string | null): boolean {
  return readClaims(cookieValue(cookieHeader, SESSION_COOKIE))?.demo === true;
}

/** Value of one cookie in a Cookie header. */
export function cookieValue(cookieHeader: string | null, name: string): string | null {
  for (const part of (cookieHeader ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/**
 * Cookie header for the Python server: the session only (never the demo state).
 * O27: never a replay session either (demo scenes, demo sign-in): it stays in Next.js.
 */
export function sessionCookieForBackend(cookieHeader: string | null): string | null {
  const token = cookieValue(cookieHeader, SESSION_COOKIE);
  if (!token || readClaims(token)?.aud === "replay") return null;
  return `${SESSION_COOKIE}=${token}`;
}

/**
 * O19: did the browser reach the site over HTTPS? The first value of
 * x-forwarded-proto (set by Vercel), else the scheme of the request URL.
 */
export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * O19: Secure flag of hal_session. HAL_SESSION_SECURE_COOKIE=1 forces it, 0 turns
 * it off; empty: on when the request came over HTTPS (Vercel), off on http://localhost.
 */
export function secureCookie(https: boolean): boolean {
  const forced = process.env.HAL_SESSION_SECURE_COOKIE?.trim();
  if (forced === "1") return true;
  if (forced === "0") return false;
  return https;
}

function setCookie(value: string, maxAge: number, https: boolean): string {
  const secure = secureCookie(https) ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

/**
 * O16, demo scenes: Set-Cookie that signs this demo account in (a fresh signed
 * token), or signs the visitor out (null). Unknown account: signed out.
 */
export async function sessionCookieFor(identifiant: string | null, https: boolean): Promise<string> {
  if (!identifiant) return setCookie("", 0, https);
  const account = (await readAccounts()).find((item) => item.identifiant === identifiant);
  return account ? setCookie(createReplayToken(account.identifiant), SESSION_TTL_SECONDS, https) : setCookie("", 0, https);
}

/** O16: the demo account of a valid session cookie, or null (O27: null for the demo sign-in, no account). */
export function sessionIdentifiant(cookieHeader: string | null): string | null {
  const claims = readClaims(cookieValue(cookieHeader, SESSION_COOKIE));
  return claims && !claims.demo ? claims.u : null;
}

async function readAccounts(): Promise<Account[]> {
  try {
    const raw = JSON.parse(await readFile(ACCOUNTS_FILE, "utf8")) as { comptes?: Account[] };
    return Array.isArray(raw.comptes) ? raw.comptes : [];
  } catch {
    return [];
  }
}

function scryptAsync(password: string, salt: Buffer, keylen: number, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Constant-time check of a scrypt hash written by backend/hal/auth/passwords.py. */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts;
  try {
    const wanted = Buffer.from(hash, "base64");
    const digest = await scryptAsync(password, Buffer.from(salt, "base64"), wanted.length, Number(n), Number(r), Number(p));
    return wanted.length > 0 && timingSafeEqual(digest, wanted);
  } catch {
    return false;
  }
}

async function accountFromCookie(
  cookieHeader: string | null,
): Promise<{ token: string | null; account: Account | null; demo: boolean }> {
  const token = cookieValue(cookieHeader, SESSION_COOKIE);
  const claims = readClaims(token);
  if (!claims) return { token, account: null, demo: false };
  // O27: a demo token has no account, even if one were named "demo".
  if (claims.demo) return { token, account: null, demo: true };
  const account = (await readAccounts()).find((item) => item.identifiant === claims.u) ?? null;
  return { token, account, demo: false };
}

/**
 * Highest Formation level this visitor may read in the replay mode: the account's
 * level, every level for the admin, else 1 (no session, or a forged one).
 */
export async function readerLevel(cookieHeader: string | null): Promise<number> {
  const { account } = await accountFromCookie(cookieHeader);
  if (!account) return PUBLIC_LEVEL;
  return account.role === "admin" ? ALL_LEVELS : account.niveau;
}

function sessionBody(account: Account | null, demo = false) {
  // O27: the demo sign-in has no user, so no name replaces the person of a feature.
  if (demo) return { utilisateur: null, niveau: PUBLIC_LEVEL, voit_tout: false, demo: true };
  if (!account) return { utilisateur: null, niveau: PUBLIC_LEVEL, voit_tout: false };
  const voitTout = account.role === "admin";
  return {
    utilisateur: { identifiant: account.identifiant, nom: account.nom, role: account.role, niveau: account.niveau, voit_tout: voitTout },
    niveau: account.niveau,
    voit_tout: voitTout,
  };
}

function json(body: unknown, status: number, setCookieValue?: string): Response {
  const headers = new Headers({ "content-type": "application/json; charset=utf-8", "x-echo-mode": "replay" });
  if (setCookieValue) headers.set("set-cookie", setCookieValue);
  return new Response(JSON.stringify(body), { status, headers });
}

function error(status: number, code: string, message: string, setCookieValue?: string): Response {
  return json({ error: { code, message } }, status, setCookieValue);
}

type LocalRequest = { backendPath: string; body: ArrayBuffer | undefined; cookie: string | null; https: boolean };

/** POST /auth/connexion, POST /auth/deconnexion, GET /auth/moi without the Python server. */
export async function localAuth(request: LocalRequest): Promise<Response> {
  if (request.backendPath === "/auth/deconnexion") return json(sessionBody(null), 200, setCookie("", 0, request.https));

  if (request.backendPath === "/auth/moi") {
    const { token, account, demo } = await accountFromCookie(request.cookie);
    if (demo) return json(sessionBody(null, true), 200);
    if (token && !account) {
      return error(401, "SESSION_INVALIDE", "Session invalide ou expirée : reconnecte-toi.", setCookie("", 0, request.https));
    }
    return json(sessionBody(account), 200);
  }

  // POST /auth/connexion
  let payload: { identifiant?: unknown; mot_de_passe?: unknown } = {};
  try {
    payload = JSON.parse(new TextDecoder().decode(request.body ?? new ArrayBuffer(0))) as typeof payload;
  } catch {
    return error(400, "REQUETE_INVALIDE", "Requête invalide (corps).");
  }
  const identifiant = typeof payload.identifiant === "string" ? payload.identifiant.trim().toLowerCase() : "";
  const password = typeof payload.mot_de_passe === "string" ? payload.mot_de_passe : "";
  const missing = [identifiant ? null : "identifiant", password.trim() ? null : "mot_de_passe"].filter(Boolean);
  if (missing.length > 0) return error(400, "CHAMP_MANQUANT", `Champ à remplir : ${missing.join(", ")}.`);

  const accounts = await readAccounts();
  const account = accounts.find((item) => item.identifiant === identifiant);
  // Same answer, and the same scrypt work, for an unknown account and a wrong
  // password (O17): an unknown account is checked against another account's
  // hash, so the timing does not tell which accounts exist.
  const checked = account ?? accounts[0];
  const matches = checked ? await verifyPassword(password, checked.hash) : false;
  if (!account || !matches) {
    return error(401, "IDENTIFIANTS_INVALIDES", "Identifiant ou mot de passe incorrect.");
  }
  return json(sessionBody(account), 200, setCookie(createReplayToken(account.identifiant), SESSION_TTL_SECONDS, request.https));
}

/**
 * POST /api/auth/demo (O27), « Entrer en démo »: no password, no account.
 * Opens a replay session (same nature as the demo scenes): every request of
 * this visitor is answered from the recording, in every ECHO_MODE, and never
 * reaches the Python server (relay.ts). Level 1, no user name.
 */
export function demoSignIn(https: boolean): Response {
  const response = json(sessionBody(null, true), 200, setCookie(createReplayToken(DEMO_SESSION, true), SESSION_TTL_SECONDS, https));
  response.headers.set("cache-control", "no-store");
  return response;
}
