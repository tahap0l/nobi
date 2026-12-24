// Plan limits (src/core/limits.ts): a window that has reset says nothing, the
// window nearest its cap is the one named, and only what still runs comes back
// after a restart.

import { test } from "node:test";
import assert from "node:assert/strict";

import { PILL_FROM, crossed, current, fromEvent, nearest, nearestOf, planOf, restore, tone, update } from "../src/core/limits.ts";

const NOW = Date.UTC(2026, 11, 3, 12, 0, 0);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const win = (used, resetsAt, at = NOW - HOUR) => ({ used, resetsAt, at });

test("a window that has reset is gone, one still running stays", () => {
  const limits = { fiveHour: win(95, NOW - 1), sevenDay: win(40, NOW + DAY), at: NOW - HOUR };
  assert.equal(current(limits, "fiveHour", NOW), null, "its 95 % belong to the window before");
  assert.deepEqual(current(limits, "sevenDay", NOW), limits.sevenDay);
  assert.equal(current(null, "fiveHour", NOW), null);
});

test("without a reset time a reading holds for one window's length", () => {
  const five = { fiveHour: win(50, null, NOW - 4 * HOUR), sevenDay: null, at: NOW };
  assert.ok(current(five, "fiveHour", NOW));
  assert.equal(current(five, "fiveHour", NOW + 2 * HOUR), null);
  const week = { fiveHour: null, sevenDay: win(50, null, NOW - 6 * DAY), at: NOW };
  assert.ok(current(week, "sevenDay", NOW));
  assert.equal(current(week, "sevenDay", NOW + 2 * DAY), null);
});

test("the window nearest its cap is the one named, the 5-hour one on a tie", () => {
  const both = (five, week) => ({ fiveHour: win(five, NOW + HOUR), sevenDay: win(week, NOW + DAY), at: NOW });
  assert.equal(nearest(both(10, 92), NOW).key, "sevenDay");
  assert.equal(nearest(both(64, 23), NOW).key, "fiveHour");
  assert.equal(nearest(both(50, 50), NOW).key, "fiveHour");
  // A week near its cap that has reset no longer outranks a running window.
  const reset = { fiveHour: win(10, NOW + HOUR), sevenDay: win(99, NOW - 1), at: NOW };
  assert.equal(nearest(reset, NOW).key, "fiveHour");
  assert.equal(nearest({ fiveHour: null, sevenDay: null, at: NOW }, NOW), null);
  assert.equal(nearest(null, NOW), null);
});

test("meter colours and the pill's threshold", () => {
  assert.deepEqual([0, 69.9, 70, 89.9, 90, 120].map(tone), ["ok", "ok", "warm", "warm", "hot", "hot"]);
  assert.ok(PILL_FROM >= 70 && PILL_FROM < 100);
});

test("a status line window is read in percent and seconds", () => {
  const inAnHour = Math.floor((NOW + HOUR) / 1000);
  assert.deepEqual(fromEvent({ used: 64, resets_at: inAnHour }, NOW), { used: 64, resetsAt: inAnHour * 1000, at: NOW });
  assert.deepEqual(fromEvent({ used: 5, resets_at: null }, NOW), { used: 5, resetsAt: null, at: NOW });
  // Readings that can't be one.
  assert.equal(fromEvent({ used: -1, resets_at: inAnHour }, NOW), null);
  assert.equal(fromEvent({ used: 250, resets_at: inAnHour }, NOW), null);
  assert.equal(fromEvent({ used: 150, resets_at: inAnHour }, NOW).used, 150, "over the cap is still a reading");
  // A reset time in milliseconds, or one long gone: the window holds for its length instead.
  assert.equal(fromEvent({ used: 5, resets_at: NOW + HOUR }, NOW).resetsAt, null);
  assert.equal(fromEvent({ used: 5, resets_at: Math.floor((NOW - 2 * DAY) / 1000) }, NOW).resetsAt, null);
  assert.equal(fromEvent({ used: null, resets_at: 1 }, NOW), null);
  assert.equal(fromEvent({ used: "64" }, NOW), null);
  assert.equal(fromEvent({ used: Number.NaN }, NOW), null);
  assert.equal(fromEvent(undefined, NOW), null);
});

test("a report keeps what it doesn't carry while that still runs", () => {
  const prev = { fiveHour: win(40, NOW + HOUR), sevenDay: win(70, NOW + DAY), at: NOW - HOUR };
  // Neither window (an API-key session): nothing changes.
  assert.equal(update(prev, null, null, NOW), prev);
  assert.equal(update(null, null, null, NOW), null);
  const five = win(55, NOW + HOUR, NOW);
  const next = update(prev, five, null, NOW);
  assert.deepEqual(next, { fiveHour: five, sevenDay: prev.sevenDay, at: NOW });
  // A kept window that has reset in the meantime is dropped.
  const old = { fiveHour: null, sevenDay: win(70, NOW - 1), at: NOW - DAY };
  assert.equal(update(old, five, null, NOW).sevenDay, null);
});

