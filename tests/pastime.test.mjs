// What the mascot does with its own hands: the hat it knits while the user focuses, and the umbrella.

import { test } from "node:test";
import assert from "node:assert/strict";

import { YARNS, dip, untilDip } from "../src/baykus/pastimes.ts";
import { Wardrobe, wornToday } from "../src/core/outfit.ts";
import { asTold, asWord, doneOf, hatOn, hatsBy, knits, nextYarn, ofWord } from "../src/core/pastime.ts";

const MINUTE = 60_000;
const NOON = new Date(2026, 11, 23, 12);
const KNITTED = { hats: 7, month: 202612, yarn: 3, day: 20261223 };

test("the hat grows with the run, however that is paused or made longer", () => {
  const piece = { from: 0, until: 25 * MINUTE, yarn: 1 };
  assert.equal(doneOf(piece, 0), 0);
  assert.equal(doneOf(piece, 10 * MINUTE), 0.4);
  assert.equal(doneOf(piece, 40 * MINUTE), 1, "no more than a hat");
  // Paused for ten minutes, then five more: both ends move on, or only the second.
  assert.equal(doneOf({ ...piece, from: 10 * MINUTE, until: 35 * MINUTE }, 20 * MINUTE), 0.4);
  assert.equal(doneOf({ ...piece, until: 30 * MINUTE }, 15 * MINUTE), 0.5);
});

test("from its knitting it looks up for what needs the user, and for nothing else", () => {
  for (const mood of ["working", "thinking", "sleeping", "finished"]) assert.equal(knits(mood, true), "idle", mood);
  for (const mood of ["approval", "danger", "question", "error", "listening"]) assert.equal(knits(mood, true), mood);
  assert.equal(knits("finished", false), "finished", "who wants to hear of it sees it, too");
});

test("the island's nodding off is none of the mascot's business, the user's wish for quiet is", () => {
  assert.equal(asTold("sleeping", true), "idle", "it has two calm minutes of its own");
  assert.equal(asTold("sleeping", false), "sleeping", "paused, or not to be disturbed");
  for (const mood of ["idle", "working", "thinking", "approval", "danger", "question", "error", "finished", "listening"]) {
    for (const onWatch of [true, false]) assert.equal(asTold(mood, onWatch), mood);
  }
});

test("what it made is counted by the month and worn for the day", () => {
  assert.equal(hatsBy(KNITTED, NOON), 7);
  assert.equal(hatsBy(KNITTED, new Date(2027, 0, 1)), 0);
  assert.equal(hatOn(KNITTED, NOON), 3);
  assert.equal(hatOn(KNITTED, new Date(2026, 11, 24, 0, 1)), null, "midnight is over");
  assert.equal(hatOn({ ...KNITTED, day: 0 }, NOON), null, "taken off");
});

test("today's hat goes before what was chosen, but never on one that is to wear nothing", () => {
  assert.deepEqual(wornToday("crown", KNITTED, NOON), ["beanie", 3]);
  assert.deepEqual(wornToday("none", KNITTED, NOON), [null, null]);
  assert.deepEqual(wornToday("crown", { ...KNITTED, day: 20261222 }, NOON), ["crown", null]);
  assert.deepEqual(wornToday("crown", undefined, NOON), ["crown", null]);
});

test("another yarn is put on anew, the same one stays", () => {
  const today = new Date();
  const day = (today.getFullYear() * 100 + today.getMonth() + 1) * 100 + today.getDate();
  const worn = [];
  const wardrobe = new Wardrobe((outfit, yarn) => worn.push([outfit, yarn]));
  for (const yarn of [1, 1, 2]) wardrobe.choose("beanie", { hats: 1, month: 0, yarn, day });
  wardrobe.choose("beanie", { hats: 1, month: 0, yarn: 2, day: 0 });
  assert.deepEqual(worn, [["beanie", 1], ["beanie", 2], ["beanie", null]]);
});

test("every hat is of another yarn than the one before", () => {
  let k = { hats: 0, month: 0, yarn: 0, day: 0 };
  const seen = [];
  for (let i = 0; i < YARNS.length; i++) {
    k = { ...k, yarn: nextYarn(k) };
    seen.push(k.yarn % YARNS.length);
  }
  assert.equal(new Set(seen).size, YARNS.length);
  assert.equal(nextYarn(undefined), 1, "settings from before");
});

test("the mascot on the desktop is told in a word, and takes nothing else for one", () => {
  const piece = { from: 1766500000000, until: 1766501500000, yarn: 12 };
  for (const p of [null, "umbrella", piece]) assert.deepEqual(ofWord(asWord(p)), p);
  assert.ok(asWord(piece).length <= 64, "buddy.rs passes on no more");
  for (const other of ["", "knit", "knit 1 2", "knit 1 2 x", "read"]) assert.equal(ofWord(other), null, other);
});

test("the needles move for a moment every two seconds, and rest in between", () => {
  let moves = 0;
  for (let t = 0; t < 20; t += 0.05) {
    if (dip(t) !== 0) moves++;
    else if (untilDip(t) > 0) assert.ok(dip(t + untilDip(t) + 0.1) !== 0, `after ${t.toFixed(2)} s`);
  }
  assert.ok(moves > 40 && moves < 100, `${moves} of 400 drawings`);
});
