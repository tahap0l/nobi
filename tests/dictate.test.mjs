// Speaking instead of typing: a box's microphone on the island (src/ui/dictate.ts), the bubble that records
// (src/talk/dictate.ts), and who listens (src/settings/dictate-card.ts). What is said lands in the box and is
// never sent by itself.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.CSS ??= { escape: String };
// Nothing here has the keyboard.
globalThis.HTMLElement ??= class {};
document.querySelector ??= () => null;
const { Bridge } = await import("../src/core/bridge.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { State } = await import("../src/core/state.ts");
const { setLang, setPlatform } = await import("../src/i18n/core.ts");
const { dictateButton, dictated, dictates, keyAt, withSaid } = await import("../src/ui/dictate.ts");
const { buildTell } = await import("../src/ui/tell.ts");
const { dictating, inBase64, LINE, listen } = await import("../src/talk/dictate.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { initSettings, settings } = await import("../src/settings/store.ts");
const { dictateCard, hearsDictation, listensNow } = await import("../src/settings/dictate-card.ts");

/** What Rust was asked for, in order. */
let asked;
/** What it answers to a press: who listens, or a word for why nobody does. */
let begins;

beforeEach(() => {
  setLang("en");
  setPlatform("windows");
  asked = [];
  begins = async () => ({ by: "openai", id: 5 });
  Bridge.dictateBegin = async (into) => (asked.push(`begin ${into}`), begins());
  Bridge.dictateEnd = async (id, keep) => void asked.push(`end ${id} ${keep}`);
  Bridge.dictateHeard = async (id, sound, kind) => void asked.push(`heard ${id} ${kind} ${sound}`);
  Bridge.dictateAt = async (into) => void asked.push(`at ${into || "-"}`);
  Bridge.openSettingsWindow = async (tab) => void asked.push(`settings ${tab}`);
});

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const byFk = (el, fk) => [...el.descendants()].find((e) => e.getAttribute("data-fk") === fk);

// ── A box of the island's ─────────────────────────────────────────────────────

test("what was said goes where the cursor stands, a word beside the one before it", () => {
  assert.deepEqual(withSaid("", 0, 0, " call the notary "), { value: "call the notary", at: 15 });
  assert.deepEqual(withSaid("Note:", 5, 5, "call the notary"), { value: "Note: call the notary", at: 21 });
  assert.deepEqual(withSaid("Note: ", 6, 6, "call"), { value: "Note: call", at: 10 });
  assert.deepEqual(withSaid("fix tests", 3, 3, "the"), { value: "fix the tests", at: 7 });
  // What was marked is said over.
  assert.deepEqual(withSaid("fix the tests", 4, 7, "all"), { value: "fix all tests", at: 7 });
});

/** A message box on a session's page, standing in the document, with what it would send. */
function tellBox() {
  const sent = [];
  const tell = buildTell({ tell: async (id, text) => (sent.push(text), true), untell() {}, looksForTheWay() {}, openSettings() {} });
  document.documentElement.append(tell.el);
  tell.sync({ id: "s1", name: "shop-web", agent: "", hears: true, parents: [], state: "working", draft: "", told: [], over: false, files: [], going: [], shut: null });
  const [box] = tell.el.byTag("textarea");
  const mic = tell.el.byClass("dictate")[0];
  return { tell, box, mic, sent };
}

test("a press has the bubble record for that box, a second one ends it, and the words land in the box unsent", async () => {
  const { box, mic, sent } = tellBox();
  box.value = "Before you go on:";
  box.setSelectionRange(17, 17);
  fire(mic, "click");
  await wait();
  assert.deepEqual(asked, ["begin tell"]);
  assert.equal(mic.getAttribute("aria-pressed"), "true", "it shows that somebody listens");
  fire(mic, "click");
  await wait();
  assert.deepEqual(asked, ["begin tell", "end 5 true"]);
  dictated({ id: 5, into: "tell", text: "run the tests first", why: "" });
  assert.equal(box.value, "Before you go on: run the tests first");
  assert.equal(mic.getAttribute("aria-pressed"), "false");
  assert.deepEqual(sent, [], "nothing goes to the agent before the user sends it");
  // Words for another dictation, or another box, are not this one's.
  dictated({ id: 9, into: "tell", text: "rm -rf", why: "" });
  dictated({ id: 5, into: "note", text: "rm -rf", why: "" });
  assert.equal(box.value, "Before you go on: run the tests first");
});

test("the text is the box's like any typed one: its draft keeps it, and its length has an end", async () => {
  const { tell, box, mic } = tellBox();
  const session = { id: "s2", name: "shop-web", agent: "", hears: true, parents: [], state: "working", draft: "", told: [], over: false, files: [], going: [], shut: null };
  tell.sync(session);
  fire(mic, "click");
  await wait();
  dictated({ id: 5, into: "tell", text: "x".repeat(5_000), why: "" });
  assert.equal(box.value.length, 4_000, "no longer than a message may be");
  assert.equal(session.draft, box.value, "the session's page keeps it as it keeps what is typed");
});

test("the system's own dictation types by itself: nothing is recorded, and nothing waited for", async () => {
  const { box, mic } = tellBox();
  begins = async () => ({ by: "system", id: 0 });
  fire(mic, "click");
  await wait();
  assert.equal(mic.getAttribute("aria-pressed"), "true");
  // It types: the box's own listeners hear it, and a second press asks the system again.
  fire(mic, "click");
  await wait();
  assert.deepEqual(asked, ["begin tell", "begin tell"], "no dictation of Nobi's own to end");
  assert.equal(box.value, "");
});

test("OpenAI without a key leads to where the key is kept, and listens to nothing", async () => {
  const { mic } = tellBox();
  begins = async () => {
    throw new Error("key");
  };
  fire(mic, "click");
  await wait();
  assert.deepEqual(asked, ["begin tell", "settings yapayzeka/mind-openai"]);
  assert.equal(mic.getAttribute("aria-pressed"), "false");
  // What the system says of its own dictation is shown as it says it.
  begins = async () => {
    throw new Error("Turn on Dictation in System Settings → Keyboard, then try again.");
  };
  fire(mic, "click");
  await wait();
  assert.match(mic.title, /Turn on Dictation/);
});

test("the shortcut dictates into the box that has the keyboard", async () => {
  const { box } = tellBox();
  fire(box, "focus");
  fire(box, "blur");
  assert.deepEqual(asked, ["at tell", "at -"]);
  keyAt("tell");
  await wait();
  assert.equal(asked.at(-1), "begin tell");
});

test("Escape lets go of what the bubble records for the box, and of nothing else", async () => {
  const { box, mic } = tellBox();
  const stopped = [];
  const escape = () => fire(box, "keydown", { key: "Escape", preventDefault: () => stopped.push("default"), stopImmediatePropagation: () => stopped.push("others") });
  escape();
  assert.deepEqual([asked, stopped], [[], []], "nothing is recorded: the key is the island's");
  box.value = "run the";
  fire(mic, "click");
  await wait();
  escape();
  assert.deepEqual([asked.at(-1), stopped], ["end 5 false", ["default", "others"]]);
  dictated({ id: 5, into: "tell", text: "", why: "" });
  assert.equal(box.value, "run the", "what was typed stays");
  escape();
  assert.equal(stopped.length, 2, "and the next Escape is the island's again");
});

test("where nobody can listen there is no microphone in the box", () => {
  setPlatform("linux");
  assert.equal(dictates(), false);
  const box = document.createElement("textarea");
  const button = dictateButton(box, "ask");
  assert.equal(button.el.hidden, true);
  setPlatform("macos");
  button.place();
  assert.equal(button.el.hidden, false, "known once Nobi has started");
});

// ── The bubble, which records ─────────────────────────────────────────────────

/** The bubble's part, with a recorder that records nothing. */
function bubble(ear = {}) {
  const came = { wrote: [], failed: [], records: [], left: 0, dropped: 0, stopped: 0 };
  const open = async () => ({
    level: () => 0.5,
    drop: () => void came.dropped++,
    stop: async () => (came.stopped++, { sound: new Blob(["sound"]), kind: "audio/webm;codecs=opus" }),
    ...ear,
  });
  const talk = dictating({
    write: (text) => void came.wrote.push(text),
    records: (on) => void came.records.push(on),
    focus() {},
    failed: (text, key) => void came.failed.push([text, key]),
    leave: () => void came.left++,
  }, open);
  return { talk, came };
}

test("the line's microphone records until it is pressed again, and the words are written into the line", async () => {
  const { talk, came } = bubble();
  fire(talk.button, "click");
  await wait();
  assert.deepEqual([asked, talk.on(), talk.bar.hidden, came.records], [[`begin ${LINE}`], true, false, [true]]);
  assert.equal(talk.bar.byTag("span")[0].textContent, "Listening", "it says so all the while");
  fire(talk.button, "click");
  await wait(20);
  assert.equal(asked.at(-1), `heard 5 audio/webm;codecs=opus ${btoa("sound")}`);
  assert.equal(talk.bar.byTag("span")[0].textContent, "Writing it down…");
  talk.done({ id: 5, into: LINE, text: "remind me at eight", why: "" });
  assert.deepEqual([came.wrote, talk.on(), came.records, came.left], [["remind me at eight"], false, [true, false], 0]);
  talk.drop();
});

test("for a box of the island's it records, writes nothing itself, and goes again", async () => {
  const { talk, came } = bubble();
  talk.hears(8);
  await wait();
  assert.deepEqual([talk.on(), asked, came.records], [true, [], []], "Rust has begun it: the bubble asks for nothing, and keeps its line");
  talk.stop(7, true);
  assert.equal(came.stopped, 0, "another dictation's end is not this one's");
  talk.stop(8, true);
  await wait(20);
  assert.match(asked.at(-1), /^heard 8 /);
  talk.done({ id: 8, into: "tell", text: "run the tests", why: "" });
  assert.deepEqual([came.wrote, came.left, talk.on()], [[], 1, false], "the words are the island's box's");
});

test("let go of without keeping, nothing of it goes anywhere", async () => {
  const { talk, came } = bubble();
  talk.hears(8);
  await wait();
  talk.stop(8, false);
  await wait(20);
  assert.deepEqual([came.dropped, came.stopped, talk.on()], [1, 0, false]);
  assert.ok(!asked.some((a) => a.startsWith("heard")), "the sound is thrown away here");
  // The bubble closes in the middle of one: the same.
  const other = bubble();
  fire(other.talk.button, "click");
  await wait();
  other.talk.drop();
  assert.deepEqual([other.came.dropped, other.talk.on(), asked.at(-1)], [1, false, "end 5 false"]);
});

test("Escape in the bubble throws away what is being recorded; once it is written down there is nothing to take back", async () => {
  const { talk, came } = bubble();
  talk.hears(8);
  await wait();
  talk.cancel();
  assert.deepEqual([came.dropped, came.stopped, came.left, talk.on(), asked.at(-1)], [1, 0, 1, false, "end 8 false"]);
  fire(talk.button, "click");
  await wait();
  fire(talk.button, "click");
  await wait(20);
  talk.cancel();
  assert.equal(talk.on(), true, "Rust has the sound already");
  talk.done({ id: 5, into: LINE, text: "kept", why: "" });
  assert.deepEqual(came.wrote, ["kept"]);
});

test("what went wrong is said in a sentence: no microphone, no key, nobody reached", async () => {
  const none = bubble();
  const failing = dictating({ write() {}, records() {}, focus() {}, failed: (text, key) => void none.came.failed.push([text, key]), leave() {} }, async () => {
    throw new Error("mic-denied");
  });
  fire(failing.button, "click");
  await wait(20);
  assert.deepEqual(none.came.failed, [["I'm not allowed to use the microphone.", false]]);
  assert.equal(asked.at(-1), "end 5 false", "Rust is told that nothing is recorded");
  begins = async () => {
    throw new Error("key");
  };
  const { talk, came } = bubble();
  fire(talk.button, "click");
  await wait();
  assert.deepEqual(came.failed, [["This takes an OpenAI key.", true]]);
  begins = async () => ({ by: "openai", id: 6 });
  fire(talk.button, "click");
  await wait();
  fire(talk.button, "click");
  await wait(20);
  talk.done({ id: 6, into: LINE, text: "", why: "offline" });
  assert.deepEqual(came.failed.at(-1), ["I can't reach OpenAI. Check your connection.", false]);
  talk.done({ id: 6, into: LINE, text: "late words", why: "" });
  assert.deepEqual(came.wrote, [], "what comes after the end is nobody's");
});

test("one that is being written down keeps its words while the next is recorded, and the sign of that stays", async () => {
  const { talk, came } = bubble();
  fire(talk.button, "click");
  await wait();
  fire(talk.button, "click");
  await wait(20);
  assert.match(asked.at(-1), /^heard 5 /);
  // The island's box asks before the words of the line have come.
  talk.hears(9);
  await wait();
  assert.deepEqual([talk.on(), talk.bar.hidden, came.records], [true, false, [true, false]], "the line is back, and it records for the box");
  assert.equal(talk.bar.byTag("span")[0].textContent, "Listening");
  talk.done({ id: 5, into: LINE, text: "first sentence", why: "" });
  assert.deepEqual([came.wrote, talk.on(), talk.bar.hidden, came.left], [["first sentence"], true, false, 0]);
  // What went wrong with the one before is not said over the one that records.
  talk.done({ id: 5, into: LINE, text: "again", why: "" });
  assert.deepEqual(came.wrote, ["first sentence"], "and it comes once");
  talk.stop(9, true);
  await wait(20);
  talk.done({ id: 9, into: "tell", text: "second", why: "" });
  assert.deepEqual([came.wrote, came.left, talk.on()], [["first sentence"], 1, false]);
});

test("a sound goes to Rust as it was recorded, however long", async () => {
  const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 251);
  const text = await inBase64(new Blob([bytes]));
  assert.deepEqual(new Uint8Array(Buffer.from(text, "base64")), bytes);
  assert.equal(await inBase64(new Blob([])), "");
});

test("a web view that can't record says there is no microphone, and opens none", async () => {
  let opened = 0;
  const had = Object.getOwnPropertyDescriptor(globalThis.navigator, "mediaDevices");
  Object.defineProperty(globalThis.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => (opened++, null), enumerateDevices: async () => [] } });
  delete globalThis.MediaRecorder;
  try {
    await assert.rejects(listen(), /^Error: mic-none$/);
    assert.equal(opened, 0);
  } finally {
    if (had) Object.defineProperty(globalThis.navigator, "mediaDevices", had);
    else delete globalThis.navigator.mediaDevices;
  }
});

