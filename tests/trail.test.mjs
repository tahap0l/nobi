// How fast the pointer went as it let go of the mascot, or of the island (src/core/trail.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { Trail } = await import("../src/core/trail.ts");

/** Pressed at 0, and from `from` on it goes `by` pixels every 10 ms, `n` times. */
function goes(from, by, n) {
  const trail = new Trail();
  trail.pressed(0, 500, 300);
  for (let i = 1; i <= n; i++) trail.moved(from + 10 * i, 500 + by * i, 300);
  return { trail, end: from + 10 * n };
}

test("it is the speed of the last moment", () => {
  const { trail, end } = goes(400, 16, 40);
  assert.ok(Math.abs(trail.speed(end)[0] - 1600) < 20, `${trail.speed(end)}`);
  assert.equal(trail.speed(end)[1], 0);
});

test("a throw that is over in less counts in full, however few moves the page has heard of", () => {
  const { trail, end } = goes(120, -20, 8);
  assert.ok(trail.speed(end)[0] < -1600, "rested first, then thrown");
  const one = new Trail();
  one.pressed(0, 500, 300);
  one.moved(200, 300, 260);
  assert.ok(one.speed(205)[0] < -2000, "all of it in a single move");
  const at = new Trail();
  at.pressed(0, 500, 300);
  at.moved(5, 520, 300);
  assert.ok(Number.isFinite(at.speed(5)[0]) && at.speed(5)[0] <= 1000);
});

test("a hand that has stopped lets go of it still", () => {
  const { trail, end } = goes(100, 16, 30);
  assert.deepEqual(trail.speed(end + 95), [0, 0]);
  assert.deepEqual(new Trail().speed(10), [0, 0], "never pressed");
});
