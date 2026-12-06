// T03 · free live demo: a note validated live in Informer reaches Quentin's Relève.
// Cause (Oscar, 06.12 10h44): the Relève window was always the demo day (JOUR_DEMO,
// 05.12), so a live note of 06.12 fell after the departure and was filtered out.
// Fix: live answers (x-echo-mode: live) use the shift of the real date; replay and
// mocks keep the demo day and send the very same request as before.
// Run from frontend/: node --test app/api/_lib/t03-demo-libre.test.mjs
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { registerTsHooks } from "./test-hooks.mjs";

const hooks = registerTsHooks();
// mon-service.ts imports the React hook only for the components: a stub is enough here.
const react = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "react") {
      return { url: "data:text/javascript,export function useSyncExternalStore() {}", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const service = await import("../../../lib/service/mon-service.ts");
const client = await import("../../../lib/api/client.ts");
react.deregister();
hooks.deregister();

const NUIT = { arrivee: "19:00", depart: "07:00" };
const JOUR = { arrivee: "07:00", depart: "19:00" };
const at = (iso) => Date.parse(iso);

function brief(heures) {
  return {
    secteur: "gare-de-lyon-suisse",
    depuis: "2026-12-05T07:00:00+01:00",
    problemes: heures.map((heure, i) => ({
      fiche: { id: `sig_${i}`, heure, statut: "ouvert", resolution: null },
      source: { id: `sig_${i}` },
      pont: null,
    })),
    resolus: [],
  };
}

test("before T03: the demo-day window drops a live note of 6 December", () => {
  const c = service.creneau(NUIT);
  assert.equal(c.fin, "2026-12-06T07:00:00+01:00");
  const kept = service.filtrerBrief(brief(["2026-12-06T10:50:00+01:00"]), c);
  assert.equal(kept.problemes.length, 0);
});

test("live: the shift of the real date holds a note just validated", () => {
  const c = service.creneauEnDirect(NUIT, at("2026-12-06T11:00:00+01:00"));
  assert.deepEqual(
    { debut: c.debut, fin: c.fin, finPrecedent: c.finPrecedent },
    {
      debut: "2026-12-06T19:00:00+01:00",
      fin: "2026-12-07T07:00:00+01:00",
      finPrecedent: "2026-12-06T07:00:00+01:00",
    },
  );
  const kept = service.filtrerBrief(
    brief(["2026-12-06T10:50:00+01:00", "2026-12-06T10:59:00+01:00", "2026-12-05T23:00:00+01:00"]),
    c,
  );
  assert.deepEqual(
    kept.problemes.map((p) => p.fiche.id),
    ["sig_0", "sig_1"],
  );
});

test("live: after midnight, a night shift still holds the note", () => {
  const c = service.creneauEnDirect(NUIT, at("2026-12-07T01:30:00+01:00"));
  assert.equal(c.finPrecedent, "2026-12-06T07:00:00+01:00");
  assert.equal(c.fin, "2026-12-07T07:00:00+01:00");
});

test("live: after a day shift's departure, the next window holds the note", () => {
  const now = at("2026-12-06T20:00:00+01:00");
  const c = service.creneauEnDirect(JOUR, now);
  assert.ok(now >= Date.parse(c.finPrecedent) && now <= Date.parse(c.fin));
});

test("replay and mocks keep the demo day: battle 1 unchanged", () => {
  for (const mode of ["replay", "mock", null]) {
    assert.deepEqual(service.creneauSelonMode(NUIT, mode), service.creneau(NUIT));
  }
  assert.notDeepEqual(service.creneauSelonMode(NUIT, "live"), service.creneau(NUIT));
});

test("getBriefWithMode sends the same request as getBrief and reads x-echo-mode", async () => {
  const seen = [];
  const original = globalThis.fetch;
  try {
    for (const mode of ["live", "replay"]) {
      globalThis.fetch = async (url) => {
        seen.push(String(url));
        return new Response(JSON.stringify(brief([])), {
          status: 200,
          headers: { "content-type": "application/json", "x-echo-mode": mode },
        });
      };
      const params = { secteur: "gare-de-lyon-suisse", depuis: "2026-12-05T07:00:00+01:00" };
      const avec = await client.getBriefWithMode(params);
      await client.getBrief(params);
      assert.equal(avec.mode, mode);
      assert.equal(avec.brief.secteur, "gare-de-lyon-suisse");
    }
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(new Set(seen).size, 1);
  assert.equal(seen[0], "/api/brief?secteur=gare-de-lyon-suisse&depuis=2026-12-05T07%3A00%3A00%2B01%3A00");
});

test("getSectorsWithMode: an unknown header gives no mode", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ secteurs: [] }), {
        status: 200,
        headers: { "content-type": "application/json", "x-echo-mode": "autre" },
      });
    const { mode, secteurs } = await client.getSectorsWithMode();
    assert.equal(mode, null);
    assert.deepEqual(secteurs, { secteurs: [] });
  } finally {
    globalThis.fetch = original;
  }
});
