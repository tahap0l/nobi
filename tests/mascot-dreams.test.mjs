// It dreams of its day (src/baykus/dreams.ts): what happened to it since it got up leaves one of six signs, and
// asleep it dreams of one of them, more often of what there was more of and never of the same twice in a row. A
// day on which nothing happened has no dream. What is kept is six numbers and a day, and what an earlier run wrote
// is not believed blindly.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { AIMS, SIGNS, SIGN_OF } = await import("../src/baykus/aim.ts");
const { dreamDay, dreamOf, fresh, isDays, remembers, saw, was } = await import("../src/baykus/dreams.ts");
const { FEELINGS, Temper } = await import("../src/baykus/temper.ts");

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute, 0).getTime();
const NOON = at(27, 12);
const MIN = 60_000;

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

/** How much of `sign` there is in a day. */
const much = (days, sign) => days.seen[SIGNS.indexOf(sign)];
/** What happened: [what, minutes after noon, how much]. */
const felt = (...things) => things.map(([what, minutes, much = 1]) => ({ what, at: NOON + minutes * MIN, much }));

test("its day begins at five in the morning: what it dreams of at two is the evening", () => {
  assert.equal(dreamDay(at(27, 12)), 20261227);
  assert.equal(dreamDay(at(27, 23, 59)), 20261227);
  assert.equal(dreamDay(at(28, 2)), 20261227, "two in the morning is still yesterday");
  assert.equal(dreamDay(at(28, 4, 59)), 20261227);
  assert.equal(dreamDay(at(28, 5)), 20261228);
  // Over the end of a month and of a year.
  assert.equal(dreamDay(new Date(2027, 0, 1, 3, 0, 0).getTime()), 20261231);
  assert.equal(dreamDay(new Date(2027, 2, 1, 4, 0, 0).getTime()), 20270228);

  const evening = saw(fresh(at(27, 22)), "note", 2, at(27, 22));
  assert.equal(dreamOf(evening, at(28, 2), seeded(1)), "note");
  assert.equal(dreamOf(evening, at(28, 5, 1), seeded(1)), null, "a new day has nothing in it yet");
  assert.equal(much(saw(evening, "heart", 1, at(28, 6)), "note"), 0, "and what comes then begins it");
});

test("a day on which nothing happened has no dream", () => {
  const empty = fresh(NOON);
  assert.deepEqual(empty.seen, [0, 0, 0, 0, 0, 0]);
  for (let seed = 0; seed < 50; seed++) assert.equal(dreamOf(empty, NOON + seed * MIN, seeded(seed)), null);
  // Nor one on which it only walked, was poked, lifted and thrown, and slept.
  const dull = remembers(empty, felt(["walk", 1], ["poke", 2], ["lift", 3], ["throw", 4, 1.4], ["sleep", 5], ["wake", 50], ["near", 51], ["left", 52]), NOON + 60 * MIN);
  assert.deepEqual(dull.seen, [0, 0, 0, 0, 0, 0]);
  assert.equal(dreamOf(dull, NOON + 60 * MIN, seeded(3)), null);
  // And less than half of something is nothing to dream of.
  const faint = remembers(empty, felt(["greeting", 1, 0.5]), NOON + 2 * MIN);
  assert.ok(much(faint, "heart") > 0 && much(faint, "heart") < 0.5);
  assert.equal(dreamOf(faint, NOON + 2 * MIN, seeded(3)), null);
});

