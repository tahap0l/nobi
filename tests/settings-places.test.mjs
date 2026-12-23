// Settings has one place and one name for each thing, and what leads there still does.

import { test } from "node:test";
import assert from "node:assert/strict";

import { TAB_IDS, placeOf } from "../src/settings/nav.ts";
import { PAGES } from "./settings-pages.mjs";

test("an address is a page, or one thing on it", () => {
  assert.deepEqual([...TAB_IDS].sort(), [...PAGES].sort(), "tests/settings-pages.mjs knows every page");
  assert.deepEqual(placeOf("ada"), { tab: "ada" });
  assert.deepEqual(placeOf("kartlar/islandWeatherCity"), { tab: "kartlar", fk: "islandWeatherCity" });
  assert.deepEqual(placeOf("guvenlik/cat:ssh"), { tab: "guvenlik", fk: "cat:ssh" });
  for (const nowhere of [null, "", "nope", "constructor", "/ada", "hosgeldin"]) assert.equal(placeOf(nowhere), null, String(nowhere));
});

test("the pages of older versions lead to where their settings stand now", () => {
  // Every page 4.5 had: in the documents, on the web, in the island's texts, in what a window remembers.
  const old = { genel: "genel", maskot: "maskot", ada: "ada", sesli: "sesli", claude: "ajanlar", chatgpt: "ajanlar", ajanlar: "ajanlar", prompts: "prompts" };
  Object.assign(old, { guvenlik: "guvenlik", kurallar: "kurallar", gecmis: "gecmis", bildirimler: "bildirimler", kisayollar: "kisayollar", hakkinda: "hakkinda" });
  for (const [was, is] of Object.entries(old)) assert.equal(placeOf(was)?.tab, is, was);
  assert.equal(placeOf("claude").fk, "claude");
  assert.equal(placeOf("chatgpt").fk, "codex");
});
