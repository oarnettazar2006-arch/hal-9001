// O27 · relay tests: demo sign-in (POST /api/auth/demo) and option B (auto mode).
// Run from the repository root: node --test frontend/app/api/_lib/o27-acces-demo.test.mjs
// A fake Python server counts every request it receives: the demo session must
// never reach it, in auto or live mode.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";

// The replay files and accounts are read from frontend/ (process.cwd() in Next.js).
process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
const SECRET = "secret-de-test-o27-relais-32-oct";
process.env.HAL_SESSION_SECRET = SECRET;
delete process.env.HAL_RELAY_KEY;
delete process.env.NEXT_PUBLIC_USE_MOCKS;
delete process.env.HAL_DEMO_SCENES;

// --- Fake Python server -------------------------------------------------------
const hits = [];
let refuseSessions = false;
const backend = createServer((req, res) => {
  let size = 0;
  req.on("data", (chunk) => (size += chunk.length));
  req.on("end", () => {
    const url = new URL(req.url, "http://backend.test");
    hits.push({ method: req.method, path: url.pathname, cookie: req.headers.cookie ?? "" });
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { "content-type": "application/json", ...headers });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/health") return send(200, { statut: "ok" });
    if (url.pathname === "/formation/question") {
      return send(200, { reponse: "Réponse du serveur.", sources: [], sait: true, live: true });
    }
    if (url.pathname === "/auth/connexion") {
      return send(401, { error: { code: "IDENTIFIANTS_INVALIDES", message: "Identifiant ou mot de passe incorrect." } });
    }
    if (url.pathname === "/auth/moi") return send(200, { utilisateur: null, niveau: 1, voit_tout: false });
    // Field routes (PR #42): a team account is required.
    const signedIn = (req.headers.cookie ?? "").includes("hal_session=") && !refuseSessions;
    if (!signedIn) {
      return send(401, { error: { code: "CONNEXION_REQUISE", message: "Connecte-toi pour accéder aux signalements en direct." } });
    }
    return send(200, { live: true });
  });
});
await new Promise((resolve) => backend.listen(0, "127.0.0.1", resolve));
process.env.BACKEND_URL = `http://127.0.0.1:${backend.address().port}`;
test.after(() => backend.close());

