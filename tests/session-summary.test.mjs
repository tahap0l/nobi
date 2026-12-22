// The one-line summary of a session's last turn (src/core/session-summary.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { startTurn, noteChange, summariseTurn, hasWork, MAX_TURN_FILES } = await import("../src/core/session-summary.ts");

const counters = (tools = 0, approved = 0, denied = 0, automatic = 0, unasked = 0, deleted = 0) =>
  ({ tools, approved, denied, automatic, unasked, deleted });

test("counts only what happened since the turn began", () => {
  const turn = startTurn(counters(10, 2, 1, 4, 3, 12), 1_000);
  noteChange(turn, "/p/a.ts", 5, 2);
  noteChange(turn, "/p/b.ts", 1, 0);
  noteChange(turn, "/p/a.ts", 3, 3);
  assert.deepEqual(summariseTurn(turn, counters(17, 3, 1, 6, 8, 14), 61_000), {
    ms: 60_000,
    files: 2,
    added: 9,
    removed: 5,
    tools: 7,
    approved: 1,
    denied: 0,
    automatic: 2,
    unasked: 5,
    deleted: 2,
  });
});

test("a turn that only talked has nothing to say", () => {
  const turn = startTurn(counters(3, 1), 0);
  const sum = summariseTurn(turn, counters(3, 1), 5_000);
  assert.equal(hasWork(sum), false);
  assert.equal(hasWork({ ...sum, denied: 1 }), true);
});

test("a counter taken back and a clock that went back never go negative", () => {
  const turn = startTurn(counters(5, 2), 10_000);
  const sum = summariseTurn(turn, counters(5, 1), 9_000);
  assert.equal(sum.approved, 0);
  assert.equal(sum.ms, 0);
});

test("odd numbers from an event count as nothing", () => {
  const turn = startTurn(counters(), 0);
  noteChange(turn, "a", -4, Number.NaN);
  noteChange(turn, "a", 2.9, Infinity);
  const sum = summariseTurn(turn, counters(), 0);
  assert.deepEqual([sum.files, sum.added, sum.removed], [1, 2, 0]);
});

test("the file count stops at its cap; the lines still add up", () => {
  const turn = startTurn(counters(), 0);
  for (let i = 0; i < MAX_TURN_FILES + 20; i++) noteChange(turn, `f${i}`, 1, 0);
  noteChange(turn, "f3", 1, 0);
  const sum = summariseTurn(turn, counters(), 0);
  assert.equal(sum.files, MAX_TURN_FILES);
  assert.equal(sum.added, MAX_TURN_FILES + 21);
  assert.ok(turn.files.size <= MAX_TURN_FILES + 1);
});
