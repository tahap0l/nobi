// Settings → History → Past sessions (src/settings/past.ts): nothing is looked for until it is switched on and something
// is typed, and nothing of it stays once the page is left.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { api } = await import("../src/settings/api.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { initSettings, settings } = await import("../src/settings/store.ts");
const { leavePast, loadPast, pastCard } = await import("../src/settings/past.ts");

/** Longer than a hand rests before it is looked for. */
const rests = () => new Promise((done) => setTimeout(done, 520));
const settled = () => new Promise((done) => setTimeout(done, 5));
const at = (fk) => [...pastCard(settings()).descendants()].find((e) => e.getAttribute("data-fk") === fk);
const has = (cls) => [...pastCard(settings()).descendants()].filter((e) => e.classList.contains(cls));
const types = (line) => { const box = at("pastSearch"); box.value = line; fire(box, "input"); };
const HIT = { id: 7, agent: "codex", project: "shop-web", at: 0, asked: [{ text: "the cart is off by a cent" }], place: [], files: [], others: 0, line: "", opens: false };
let did;

beforeEach(async () => {
  await setLang("en");
  setNav({ rerender() {}, go() {}, current: () => "gecmis", badges() {}, focusPage() {}, announce() {} });
  leavePast();
  did = [];
  initSettings({ ...DEFAULT_SETTINGS, pastSessions: true });
  api.pastAgents = async () => (did.push("agents"), ["claude", "codex"]);
  api.pastSearch = async (words) => (did.push(words.map(({ text }) => text).join("|")), [HIT]);
  api.pastStop = async () => void did.push("stop");
});

test("switched off, as it comes, there is the switch and nobody looks", async () => {
  assert.equal(DEFAULT_SETTINGS.pastSessions, false);
  initSettings({ ...DEFAULT_SETTINGS });
  loadPast(settings());
  await settled();
  assert.ok(at("pastSessions") && !at("pastSearch"));
  assert.deepEqual([did, has("found-mark")], [[], []]);
});

test("whose sessions there are is shown by their marks", async () => {
  loadPast(settings());
  await settled();
  assert.deepEqual(has("found-mark").map((mark) => mark.getAttribute("aria-label")), ["Claude Code", "Codex"]);
  assert.deepEqual(did, ["agents"], "nothing was typed");
});

test("words or a whole question are looked for once the hand rests", async () => {
  types("l");
  types("lo");
  await rests();
  assert.deepEqual(did.filter((it) => it !== "stop"), [], "two letters are in everything");
  types("login");
  types("login test");
  await rests();
  types("Where did we fix the login test?");
  await rests();
  assert.deepEqual(did.filter((it) => it !== "stop"), ["login|test", "login|test"]);
  assert.equal(has("found-one").length, 1);
});

test("once the page is left nothing of it is there", async () => {
  types("cart");
  await rests();
  assert.equal(has("found-one").length, 1);
  assert.equal(leavePast(), true);
  assert.equal(did.at(-1), "stop", "Rust forgets it, too");
  assert.deepEqual([has("found-one").length, at("pastSearch").value], [0, ""]);
  assert.equal(leavePast(), false);
});
