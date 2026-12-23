// The desktop mascot thrown, falling and carried along by the window it sits on: what its page and the
// engine make of what Rust says (src/buddy/scenes.ts, src/baykus/owl.ts). The ways themselves are tested
// in src-tauri/src/fling.rs and perch.rs.

import { test } from "node:test";
import assert from "node:assert/strict";

const { landings, tumbling } = await import("../src/buddy/scenes.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");

const flight = { ms: 1600, hits: [[700, 0.8], [1100, 0.3]], turns: 2, dizzy: true };

test("over it goes, and it comes down the right way up", () => {
  assert.equal(tumbling(flight, 0), 0);
  let last = 0;
  for (let ms = 16; ms < 700; ms += 16) {
    const now = tumbling(flight, ms);
    assert.ok(now > last && now - last < 0.6, `${ms}: from ${last} to ${now}`);
    last = now;
  }
  assert.ok(4 * Math.PI - last < 0.1, "as good as twice round when it hits something");
  assert.equal(tumbling(flight, 700), 0);
  assert.equal(tumbling({ ...flight, turns: -1 }, 350), -tumbling({ ...flight, turns: 1 }, 350), "to the left the other way round");
  assert.equal(tumbling({ ...flight, turns: 0 }, 350), 0, "falling is no somersault");
});

test("it lands on everything it hits, once, and as hard as it hits it", () => {
  const all = [];
  for (let ms = 0; ms < 1700; ms += 16.7) all.push(...landings(flight, ms, ms + 16.7));
  assert.equal(all.length, 2);
  assert.ok(all[0] > all[1]);
  assert.deepEqual(landings(flight, 0, 1600), all, "a page that was held up draws them late, but draws them");
});

/** An engine that has come to rest, and what `for` seconds do to it. */
function calm() {
  const owl = new OwlEngine(4);
  owl.ambient = false;
  const run = (seconds) => { for (let i = 0; i < seconds * 60; i++) owl.update(1 / 60); };
  run(4);
  assert.ok(owl.calm);
  return { owl, run };
}
/** Which way it leans when it is drawn, and how far it is turned over (rad). */
function turns(owl) {
  const angles = [];
  const ctx = new Proxy({}, {
    get: (_, name) => name === "rotate" ? (a) => angles.push(a) : name === "createLinearGradient" || name === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {},
    set: () => true,
  });
  owl.draw(ctx, 96, 163);
  return angles;
}

test("carried along by its window it leans back, and stands up again", () => {
  const { owl, run } = calm();
  const upright = turns(owl).map((a) => Math.abs(a).toFixed(2));
  owl.pull(12, 0);
  run(0.1);
  assert.ok(!owl.calm);
  run(0.4);
  const [lean] = turns(owl);
  assert.ok(lean < -0.2 && lean > -0.6, `to the left when that goes to the right: ${lean}`);
  owl.pull(0, 0);
  run(3);
  assert.ok(owl.calm, "and is at rest");
  const after = turns(owl).map((a) => Math.abs(a).toFixed(2));
  assert.deepEqual(after.slice(-upright.length), upright);
});

test("turning over costs it its rest, and being giddy passes", () => {
  const { owl, run } = calm();
  owl.tumble = 2;
  assert.ok(!owl.calm && owl.brisk && turns(owl).includes(2));
  owl.tumble = 0;
  owl.giddy();
  assert.ok(!owl.calm);
  run(6);
  assert.ok(owl.calm);
});

test("with reduced motion nothing of it is seen", () => {
  const { owl, run } = calm();
  owl.reducedMotion = true;
  run(0.1);
  owl.pull(12, 12);
  owl.giddy();
  run(0.5);
  assert.ok(owl.calm);
});
