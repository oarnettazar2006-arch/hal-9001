import assert from "node:assert/strict";
import test from "node:test";
import { parisTimestamp } from "../app/api/_lib/paris-time.ts";

test("the two occurrences of 02:30 at the end of summer time are distinct", () => {
  assert.equal(parisTimestamp(new Date("2026-10-25T00:30:00Z")), "2026-10-25T02:30:00+02:00");
  assert.equal(parisTimestamp(new Date("2026-10-25T01:30:00Z")), "2026-10-25T02:30:00+01:00");
});