test("saved limits come back only while they still run, and only well-formed", () => {
  const claude = (text, now) => restore(text, now).claude ?? null;
  const limits = { fiveHour: win(40, NOW + HOUR), sevenDay: win(80, NOW + DAY), at: NOW - HOUR };
  assert.deepEqual(claude(JSON.stringify(limits), NOW), limits);
  // The 5-hour window reset while Nobi was closed: the week alone comes back.
  assert.deepEqual(claude(JSON.stringify(limits), NOW + 2 * HOUR), { fiveHour: null, sevenDay: limits.sevenDay, at: limits.sevenDay.at });
  assert.equal(claude(JSON.stringify(limits), NOW + 2 * DAY), null, "both reset");
  for (const bad of [null, "", "{", "null", "42", '"x"', "[]", JSON.stringify({ fiveHour: { used: "40", resetsAt: NOW + HOUR, at: NOW } })]) {
    assert.equal(claude(bad, NOW), null, String(bad));
  }
  const negative = { fiveHour: win(-5, NOW + HOUR), sevenDay: null, at: NOW };
  assert.equal(claude(JSON.stringify(negative), NOW), null);
  // A reset time no window has: the reading holds for its length, not for ever.
  const forever = { fiveHour: win(40, NOW + 1000 * DAY), sevenDay: null, at: NOW - HOUR };
  assert.equal(claude(JSON.stringify(forever), NOW).fiveHour.resetsAt, null);
  assert.equal(claude(JSON.stringify(forever), NOW + 5 * HOUR), null);
  // A reading dated in the future (a clock set back) counts from now.
  const ahead = { fiveHour: win(40, null, NOW + DAY), sevenDay: null, at: NOW + DAY };
  assert.equal(claude(JSON.stringify(ahead), NOW).fiveHour.at, NOW);
});

test("a session that says old numbers again changes nothing", () => {
  const reset = NOW + HOUR;
  const said = (used, by, resetsAt = reset) => ({ used, resetsAt, at: NOW, by });
  const busy = update(null, said(92, "busy"), null, NOW);
  assert.equal(update(busy, said(41, "idle"), null, NOW).fiveHour.used, 92, "an idle one says what it was told an hour ago");
  assert.equal(update(busy, said(41, "idle", reset + 20_000), null, NOW).fiveHour.used, 92, "a few seconds apart is the same window");
  assert.equal(update(busy, said(94, "idle"), null, NOW).fiveHour.used, 94, "use only grows");
  assert.equal(update(busy, said(46, "busy"), null, NOW).fiveHour.used, 46, "the one that said 92 says less: a larger plan");
  // The next window has begun, and one that has ended says nothing any more.
  assert.equal(update(busy, said(3, "idle", reset + 5 * HOUR), null, NOW).fiveHour.used, 3);
  assert.equal(update(busy, said(99, "idle", reset - 5 * HOUR), null, NOW).fiveHour.used, 92);
  assert.equal(update(null, said(99, "idle", NOW - 1), null, NOW).fiveHour, null);
  // Without a reset time nobody can tell which window it was.
  assert.equal(update(busy, said(12, "idle", null), null, NOW).fiveHour.used, 92);
  assert.equal(update({ fiveHour: win(50, null), sevenDay: null, at: NOW }, said(12, "idle", null), null, NOW).fiveHour.used, 12);
});

test("over several plans the window that runs out first is named, and whose it is", () => {
  const plan = (five, week) => ({ fiveHour: win(five, NOW + HOUR), sevenDay: win(week, NOW + DAY), at: NOW });
  assert.equal(nearestOf({}, NOW), null);
  assert.deepEqual([nearestOf({ claude: plan(10, 20) }, NOW)].map((n) => [n.plan, n.key]), [["claude", "sevenDay"]]);
  assert.deepEqual([nearestOf({ claude: plan(10, 20), codex: plan(64, 3) }, NOW)].map((n) => [n.plan, n.key]), [["codex", "fiveHour"]]);
  assert.deepEqual([planOf(""), planOf("Codex"), planOf("Cursor")], ["claude", "codex", null]);
});

test("a limit that nears its end is worth a word, once at each line", () => {
  const at = (used, resetsAt = NOW + HOUR) => ({ fiveHour: win(used, resetsAt), sevenDay: null, at: NOW });
  const said = (prev, next) => crossed(prev, next, NOW).map(({ key, window }) => [key, window.used]);
  assert.deepEqual(said(at(79), at(80)), [["fiveHour", 80]]);
  assert.deepEqual(said(at(80), at(94)), []);
  assert.deepEqual(said(at(94), at(96)), [["fiveHour", 96]]);
  assert.deepEqual(said(null, at(50)), []);
  assert.deepEqual(said(null, at(97)), [["fiveHour", 97]], "first heard of when it is nearly over");
  // A new window begins at nothing, whatever the one before had come to.
  assert.deepEqual(said(at(99, NOW + 60_000), at(85, NOW + 5 * HOUR)), [["fiveHour", 85]]);
  assert.deepEqual(said(at(99), at(99)), []);
});

test("what 4.5 kept was Claude's plan; both come back since", () => {
  const plan = { fiveHour: win(40, NOW + HOUR), sevenDay: null, at: NOW - HOUR };
  assert.equal(restore(JSON.stringify(plan), NOW).claude.fiveHour.used, 40);
  const both = restore(JSON.stringify({ claude: plan, codex: { ...plan, fiveHour: win(7, NOW + HOUR) } }), NOW);
  assert.deepEqual([both.claude.fiveHour.used, both.codex.fiveHour.used], [40, 7]);
  assert.deepEqual(restore("[]", NOW).codex ?? null, null);
});
