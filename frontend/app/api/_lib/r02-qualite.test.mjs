// R02 · Regis roadmap, relay side: same answers, same order, safer code.
// Run from the repository root: node --test frontend/app/api/_lib/r02-qualite.test.mjs
// (2) Request fields are merged in a Map, never by Object.assign on an object.
// (3) Object keys are sorted with an explicit comparator, in the exact order of a bare sort().
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { registerTsHooks, testSecret } from "./test-hooks.mjs";

process.chdir(fileURLToPath(new URL("../../..", import.meta.url)));
process.env.HAL_SESSION_SECRET = testSecret();

const hooks = registerTsHooks();
const replay = await import("./replay.ts");
hooks.deregister();

const entry = (nom, corps, extra = {}) => ({
  nom,
  methode: "POST",
  chemin: "/formation/ask",
  route: "/formation/ask",
  requete: {},
  corps,
  champs: null,
  audio: false,
  repli: false,
  fichier: `${nom}.json`,
  statut: 200,
  ...extra,
});

const request = (body, search = "") => ({
  method: "POST",
  backendPath: "/formation/ask",
  search,
  contentType: "application/json",
  body: new TextEncoder().encode(typeof body === "string" ? body : JSON.stringify(body)).buffer,
  cookie: null,
  https: false,
});

// --- (2) fields() -------------------------------------------------------------------

test("(2) fields: query first, a body field of the same name wins, as Object.assign did", () => {
  const merged = replay.fields({ secteur: "porte", question: "a" }, { question: "b", niveau: 2 });
  assert.ok(merged instanceof Map);
  assert.deepEqual([...merged], [["secteur", "porte"], ["question", "b"], ["niveau", 2]]);
});

test("(2) fields: an array or a null body adds nothing", () => {
  assert.deepEqual([...replay.fields({ q: "x" }, ["a"])], [["q", "x"]]);
  assert.deepEqual([...replay.fields({ q: "x" }, null)], [["q", "x"]]);
});

test("(2) fields: « __proto__ », « constructor », « toString » stay plain keys, no prototype touched", () => {
  const body = JSON.parse('{"__proto__": {"pollue": 1}, "constructor": "x", "toString": "y"}');
  const merged = replay.fields({}, body);
  assert.deepEqual([...merged.keys()], ["__proto__", "constructor", "toString"]);
  assert.equal({}.pollue, undefined);
  assert.equal(Object.prototype.pollue, undefined);
});

test("(2) pickEntry: the closest recording still wins on equal fields, body over query", () => {
  const entries = [
    entry("porte", { question: "porte bloquee", secteur: "porte" }),
    entry("frein", { question: "frein serre", secteur: "frein" }),
  ];
  // Not an exact match (extra field): the closest one, by equal fields.
  assert.equal(replay.pickEntry(entries, request({ question: "Frein serré ?", secteur: "frein", x: 1 }))?.nom, "frein");
  assert.equal(replay.pickEntry(entries, request({ question: "porte bloquee", x: 1 }))?.nom, "porte");
  // The body overrides the query field of the same name.
  assert.equal(replay.pickEntry(entries, request({ secteur: "porte", x: 1 }, "?secteur=frein"))?.nom, "porte");
});

test("(2) pickEntry: a hostile body never throws and never matches through a prototype key", () => {
  const entries = [entry("porte", { question: "porte bloquee" }), entry("repli", { question: "autre" }, { repli: true })];
  const hostile = '{"__proto__": {"question": "porte bloquee"}, "toString": null, "constructor": null}';
  // No equal field: the tie goes to the step marked "repli", as for any unknown question.
  assert.equal(replay.pickEntry(entries, request(hostile))?.nom, "repli");
  assert.equal({}.question, undefined);
});

// --- (3) canonical() key order -------------------------------------------------------

// The order a bare sort() gives (UTF-16 code units), written out once.
const SORTED = ["", "10", "9", "A", "B", "Z", "_x", "a", "a b", "aB", "ab", "b", "e", "z", "é", "€", "😀", "￿"];

test("(3) compareCodeUnits gives the exact order of a sort() without comparator", () => {
  for (let i = 0; i < 50; i += 1) {
    const shuffled = [...SORTED].sort(() => Math.random() - 0.5);
    assert.deepEqual(shuffled.sort(replay.compareCodeUnits), SORTED);
  }
  assert.ok(replay.compareCodeUnits("B", "a") < 0, "code units, not localeCompare");
  assert.equal(replay.compareCodeUnits("x", "x"), 0);
});

test("(3) canonical: same text as before for nested objects", () => {
  const value = { b: 1, a: { z: [3, { y: 1, x: 2 }], é: null }, B: "t" };
  assert.equal(replay.canonical(value), '{"B":"t","a":{"z":[3,{"x":2,"y":1}],"é":null},"b":1}');
  assert.equal(replay.canonical(undefined), "null");
});
