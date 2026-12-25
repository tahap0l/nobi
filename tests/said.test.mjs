// What scripts and agents say on the island: which question comes up, in what order the rows stand.

import "./setup.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

import { atHand, columnsFor, filling, nextOf, questions, rowsOf, secondsLeft, shortName, unseen } from "../src/core/said.ts";

const said = (id, kind, more = {}) => ({
  id, kind, from: "deploy.sh", place: "api", title: `#${id}`, body: "", at: 0, until: 0, options: [], text: false, percent: 0, parents: [], ...more,
});
const ids = (all) => all.map((s) => s.id);

const all = [said(1, "notify"), said(2, "ask"), said(3, "progress"), said(4, "ask"), said(5, "notify"), said(6, "progress"), said(7, "ask")];

test("questions come up in the order they were asked, but for those set aside", () => {
  assert.deepEqual(ids(questions(all)), [2, 4, 7]);
  assert.equal(atHand(all, new Set()).id, 2);
  assert.equal(atHand(all, new Set([2, 4])).id, 7);
  assert.equal(atHand(all, new Set([2, 4, 7])), null, "all of them can wait");
  assert.equal(atHand([said(1, "notify")], new Set()), null);
});

test("the next question is the one after it, and after the last the first", () => {
  assert.equal(nextOf(all, 2).id, 4);
  assert.equal(nextOf(all, 7).id, 2);
  assert.equal(nextOf(all, 99).id, 2, "one that is gone meanwhile");
  assert.equal(nextOf([], 2), null);
});

test("what wants an answer stands first, then what moves, then the lines, the latest on top", () => {
  assert.deepEqual(ids(rowsOf(all)), [2, 4, 7, 6, 3, 5, 1]);
  assert.equal(filling(all).id, 6);
  assert.equal(filling([]), null);
});

test("only lines count as unseen, and only those that came after the last look", () => {
  assert.equal(unseen(all, 0), 2);
  assert.equal(unseen(all, 1), 1);
  assert.equal(unseen(all, 5), 0);
});

test("a long name keeps its beginning and its ending", () => {
  assert.equal(shortName("deploy.sh"), "deploy.sh");
  const short = shortName("clean-up-the-nightly-backups-and-report.sh");
  assert.equal(short, "clean-up-the-nig…d-report.sh");
  assert.equal(Array.from(short).length, 28);
  assert.equal(Array.from(shortName("🦉".repeat(40))).length, 28, "never within a letter");
});

test("answers get as much room as their words take", () => {
  assert.equal(columnsFor(["Frankfurt", "Paris", "Stockholm"]), "");
  assert.equal(columnsFor(["Yes", "No"]), "half");
  assert.equal(columnsFor(["Frankfurt", "Only those older than sixty days"]), "half");
  assert.equal(columnsFor(["A", "B", "Copy them to the external disk first, and delete them then"]), "wide");
  assert.equal(columnsFor([]), "");
});

test("a question says how long it still waits in its last minute alone", () => {
  const now = 1_000_000;
  assert.equal(secondsLeft(said(1, "ask", { until: now + 61_000 }), now), null);
  assert.equal(secondsLeft(said(1, "ask", { until: now + 59_200 }), now), 60);
  assert.equal(secondsLeft(said(1, "ask", { until: now - 5 }), now), 0);
});
