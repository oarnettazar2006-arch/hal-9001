import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Load the route outside Next's request context, resolving its TypeScript imports.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "next/server") {
      return { url: "data:text/javascript,export async function connection() {}", shortCircuit: true };
    }
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { relay } = await import("../app/api/_lib/relay.ts");
const { createReport, getFeed, transcribeText, validateProposal } = await import("../lib/api/client.ts");
hooks.deregister();

function callRelay(path, { method = "GET", cookie = "", search = "" } = {}) {
  const request = new Request(`http://frontend.test/api${path}${search}`, { method, headers: { cookie } });
  return relay(request, { backendPath: path, offline: () => assert.fail("unexpected replay") });
}

test("an uncertain write can only be verified against the live collection", async (t) => {
  const previousMode = process.env.ECHO_MODE;
  const previousMocks = process.env.NEXT_PUBLIC_USE_MOCKS;
  t.after(() => {
    if (previousMode === undefined) delete process.env.ECHO_MODE;
    else process.env.ECHO_MODE = previousMode;
    if (previousMocks === undefined) delete process.env.NEXT_PUBLIC_USE_MOCKS;
    else process.env.NEXT_PUBLIC_USE_MOCKS = previousMocks;
  });
  const upstream = t.mock.method(globalThis, "fetch");
  for (const [write, collection] of [
    ["/signalements", "/fil"], ["/formation/propositions/abc/valider", "/formation/propositions"],
  ]) {
    process.env.ECHO_MODE = "auto";
    upstream.mock.mockImplementation(async (url) => {
      if (new URL(url).pathname === "/health") return Response.json({ statut: "ok" });
      throw new Error("lost response");
    });
    const lost = await callRelay(write, { method: "POST" });
    assert.equal((await lost.json()).error.code, "ECRITURE_A_VERIFIER");
    const setCookie = lost.headers.get("set-cookie");
    assert.ok(setCookie.includes(`Path=/api${collection};`));
    assert.doesNotMatch(setCookie, /Max-Age|Expires/i);
    const cookie = setCookie.split(";")[0];
    const unavailable = await callRelay(collection, { cookie });
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).error.code, "VERIFICATION_DIRECT_INDISPONIBLE");

    for (const mode of ["replay", "live"]) {
      process.env.ECHO_MODE = mode;
      process.env.NEXT_PUBLIC_USE_MOCKS = "1";
      const offline = await callRelay(collection, { search: "?verification=direct" });
      assert.equal((await offline.json()).error.code, "VERIFICATION_DIRECT_INDISPONIBLE");
    }
    process.env.ECHO_MODE = "auto";
    upstream.mock.mockImplementation(async (url) => Response.json({ search: new URL(url).search }));
    const poll = await callRelay(collection, { cookie });
    assert.equal(poll.headers.get("x-echo-mode"), "live");
    assert.equal(poll.headers.get("set-cookie"), null);
    const checked = await callRelay(collection, { cookie, search: "?verification=direct&limite=10" });
    assert.deepEqual(await checked.json(), { search: "?limite=10" });
    assert.equal(checked.headers.get("set-cookie"), null);
    assert.equal(checked.headers.get("cache-control"), "no-store");
    // Another tab still needs live data even after the first tab consulted the list.
    upstream.mock.mockImplementation(async () => { throw new Error("backend unavailable"); });
    const otherTab = await callRelay(collection, { cookie });
    assert.equal((await otherTab.json()).error.code, "VERIFICATION_DIRECT_INDISPONIBLE");
  }
});

test("a browser losing the relay response still marks the right collection", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("network unavailable"); });
  globalThis.document = {};
  t.after(() => { delete globalThis.document; });
  for (const [write, collection] of [
    [() => createReport({}), "/fil"], [() => validateProposal("abc", "technicien"), "/formation/propositions"],
  ]) {
    await assert.rejects(write, (e) => e.code === "ECRITURE_A_VERIFIER"
      && e.message.includes(`/api${collection}?verification=direct`));
    assert.ok(document.cookie.includes(`Path=/api${collection};`));
  }
  await assert.rejects(() => getFeed(), { code: "RESEAU_INDISPONIBLE" });
});

test("sends the same draft operation ID on every JSON or multipart creation attempt", async (t) => {
  const operationId = "cdfbcd58-c088-43a5-afb1-adbb00007994";
  const posted = [];
  const transports = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/signalements/transcrire") {
      return Response.json({ fiche: { operation_id: operationId, description: "Porte" } });
    }
    assert.equal(url, "/api/signalements");
    assert.equal(init.method, "POST");
    const multipart = init.body instanceof FormData;
    transports.push(multipart ? "multipart" : "json");
    const fiche = JSON.parse(multipart ? init.body.get("fiche") : init.body);
    posted.push(fiche);
    return Response.json({ fiche }, { status: 201 });
  });
  const draft = await transcribeText({ texte: "Porte", auteur: "Léna" });
  const edited = { ...draft.fiche, description: "Porte bloquée" };
  for (const photo of [null, new Blob(["photo"], { type: "image/jpeg" })]) {
    await createReport(edited, photo);
    await createReport(edited, photo);
  }
  assert.deepEqual(posted, Array(4).fill({ description: "Porte bloquée", operation_id: operationId }));
  assert.deepEqual(transports, ["json", "json", "multipart", "multipart"]);
  // Older recordings may still contain a draft without an operation ID.
  await createReport({ description: "Ancien brouillon" });
  assert.deepEqual(posted.at(-1), { description: "Ancien brouillon" });
});
