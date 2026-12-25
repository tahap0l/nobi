// The springs the island moves by (src/core/anim.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { Spring, Tracked } = await import("../src/core/anim.ts");

test("a movement ends when nobody could see the rest of it, and ends where it should", () => {
  // The island opening: its width, its height and its corners (island.ts `animateGeometry`).
  for (const [from, to, response, damping, most] of [[300, 680, 0.4, 0.7, 45], [34, 442, 0.52, 0.8, 50], [16, 30, 0.46, 0.82, 32]]) {
    const way = new Tracked(from);
    way.springTo(to, response, damping);
    let frames = 0;
    let last = 0;
    for (let now = 0; way.animating; now += 1000 / 60) {
      const was = way.value;
      way.step(1 / 60, now);
      last = Math.abs(way.value - was);
      assert.ok(++frames < 300, "it never ends");
    }
    assert.equal(way.value, to);
    assert.ok(last < 0.5, `the last step is ${last} px: that shows`);
    assert.ok(frames <= most, `${from} to ${to}: ${frames} frames`);
  }
});

test("a frame that is older than what woke it moves nothing", () => {
  const way = new Tracked(192);
  way.springTo(680, 0.4, 0.7);
  way.step(-0.3);
  assert.equal(way.value, 192);
  let widest = 0;
  for (let i = 0; way.animating && i < 300; i++) {
    way.step(1 / 60);
    widest = Math.max(widest, way.value);
  }
  assert.equal(way.value, 680);
  assert.ok(widest < 710, `${widest} px`);
});

test("a pose is exact to a hundredth, a place to what can be seen", () => {
  const s = new Spring(0);
  s.target = 0.1;
  assert.ok(s.arrived && !s.settled);
  s.set(0.1);
  assert.ok(s.arrived && s.settled);
});
