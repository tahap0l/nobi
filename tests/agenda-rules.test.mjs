// When a note reminds, waits and what an answer makes of it (src/core/agenda-rules.ts), and on which
// days one that comes again falls (src/core/repeat.ts). Rust is held to the same cases.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answered, carried, fresh, momentOf, rings, waits } from "../src/core/agenda-rules.ts";
import { inOrder } from "../src/core/coming.ts";
import { fallsOn, lastUntil, nextAfter, ruleOf } from "../src/core/repeat.ts";

const cases = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8")).cases;
const byId = (items) => [...items].sort((a, b) => (a.id < b.id ? -1 : 1));

test("a rule falls on the days a calendar gives it", () => {
  for (const { repeat, after, next } of cases("repeats.json")) {
    assert.equal(nextAfter(repeat, after), next, JSON.stringify([repeat, after]));
    assert.ok(fallsOn(repeat, next), JSON.stringify([repeat, next]));
  }
});

test("a series nobody ticked stands on its latest day", () => {
  const rule = { every: "week", on: [1, 4], since: "2026-12-07" };
  assert.equal(lastUntil(rule, "2026-12-23", "2026-12-07"), "2026-12-21");
  assert.equal(lastUntil(rule, "2026-12-23", "2026-12-21"), null, "it stands there already");
});

test("a rule so rare that it never comes again has no next day", () => {
  assert.equal(nextAfter({ every: "year", n: 30, since: "2026-12-07" }, "2026-12-07"), null);
});

test("what was read from a line is kept in as few words as it takes", () => {
  assert.deepEqual(ruleOf({ every: "week", n: 1, on: [1] }, "2026-12-28"), { every: "week", on: [1], since: "2026-12-28" });
  assert.deepEqual(ruleOf({ every: "day", n: 3 }, "2026-12-24"), { every: "day", n: 3, since: "2026-12-24" });
});

test("a note reminds and waits as Rust says", () => {
  for (const { why, item, now, rings: at, waits: still } of cases("agenda-rings.json")) {
    assert.equal(rings(item), at, why);
    assert.equal(waits(item, now), still, why);
  }
});

test("an answer does what Rust does with it", () => {
  for (const { why, items, id, answer, now, gives } of cases("agenda-answers.json")) {
    const before = JSON.stringify(items);
    const got = answer ? answered(items, id, /^\d+$/.test(answer) ? Number(answer) : answer, now) : carried(items, now);
    assert.deepEqual(byId(got), byId(gives), why);
    assert.equal(JSON.stringify(items), before, `${why}: the list it was given is left alone`);
  }
});

test("a moment is what the clock on the wall shows", () => {
  assert.equal(momentOf(new Date(2026, 11, 3, 9, 5, 59)), "2026-12-03 09:05");
});

test("a note put at a time that has gone by doesn't remind, and one too near to come early reminds on time", () => {
  const note = (more) => ({ id: "a", text: "x", date: "2026-12-23", time: "15:00", done: false, ...more });
  assert.deepEqual(fresh(note(), "2026-12-23 14:20"), note());
  assert.deepEqual(fresh(note({ time: "09:00" }), "2026-12-23 14:20"), note({ time: "09:00", seen: "2026-12-23 09:00" }));
  assert.deepEqual(fresh(note({ early: 60 }), "2026-12-23 14:20"), note({ early: 60, later: "2026-12-23 15:00" }));
  assert.deepEqual(fresh(note({ time: null }), "2026-12-23 14:20"), note({ time: null }));
});

test("the two rows that are seen are the next two things", () => {
  const note = (id, time, more) => ({ id, text: id, date: "2026-12-23", time, done: false, ...more });
  const ids = (items, day, now) => inOrder(items, day, now).map((i) => i.id);
  const seen = { seen: "2026-12-23 09:00" };
  const today = [
    note("gone", "09:00", seen), note("done", "08:00", { done: true }), note("bread", null), note("gym", "19:00"), note("call", "15:00"),
    note("starred", null, { star: true }), note("rang first", "13:00"), note("rang last", "14:10"),
    note("night train", "00:10", { date: "2026-12-24", early: 595 }),
  ];
  assert.deepEqual(ids(today, "2026-12-23", "2026-12-23 14:20"), ["night train", "rang last", "rang first", "starred", "call", "gym", "bread", "gone", "done"]);
  const off = note("put off", "14:00", { later: "2026-12-23 14:30" });
  assert.deepEqual(ids([note("gone", "13:00", { seen: "2026-12-23 13:00" }), note("call", "15:00"), off], "2026-12-23", "2026-12-23 14:20"), ["put off", "call", "gone"], "by the moment it was put off to");
  assert.deepEqual(ids([note("b", null), note("a", "09:00")], "2026-12-22", "2026-12-23 14:20"), ["a", "b"], "on another day the clock says nothing");
  const daily = note("vitamins", "09:00", { repeat: { every: "day", since: "2026-12-01" } });
  assert.deepEqual(ids([note("early", "08:00", { date: "2026-12-25" }), daily], "2026-12-25", "2026-12-23 14:20"), ["early", "vitamins"], "it waits today, not on Friday");
});
