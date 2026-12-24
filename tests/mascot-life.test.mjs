// What makes a mascot somebody: it likes to be stroked (baykus/stroke.ts), and gets tired
// of a day without a break (core/long-day.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { Stroke } = await import("../src/baykus/stroke.ts");
const { LongDay } = await import("../src/core/long-day.ts");
const { OUTFIT_PREFS } = await import("../src/core/outfit.ts");

/** The pointer goes through these places, one every `step` ms; how often that was a stroke. */
function over(stroke, places, { from = 0, step = 60, width = 100, mood } = {}) {
  return places.filter((x, i) => stroke.move(x, width, from + i * step, mood)).length;
}
/** `n` times to and fro between two places, in steps of ten. */
function toAndFro(n, a = 30, b = 70) {
  const way = [];
  for (let k = 0; k < n; k++) {
    for (let x = a; x < b; x += 10) way.push(x);
    for (let x = b; x > a; x -= 10) way.push(x);
  }
  return way;
}

test("to and fro is a stroke", () => {
  assert.equal(over(new Stroke(), toAndFro(2)), 1);
});

test("passing over it, resting on it and trembling there are none", () => {
  assert.equal(over(new Stroke(), [0, 20, 40, 60, 80, 100]), 0);
  assert.equal(over(new Stroke(), [50, 50, 50, 50, 50, 50, 50]), 0);
  assert.equal(over(new Stroke(), [50, 55, 48, 56, 47, 55, 49, 56, 50, 55]), 0, "less than its way");
  assert.equal(over(new Stroke(), [20, 80, 20]), 0, "there and back again is a look at something");
});

test("slow turns, far apart, are the hand's own business", () => {
  assert.equal(over(new Stroke(), toAndFro(4), { step: 320 }), 0);
});

test("a hand that goes on pleases it again, after a while", () => {
  // Eight ways of 240 ms in one round of 480: seven seconds of it.
  const times = over(new Stroke(), toAndFro(15));
  assert.ok(times >= 3 && times <= 4, String(times));
});

test("leaving begins anew", () => {
  const stroke = new Stroke();
  assert.equal(over(stroke, [30, 70, 30]), 0);
  stroke.leave();
  assert.equal(over(stroke, [70, 30, 70], { from: 180 }), 0);
});

test("a question or an alarm comes first", () => {
  for (const mood of ["approval", "danger", "question", "error", "listening"]) assert.equal(over(new Stroke(), toAndFro(3), { mood }), 0, mood);
  for (const mood of ["idle", "working", "thinking", "finished", "sleeping"]) assert.equal(over(new Stroke(), toAndFro(2), { mood }), 1, mood);
});

const MIN = 60_000;

/** A turn every five minutes, from `from` to `to`; the minutes at which it yawned. */
function turns(day, from, to) {
  const yawns = [];
  for (let m = from; m <= to; m += 5) if (day.rests(m * MIN)) yawns.push(m);
  return yawns;
}

test("two hours of it, and then every three quarters of an hour", () => {
  assert.deepEqual(turns(new LongDay(), 0, 270), [120, 165, 210, 255]);
});

test("a break of twenty minutes is one", () => {
  const day = new LongDay();
  assert.deepEqual(turns(day, 0, 115), []);
  assert.deepEqual(turns(day, 140, 255), [], "from the start again");
  assert.deepEqual(turns(day, 260, 265), [260]);
});

test("one long turn counts like many", () => {
  const day = new LongDay();
  for (let m = 0; m < 130; m += 2) day.works(m * MIN);
  assert.equal(day.rests(131 * MIN), true);
});

test("the clothes to choose from are the ones settings.rs keeps", () => {
  const rust = readFileSync(new URL("../src-tauri/src/settings.rs", import.meta.url), "utf8");
  const [, list] = /pub const OUTFITS[^=]*=\s*&\[([^\]]*)\]/.exec(rust);
  assert.deepEqual([...list.matchAll(/"(\w+)"/g)].map((m) => m[1]), [...OUTFIT_PREFS]);
});
