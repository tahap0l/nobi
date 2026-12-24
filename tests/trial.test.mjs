// The setup's trial request: when the island folds after it (src/island/trial.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { Trial } = await import("../src/island/trial.ts");

const card = (sessionId) => ({ sessionId });

test("the island folds once the trial request has its answer, and once only", () => {
  const trial = new Trial();
  assert.equal(trial.leaves([]), false, "nobody has tried anything");
  assert.equal(trial.leaves([card("nobi-practice-1")]), false, "it waits for its answer");
  trial.ended("nobi-practice-1");
  assert.equal(trial.leaves([]), true);
  assert.equal(trial.leaves([]), false, "opened again, it stays open");
});

test("Rust says so before the card is gone", () => {
  const trial = new Trial();
  trial.ended("nobi-practice-1");
  assert.equal(trial.leaves([card("nobi-practice-1")]), false);
  assert.equal(trial.leaves([]), true);
});

test("the answer to an agent's own request doesn't fold it, not even to one that waited beside the trial's", () => {
  const trial = new Trial();
  assert.equal(trial.leaves([]), false, "it takes its time as ever");
  trial.ended("nobi-practice-2");
  assert.equal(trial.leaves([card("nobi-practice-2"), card("s1")]), false);
  assert.equal(trial.leaves([card("s1")]), true, "its card is gone; the island stays open for the other (collapse)");
  assert.equal(trial.leaves([]), false);
});
