// What the mascot on the desktop does of its own accord beyond standing in its place (src/buddy/outings.ts): when it
// sets out and how, how fast its feet go, and how long it naps before it looks whether somebody is there.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { Leisure, OUTINGS, isThere, pace } = await import("../src/buddy/outings.ts");
const { WAYS } = await import("../src/baykus/owl.ts");

const rust = readFileSync(new URL("../src-tauri/src/stroll.rs", import.meta.url), "utf8");

/** Numbers from 0 to 1, the same for the same seed. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAY = 14;
const NIGHT = 2;
const many = (n, each) => Array.from({ length: n }, (_, i) => each(i));
const mean = (all) => all.reduce((sum, x) => sum + x, 0) / all.length;

test("it sets out sooner than every half minute, never at the same pace twice, and sooner still when it is lively", () => {
  const leisure = new Leisure(seeded(7));
  const near = many(400, () => leisure.wait("near", DAY));
  const far = many(400, () => leisure.wait("far", DAY));
  assert.ok(Math.min(...near) >= 11_000 && Math.max(...near) <= 26_000, `normal: ${Math.min(...near)} to ${Math.max(...near)} ms`);
  assert.ok(Math.min(...far) >= 6_500 && Math.max(...far) <= 16_000, `lively: ${Math.min(...far)} to ${Math.max(...far)} ms`);
  assert.ok(mean(near) < 20_000 && mean(far) < 0.7 * mean(near), `${mean(near)} and ${mean(far)} ms`);
  for (const waits of [near, far]) {
    assert.ok(new Set(waits.map((ms) => Math.round(ms / 500))).size > 12, "it comes like a clock");
    assert.ok(Math.max(...waits) > 1.8 * Math.min(...waits), "a short rest, and a long one");
  }
  // Called, or chosen to be livelier: it shows soon that it moves.
  const first = many(200, () => leisure.wait("near", DAY, true));
  assert.ok(Math.min(...first) >= 4_000 && Math.max(...first) <= 13_000, `the first one after ${Math.min(...first)} to ${Math.max(...first)} ms`);
  // At night it takes its time.
  const late = many(400, () => leisure.wait("near", NIGHT));
  assert.ok(mean(late) > 1.4 * mean(near), `${mean(late)} ms at night`);
});

test("it never sets out the same way twice in a row, does all it can, and walks more than anything else", () => {
  for (const roam of ["near", "far"]) {
    const leisure = new Leisure(seeded(11));
    const all = many(600, () => leisure.next(roam, DAY));
    for (let i = 1; i < all.length; i++) assert.notEqual(all[i], all[i - 1], `${roam}: ${all[i]} twice`);
    const share = (name) => all.filter((it) => it === name).length / all.length;
    const names = OUTINGS[roam].map(({ name }) => name);
    assert.deepEqual([...names].sort(), ["hop", "peek", "run", "sneak", "walk"]);
    for (const name of names) assert.ok(share(name) > 0.07, `${roam}: ${name} ${share(name)}`);
    for (const name of names) if (name !== "walk") assert.ok(share("walk") > share(name), `${roam}: more ${name} than walks`);
    // Not in turn like a clock: the same three in a row come in more than a few orders.
    const threes = new Set(all.slice(0, -2).map((_, i) => all.slice(i, i + 3).join(" ")));
    assert.ok(threes.size > 20, `${roam}: ${threes.size} orders`);
  }
  // Lively, it runs and hops more.
  const brisk = (roam) => {
    const leisure = new Leisure(seeded(3));
    return many(600, () => leisure.next(roam, DAY)).filter((it) => it === "run" || it === "hop").length;
  };
  assert.ok(brisk("far") > 1.15 * brisk("near"), `${brisk("far")} and ${brisk("near")}`);
});

test("late at night it would rather tiptoe than run", () => {
  const count = (hour, names) => {
    const leisure = new Leisure(seeded(5));
    return many(600, () => leisure.next("near", hour)).filter((it) => names.includes(it)).length;
  };
  assert.ok(count(NIGHT, ["run", "hop"]) < 0.6 * count(DAY, ["run", "hop"]), `${count(NIGHT, ["run", "hop"])} of ${count(DAY, ["run", "hop"])}`);
  assert.ok(count(NIGHT, ["sneak"]) > count(DAY, ["sneak"]));
});

test("the same seed makes the same day, another seed another", () => {
  const day = (seed) => {
    const leisure = new Leisure(seeded(seed));
    return many(40, () => `${leisure.next("near", DAY)} ${Math.round(leisure.wait("near", DAY))}`).join(",");
  };
  assert.equal(day(1), day(1));
  assert.notEqual(day(1), day(2));
});

test("its feet go as fast as Rust moves its window: softly off, softly to a stop, and each gait at its pace", () => {
  const soft = Number(/const SOFT: f64 = ([\d.]+);/.exec(rust)[1]);
  /** `ease_ends` in stroll.rs. */
  const along = (t) => {
    const whole = 1 - soft;
    if (t < soft) return (t * t) / (2 * soft * whole);
    if (t > 1 - soft) return 1 - ((1 - t) * (1 - t)) / (2 * soft * whole);
    return (t - soft / 2) / whole;
  };
  const full = (along(0.6) - along(0.4)) / 0.2;
  for (let t = 0.001; t < 1; t += 0.001) {
    const speed = (along(t + 1e-4) - along(t - 1e-4)) / 2e-4 / full;
    assert.ok(Math.abs(pace(t) - speed) < 0.01, `${t}: its feet go at ${pace(t)}, the window at ${speed}`);
  }
  assert.deepEqual([pace(0), pace(1), pace(-1), pace(2), pace(0.5)], [0, 0, 0, 0, 1]);
  // The gaits, as both sides have them.
  const gaits = [.../\("(\w+)", ([\d.]+)\)/g[Symbol.matchAll](/pub const GAITS: [^=]*= \[(.*)\];/.exec(rust)[1])].map(([, name, speed]) => [name, Number(speed)]);
  assert.deepEqual(Object.fromEntries(gaits), Object.fromEntries(Object.entries(WAYS).map(([name, way]) => [name, way.speed])));
  for (const roam of ["near", "far"]) {
    for (const { name } of OUTINGS[roam]) assert.ok(name === "peek" || name in WAYS, `${name} is no gait`);
  }
});

