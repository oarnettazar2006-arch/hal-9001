import assert from "node:assert/strict";
import test from "node:test";
import { readRelayBody } from "../app/api/_lib/request-body.ts";

const mib = 1024 * 1024;

function request(headers, chunks, onCancel) {
  const body = new ReadableStream({
    pull(controller) {
      const next = chunks.shift();
      if (next) controller.enqueue(next);
      else controller.close();
    },
    cancel: onCancel,
  }, { highWaterMark: 0 });
  return new Request("http://localhost/", { method: "POST", headers, body, duplex: "half" });
}

test("preserves the exact bytes up to the JSON limit", async () => {
  const chunks = [new Uint8Array(mib - 1), Uint8Array.of(7)];
  const bytes = await readRelayBody(request({}, chunks), "/signalements");
  assert.equal(bytes.byteLength, mib);
  assert.equal(new Uint8Array(bytes).at(-1), 7);
});

test("stops reading an oversized stream even with no length or an understated length", async () => {
  for (const headers of [{}, { "content-length": "1" }]) {
    let cancelled = false;
    const chunks = [new Uint8Array(mib), Uint8Array.of(1), Uint8Array.of(2)];
    const response = await readRelayBody(request(headers, chunks, () => { cancelled = true; }), "/brief/question");
    assert.equal(response.status, 413);
    assert.equal((await response.json()).error.code, "REQUETE_TROP_LOURDE");
    assert.equal(cancelled, true);
    assert.equal(chunks.length, 1);
  }
});

test("applies the declared body limit by route and multipart content type", async () => {
  for (const [path, type, limit] of [
    ["/signalements", "multipart/form-data; boundary=abc", 11],
    ["/signalements/transcrire", "multipart/form-data; boundary=abc", 36],
    ["/signalements/transcrire", "application/json", 1],
    ["/auth/connexion", "multipart/form-data", 1],
  ]) {
    const headers = { "content-type": type, "content-length": String(limit * mib + 1) };
    const chunks = [Uint8Array.of(1)];
    assert.equal((await readRelayBody(request(headers, chunks), path)).status, 413);
    assert.equal(chunks.length, 1);
  }
});

test("uses deployment audio and photo limits for multipart requests", async (t) => {
  const oldPhoto = process.env.HAL_PHOTO_MAX_BYTES;
  const oldAudio = process.env.HAL_AUDIO_MAX_BYTES;
  t.after(() => {
    if (oldPhoto === undefined) delete process.env.HAL_PHOTO_MAX_BYTES;
    else process.env.HAL_PHOTO_MAX_BYTES = oldPhoto;
    if (oldAudio === undefined) delete process.env.HAL_AUDIO_MAX_BYTES;
    else process.env.HAL_AUDIO_MAX_BYTES = oldAudio;
  });
  process.env.HAL_PHOTO_MAX_BYTES = "";
  process.env.HAL_AUDIO_MAX_BYTES = "";
  const multipart = { "content-type": "multipart/form-data; boundary=x" };
  const emptyConfig = await readRelayBody(request(multipart, [Uint8Array.of(1)]), "/signalements/transcrire");
  assert.deepEqual(new Uint8Array(emptyConfig), Uint8Array.of(1));
  process.env.HAL_PHOTO_MAX_BYTES = "300";
  process.env.HAL_AUDIO_MAX_BYTES = "700";
  for (const [path, max] of [["/signalements", mib + 300], ["/signalements/transcrire", mib + 1000]]) {
    assert.equal((await readRelayBody(request(multipart, [new Uint8Array(max)]), path)).byteLength, max);
    assert.equal((await readRelayBody(request(multipart, [new Uint8Array(max + 1)]), path)).status, 413);
  }
});
