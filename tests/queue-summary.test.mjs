// The queue's one-line summary and where "go to the critical request" leads
// (src/core/queue-summary.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { queueSummary } = await import("../src/core/queue-summary.ts");

const perm = (requestId, level) => ({ kind: "permission", requestId, risk: { level } });
const other = (requestId, kind) => ({ kind, requestId, risk: { level: "critical" } });

test("LOW first, CRITICAL third: one critical, one click away", () => {
  const queue = [perm("a", "low"), perm("b", "low"), perm("c", "critical")];
  const before = queue.map((e) => e.requestId);
  assert.deepEqual(queueSummary(queue, "a"), {
    total: 3,
    level: "critical",
    count: 1,
    jump: { requestId: "c", level: "critical" },
  });
  assert.deepEqual(queue.map((e) => e.requestId), before, "the queue itself is not reordered");
});

test("two criticals: the oldest is the target; once it is answered, the next one", () => {
  const queue = [perm("a", "low"), perm("c1", "critical"), perm("h", "high"), perm("c2", "critical")];
  const s = queueSummary(queue, "a");
  assert.equal(s.count, 2);
  assert.deepEqual(s.jump, { requestId: "c1", level: "critical" });
  const after = queueSummary(queue.filter((e) => e.requestId !== "c1"), "a");
  assert.deepEqual(after.jump, { requestId: "c2", level: "critical" });
  assert.equal(after.count, 1);
});

test("HIGH is counted only when nothing critical waits", () => {
  const s = queueSummary([perm("a", "medium"), perm("h1", "high"), perm("h2", "high")], "a");
  assert.deepEqual(s, { total: 3, level: "high", count: 2, jump: { requestId: "h1", level: "high" } });
});

test("no jump from a card that is already at the top level, or when no card is open", () => {
  const queue = [perm("c1", "critical"), perm("c2", "critical"), perm("a", "low")];
  assert.equal(queueSummary(queue, "c2").jump, null);
  assert.equal(queueSummary(queue, null).jump, null);
  assert.equal(queueSummary(queue, "gone").jump, null);
  assert.equal(queueSummary(queue, null).count, 2);
});

test("a HIGH card is offered the critical one", () => {
  assert.deepEqual(queueSummary([perm("h", "high"), perm("c", "critical")], "h").jump, { requestId: "c", level: "critical" });
});

test("questions and plans count in the total, never in the risk", () => {
  const queue = [other("q", "question"), other("p", "plan"), perm("a", "low")];
  assert.deepEqual(queueSummary(queue, "a"), { total: 3, level: null, count: 0, jump: null });
  const withHigh = queueSummary([...queue, perm("h", "high")], "q");
  assert.deepEqual(withHigh, { total: 4, level: "high", count: 1, jump: { requestId: "h", level: "high" } });
});

test("an unknown or missing level is not a risk claim", () => {
  const queue = [perm("a", "low"), perm("x", "CRITICAL"), perm("y", "toString"), { kind: "permission", requestId: "z" }];
  assert.deepEqual(queueSummary(queue, "a"), { total: 4, level: null, count: 0, jump: null });
});

test("nothing risky waits: the plain summary", () => {
  assert.deepEqual(queueSummary([], null), { total: 0, level: null, count: 0, jump: null });
  assert.deepEqual(queueSummary([perm("a", "low"), perm("b", "medium")], "a"), { total: 2, level: null, count: 0, jump: null });
});