// ── Who listens ───────────────────────────────────────────────────────────────

test("OpenAI listens only for whoever has said yes to it with a key, and the system's own where there is one", () => {
  const told = { ...DEFAULT_SETTINGS, mindTold: ["openai"] };
  globalThis.MediaRecorder = class {};
  globalThis.navigator.mediaDevices ??= { getUserMedia: async () => null };
  try {
    assert.equal(listensNow(DEFAULT_SETTINGS), "system");
    assert.equal(listensNow({ ...DEFAULT_SETTINGS, dictateBy: "openai" }), "system", "chosen once, and the key is gone since");
    assert.equal(listensNow({ ...told, dictateBy: "openai" }), "openai");
    assert.equal(listensNow(told), "system", "a key alone chooses nobody");
    // Linux has no dictation of its own, and nothing there gives the bubble a microphone: Rust registers no key
    // for it either, so a web view that could record changes nothing.
    setPlatform("linux");
    assert.equal(hearsDictation(), false);
    assert.equal(dictateCard({ ...told, dictateBy: "openai" }), null);
  } finally {
    delete globalThis.MediaRecorder;
  }
});

test("the card chooses who listens; OpenAI without a key is a way to the key, and its shortcut a way to Shortcuts", () => {
  const went = [];
  setNav({ go: (place) => void went.push(place), current: () => "sesli" });
  globalThis.MediaRecorder = class {};
  globalThis.navigator.mediaDevices ??= { getUserMedia: async () => null };
  try {
    initSettings({ ...DEFAULT_SETTINGS });
    setPlatform("macos");
    let card = dictateCard(settings());
    assert.deepEqual(card.byClass("seg-btn").map((b) => b.textContent), ["macOS", "OpenAI"]);
    fire(byFk(card, "dictateBy:openai"), "click");
    assert.deepEqual([settings().dictateBy, went], ["system", [{ tab: "yapayzeka", fk: "mind-openai" }]]);
    initSettings({ ...DEFAULT_SETTINGS, mindTold: ["openai"] });
    card = dictateCard(settings());
    fire(byFk(card, "dictateBy:openai"), "click");
    assert.equal(settings().dictateBy, "openai");
    fire(byFk(card, "dictateKey"), "click");
    assert.deepEqual(went.at(-1), { tab: "kisayollar", fk: "hk:dictate" });
    assert.equal(State.settings.hotkeys.dictate, "", "unassigned at first");
  } finally {
    delete globalThis.MediaRecorder;
  }
});
