// What a new version brings (src/core/news.ts) is said once, after an update.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-dom.mjs");
const { markNewsSeen, newcomersOf, NEWCOMERS, NEWS, NEWS_OF, newsDue, newsFor, seenNews } = await import("../src/core/news.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const titles = (version, seen, ...how) => newsFor(version, seen, ...how).map((line) => line.title);

test("each island hears of what is new to it, once", () => {
  // As 4.6.0 to 4.6.2 kept it: without the last number.
  assert.deepEqual(titles("4.6.4", "4.6"), ["news.place", "news.tabs"]);
  assert.deepEqual(titles("4.6.8", "4.6"), titles("4.6.5", "4.6"), "whoever leaves a version out misses nothing");
  assert.deepEqual(titles("4.6.4", "4.5"), ["news.talk", "news.place", "news.tabs"], "what changes under one's hands comes first");
  assert.deepEqual(titles("4.6.4", null), titles("4.6.4", "4.5"));
  assert.deepEqual(titles("4.6.5", "4.6.4"), ["news.start", "news.left", "news.scripts"]);
  assert.deepEqual(titles("4.6.5", "4.6.3"), ["news.place", "news.start", "news.left"], "and one of what came before");
  assert.deepEqual(titles("4.6.5", "4.5"), ["news.talk", "news.start", "news.left"]);
  assert.equal(newsDue("4.6.4", "4.6.4"), false);
  assert.deepEqual(titles("4.7.0", "4.6.5"), ["news.chat", "news.proof", "news.race"]);
  assert.deepEqual(titles("4.7.0", "4.6.4"), ["news.start", "news.chat", "news.proof"], "and one of what came before");
  assert.deepEqual(titles("4.8.0", "4.7.0"), ["news.mind", "news.about"]);
  assert.deepEqual(titles("4.8.0", "4.6.5"), ["news.chat", "news.mind", "news.about"], "and one of what came before");
  assert.deepEqual(titles("4.9.0", "4.7.0"), ["news.mind", "news.round", "news.letter"], "and one of what came before");
  assert.deepEqual(titles("4.9.0", "4.8.0"), ["news.round", "news.letter", "news.friday"]);
  assert.deepEqual(titles("4.7.0", "4.6.8"), ["news.chat", "news.proof", "news.race"], "nothing of a version that isn't there yet");
  assert.equal(newsDue("4.8.0", NEWS_OF), false);
});

test("whoever spoke to Nobi hears that the commands are gone, and nobody else", () => {
  assert.deepEqual(titles("4.6.5", "4.6.4", false, true), ["news.start", "news.voice", "news.left"]);
  assert.deepEqual(titles("4.6.5", "4.5", false, true), ["news.talk", "news.start", "news.voice"]);
  assert.ok(!titles("4.6.5", null).includes("news.voice"));
});

test("the hotfix between has none of it", () => {
  assert.equal(newsDue("4.6.3", "4.6"), false);
});

test("in a Wayland session nobody is told of what the island can't do there", () => {
  const lines = newsFor("4.6.4", "4.6", true);
  assert.deepEqual(lines.map((line) => [line.title, line.text, line.asks]), [["news.place", "news.placeMenu", undefined]]);
  assert.deepEqual(titles("4.6.4", null, true), ["news.talk", "news.day", "news.place"]);
  assert.equal(newsFor("4.6.5", "4.6.4", true)[0].text, "news.startOpen", "its key is the desktop's to hear there");
});

test("nobody hears of what is not there yet, or of what another version brings", () => {
  assert.deepEqual(titles("4.6.2", null), ["news.talk", "news.day", "news.cards"]);
  assert.equal(newsDue("4.6.2", "4.6"), false);
  assert.equal(newsDue("4.5.0", null), false);
  assert.equal(newsDue("4.10.0", null), false, "that one brings its own");
  assert.equal(newsDue("4.10.0", "4.7.0"), false);
  assert.equal(newsDue("9.0.0", null), false);
});

test("the mascots are introduced to whoever hasn't met them", () => {
  assert.equal(newcomersOf(newsFor("4.6.4", null)), NEWCOMERS["4.6.0"]);
  assert.equal(newcomersOf(newsFor("4.6.4", "4.6")), null);
  for (const seen of [null, "4.6", "4.6.5"]) assert.equal(newcomersOf(newsFor("4.7.0", seen)), NEWCOMERS["4.7.0"], "the newest of them");
  assert.equal(newcomersOf(newsFor("4.8.0", "4.6.8")), NEWCOMERS["4.7.0"], "whoever left 4.7 out meets them now");
  assert.equal(newcomersOf(newsFor("4.8.0", "4.7.0")), null);
  for (const seen of [null, "4.6", "4.8.0"]) assert.equal(newcomersOf(newsFor("4.9.0", seen)), NEWCOMERS["4.9.0"]);
  for (const { who } of Object.values(NEWCOMERS)) for (const theme of who) assert.ok(theme in MASCOT_THEMES, theme);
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

test("every line has something to look at: a sign, and a picture where no new mascots stand above it", () => {
  const view = readFileSync(new URL("../src/ui/news-view.ts", import.meta.url), "utf8");
  const part = (name) => view.slice(view.indexOf(`const ${name}`), view.indexOf("};", view.indexOf(`const ${name}`)));
  for (const { of, title } of NEWS) {
    assert.ok(part("SIGNS").includes(`"${title}"`), `${title} has no sign`);
    if (!(of in NEWCOMERS)) assert.ok(part("PICTURES").includes(`"${title}"`) || part("SCENES").includes(`"${title}"`), `${title} has no picture`);
  }
  assert.equal(NEWS.find((line) => line.title === "news.mind").asks, "mind", "it is off, and a press leads to where it is switched on");
});
