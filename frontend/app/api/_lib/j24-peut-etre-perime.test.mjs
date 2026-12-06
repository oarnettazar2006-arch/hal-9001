// J24 · « Peut-être périmé »: only the air conditioning answer carries the alert,
// and the field note it points to exists in the Journal with the same words.
// Run from the repository root: node --test frontend/app/api/_lib/j24-peut-etre-perime.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { registerTsHooks, testSecret } from "./test-hooks.mjs";

process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
process.env.HAL_SESSION_SECRET = testSecret();
process.env.ECHO_MODE = "replay";
delete process.env.HAL_DEMO_SCENES;
delete process.env.NEXT_PUBLIC_USE_MOCKS;

const hooks = registerTsHooks();
const questionRoute = await import("../formation/question/route.ts");
hooks.deregister();

const SITE = "http://site.test";
const CLIM =
  "Que faire quand la climatisation d'une voiture ne refroidit plus ?";
const PORTE = "Comment débloquer une porte qui ne se verrouille plus ?";

const replayDir = "lib/api/replay";
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const fiches = readJson(`${replayDir}/fil.json`).reponse.fiches;

async function ask(question) {
  const request = new Request(`${SITE}/api/formation/question`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: SITE },
    body: JSON.stringify({ question }),
  });
  const response = await questionRoute.POST(request);
  assert.equal(response.status, 200);
  return response.json();
}

test("replay: the air conditioning answer carries « Peut-être périmé » (Marc's note)", async () => {
  const body = await ask(CLIM);
  assert.equal(body.sait, true);
  const alerte = body.peut_etre_perime;
  assert.ok(alerte, "peut_etre_perime missing");
  assert.equal(alerte.source.type, "signalement");
  assert.equal(alerte.source.auteur, "Marc");
  assert.ok(alerte.constat.length > 0);
});

test("replay: the door answer (the main demo question) has no alert", async () => {
  const body = await ask(PORTE);
  assert.equal(body.peut_etre_perime ?? null, null);
});

test("only formation-question-clim carries the field among all recordings", () => {
  const withField = readdirSync(replayDir)
    .filter((f) => f.endsWith(".json") && f !== "index.json")
    .filter((f) => readJson(`${replayDir}/${f}`).reponse?.peut_etre_perime);
  assert.deepEqual(withField, ["formation-question-clim.json"]);
});

test("the cited field note exists in the Journal, with the same words and date", () => {
  const { source, constat } = readJson(
    `${replayDir}/formation-question-clim.json`,
  ).reponse.peut_etre_perime;
  const fiche = fiches.find((f) => f.id === source.id);
  assert.ok(fiche, `fiche ${source.id} missing from fil.json`);
  assert.equal(fiche.resolution.par, source.auteur);
  assert.equal(fiche.resolution.le, source.date);
  assert.equal(fiche.resolution.note, source.extrait);
  assert.ok(fiche.resolution.note.includes(constat));
});

test("the simulated history (backend seed) has the same note text", () => {
  const history = readJson("../backend/config/historique-simule.json").fiches;
  const { source } = readJson(`${replayDir}/formation-question-clim.json`)
    .reponse.peut_etre_perime;
  assert.equal(
    history.filter((f) => f.resolu?.note === source.extrait).length,
    1,
  );
});

test("mocks mode: the demo file answers the same alert", () => {
  const demo = readJson("lib/mocks/formation-demo.json");
  const clim = demo.questions.find((q) => q.libelle === CLIM);
  const replay = readJson(`${replayDir}/formation-question-clim.json`).reponse;
  assert.deepEqual(clim.reponse.peut_etre_perime, replay.peut_etre_perime);
  assert.ok(
    demo.questions.filter((q) => q.reponse.peut_etre_perime).length === 1,
  );
});
