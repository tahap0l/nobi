// What a new version brings (src/core/news.ts) is said once, after an update.

import { test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { markNewsSeen, NEWCOMERS, NEWS, NEWS_OF, newsDue, seenNews } = await import("../src/core/news.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

test("the news are about one version, and are told once", () => {
  assert.equal(newsDue(`${NEWS_OF}.0`, null), true);
  assert.equal(newsDue(`${NEWS_OF}.3`, "4.5"), true);
  assert.equal(newsDue(`${NEWS_OF}.1`, NEWS_OF), false);
  assert.equal(newsDue("4.5.0", null), false, "not yet");
  assert.equal(newsDue("9.0.0", null), false, "that one brings its own");
});

test("without storage they stay away: they would come at every start", () => {
  const was = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => assert.fail("off") });
  try {
    assert.equal(newsDue(`${NEWS_OF}.0`, seenNews()), false);
    markNewsSeen();
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: was, writable: true });
  }
});

test("who is new is somebody there is, and three lines are enough", () => {
  for (const theme of NEWCOMERS) assert.ok(theme in MASCOT_THEMES, theme);
  assert.equal(NEWS.length, 3);
});
