// O29 · third security review, relay and client side.
// Run from the repository root: node --test frontend/app/api/_lib/o29-securite.test.mjs
// (2) A scene name that is not valid percent-encoding (/api/demo/scene/%25) threw URIError: 500.
// (3) POST /api/auth/demo answered a form sent by another site: the visitor's session
//     (a real account included) was replaced by the demo one. Refused now (403).
// (4) A Formation or brief question is 500 characters at most (QUESTION_TROP_LONGUE):
//     the client refuses it before any request, in every mode.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";

process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
process.env.HAL_SESSION_SECRET = "secret-de-test-o29-relais-32-oct";
process.env.ECHO_MODE = "replay";
delete process.env.HAL_DEMO_SCENES;
delete process.env.NEXT_PUBLIC_USE_MOCKS;

const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return { url: "data:text/javascript,export async function connection() {}", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const sceneRoute = await import("../demo/scene/[nom]/route.ts");
const demoRoute = await import("../auth/demo/route.ts");
const client = await import("../../../lib/api/client.ts");
hooks.deregister();

const SITE = "http://site.test";

// --- (2) Scene names --------------------------------------------------------------------

for (const nom of ["%", "%E0%A4%A", "abc%"]) {
  test(`scene « ${nom} » (left by Next.js after decoding %25…): 404 SCENE_INCONNUE, never 500`, async () => {
    const request = new Request(`${SITE}/api/demo/scene/x`);

    const response = await sceneRoute.GET(request, { params: Promise.resolve({ nom }) });

    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, "SCENE_INCONNUE");
    assert.equal(response.headers.get("set-cookie"), null, "no cookie is set");
  });
}

test("a known scene still signs in and redirects (303)", async () => {
  const response = await sceneRoute.GET(new Request(`${SITE}/api/demo/scene/referent`), {
    params: Promise.resolve({ nom: "referent" }),
  });

  assert.equal(response.status, 303);
  assert.match(response.headers.get("set-cookie") ?? "", /hal_session=[^;]+; Path=\//);
});

// --- (3) Demo sign-in from another site ---------------------------------------------------

function demo(headers) {
  return demoRoute.POST(new Request(`${SITE}/api/auth/demo`, { method: "POST", headers }));
}

test("POST /api/auth/demo sent by another site: 403 ORIGINE_REFUSEE, no cookie", async () => {
  const response = await demo({ "sec-fetch-site": "cross-site", origin: "https://autre-site.example" });

  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, "ORIGINE_REFUSEE");
  assert.equal(response.headers.get("set-cookie"), null, "the visitor's session is kept");
});

for (const [why, headers] of [
  ["the « Entrer en démo » button (same origin)", { "sec-fetch-site": "same-origin" }],
  ["a link typed in the address bar", { "sec-fetch-site": "none" }],
  ["a client without the header (curl, older browser)", {}],
]) {
  test(`POST /api/auth/demo from ${why}: 200 and the demo session`, async () => {
    const response = await demo(headers);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).demo, true);
    assert.match(response.headers.get("set-cookie") ?? "", /^hal_session=[^;]+; Path=\/; Max-Age=43200; HttpOnly; SameSite=Lax/);
  });
}

// --- (4) Questions of 500 characters at most ---------------------------------------------

const TOO_LONG = "Comment débloquer la porte ? ".repeat(20); // 580 characters
const MESSAGE = "Question trop longue : 500 caractères au plus. Raccourcis-la.";

for (const [name, ask, payload] of [
  ["askFormation", client.askFormation, { question: TOO_LONG }],
  ["askBrief", client.askBrief, { secteur: "gare-de-lyon-suisse", question: TOO_LONG }],
]) {
  test(`${name}: a question over 500 characters is refused before any request`, async (t) => {
    const calls = [];
    t.mock.method(globalThis, "fetch", async (...args) => {
      calls.push(args);
      return Response.json({ reponse: "Je ne sais pas.", sources: [], sait: false });
    });

    await assert.rejects(ask(payload), (error) => {
      assert.ok(error instanceof client.ApiError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "QUESTION_TROP_LONGUE");
      assert.equal(error.message, MESSAGE);
      return true;
    });
    assert.equal(calls.length, 0, "nothing is sent");
  });
}

test("questionTropLongue counts characters, not bytes, without the spaces around", () => {
  assert.equal(client.QUESTION_MAX_CARACTERES, 500);
  assert.equal(client.questionTropLongue(`  ${"é".repeat(499)}?\n`), false); // 500 characters, 1 000 bytes
  assert.equal(client.questionTropLongue("é".repeat(501)), true);
  assert.equal(client.MESSAGE_QUESTION_TROP_LONGUE, MESSAGE);
});

test("askFormation: a question of 500 characters is sent", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (...args) => {
    calls.push(args);
    return Response.json({ reponse: "Je ne sais pas.", sources: [], sait: false });
  });

  await client.askFormation({ question: "é".repeat(500) });

  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/api/formation/question");
});
