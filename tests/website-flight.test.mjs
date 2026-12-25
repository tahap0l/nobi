// The mascot that is loose on the website flies as the one on the desktop does: website/fling.ts has the sums of
// src-tauri/src/fling.rs, and the same table of how each of them is built.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MASCOT_THEMES } from "../src/core/mascot-theme.ts";
import { along, BUILDS, course, standing } from "../website/fling.ts";

const read = (file) => readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), "utf8");
const rust = read("src-tauri/src/fling.rs");

test("each of them is built as in the app", () => {
  const table = rust.slice(rust.indexOf("fn build(theme: &str)"), rust.indexOf("Build { weight, spring, slide }"));
  const [, rest] = table.match(/_ => \(([^)]+)\)/);
  const numbers = (text) => text.split(",").map(Number);
  const built = Object.fromEntries([...table.matchAll(/"(\w+)" => \(([^)]+)\)/g)].map(([, theme, text]) => [theme, numbers(text)]));
  for (const theme of Object.keys(MASCOT_THEMES)) assert.deepEqual([...BUILDS[theme]], built[theme] ?? numbers(rest), theme);
  assert.deepEqual(Object.keys(BUILDS).sort(), Object.keys(MASCOT_THEMES).sort());
});

test("they fall in the same world", () => {
  const page = read("website/fling.ts");
  for (const name of ["LONGEST", "GRAVITY", "FASTEST", "AIR", "STANDS", "STOPS", "TURN_MS"]) {
    const its = Number(rust.match(new RegExp(`const ${name}: \\w+ = ([\\d.]+);`))[1]);
    assert.equal(Number(page.match(new RegExp(`const ${name} = ([\\d.]+);`))[1]), its, name);
  }
});

const body = { wide: 100, tall: 129 };
const room = { left: 0, right: 1200, top: -500 };
/** A shelf from 300 to 600 at a height of 400, over a floor at 800. */
const ground = [(x) => (x > 300 && x < 600 ? 400 : Infinity), () => 800];

test("let go of over something it comes to stand on it, beside it on the floor", () => {
  for (const [theme, build] of Object.entries(BUILDS)) {
    const up = course([450, 50], [0, 0], ground, room, body, build);
    assert.equal(up.on, 0, theme);
    assert.deepEqual(up.feet.at(-1).map(Math.round), [450, 400], theme);
    assert.equal(up.turns, 0);
    assert.ok(up.hits.length > 0 && up.hits.every(([, hard]) => hard > 0 && hard <= 1), theme);
    const down = course([900, 50], [0, 0], ground, room, body, build);
    assert.deepEqual([down.on, down.feet.at(-1)[1]], [1, 800], theme);
  }
});

test("thrown, whoever it is, it stays in the room, never passes through what it lands on, and comes to rest", () => {
  for (const [theme, build] of Object.entries(BUILDS)) {
    for (const v of [[3000, -1500], [-2600, -900], [200, -2500], [5000, 3000]]) {
      const way = course([700, 500], v, ground, room, body, build);
      assert.ok(way.ms <= 6100, `${theme}: ${way.ms}`);
      for (const [i, [x, y]] of way.feet.entries()) {
        assert.ok(x >= room.left + 50 - 1e-6 && x <= room.right - 50 + 1e-6, `${theme}: beside the room at ${x}`);
        assert.ok(y <= 800 + 1e-6, `${theme}: under the floor at ${y}`);
        const [px, py] = way.feet[Math.max(0, i - 1)];
        assert.ok(!(x > 300 && x < 600 && px > 300 && px < 600 && py <= 399 && y > 401), `${theme}: through the shelf`);
      }
      assert.equal(way.feet.at(-1)[1], ground[way.on](way.feet.at(-1)[0]), theme);
    }
  }
});

test("a hard throw turns it over, and it is dizzy; between two steps of the way it is between them", () => {
  const way = course([200, 700], [1500, -2200], ground, room, body, BUILDS.owl);
  assert.ok(way.turns > 0 && way.dizzy);
  assert.ok(course([1000, 700], [-1500, -2200], ground, room, body, BUILDS.owl).turns < 0, "to the left the other way round");
  const [[x0], [x1]] = way.feet;
  assert.ok(Math.abs(along(way, 1000 / 120)[0] - (x0 + x1) / 2) < 1e-6);
  assert.deepEqual(along(way, -5), way.feet[0]);
  assert.deepEqual(along(way, 1e6), way.feet.at(-1));
});

test("feet stand on the highest thing under them, and on nothing beside it", () => {
  // Known at every other px from 100 on: a low stretch, a high one, a gap.
  const edge = Float32Array.from([50, 50, 50, 50, 20, 20, Infinity, Infinity, Infinity, Infinity]);
  const height = standing(edge, 100, 2, 1);
  assert.equal(height(102), 50);
  assert.equal(height(107), 20);
  assert.equal(height(116), Infinity);
  assert.equal(standing(edge, 100, 2, 6)(104), 20, "one foot on the higher part");
  assert.equal(height(40), Infinity);
});
