// O32 · relay tests: sources of Formation (level 3), the « depot » scene, and the battle 1 answers unchanged.
// Run from the repository root: node --test frontend/app/api/_lib/o32-sources.test.mjs
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { registerTsHooks, testSecret } from "./test-hooks.mjs";

// The replay files and accounts are read from frontend/ (process.cwd() in Next.js).
process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
process.env.HAL_SESSION_SECRET = testSecret();
delete process.env.HAL_RELAY_KEY;
delete process.env.NEXT_PUBLIC_USE_MOCKS;
delete process.env.HAL_DEMO_SCENES;
process.env.ECHO_MODE = "replay";

const hooks = registerTsHooks();
const sceneRoute = await import("../demo/scene/[nom]/route.ts");
const demoRoute = await import("../auth/demo/route.ts");
const sourcesRoute = await import("../formation/sources/route.ts");
const sourceRoute = await import("../formation/sources/[id]/route.ts");
const questionRoute = await import("../formation/question/route.ts");
const { SCENES } = await import("./scenes.ts");
const { routePattern } = await import("./replay.ts");
const { changesFieldData, verificationPath } = await import("../../../lib/api/write-outcome.ts");
hooks.deregister();

const SITE = "http://site.test";
const DOOR = "Comment débloquer une porte qui ne se verrouille plus ?";
const MICHEL = "vid_michel_portes";

/** The cookies a scene link sets, as the browser sends them back. */
async function sceneCookie(nom) {
  const response = await sceneRoute.GET(new Request(`${SITE}/api/demo/scene/${nom}`), { params: Promise.resolve({ nom }) });
  assert.equal(response.status, 303);
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ");
}

/** The cookie header after a response: its Set-Cookie values replace the same names. */
function merge(cookie, response) {
  const jar = new Map(cookie.split("; ").filter(Boolean).map((pair) => [pair.split("=")[0], pair]));
  for (const set of response.headers.getSetCookie()) jar.set(set.split("=")[0], set.split(";")[0]);
  return [...jar.values()].join("; ");
}

function ask(cookie, question = DOOR) {
  return questionRoute.POST(new Request(`${SITE}/api/formation/question`, {
    method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ question }),
  }));
}

function list(cookie) {
  return sourcesRoute.GET(new Request(`${SITE}/api/formation/sources`, { headers: { cookie } }));
}

async function upload(cookie, bytes = new TextEncoder().encode("Procédure porte, version 2.")) {
  const form = new FormData();
  form.append("fichier", new Blob([bytes]), "procedure-porte-v2.md");
  form.append("titre", "Procédure porte, version 2");
  form.append("auteur", "Nadia");
  form.append("remplace", MICHEL);
  // Serialized first, as a browser sends it: the relay may stop reading a body too large.
  const encoded = new Response(form);
  const headers = { cookie, "content-type": encoded.headers.get("content-type") };
  const body = await encoded.arrayBuffer();
  return sourcesRoute.POST(new Request(`${SITE}/api/formation/sources`, { method: "POST", headers, body }));
}