test("a nap is long, what it is up for after one is short, and at night it sleeps on", () => {
  const leisure = new Leisure(seeded(9));
  for (const roam of ["near", "far"]) {
    const naps = many(200, () => leisure.nap(roam, DAY));
    const ups = many(200, () => leisure.up(roam));
    assert.ok(Math.min(...naps) >= 100_000, `${roam}: a nap of ${Math.min(...naps)} ms`);
    assert.ok(Math.max(...ups) < Math.min(...naps), `${roam}: up for ${Math.max(...ups)} ms, asleep for ${Math.min(...naps)}`);
    assert.ok(Math.min(...ups) >= 30_000 && Math.max(...ups) <= 120_000, `${roam}: up for ${Math.min(...ups)} to ${Math.max(...ups)} ms`);
    assert.ok(new Set(naps.map((ms) => Math.round(ms / 5000))).size > 8, "every nap as long as the last");
    assert.ok(mean(many(200, () => leisure.nap(roam, NIGHT))) > 2.5 * mean(naps), `${roam}: at night`);
  }
  // By default it is asleep most of the time that nothing happens: at most a quarter of it up.
  const share = (roam) => mean(many(300, () => leisure.up(roam))) / (mean(many(300, () => leisure.up(roam))) + mean(many(300, () => leisure.nap(roam, DAY))));
  assert.ok(share("near") < 0.2, `normal: up ${share("near")} of the time`);
  assert.ok(share("far") > share("near") && share("far") < 0.45, `lively: up ${share("far")} of the time`);
  const again = many(100, () => leisure.again());
  assert.ok(Math.min(...again) >= 60_000, "it looks whether somebody is there more than once a minute");
});

test("somebody is there when the mouse has moved since it fell asleep", () => {
  assert.equal(isThere([1, 2], [1, 2]), false);
  assert.equal(isThere([1, 2], [1.01, 2]), false, "a mouse on a table that trembles");
  assert.equal(isThere([1, 2], [1.5, 2]), true);
  assert.equal(isThere([1, 2], [1, -3]), true);
  assert.equal(isThere(null, [1, 2]), false, "nobody knows where it was");
  assert.equal(isThere([1, 2], null), false, "nobody knows where it is");
});
