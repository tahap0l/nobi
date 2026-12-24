// How lively the desktop mascot is: one choice over the three settings there are (src/core/lively.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { beLively, keepsStill, LIVELY, livelyOf, RESTS } = await import("../src/core/lively.ts");
const { BUDDY_ROAM, DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");

/** Whether the system asks for less movement. */
const LESS = true;
const NOTHING = false;
const of = (change) => ({ buddyWhen: "always", buddyRoam: "near", buddyMotion: "auto", ...change });

test("each choice is read back as itself, whatever the system asks for", () => {
  for (const less of [NOTHING, LESS]) {
    for (const how of LIVELY) {
      const s = of();
      beLively(s, how, less);
      assert.equal(livelyOf(s, less), how);
    }
  }
});

test("whoever had chosen before keeps what they had", () => {
  assert.deepEqual(BUDDY_ROAM.map((buddyRoam) => livelyOf(of({ buddyRoam }), NOTHING)), ["calm", "normal", "lively"]);
  for (const buddyRoam of BUDDY_ROAM) assert.equal(livelyOf(of({ buddyWhen: "needed", buddyRoam }), NOTHING), "needed");
  const s = of({ buddyRoam: "far" });
  beLively(s, "needed", NOTHING);
  assert.equal(s.buddyRoam, "far", "how far it went is kept for later");
});

test("as it comes it is neither still nor a clown", () => {
  assert.equal(livelyOf(DEFAULT_SETTINGS, NOTHING), "normal");
  assert.ok(RESTS.calm === Infinity && RESTS.normal > RESTS.lively);
});

test("where the system asks for less movement it keeps still, and the choice says so", () => {
  for (const buddyRoam of BUDDY_ROAM) assert.equal(livelyOf(of({ buddyRoam }), LESS), "calm", buddyRoam);
  assert.equal(livelyOf(of({ buddyWhen: "needed" }), LESS), "needed", "when it comes is another matter");
  assert.ok(keepsStill(DEFAULT_SETTINGS, LESS), "nobody has said a word against it");
  assert.ok(!keepsStill(DEFAULT_SETTINGS, NOTHING));
});

test("chosen there, it moves all the same, until it is to be calm again", () => {
  const s = of();
  beLively(s, "normal", LESS);
  assert.ok(!keepsStill(s, LESS));
  beLively(s, "needed", LESS);
  assert.ok(!keepsStill(s, LESS), "and so it does when it comes only when needed");
  beLively(s, "calm", LESS);
  assert.deepEqual(s, of({ buddyRoam: "still" }), "that is the system's to say again");
});

test("chosen while the system asked for nothing, it is no word against the system", () => {
  const s = of();
  beLively(s, "lively", NOTHING);
  assert.ok(keepsStill(s, LESS));
  assert.equal(livelyOf(s, LESS), "calm");
  assert.equal(livelyOf(s, NOTHING), "lively", "and it is lively as soon as the system lets it");
});
