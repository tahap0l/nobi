// The weekly recap (src/core/recap.ts): the week it covers is Monday to Monday
// in local time, it is due once from Monday morning on, and only a well-formed
// recap from Rust is shown.

import { test } from "node:test";
import assert from "node:assert/strict";

import { RECAP_HOUR, asRecap, busiestDay, lastWeek, recapDue, weekId } from "../src/core/recap.ts";

const local = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

test("last week is the eight local midnights from Monday to Monday", () => {
  // Thursday 3 December 2026: last week is 23–30 November.
  const starts = lastWeek(local(2026, 12, 3));
  assert.equal(starts.length, 8);
  assert.equal(weekId(starts), "2026-11-23");
  for (const [i, s] of starts.entries()) {
    const d = new Date(s);
    assert.deepEqual([d.getHours(), d.getMinutes()], [0, 0], `midnight ${i}`);
    assert.equal(d.getDay(), i === 7 ? 1 : (i + 1) % 7, `weekday ${i}`);
  }
  assert.equal(new Date(starts[7]).getDate(), 30);
  // Every day of a week names the same week before it; the next Monday moves on.
  for (let i = 0; i < 7; i++) assert.equal(weekId(lastWeek(local(2026, 11, 30 + i))), "2026-11-23", `day ${i}`);
  assert.equal(weekId(lastWeek(local(2026, 12, 6, 23, 59))), "2026-11-23", "Sunday night");
  assert.equal(weekId(lastWeek(local(2026, 12, 7, 0, 1))), "2026-11-30", "Monday");
  // Across a month and a year.
  assert.equal(weekId(lastWeek(local(2027, 1, 5))), "2026-12-28");
});

test("days of a week are 22 to 26 hours, as Rust checks", () => {
  // Weeks around the usual clock changes, wherever these tests run.
  for (const now of [local(2026, 3, 31), local(2026, 4, 1), local(2026, 10, 27), local(2026, 11, 4)]) {
    const starts = lastWeek(now);
    for (let i = 1; i < starts.length; i++) {
      const h = (starts[i] - starts[i - 1]) / 3_600_000;
      assert.ok(h >= 22 && h <= 26, `${now.toDateString()} day ${i}: ${h} h`);
    }
  }
});

test("due from Monday morning on, once a week", () => {
  const seenNone = null;
  assert.equal(recapDue(local(2026, 11, 30, RECAP_HOUR - 1, 59), seenNone), null, "Monday, too early");
  assert.equal(recapDue(local(2026, 11, 30, RECAP_HOUR, 0), seenNone), "2026-11-23");
  assert.equal(recapDue(local(2026, 12, 3, 9), seenNone), "2026-11-23", "later in the week, if missed");
  assert.equal(recapDue(local(2026, 12, 3, 6), seenNone), "2026-11-23", "the hour counts on a Monday only");
  assert.equal(recapDue(local(2026, 12, 3, 9), "2026-11-23"), null, "seen");
  assert.equal(recapDue(local(2026, 12, 7, 9), "2026-11-23"), "2026-11-30", "the next week");
});

test("the busiest day is the one with the most requests, the earliest on a tie", () => {
  const day = (allow, deny = 0, none = 0) => ({ date: "x", allow, deny, none });
  assert.equal(busiestDay([day(1), day(2, 1), day(0), day(3), day(0), day(0), day(0)]), 1);
  assert.equal(busiestDay([day(0), day(0, 0, 2), day(0), day(2), day(0), day(0), day(0)]), 1);
  assert.equal(busiestDay(Array.from({ length: 7 }, () => day(0))), null);
});

test("only a well-formed recap is taken", () => {
  const days = Array.from({ length: 7 }, (_, i) => ({ date: `2026-11-${23 + i}`, allow: i, deny: 0, none: 0 }));
  const good = {
    total: 21, allowed: 21, denied: 0, unanswered: 0, automatic: 3, serious: 1, medianMs: 4200,
    days, topProject: ["nobi", 12], topTool: ["Bash", 15],
  };
  assert.deepEqual(asRecap(good), good);
  assert.deepEqual(asRecap({ ...good, topProject: null, topTool: "Bash" }), { ...good, topProject: null, topTool: null });
  for (const bad of [null, 42, "x", { ...good, total: -1 }, { ...good, denied: "0" }, { ...good, days: days.slice(1) },
    { ...good, days: [...days.slice(1), { date: 1, allow: 0, deny: 0, none: 0 }] }, { ...good, medianMs: Number.NaN }]) {
    assert.equal(asRecap(bad), null, JSON.stringify(bad));
  }
});