test("what happened to it leaves its sign: a heart for a kind hand, a spark for a game, a window for one it sat on, a note for a song", () => {
  const leaves = (what) => {
    const days = remembers(fresh(NOON), felt([what, 1]), NOON + 2 * MIN);
    return SIGNS.filter((sign) => much(days, sign) > 0);
  };
  for (const what of ["stroke", "kind", "praise", "thanks", "fed", "greeting"]) assert.deepEqual(leaves(what), ["heart"], what);
  for (const what of ["tickle", "laugh", "catch"]) assert.deepEqual(leaves(what), ["spark"], what);
  assert.deepEqual(leaves("seat"), ["window"]);
  assert.deepEqual(leaves("song"), ["note"]);
  assert.deepEqual(leaves("done"), ["eye"]);
  // Nothing rough, and nothing about a request, ever comes back in a dream.
  for (const what of ["throw", "drop", "shake", "poke", "harsh", "shush", "error", "danger", "approved", "denied", "work"]) {
    assert.ok(FEELINGS.includes(what), what);
    assert.deepEqual(leaves(what), [], what);
  }
  // Every thing that can happen to it either leaves one of the six or nothing: none of them breaks a day.
  for (const what of FEELINGS) {
    const days = remembers(fresh(NOON), felt([what, 1, 1.5]), NOON + 2 * MIN);
    assert.ok(isDays(days), what);
    assert.ok(days.seen.filter((one) => one > 0).length <= 1, what);
  }
  // Put on a window once, that is something: one seat is worth more than one stroke.
  const day = remembers(fresh(NOON), felt(["stroke", 1], ["seat", 2]), NOON + 3 * MIN);
  assert.ok(much(day, "window") > much(day, "heart"));
});

test("it takes in what its temper has kept once, however often it looks", () => {
  const things = felt(["stroke", 1], ["stroke", 2], ["song", 3]);
  let days = remembers(fresh(NOON), things, NOON + 4 * MIN);
  const [hearts, notes] = [much(days, "heart"), much(days, "note")];
  assert.ok(hearts > 0 && notes > 0);
  for (let i = 0; i < 5; i++) days = remembers(days, things, NOON + (5 + i) * MIN);
  assert.deepEqual([much(days, "heart"), much(days, "note")], [hearts, notes], "the same strokes counted again");
  // Something new among the old is taken in, and only that.
  days = remembers(days, [...things, ...felt(["stroke", 20])], NOON + 21 * MIN);
  assert.ok(much(days, "heart") > hearts && much(days, "note") === notes);
  // What a clock that was put forward says happened later than now is not taken in yet.
  const ahead = remembers(fresh(NOON), felt(["stroke", 90]), NOON + MIN);
  assert.equal(much(ahead, "heart"), 0);
  // With the real temper: what it feels is what the day remembers.
  const temper = new Temper(NOON - 60_000, 12);
  temper.feel("stroke", 1, NOON + MIN, 12);
  temper.feel("seat", 1, NOON + 2 * MIN, 12);
  const real = remembers(fresh(NOON), temper.state.felt, NOON + 3 * MIN);
  assert.ok(much(real, "heart") > 0 && much(real, "window") > 0, JSON.stringify(real));
});

test("what it was about for a while leaves its sign, and a moment of it leaves nothing", () => {
  for (const aim of AIMS) {
    assert.deepEqual(was(fresh(NOON), aim, 4, NOON).seen, [0, 0, 0, 0, 0, 0], `${aim} for four minutes`);
    const long = was(fresh(NOON), aim, 25, NOON);
    assert.deepEqual(SIGNS.filter((sign) => much(long, sign) > 0), [SIGN_OF[aim]], aim);
    assert.equal(dreamOf(long, NOON, seeded(2)), SIGN_OF[aim]);
    // Longer is more, and a whole afternoon of it is no more than half an hour.
    assert.ok(much(was(fresh(NOON), aim, 10, NOON), SIGN_OF[aim]) < much(long, SIGN_OF[aim]));
    assert.equal(much(was(fresh(NOON), aim, 300, NOON), SIGN_OF[aim]), much(was(fresh(NOON), aim, 30, NOON), SIGN_OF[aim]));
  }
});

test("it dreams more often of what there was more of, and never of the same twice where there is anything else", () => {
  // A day of strokes, with one window in it.
  let days = fresh(NOON);
  for (let i = 0; i < 9; i++) days = saw(days, "heart", 1, NOON);
  days = saw(days, "window", 3, NOON);
  const rnd = seeded(7);
  const count = { heart: 0, window: 0 };
  for (let i = 0; i < 600; i++) count[dreamOf(days, NOON, rnd)]++;
  assert.equal(count.heart + count.window, 600);
  assert.ok(count.heart > count.window, JSON.stringify(count));
  // And yet the one window has its turn: not once in twenty dreams, but about every third.
  assert.ok(count.window > 150, JSON.stringify(count));

  let last = null;
  for (let i = 0; i < 200; i++) {
    const next = dreamOf(days, NOON, rnd, last);
    assert.notEqual(next, last, `dream ${i}`);
    last = next;
  }
  // A day of one thing only: that again, rather than nothing.
  const one = saw(fresh(NOON), "note", 2, NOON);
  assert.equal(dreamOf(one, NOON, rnd, "note"), "note");
  // The same dice, the same dream.
  for (let seed = 0; seed < 20; seed++) assert.equal(dreamOf(days, NOON, seeded(seed)), dreamOf(days, NOON, seeded(seed)));
  // Whatever the dice say, it is one of what the day holds.
  for (const edge of [0, 0.999999, 1]) assert.ok(["heart", "window"].includes(dreamOf(days, NOON, () => edge)), String(edge));
});

