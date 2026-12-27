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

// ── What it is about has a say (src/baykus/aim.ts) ───────────────────────────

const { AIMS, MIDDLE, bodyOf } = await import("../src/baykus/aim.ts");

test("what it is about tilts its outings: more of some, none of others, and where nothing is tilted all is as it was", () => {
  const plain = new Leisure(seeded(21));
  const same = new Leisure(seeded(21));
  const nothing = { wait: 1, outings: {}, to: null };
  for (let i = 0; i < 50; i++) {
    assert.equal(plain.next("near", DAY), same.next("near", DAY, nothing));
    assert.equal(plain.wait("near", DAY), same.wait("near", DAY, false, nothing));
    assert.equal(plain.nap("far", DAY), same.nap("far", DAY, { doze: 1, nap: 1, up: 1 }));
    assert.equal(plain.up("far"), same.up("far", { doze: 1, nap: 1, up: 1 }));
  }
  const share = (aim, roam = "far") => {
    const leisure = new Leisure(seeded(13));
    const { tilt } = bodyOf(aim);
    const all = many(800, () => leisure.next(roam, DAY, tilt));
    return Object.fromEntries(["walk", "sneak", "hop", "run", "peek"].map((name) => [name, all.filter((it) => it === name).length / all.length]));
  };
  // Beside its user it doesn't run, and hops little; in a game it hops and runs more than it walks.
  const [company, play, explore, own] = [share("company"), share("play"), share("explore"), share("own")];
  assert.equal(company.run, 0);
  assert.ok(company.hop < 0.2 && company.hop < own.hop + own.run && company.walk > 0.4, JSON.stringify(company));
  assert.ok(play.hop > play.walk && play.hop + play.run > 0.5, JSON.stringify(play));
  assert.ok(explore.peek > 2 * company.peek && explore.run > own.run, JSON.stringify(explore));
  // How long it waits: longer beside its user, shorter on a look around, and for ever where it rests or looks on.
  const waits = (aim) => {
    const leisure = new Leisure(seeded(17));
    return mean(many(200, () => leisure.wait("near", DAY, false, bodyOf(aim).tilt)));
  };
  assert.ok(waits("company") > 1.5 * waits("explore") && waits("explore") < waits("own"), `${waits("company")}, ${waits("explore")}, ${waits("own")}`);
  for (const aim of ["rest", "watch"]) assert.equal(waits(aim), Infinity, `${aim} sets out`);
  for (const aim of AIMS) {
    for (const self of [MIDDLE, { favourite: "nod", hour: 9, play: 2, close: 2 }, { favourite: null, hour: null, play: 0, close: 0 }]) {
      const leisure = new Leisure(seeded(19));
      const { tilt, sleeps } = bodyOf(aim, self);
      for (let i = 0; i < 100; i++) {
        assert.ok(["walk", "sneak", "hop", "run", "peek"].includes(leisure.next("near", DAY, tilt)), aim);
        assert.ok(leisure.wait("far", NIGHT, i % 2 === 0, tilt) > 0 && leisure.nap("near", NIGHT, sleeps) > 0 && leisure.up("near", sleeps) > 0, aim);
      }
    }
  }
});

test("resting it naps twice as long and is up half as long; whatever it is about, a nap is longer than what follows it", () => {
  const of = (aim) => {
    const leisure = new Leisure(seeded(23));
    const { sleeps } = bodyOf(aim);
    return [mean(many(300, () => leisure.nap("near", DAY, sleeps))), mean(many(300, () => leisure.up("near", sleeps)))];
  };
  const [[nap, up], [restNap, restUp], [, companyUp]] = [of("own"), of("rest"), of("company")];
  assert.ok(Math.abs(restNap / nap - 2) < 0.2 && Math.abs(restUp / up - 0.5) < 0.1, `${restNap / nap} and ${restUp / up}`);
  assert.ok(Math.abs(companyUp / up - 1.5) < 0.2, `${companyUp / up}`);
  for (const aim of AIMS) assert.ok(of(aim)[0] > of(aim)[1], aim);
});

test("where it is to keep to its place nothing sends it anywhere, and where it heads never becomes where it lives", () => {
  // The page asks for no stroll while it is still (wander), and Rust gives none before it has looked where to.
  const command = rust.slice(rust.indexOf("pub fn buddy_stroll("), rust.indexOf("/// A place to sit on each of the windows"));
  assert.ok(command.indexOf("_ => return None") > 0 && command.indexOf("_ => return None") < command.indexOf("let to ="), "still: no stroll, whatever it heads for");
  assert.ok(/let to = to\.as_deref\(\)\.filter\(\|to\| TO\.contains\(to\)\);/.test(command), "a word nobody knows is none");
  const words = /const TO: \[&str; \d\] = \[([^\]]*)\];/.exec(rust)[1].split(",").map((word) => word.trim().replace(/"/g, ""));
  const heads = new Set(AIMS.map((aim) => [0, 1, 2].map((close) => bodyOf(aim, { ...MIDDLE, close }).tilt.to)).flat().filter(Boolean));
  for (const beat of AIMS.flatMap((aim) => [...bodyOf(aim).first, ...bodyOf(aim).last])) if ("go" in beat) heads.add(beat.go);
  assert.deepEqual([...heads].sort(), [...words].sort(), "both sides have the same words for where it heads");
  // Its place is its user's to choose: nothing in a stroll keeps one.
  for (const keeps of ["lives_at(", "buddy_pos =", "presence::keep("]) assert.ok(!rust.includes(keeps), `stroll.rs has ${keeps}`);
});
