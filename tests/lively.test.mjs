// How lively the desktop mascot is: one choice over the two settings there are (src/core/lively.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { beLively, LIVELY, livelyOf, RESTS } = await import("../src/core/lively.ts");
const { BUDDY_ROAM, DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");

test("each choice is read back as itself", () => {
  for (const how of LIVELY) {
    const s = { buddyWhen: "always", buddyRoam: "near" };
    beLively(s, how);
    assert.equal(livelyOf(s), how);
  }
});

test("whoever had chosen before keeps what they had", () => {
  assert.deepEqual(BUDDY_ROAM.map((buddyRoam) => livelyOf({ buddyWhen: "always", buddyRoam })), ["calm", "normal", "lively"]);
  for (const buddyRoam of BUDDY_ROAM) assert.equal(livelyOf({ buddyWhen: "needed", buddyRoam }), "needed");
  const s = { buddyWhen: "always", buddyRoam: "far" };
  beLively(s, "needed");
  assert.equal(s.buddyRoam, "far", "how far it went is kept for later");
});

test("as it comes it is neither still nor a clown", () => {
  assert.equal(livelyOf(DEFAULT_SETTINGS), "normal");
  assert.ok(RESTS.calm === Infinity && RESTS.normal > RESTS.lively);
});