test("one thing all day doesn't fill every dream, and nothing in a day is ever less than nothing", () => {
  let days = fresh(NOON);
  for (let i = 0; i < 400; i++) days = saw(days, "heart", 1.5, NOON);
  assert.ok(much(days, "heart") <= 12);
  assert.ok(isDays(days));
  days = saw(days, "moon", -5, NOON);
  assert.equal(much(days, "moon"), 0);
  days = remembers(days, [{ what: "stroke", at: NOON + MIN, much: -3 }], NOON + 2 * MIN);
  assert.ok(isDays(days));
});

test("what is kept is a day and six numbers, and what is no such thing is not believed", () => {
  const days = was(remembers(fresh(NOON), felt(["stroke", 1], ["seat", 2], ["song", 3]), NOON + 5 * MIN), "watch", 20, NOON + 5 * MIN);
  const kept = JSON.parse(JSON.stringify(days));
  assert.ok(isDays(kept));
  assert.deepEqual(Object.keys(kept).sort(), ["at", "day", "seen", "v"]);
  assert.equal(kept.seen.length, 6);
  for (const one of kept.seen) assert.equal(typeof one, "number");
  // No word of what was said or done is in it: numbers only.
  assert.ok(!/[a-z]{3,}/i.test(JSON.stringify({ ...kept, seen: undefined, day: undefined, at: undefined, v: undefined }).replace(/"(seen|day|at|v)"/g, "")));
  for (const not of [
    null, 3, "day", [], {}, { ...kept, v: 2 }, { ...kept, day: "20261227" }, { ...kept, day: 2026.5 }, { ...kept, at: null }, { ...kept, at: Infinity },
    { ...kept, seen: [1, 2, 3] }, { ...kept, seen: [0, 0, 0, 0, 0, -1] }, { ...kept, seen: [0, 0, 0, 0, 0, 99] }, { ...kept, seen: [0, 0, 0, 0, 0, "1"] },
    { ...kept, seen: [0, 0, 0, 0, 0, NaN] }, { ...kept, seen: "000000" },
  ]) {
    assert.equal(isDays(not), false, JSON.stringify(not));
  }
});

test("the page keeps it under a name of its own, takes nothing from a record that is none, and dreams only where it may", () => {
  const page = readFileSync(new URL("../src/buddy/main.ts", import.meta.url), "utf8");
  assert.match(page, /const DREAMS = "nobi\.dreams";/);
  // Read back through the check, and written as it is.
  assert.match(page, /if \(isDays\(kept\)\) days = kept;/);
  assert.match(page, /localStorage\.setItem\(DREAMS, JSON\.stringify\(days\)\)/);
  // Paused or not to disturb (the island says "sleeping" only then), in a quiet hour or a call, beside its bubble: nothing rises over it.
  const may = /const mayDream = \(\) => ([^;]+);/.exec(page)?.[1] ?? "";
  for (const needs of ["asleep", "!gone", "!document.hidden", "!talks", "!owl.quiet", 'islandMood !== "sleeping"']) assert.ok(may.includes(needs), `a dream doesn't ask for ${needs}`);
  // Both when it nods off and when the moment has come.
  assert.equal(page.split("mayDream()").length - 1, 2);
  // Only the page that draws it on the desktop dreams: no other window names the record.
  for (const other of ["../src/island/island.ts", "../src/talk/main.ts", "../src/baykus/aim-link.ts", "../src/baykus/temper-link.ts"]) {
    assert.ok(!readFileSync(new URL(other, import.meta.url), "utf8").includes("nobi.dreams"), other);
  }
});
