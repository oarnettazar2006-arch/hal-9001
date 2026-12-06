// T02 · replay relay: the demo account "technicien" signs in with its simple password.
// The password is never written in a tracked file: it comes from T02_MDP_TECHNICIEN
// (the test is skipped without it). Only the scrypt hash is in comptes.json.
// Run from frontend/: T02_MDP_TECHNICIEN=... node --test app/api/_lib/t02-connexion-technicien.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { registerTsHooks, testSecret } from "./test-hooks.mjs";

process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
process.env.HAL_SESSION_SECRET = testSecret();
process.env.ECHO_MODE = "replay";
delete process.env.HAL_RELAY_KEY;
delete process.env.NEXT_PUBLIC_USE_MOCKS;

const hooks = registerTsHooks();
const connexionRoute = await import("../auth/connexion/route.ts");
const moiRoute = await import("../auth/moi/route.ts");
hooks.deregister();

const MDP = process.env.T02_MDP_TECHNICIEN;
const skip = MDP ? false : "T02_MDP_TECHNICIEN absent";

function connexion(identifiant, motDePasse) {
  return connexionRoute.POST(
    new Request("http://site.test/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ identifiant, mot_de_passe: motDePasse }),
    }),
  );
}

test("technicien signs in with the simple password and reads as Quentin, level 2", { skip }, async () => {
  const response = await connexion("technicien", MDP);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.utilisateur.identifiant, "technicien");
  assert.equal(body.utilisateur.niveau, 2);
  assert.match(body.utilisateur.nom, /^Quentin/);
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0];
  const moi = await moiRoute.GET(new Request("http://site.test/api/auth/moi", { headers: { cookie } }));
  assert.equal((await moi.json()).utilisateur.identifiant, "technicien");
});

test("a wrong password is refused: 401 IDENTIFIANTS_INVALIDES", async () => {
  const response = await connexion("technicien", "pas-le-bon-mot-de-passe");
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, "IDENTIFIANTS_INVALIDES");
});

test("the simple password opens no other account", { skip }, async () => {
  for (const identifiant of ["stagiaire", "referent", "admin"]) {
    const response = await connexion(identifiant, MDP);
    assert.equal(response.status, 401, identifiant);
    assert.equal((await response.json()).error.code, "IDENTIFIANTS_INVALIDES");
  }
});

test("the other three accounts keep their hash", () => {
  const comptes = JSON.parse(readFileSync("lib/api/replay/comptes.json", "utf8")).comptes;
  const noms = comptes.map((c) => c.identifiant);
  assert.deepEqual(noms, ["stagiaire", "technicien", "referent", "admin"]);
  // First 40 characters of each hash: scheme, cost and the start of the salt.
  const debuts = Object.fromEntries(comptes.map((c) => [c.identifiant, c.hash.slice(0, 29)]));
  assert.equal(debuts.stagiaire, "scrypt$16384$8$1$Wwc2tDd2mQNl");
  assert.equal(debuts.referent, "scrypt$16384$8$1$Sex8hirPw4AH");
  assert.equal(debuts.admin, "scrypt$16384$8$1$Tg31/0dCykwZ");
});
