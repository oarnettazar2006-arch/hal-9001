import assert from "node:assert/strict";
import test from "node:test";
import { memePassage } from "../lib/hal/pont.ts";

const porte = {
  id: "vid_michel_portes",
  minute: "00:00",
  page: null,
  extrait: "Portes : coupe l'alimentation avant de toucher au mécanisme.",
};
const frein = { ...porte, minute: "00:40", extrait: "Freins : purge le circuit." };

test("the same video at two different passages is not the same bridge", () => {
  assert.equal(memePassage(porte, frein), false);
  assert.equal(memePassage(porte, { ...porte, extrait: "Autre extrait." }), false);
});

test("the same source, minute and excerpt is the same bridge", () => {
  assert.equal(memePassage({ ...porte }, porte), true);
  assert.equal(memePassage({ ...porte, extrait: undefined }, { ...porte, extrait: null }), true);
});

test("no earlier bridge is never the same", () => {
  assert.equal(memePassage(undefined, porte), false);
});