function patch(cookie, id = MICHEL, body = { statut: "retiree" }) {
  return sourceRoute.PATCH(
    new Request(`${SITE}/api/formation/sources/${id}`, {
      method: "PATCH", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

// --- (5) The « depot » scene, step by step ------------------------------------------------

test("scene « depot »: Nadia (level 3), loop done, Michel's video to review", async () => {
  const scene = SCENES.find((item) => item.nom === "depot");
  assert.deepEqual(scene, {
    nom: "depot",
    titre: "Référente (niveau 3) : vidéo de Michel à revoir, dépôt de la version 2",
    etapes: ["lena", "resolu", "boucle", "revoir"],
    compte: "referent",
    page: "/formation",
  });
  const cookie = await sceneCookie("depot");
  assert.match(cookie, /hal_demo=lena\.resolu\.boucle\.revoir/);
  assert.match(cookie, /hal_session=/);
});

test("depot: list, question with the warning, upload, list after, question citing version 2", async () => {
  let cookie = await sceneCookie("depot");

  const before = await list(cookie);
  assert.equal(before.status, 200);
  assert.equal(before.headers.get("x-echo-rejoue"), "sources-avant");
  const listing = await before.json();
  assert.equal(listing.a_revoir, 1);
  const michel = listing.sources.find((source) => source.media_id === MICHEL);
  assert.equal(michel.statut, "a_revoir");
  assert.match(michel.avertissement, /^À revoir : Retour terrain validé le \d\d\.12 : 3 signalements$/);

  const warned = await ask(cookie);
  assert.equal(warned.headers.get("x-echo-rejoue"), "formation-question-revoir");
  const warnedSources = (await warned.json()).sources.filter((source) => source.id === MICHEL);
  assert.ok(warnedSources.length > 0);
  for (const source of warnedSources) {
    assert.equal(source.statut, "a_revoir");
    assert.equal(source.avertissement, michel.avertissement);
  }

  const deposited = await upload(cookie);
  assert.equal(deposited.status, 201);
  assert.equal(deposited.headers.get("x-echo-rejoue"), "source-depot");
  const body = await deposited.json();
  assert.equal(body.remplacee.media_id, MICHEL);
  assert.equal(body.remplacee.statut, "remplacee");
  assert.deepEqual(body.source.remplace, { media_id: MICHEL, titre: "Michel · portes" });
  cookie = merge(cookie, deposited);
  assert.match(cookie, /hal_demo=lena\.resolu\.boucle\.revoir\.depot/);

  const after = await list(cookie);
  assert.equal(after.headers.get("x-echo-rejoue"), "sources-apres");
  const afterMichel = (await after.json()).sources.find((source) => source.media_id === MICHEL);
  assert.equal(afterMichel.statut, "remplacee");

  const answer = await ask(cookie);
  assert.equal(answer.headers.get("x-echo-rejoue"), "formation-question-depot");
  const sources = (await answer.json()).sources;
  assert.ok(sources.every((source) => source.id !== MICHEL), "a replaced source is never cited");
  assert.ok(sources.some((source) => source.remplace?.media_id === MICHEL), "version 2 says what it replaces");
});

test("PATCH /api/formation/sources/<media_id> answers from the recording (route [id])", async () => {
  const cookie = await sceneCookie("depot");

  const response = await patch(cookie);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-echo-rejoue"), "source-patch");
  assert.equal(routePattern(`/formation/sources/${MICHEL}`), "/formation/sources/[id]");
  assert.equal(routePattern("/formation/sources/doc_7d64ec355e92"), "/formation/sources/[id]");
  assert.equal(routePattern("/signalements/sig_ca80d05b1110"), "/signalements/[id]");
});

// --- (4) Level 3 only, in the replay too -----------------------------------------------

test("sources without a session: 401 CONNEXION_REQUISE, nothing replayed", async () => {
  for (const response of [await list(""), await upload(""), await patch("")]) {
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "CONNEXION_REQUISE");
  }
});

test("sources below level 3 (trainee scene, demo sign-in): 403 ACCES_REFUSE", async () => {
  const demo = (await demoRoute.POST(new Request(`${SITE}/api/auth/demo`, { method: "POST" }))).headers
    .getSetCookie()[0].split(";")[0];
  for (const cookie of [await sceneCookie("stagiaire"), demo]) {
    for (const response of [await list(cookie), await upload(cookie), await patch(cookie)]) {
      assert.equal(response.status, 403);
      assert.equal((await response.json()).error.code, "ACCES_REFUSE");
    }
  }
});

test("upload over the relay budget (4 MiB file + 1 MiB of fields): 413 before the replay", async () => {
  const cookie = await sceneCookie("depot");

  const tooLarge = await upload(cookie, new Uint8Array(5 * 1024 * 1024 + 1));
  assert.equal(tooLarge.status, 413);
  assert.equal((await tooLarge.json()).error.code, "REQUETE_TROP_LOURDE");

  const fits = await upload(cookie, new Uint8Array(4 * 1024 * 1024));
  assert.equal(fits.status, 201);
});

// --- (6) Battle 1 untouched: no O32 step, the same recordings as before -------------------

const BATTLE_ONE = [
  ["depart", "formation-question-depart"],
  ["apres-marc", "formation-question-depart"],
  ["boucle", "formation-question"],
  ["referent", "formation-question"],
  ["stagiaire", "formation-question"],
];
for (const [scene, recording] of BATTLE_ONE) {
  test(`scene « ${scene} »: the door question still gives ${recording}`, async () => {
    const response = await ask(await sceneCookie(scene));

    assert.equal(response.headers.get("x-echo-rejoue"), recording);
    const sources = (await response.json()).sources;
    assert.ok(sources.every((source) => !("statut" in source) && !("avertissement" in source) && !("remplace" in source)));
  });
}

test("the scenes of the 4 rounds keep their cookies", async () => {
  assert.match(await sceneCookie("depart"), /hal_demo=(;|$)/);
  assert.match(await sceneCookie("apres-marc"), /hal_demo=lena\.resolu(;|$)/);
  assert.match(await sceneCookie("boucle"), /hal_demo=lena\.resolu\.boucle(;|$)/);
  assert.match(await sceneCookie("referent"), /hal_demo=lena\.resolu\.boucle(;|$)/);
  assert.match(await sceneCookie("stagiaire"), /hal_demo=lena\.resolu\.boucle(;|$)/);
});

// --- Fake data and writes ------------------------------------------------------------------

test("fake data (NEXT_PUBLIC_USE_MOCKS=1, live): the three routes", async (t) => {
  process.env.ECHO_MODE = "live";
  process.env.NEXT_PUBLIC_USE_MOCKS = "1";
  t.after(() => {
    process.env.ECHO_MODE = "replay";
    delete process.env.NEXT_PUBLIC_USE_MOCKS;
  });

  const listed = await list("");
  assert.equal(listed.headers.get("x-echo-mode"), "mock");
  assert.equal((await listed.json()).a_revoir, 1);
  const deposited = await upload("");
  assert.equal(deposited.status, 201);
  assert.equal((await deposited.json()).remplacee.statut, "remplacee");
  const patched = await patch("");
  assert.equal(patched.status, 200);
  // C01: the mock applies the requested transition to the requested source.
  const retired = (await patched.json()).source;
  assert.equal(retired.media_id, MICHEL);
  assert.equal(retired.statut, "retiree");
  assert.equal(retired.avertissement, null);
  const unknown = await patch("", "vid_inconnue");
  assert.equal(unknown.status, 404);
  const invalid = await patch("", MICHEL, { statut: "remplacee" });
  assert.equal(invalid.status, 400);
});

test("a status change or an upload is a write: a lost answer asks to check the sources live", () => {
  assert.equal(changesFieldData("POST", "/formation/sources"), true);
  assert.equal(changesFieldData("PATCH", `/formation/sources/${MICHEL}`), true);
  assert.equal(changesFieldData("GET", "/formation/sources"), false);
  assert.equal(verificationPath("/formation/sources"), "/formation/sources");
  assert.equal(verificationPath(`/formation/sources/${MICHEL}`), "/formation/sources");
  assert.equal(verificationPath("/formation/propositions/prop_1/valider"), "/formation/propositions");
  assert.equal(verificationPath("/signalements"), "/fil");
});