// --- Route handlers, loaded outside Next.js ----------------------------------------
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return { url: "data:text/javascript,export async function connection() {}", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const demoRoute = await import("../auth/demo/route.ts");
const moiRoute = await import("../auth/moi/route.ts");
const connexionRoute = await import("../auth/connexion/route.ts");
const deconnexionRoute = await import("../auth/deconnexion/route.ts");
const briefRoute = await import("../brief/route.ts");
const metriquesRoute = await import("../metriques/route.ts");
const filRoute = await import("../fil/route.ts");
const transcrireRoute = await import("../signalements/transcrire/route.ts");
const signalementsRoute = await import("../signalements/route.ts");
const signalementRoute = await import("../signalements/[id]/route.ts");
const questionRoute = await import("../formation/question/route.ts");
const validerRoute = await import("../formation/propositions/[id]/valider/route.ts");
const demandesRoute = await import("../formation/demandes/route.ts");
hooks.deregister();

const SITE = "http://site.test";
const LENA_ID = "sig_ca80d05b1110";

function call(handler, path, { method = "GET", cookie = "", json, params } = {}) {
  const headers = { cookie };
  if (json !== undefined) headers["content-type"] = "application/json";
  const request = new Request(`${SITE}/api${path}`, {
    method,
    headers,
    body: json === undefined ? undefined : JSON.stringify(json),
  });
  return params ? handler(request, { params: Promise.resolve(params) }) : handler(request);
}

function withMode(t, mode) {
  const previous = process.env.ECHO_MODE;
  process.env.ECHO_MODE = mode;
  t.after(() => {
    if (previous === undefined) delete process.env.ECHO_MODE;
    else process.env.ECHO_MODE = previous;
  });
}

/** A token as Python writes it after a real sign-in (same secret). */
function liveToken(identifiant) {
  const claims = { u: identifiant, exp: Math.floor(Date.now() / 1000) + 3600, aud: "live" };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${createHmac("sha256", SECRET).update(payload).digest("base64url")}`;
}

async function demoCookie() {
  const response = await call(demoRoute.POST, "/auth/demo", { method: "POST" });
  const setCookie = response.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

/** Every route of the demo, as the front calls them, with one person per feature. */
function demoJourney(cookie) {
  return [
    ["moi", () => call(moiRoute.GET, "/auth/moi", { cookie })],
    ["brief", () => call(briefRoute.GET, "/brief?secteur=gare-de-lyon-suisse", { cookie })],
    ["metriques", () => call(metriquesRoute.GET, "/metriques?secteur=gare-de-lyon-suisse", { cookie })],
    ["fil", () => call(filRoute.GET, "/fil", { cookie })],
    ["note Léna", () => call(transcrireRoute.POST, "/signalements/transcrire", { method: "POST", cookie, json: { texte: "Porte 63B.", auteur: "Léna" } })],
    ["fiche Léna", () => call(signalementsRoute.POST, "/signalements", { method: "POST", cookie, json: { auteur: "Léna", description: "Porte." } })],
    ["note Marc", () => call(transcrireRoute.POST, "/signalements/transcrire", { method: "POST", cookie, json: { texte: "Réparé.", auteur: "Marc" } })],
    ["clôture Marc", () => call(signalementRoute.PATCH, `/signalements/${LENA_ID}`, {
      method: "PATCH", cookie, params: { id: LENA_ID },
      json: { statut: "resolu", par: "Marc", note: "Capteur nettoyé.", heure: "2026-12-05T14:10:00+01:00" },
    })],
    ["question", () => call(questionRoute.POST, "/formation/question", { method: "POST", cookie, json: { question: "Comment débloquer une porte ?" } })],
    ["validation Nadia", () => call(validerRoute.POST, "/formation/propositions/prop_6aa6a21362d1/valider", {
      method: "POST", cookie, params: { id: "prop_6aa6a21362d1" }, json: { par: "Nadia" },
    })],
    ["demande", () => call(demandesRoute.POST, "/formation/demandes", { method: "POST", cookie, json: { theme: "porte" } })],
    ["demandes", () => call(demandesRoute.GET, "/formation/demandes", { cookie })],
    ["déconnexion", () => call(deconnexionRoute.POST, "/auth/deconnexion", { method: "POST", cookie })],
  ];
}

// --- (3) Demo sign-in ----------------------------------------------------------

test("POST /api/auth/demo opens a replay session without password and without account", async (t) => {
  withMode(t, "auto");
  hits.length = 0;
  const response = await call(demoRoute.POST, "/auth/demo", { method: "POST" });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { utilisateur: null, niveau: 1, voit_tout: false, demo: true });
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /^hal_session=[^;]+; Path=\/; Max-Age=43200; HttpOnly; SameSite=Lax/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(hits, [], "the demo sign-in is computed in Next.js");
});

for (const mode of ["auto", "live"]) {
  test(`demo session, ECHO_MODE=${mode}: the whole journey is replayed and never reaches Python`, async (t) => {
    withMode(t, mode);
    const cookie = await demoCookie();
    hits.length = 0;

    for (const [name, run] of demoJourney(cookie)) {
      const response = await run();
      assert.ok(response.status < 500, `${name}: ${response.status}`);
      assert.equal(response.headers.get("x-echo-mode"), "replay", name);
    }
    assert.deepEqual(hits, [], `no request reached the Python server in ${mode} mode`);
  });
}

test("demo session: one person per feature, no account name anywhere", async (t) => {
  withMode(t, "auto");
  const cookie = await demoCookie();
  const journey = Object.fromEntries(demoJourney(cookie));

  assert.deepEqual(await (await journey["moi"]()).json(), { utilisateur: null, niveau: 1, voit_tout: false, demo: true });
  const lena = await (await journey["note Léna"]()).json();
  assert.equal(lena.fiche.auteur, "Léna");
  const marc = await (await journey["note Marc"]()).json();
  assert.equal(marc.fiche.auteur, "Marc");
  assert.equal(marc.cloture_possible.texte, "Ce message règle-t-il le problème de Léna de 9h04 ?");
  const closed = await (await journey["clôture Marc"]()).json();
  assert.equal(closed.fiche.auteur, "Léna");
  assert.equal(closed.fiche.resolution.par, "Marc");
  const validated = await (await journey["validation Nadia"]()).json();
  assert.equal(validated.proposition.decision.par, "Nadia");
});

test("demo session: a real sign-in still reaches Python, without the demo session", async (t) => {
  withMode(t, "live");
  const cookie = await demoCookie();
  hits.length = 0;

  const response = await call(connexionRoute.POST, "/auth/connexion", {
    method: "POST", cookie, json: { identifiant: "referent", mot_de_passe: "faux" },
  });

  assert.equal(response.status, 401);
  assert.deepEqual(hits.map((hit) => hit.path), ["/auth/connexion"]);
  assert.equal(hits[0].cookie.includes("hal_session"), false, "the demo token stays in Next.js");
});

test("a demo token altered by hand is not a session", async (t) => {
  withMode(t, "replay");
  const cookie = await demoCookie();
  const [name, token] = cookie.split("=");
  const [payload, signature] = token.split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  const forged = Buffer.from(JSON.stringify({ ...claims, u: "admin", demo: false })).toString("base64url");

  const response = await call(moiRoute.GET, "/auth/moi", { cookie: `${name}=${forged}.${signature}` });

  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, "SESSION_INVALIDE");
});

// --- (2) Option B: auto mode ----------------------------------------------------------

test("auto, no session: CONNEXION_REQUISE from Python is replayed (scene links work)", async (t) => {
  withMode(t, "auto");
  hits.length = 0;
  const cookie = "hal_demo=lena.resolu";

  const brief = await call(briefRoute.GET, "/brief?secteur=gare-de-lyon-suisse", { cookie });
  const note = await call(signalementsRoute.POST, "/signalements", { method: "POST", cookie: "", json: { auteur: "Léna" } });

  assert.equal(brief.status, 200);
  assert.equal(brief.headers.get("x-echo-mode"), "replay");
  assert.equal(brief.headers.get("x-echo-repli"), "connexion");
  assert.equal(brief.headers.get("x-echo-rejoue"), "brief-gare-apres", "the visitor's demo state is followed");
  // (1) Marc's hour in the recording: the time said in his note, not the validation.
  const [lena] = (await brief.json()).resolus;
  assert.match(lena.texte, /^Réglé à 14h10 par Marc : /);
  assert.equal(lena.fiche.resolution.le, "2026-12-05T14:10:00+01:00");
  assert.equal(note.status, 201);
  assert.equal(note.headers.get("x-echo-repli"), "connexion");
  assert.match(note.headers.get("set-cookie") ?? "", /^hal_demo=lena;/);
  assert.ok(hits.some((hit) => hit.path === "/brief"), "Python was asked first");
});

test("auto, no session: Formation questions are answered live", async (t) => {
  withMode(t, "auto");
  hits.length = 0;

  const response = await call(questionRoute.POST, "/formation/question", {
    method: "POST", json: { question: "Comment débloquer une porte ?" },
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-echo-mode"), "live");
  assert.equal((await response.json()).live, true);
  assert.ok(hits.some((hit) => hit.path === "/formation/question"));
});

test("auto, signed in: the live answer is kept, and a refused session keeps its 401", async (t) => {
  withMode(t, "auto");
  const cookie = `hal_session=${liveToken("technicien")}`;

  const live = await call(briefRoute.GET, "/brief?secteur=gare-de-lyon-suisse", { cookie });
  assert.equal(live.headers.get("x-echo-mode"), "live");
  assert.deepEqual(await live.json(), { live: true });

  refuseSessions = true;
  t.after(() => (refuseSessions = false));
  const refused = await call(briefRoute.GET, "/brief?secteur=gare-de-lyon-suisse", { cookie });
  assert.equal(refused.status, 401);
  assert.equal(refused.headers.get("x-echo-mode"), "live");
  assert.equal((await refused.json()).error.code, "CONNEXION_REQUISE");
});

test("auto: other 401 errors are not replayed", async (t) => {
  withMode(t, "auto");

  const response = await call(connexionRoute.POST, "/auth/connexion", {
    method: "POST", json: { identifiant: "referent", mot_de_passe: "faux" },
  });

  assert.equal(response.status, 401);
  assert.equal(response.headers.get("x-echo-mode"), "live");
  assert.equal((await response.json()).error.code, "IDENTIFIANTS_INVALIDES");
});

test("live, no session: CONNEXION_REQUISE stays (option B is for auto only)", async (t) => {
  withMode(t, "live");

  const response = await call(briefRoute.GET, "/brief?secteur=gare-de-lyon-suisse");

  assert.equal(response.status, 401);
  assert.equal(response.headers.get("x-echo-mode"), "live");
});

// --- (1) Marc's hour in the fake data ------------------------------------------------

test("fake data: the closing keeps the time said in the note, else now", async (t) => {
  withMode(t, "live");
  process.env.NEXT_PUBLIC_USE_MOCKS = "1";
  t.after(() => delete process.env.NEXT_PUBLIC_USE_MOCKS);
  const id = "sig_45394577e534";
  const patch = (json) => call(signalementRoute.PATCH, `/signalements/${id}`, { method: "PATCH", params: { id }, json });

  const said = await (await patch({ statut: "resolu", par: "Marc", note: "Capteur nettoyé.", heure: "2026-12-05T14:10:00+01:00" })).json();
  const before = await (await patch({ statut: "resolu", par: "Marc", note: "Capteur nettoyé.", heure: "2026-12-05T08:00:00+01:00" })).json();
  const unreadable = await patch({ statut: "resolu", par: "Marc", note: "Capteur nettoyé.", heure: "14h10" });

  assert.equal(said.fiche.resolution.le, "2026-12-05T14:10:00+01:00");
  assert.notEqual(before.fiche.resolution.le, "2026-12-05T08:00:00+01:00");
  assert.equal(unreadable.status, 400);
});
