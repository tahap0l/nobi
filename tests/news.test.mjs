// What a new version brings (src/core/news.ts) is said once, after an update.

import { test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { markNewsSeen, meetsNewcomers, NEWCOMERS, NEWS, NEWS_OF, newsDue, newsFor, seenNews } = await import("../src/core/news.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const titles = (version, seen) => newsFor(version, seen).map((line) => line.title);

test("each island hears of what is new to it, once", () => {
  // As 4.6.0 to 4.6.2 kept it: without the last number.
  assert.deepEqual(titles("4.6.5", "4.6"), ["news.place", "news.tabs"]);
  assert.deepEqual(titles("4.6.9", "4.6"), ["news.place", "news.tabs"], "whoever leaves a version out misses nothing");
  assert.deepEqual(titles("4.6.5", "4.5"), ["news.talk", "news.place", "news.tabs"], "what changes under one's hands comes first");
  assert.deepEqual(titles("4.6.5", null), titles("4.6.5", "4.5"));
  assert.equal(newsDue("4.6.5", NEWS_OF), false);
  assert.equal(newsDue("4.6.9", NEWS_OF), false);
});

test("the hotfixes between have none of it", () => {
  for (const version of ["4.6.3", "4.6.4"]) assert.equal(newsDue(version, "4.6"), false, version);
});

test("in a Wayland session nobody is told of what the island can't do there", () => {
  const lines = newsFor("4.6.5", "4.6", true);
  assert.deepEqual(lines.map((line) => [line.title, line.text, line.asks]), [["news.place", "news.placeMenu", undefined]]);
  assert.deepEqual(newsFor("4.6.5", null, true).map((line) => line.title), ["news.talk", "news.day", "news.place"]);
});

test("nobody hears of what is not there yet, or of what another version brings", () => {
  assert.deepEqual(titles("4.6.2", null), ["news.talk", "news.day", "news.cards"]);
  assert.equal(newsDue("4.6.2", "4.6"), false);
  assert.equal(newsDue("4.5.0", null), false);
  assert.equal(newsDue("4.7.0", null), false, "that one brings its own");
  assert.equal(newsDue("9.0.0", null), false);
});

test("the mascots are introduced to whoever hasn't met them", () => {
  assert.equal(meetsNewcomers(newsFor("4.6.5", null)), true);
  assert.equal(meetsNewcomers(newsFor("4.6.5", "4.6")), false);
  for (const theme of NEWCOMERS) assert.ok(theme in MASCOT_THEMES, theme);
});

test("without storage they stay away: they would come at every start", () => {
  const was = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => assert.fail("off") });
  try {
    assert.equal(newsDue(NEWS_OF, seenNews()), false);
    markNewsSeen();
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: was, writable: true });
  }
});

test("the newest version with news has a line, and three beside each other are enough", () => {
  assert.equal(NEWS.at(-1).of, NEWS_OF);
  for (const seen of [null, "4.5", "4.6", "4.6.2"]) assert.ok(newsFor(NEWS_OF, seen).length <= 3);
});
