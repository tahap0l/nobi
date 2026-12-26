// What a mascot feels like doing next (src/baykus/whims.ts): never the same thing twice in a row, its own things
// more often than everybody's, and by the hour of the day.

import { test } from "node:test";
import assert from "node:assert/strict";

const { Whims, drowsy, leaning } = await import("../src/baykus/whims.ts");

/** Numbers from 0 to 1 that are the same for the same seed. */
function numbers(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const things = (n, weight = 1) => Array.from({ length: n }, (_, i) => ({ name: `t${i}`, weight }));
const picks = (whims, choices, n, hour = 12) => Array.from({ length: n }, () => whims.pick(choices, hour));
const count = (list) => list.reduce((all, name) => ((all[name] = (all[name] ?? 0) + 1), all), {});

test("never the same thing twice in a row, however few there are to choose from", () => {
  for (const n of [2, 3, 4, 5, 9, 20]) {
    const done = picks(new Whims(numbers(n)), things(n), 3000);
    for (let i = 1; i < done.length; i++) assert.notEqual(done[i], done[i - 1], `${n} things, turn ${i}`);
  }
});

test("with enough to choose from, nothing of the last three turns comes again", () => {
  const done = picks(new Whims(numbers(7)), things(9), 3000);
  for (let i = 3; i < done.length; i++) assert.ok(!done.slice(i - 3, i).includes(done[i]), `turn ${i}: ${done.slice(i - 3, i + 1)}`);
});

test("few things do not come in turn like a clock", () => {
  for (const n of [3, 4, 5]) {
    const done = picks(new Whims(numbers(11)), things(n), 600);
    const pairs = new Set(done.slice(1).map((name, i) => `${done[i]}>${name}`));
    assert.ok(pairs.size > n, `${n} things: only ${pairs.size} ways from one to the next`);
  }
});

test("everything comes, and what weighs three times as much comes about three times as often", () => {
  const choices = [...things(12), { name: "own1", weight: 3 }, { name: "own2", weight: 3 }, { name: "own3", weight: 3 }];
  const seen = count(picks(new Whims(numbers(3)), choices, 6000));
  for (const { name } of choices) assert.ok(seen[name] > 60, `${name} came ${seen[name] ?? 0} times`);
  const [own, other] = [seen.own1 + seen.own2 + seen.own3, 6000 - seen.own1 - seen.own2 - seen.own3];
  const ratio = own / 3 / (other / 12);
  assert.ok(ratio > 2 && ratio < 3.6, `its own things come ${ratio.toFixed(2)} times as often`);
});

test("nothing is left waiting for long: what is overdue comes before anything else", () => {
  const choices = [...things(12), { name: "own1", weight: 3 }, { name: "own2", weight: 3 }, { name: "own3", weight: 3 }];
  for (const seed of [1, 2, 3, 4, 5]) {
    const done = picks(new Whims(numbers(seed)), choices, 6000);
    const longest = {};
    const since = {};
    done.forEach((name, i) => {
      longest[name] = Math.max(longest[name] ?? 0, i - (since[name] ?? 0));
      since[name] = i;
    });
    // By its weight alone its own thing comes every seventh turn, and stays away for fifty now and then.
    for (const own of ["own1", "own2", "own3"]) assert.ok(longest[own] <= 36, `seed ${seed}: ${own} stayed away for ${longest[own]} turns`);
    for (const { name } of things(12)) assert.ok(longest[name] <= 110, `seed ${seed}: ${name} stayed away for ${longest[name]} turns`);
  }
  // From the first turn on: all three of its own within a few dozen.
  for (const seed of [6, 7, 8, 9, 10, 11, 12, 13]) {
    const first = picks(new Whims(numbers(seed)), choices, 34);
    for (const own of ["own1", "own2", "own3"]) assert.ok(first.includes(own), `seed ${seed}: no ${own} in the first 34`);
  }
});

test("what it owes comes first, each once, and then the day goes on like any other", () => {
  const choices = [...things(12), { name: "own1", weight: 3 }, { name: "own2", weight: 3 }, { name: "own3", weight: 3 }];
  const orders = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const whims = new Whims(numbers(seed));
    whims.owes(["own1", "own2", "own3"]);
    const first = picks(whims, choices, 3);
    assert.deepEqual([...first].sort(), ["own1", "own2", "own3"], `seed ${seed}: ${first}`);
    orders.add(first.join(" "));
    const then = count(picks(whims, choices, 600));
    assert.ok(Object.keys(then).length === choices.length, `seed ${seed}: after that it does ${Object.keys(then).length} things`);
  }
  assert.ok(orders.size >= 4, `always in the same order: ${[...orders]}`);
});

test("one thing alone is done again, and nothing at all is nothing", () => {
  const whims = new Whims(numbers(1));
  assert.deepEqual(picks(whims, things(1), 3), ["t0", "t0", "t0"]);
  assert.equal(whims.pick([], 12), null);
});

test("what it was asked to do is not what it does next of its own accord", () => {
  const whims = new Whims(numbers(5));
  for (let i = 0; i < 300; i++) {
    whims.did("t1");
    assert.notEqual(whims.pick(things(2), 12), "t1");
  }
});

test("the same seed is the same day, another seed another", () => {
  const day = (seed) => picks(new Whims(numbers(seed)), things(15), 80).join(" ");
  assert.equal(day(42), day(42));
  assert.notEqual(day(42), day(43));
});

test("at night it yawns rather than hops, and takes its time", () => {
  const choices = [{ name: "yawn", weight: 1, suits: "sleepy" }, { name: "hop", weight: 1, suits: "lively" }, ...things(6)];
  const at = (hour) => count(picks(new Whims(numbers(9)), choices, 4000, hour));
  const [noon, night, morning] = [at(13), at(2), at(7)];
  assert.ok(night.yawn > 2 * noon.yawn, `yawns: ${night.yawn} at night, ${noon.yawn} at noon`);
  assert.ok(night.hop < 0.6 * noon.hop, `hops: ${night.hop} at night, ${noon.hop} at noon`);
  assert.ok(morning.yawn > 1.4 * noon.yawn && morning.yawn < night.yawn, "early in the morning it is in between");
  assert.ok(night.hop > 0, "but it is not forbidden");
  for (let hour = 0; hour < 24; hour++) {
    const lean = leaning(hour);
    assert.ok(lean.sleepy > 0 && lean.lively > 0 && drowsy(hour) >= 1, `hour ${hour}`);
  }
  assert.ok(drowsy(3) > drowsy(15));
});
