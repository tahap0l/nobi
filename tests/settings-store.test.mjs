// The settings window's store: what a change made elsewhere draws anew, and what it doesn't.
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_SETTINGS } from "../src/core/settings-model.ts";
import { applyIncoming, initSettings, onExternalChange, settings } from "../src/settings/store.ts";

function redraws(change) {
  initSettings(DEFAULT_SETTINGS);
  let times = 0;
  const off = onExternalChange(() => times++);
  applyIncoming({ ...settings(), ...change });
  off();
  return times;
}

test("a change made elsewhere is shown", () => {
  assert.equal(redraws({ dnd: true }), 1);
  assert.equal(settings().dnd, true);
  assert.equal(redraws({ buddyEdge: "left" }), 1);
  assert.equal(redraws({}), 0);
});

// The desktop mascot's place came back with every save while its size slider was
// being dragged: the tab was drawn anew under the hand, and the slider stuck.
test("the mascot's place is kept and draws nothing", () => {
  assert.equal(redraws({ buddyPos: [12, 34] }), 0);
  assert.deepEqual(settings().buddyPos, [12, 34]);
  assert.equal(redraws({ buddyPos: [12, 34], dnd: true }), 1);
});
