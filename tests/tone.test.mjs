// Which look the windows wear (src/ui/tone.ts): by the system, by the clock, or
// always one of the two.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { TONES, ownTone, toneAt, untilTurn } = await import("../src/ui/tone.ts");

const at = (h, m = 0) => new Date(2026, 11, 23, h, m);

test("the choices are the ones settings.rs keeps", async () => {
  const { readFileSync } = await import("node:fs");
  const rust = readFileSync(new URL("../src-tauri/src/settings.rs", import.meta.url), "utf8");
  const list = rust.match(/TONES[^=]*=\s*&?\[([^\]]+)\]/)[1].match(/"(\w+)"/g).map((s) => s.slice(1, -1));
  assert.deepEqual(list, [...TONES]);
});

test("it follows the system unless the user says otherwise", () => {
  for (const hour of [3, 12, 22]) {
    assert.equal(toneAt("system", at(hour), true), "day");
    assert.equal(toneAt("system", at(hour), false), "night");
    assert.equal(toneAt("day", at(hour), false), "day");
    assert.equal(toneAt("night", at(hour), true), "night");
  }
  // A setting from a newer version this one does not know.
  assert.equal(toneAt("dusk", at(12), true), "day");
});

test("by the clock the day runs from seven to seven", () => {
  const by = (h, m) => toneAt("clock", at(h, m), false);
  assert.equal(by(6, 59), "night");
  assert.equal(by(7), "day");
  assert.equal(by(18, 59), "day");
  assert.equal(by(19), "night");
  assert.equal(by(0), "night");
});

test("the next turn is where the clock says", () => {
  const minute = 60_000;
  assert.equal(untilTurn(at(6, 30)), 30 * minute);
  assert.equal(untilTurn(at(7)), 12 * 60 * minute);
  assert.equal(untilTurn(at(18, 59)), minute);
  // Evening: seven o'clock the next morning.
  assert.equal(untilTurn(at(22)), 9 * 60 * minute);
  // Never a timer that fires at once, again and again.
  assert.ok(untilTurn(new Date(2026, 11, 23, 6, 59, 59, 999)) >= 1000);
});

test("a title bar is told of a tone of the user's own, and otherwise left to the system", () => {
  assert.equal(ownTone("system", at(12)), null);
  assert.equal(ownTone("night", at(12)), "night");
  assert.equal(ownTone("clock", at(12)), "day");
  assert.equal(ownTone("clock", at(22)), "night");
});
