// Those who can answer when an AI is asked, side by side (src/ui/who.ts), and the picker in the mascot's bubble
// (src/talk/who.ts): a question that waits for somebody is answered as soon as one is chosen, wherever that is.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.window ??= globalThis;
// No program is installed here whose picture could stand for anybody.
window.__TAURI_INTERNALS__ = { invoke: async (name) => (name === "app_pictures" ? {} : assert.fail(`${name} was called`)), transformCallback: () => 0 };
const { Bridge } = await import("../src/core/bridge.ts");
const { MINDS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { EVERYBODY, firstOf, whoRow } = await import("../src/ui/who.ts");
const { answererIs, chooser, instead, signIn, waitNoMore, waits } = await import("../src/talk/who.ts");
await setLang("en");

const WORDS = { own: "Your server", off: "Nobody", others: "Others" };
const tiles = (el) => el.byClass("who-one").filter((one) => !one.hidden);
const names = (el) => tiles(el).map((one) => one.byClass("who-name")[0].textContent);
const tile = (el, name) => tiles(el).find((one) => one.byClass("who-name")[0].textContent === name);
const lit = (el) => tiles(el).filter((one) => one.getAttribute("aria-pressed") === "true").map((one) => one.byClass("who-name")[0].textContent);
const marked = (el) => tiles(el).filter((one) => one.getAttribute("aria-current") === "true").map((one) => one.byClass("who-name")[0].textContent);
const sleep = (ms = 5) => new Promise((done) => setTimeout(done, ms));

// ── The row ──────────────────────────────────────────────────────────────────

test("everybody who can answer stands there once, ChatGPT first and nobody last", () => {
  assert.deepEqual([...EVERYBODY].sort(), MINDS.filter((mind) => mind !== "auto").sort());
  assert.deepEqual([EVERYBODY[0], EVERYBODY.at(-1)], ["chatgpt", "off"]);
});

test("from the start stand ChatGPT, whoever needs nothing more, and the one on show", () => {
  assert.deepEqual(firstOf([], "chatgpt"), ["chatgpt"]);
  assert.deepEqual(firstOf(["ollama", "claude"], "chatgpt"), ["chatgpt", "claude", "ollama"], "in the row's own order, whatever Rust's is");
  assert.deepEqual(firstOf(["claude"], "openai"), ["chatgpt", "claude", "openai"], "one that wants a key yet");
  assert.deepEqual(firstOf(["claude"], "off"), ["chatgpt", "claude", "off"]);
});

test("the one on show is lit, the one who answers is marked, and the rest is behind Others", () => {
  let pressed = "";
  const row = (how) => whoRow({ label: "Who answers", words: WORDS, first: ["chatgpt", "claude"], shown: "claude", answers: "chatgpt", press: (who) => (pressed = who), others: () => (pressed = "others"), ...how });
  const folded = row({ all: false });
  assert.deepEqual([names(folded), lit(folded), marked(folded)], [["ChatGPT", "Claude Code", "Others"], ["Claude Code"], ["ChatGPT"]]);
  assert.equal(folded.byClass("who-one").length, EVERYBODY.length + 1, "a search finds those behind it, too");
  fire(tile(folded, "Others"), "click");
  assert.equal(pressed, "others");
  const all = row({ all: true });
  assert.deepEqual(names(all).slice(0, 3), ["ChatGPT", "Claude Code", "Codex"], "nobody has moved");
  assert.equal(names(all).length, EVERYBODY.length);
  fire(tile(all, "Your server"), "click");
  assert.equal(pressed, "own");
  // In the bubble the others are somewhere else.
  assert.equal(row({}).byClass("who-one").length, 3);
});

// ── The picker in the bubble ─────────────────────────────────────────────────

let asked;
let mind;
let ready;
const page = document.createElement("div");
document.documentElement.append(page);

beforeEach(() => {
  waitNoMore();
  page.replaceChildren();
  asked = [];
  mind = { who: "chatgpt", name: "ChatGPT", agreed: false };
  ready = ["claude"];
  Bridge.mindReady = async () => ready.map((who) => ({ who, name: `the ${who}` }));
  Bridge.mindChoose = async (who) => {
    asked.push(`choose ${who}`);
    mind = { who, name: who, agreed: true };
  };
  Bridge.chatgptCancel = async () => void asked.push("cancel");
});

/** As main.ts does it: who answers is looked up, and told. */
const settled = () => void answererIs(mind);

async function shows(how = {}) {
  const el = chooser({ mind, settled, others: () => asked.push("others"), chosen: () => asked.push("the question goes out"), ...how });
  page.append(el);
  await sleep();
  return el;
}
const button = (el, text) => el.byTag("button").find((one) => one.textContent === text);

test("a press on somebody who is there is the yes, and the waiting question goes out once", async () => {
  const el = await shows();
  assert.deepEqual([names(el), lit(el), marked(el), waits()], [["ChatGPT", "Claude Code", "Others"], ["ChatGPT"], [], true]);
  fire(tile(el, "Claude Code"), "click");
  await sleep();
  assert.deepEqual(asked, ["choose claude", "the question goes out"]);
  settled();
  await sleep();
  assert.equal(asked.length, 2, "Rust tells of the change as well");
  assert.equal(waits(), false);
});

test("somebody chosen on the page in Settings answers it just as well", async () => {
  await shows();
  settled();
  await sleep();
  assert.deepEqual(asked, [], "something else was changed there");
  mind = { who: "anthropic", name: "Anthropic", agreed: true };
  settled();
  await sleep();
  assert.deepEqual(asked, ["the question goes out"]);
});

test("ChatGPT asks to sign in, and the question goes out after that", async () => {
  let signs;
  Bridge.chatgptSignIn = () => new Promise((yes, no) => (signs = { yes, no }));
  const el = await shows();
  fire(button(el, "Continue with ChatGPT"), "click");
  assert.ok(button(el, "Cancel"));
  // A setting is changed meanwhile: whoever signs in is not disturbed.
  settled();
  await sleep();
  assert.ok(button(el, "Cancel"));
  signs.no(new Error("OpenAI says no."));
  await sleep();
  assert.match(el.textContent, /OpenAI says no\./);
  fire(button(el, "Continue with ChatGPT"), "click");
  [mind, ready] = [{ who: "chatgpt", name: "ChatGPT", agreed: true }, ["chatgpt", "claude"]];
  signs.yes({});
  await sleep();
  assert.deepEqual(asked, ["the question goes out"]);
});

test("whoever takes somebody else in the middle of signing in has left it", async () => {
  let signs;
  Bridge.chatgptSignIn = () => new Promise((yes) => (signs = yes));
  const el = await shows();
  fire(button(el, "Continue with ChatGPT"), "click");
  fire(tile(el, "Claude Code"), "click");
  await sleep();
  signs({});
  await sleep();
  assert.deepEqual(asked, ["cancel", "choose claude", "the question goes out"]);
});

test("without a question the picker stays, and shows who it is from then on", async () => {
  mind = { who: "chatgpt", name: "ChatGPT", agreed: true };
  ready = ["chatgpt", "claude"];
  const el = await shows({ chosen: undefined });
  assert.deepEqual([lit(el), marked(el), button(el, "Continue with ChatGPT").parentNode.parentNode.hidden, waits()], [["ChatGPT"], ["ChatGPT"], true, false]);
  fire(tile(el, "Claude Code"), "click");
  await sleep();
  assert.deepEqual([lit(el), marked(el)], [["Claude Code"], ["Claude Code"]]);
  // Nobody is to be asked any more: that is seen here, too.
  mind = null;
  settled();
  await sleep();
  assert.deepEqual([lit(el), marked(el)], [["Nobody"], ["Nobody"]]);
  fire(tile(el, "Others"), "click");
  assert.deepEqual(asked, ["choose claude", "others"]);
});

test("another question takes the place of the one that waits", async () => {
  const el = await shows();
  waitNoMore();
  assert.deepEqual([el.isConnected, waits()], [false, false]);
  mind = { who: "claude", name: "Claude Code", agreed: true };
  settled();
  await sleep();
  assert.deepEqual(asked, [], "it doesn't go out behind the user's back");
});

test("where one can't for a while, the next one who can is named", async () => {
  ready = ["chatgpt", "codex", "own", "claude"];
  const can = (who) => who !== "codex";
  assert.deepEqual(await instead(["chatgpt", undefined], () => true), { who: "codex", name: "the codex" });
  assert.deepEqual(await instead(["chatgpt"], can), { who: "own", name: "the own" }, "one that reads PDFs, say");
  assert.equal(await instead(ready, () => true), undefined);
});

test("to leave the sign-in is to be asked again", async () => {
  Bridge.chatgptSignIn = () => new Promise(() => {});
  const view = document.createElement("div");
  signIn(view, () => asked.push("done"));
  fire(button(view, "Cancel"), "click");
  assert.deepEqual([asked, !!button(view, "Continue with ChatGPT")], [["cancel"], true]);
});
