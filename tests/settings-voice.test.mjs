// Settings → Voice: the head that shows a talk (src/settings/voice-head.ts), the rows of the talk (live.ts,
// devices.ts) and what Nobi says in words (speech-card.ts).

import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.RTCPeerConnection = class {};
globalThis.CSS ??= { escape: String };
document.querySelector ??= () => null;
globalThis.navigator.mediaDevices ??= { getUserMedia: async () => null };
const { api } = await import("../src/settings/api.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { DEFAULT_SETTINGS, SPEAK_NEWS } = await import("../src/core/settings-model.ts");
const { setLang, setPlatform } = await import("../src/i18n/core.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { initSettings, settings } = await import("../src/settings/store.ts");
const { liveCard } = await import("../src/settings/live.ts");
const { speechCard, sampleNow } = await import("../src/settings/speech-card.ts");
const { followTalk, headShown, voiceHead } = await import("../src/settings/voice-head.ts");

/** What Rust was asked for, and where the page was sent. */
let asked;
let went;
/** What Rust tells the page of. */
const tells = {};
/** The computer's voices for the page's language. */
let voices;

api.onEvent = async (name, handler) => void (tells[name] = handler);
api.liveWatch = async (on) => void asked.push(`watch ${on}`);
api.liveBegin = async () => void asked.push("begin");
api.liveEnd = async (id, why) => void asked.push(`end ${id} ${why}`);
api.liveTry = async (on) => void asked.push(`try ${on}`);
api.openLocation = async (what) => void asked.push(`open ${what}`);
Bridge.speechVoices = async () => voices;
setNav({ go: (place) => void went.push(place), current: () => "sesli" });
await followTalk();

beforeEach(() => {
  setLang("en");
  setPlatform("windows");
  [asked, went, voices] = [[], [], [{ name: "Hazel", lang: "en-GB" }]];
  initSettings({ ...DEFAULT_SETTINGS });
  tells.live({ id: 0, state: "over", works: false, why: "" });
});

after(() => headShown(false));

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const text = (el) => el.textContent;
const byFk = (el, fk) => [...el.descendants()].find((e) => e.getAttribute("data-fk") === fk);
const head = (says = {}) => voiceHead(settings(), { hear: null, ...says });

test("the head begins a talk, and has something one might say", () => {
  const el = head();
  const button = byFk(el, "live:begin");
  assert.equal(text(button), "Talk");
  const [state, example] = el.byClass("voice-state");
  assert.deepEqual([state.hidden, example.hidden, text(example)], [true, false, "For example: What's on tomorrow?"]);
  fire(button, "click");
  assert.deepEqual(asked, ["begin"]);
});

test("while a talk is on the head shows that, and its button ends it", () => {
  const el = head();
  const [button, state, example] = [byFk(el, "live:begin"), ...el.byClass("voice-state")];
  tells.live({ id: 3, state: "opens", works: false, why: "" });
  assert.deepEqual([text(button), text(state), el.classList.contains("on")], ["End", "Connecting…", true]);
  assert.equal(example.hidden, true, "one is talking already");
  tells.live({ id: 3, state: "on", works: false, why: "" });
  assert.equal(text(state), "Listening");
  tells.live({ id: 3, state: "on", works: true, why: "" });
  assert.equal(text(state), "Looking into it…");
  tells.live({ id: 3, state: "muted", works: false, why: "" });
  assert.equal(text(state), "Microphone off");
  // The end of the talk before may arrive after the beginning of this one.
  tells.live({ id: 2, state: "over", works: false, why: "silence" });
  assert.equal(text(button), "End");
  fire(button, "click");
  assert.deepEqual(asked, ["end 3 user"], "it ends that one, and begins no other");
  tells.live({ id: 3, state: "over", works: false, why: "user" });
  assert.deepEqual([text(button), text(state), example.hidden, el.classList.contains("on")], ["Talk", "", false, false]);
});

test("the head opens no microphone: it is told how loud the two are, and only while it is looked at", () => {
  headShown(true);
  headShown(false);
  assert.deepEqual(asked, ["watch true", "watch false"]);
  const opened = [];
  const had = navigator.mediaDevices.getUserMedia;
  navigator.mediaDevices.getUserMedia = async () => void opened.push("microphone");
  try {
    head();
    tells.live({ id: 4, state: "on", works: false, why: "" });
    tells["live-loud"]([0.4, 0]);
    tells["live-loud"]([0, 0.7]);
    assert.deepEqual(opened, []);
  } finally {
    navigator.mediaDevices.getUserMedia = had;
  }
});

test("the talk's key is a chip that leads to its row in Shortcuts, and is set nowhere else", () => {
  let chip = byFk(head(), "talkKey");
  assert.match(text(chip), /Set a shortcut/);
  fire(chip, "click");
  assert.deepEqual(went, [{ tab: "kisayollar", fk: "hk:talk" }]);
  initSettings({ ...DEFAULT_SETTINGS, hotkeys: { ...DEFAULT_SETTINGS.hotkeys, talk: "Ctrl+Alt+K" } });
  chip = byFk(head(), "talkKey");
  assert.deepEqual(chip.byTag("kbd").map(text), ["Ctrl", "Alt", "K"]);
  assert.deepEqual(settings().hotkeys, { ...DEFAULT_SETTINGS.hotkeys, talk: "Ctrl+Alt+K" });
});

test("where nobody can talk the head reads a sentence out instead, and has nothing where there is no voice either", () => {
  const rtc = globalThis.RTCPeerConnection;
  delete globalThis.RTCPeerConnection;
  try {
    let heard = 0;
    let el = head({ hear: () => heard++ });
    const button = byFk(el, "live:begin");
    assert.equal(text(button), "Listen");
    fire(button, "click");
    assert.deepEqual([heard, asked], [1, []], "no talk is begun");
    assert.equal(el.byClass("voice-state")[1].hidden, true, "nothing is said to it there");
    assert.equal(byFk(el, "talkKey"), undefined, "no key for what isn't there");
    el = head({ hear: null });
    assert.equal(byFk(el, "live:begin").hidden, true);
    assert.equal(liveCard(settings()), null, "and no card for it");
  } finally {
    globalThis.RTCPeerConnection = rtc;
  }
});

test("the talk's card has what it is heard through and how it goes, each set here", () => {
  const card = liveCard(settings());
  const labels = card.byClass("row-label").map(text);
  for (const label of ["Microphone", "Its language", "Stops when you speak", "What is said as text", "Ends after a silence of"]) assert.ok(labels.includes(label), label);
  assert.ok(!labels.includes("Speaker"), "this web view can't choose one");
  fire(byFk(card, "talkOver"), "click");
  fire(byFk(card, "talkText"), "click");
  assert.deepEqual([settings().talkOver, settings().talkText], [false, false]);
  const lang = byFk(card, "talkLang");
  assert.equal(lang.children[0].textContent, "Nobi's language (English)");
  lang.value = "tr";
  fire(lang, "change");
  assert.equal(settings().talkLang, "tr");
  assert.equal(text(byFk(card, "talkMic")), "The system's choice");
  // A chosen one is said by its name.
  initSettings({ ...DEFAULT_SETTINGS, talkMic: { id: "m2", name: "Headset" } });
  assert.equal(text(byFk(liveCard(settings()), "talkMic")), "Headset");
});

/** The card, once the engine has said which voices there are. */
async function speech(how = {}) {
  initSettings({ ...DEFAULT_SETTINGS, speak: true, ...how });
  speechCard(settings(), () => {});
  await wait(20);
  return speechCard(settings(), () => asked.push("hear"));
}

test("what Nobi says in words is one thing: its rows are there only while it is on", async () => {
  const off = await speech({ speak: false });
  assert.deepEqual(off.byClass("row").length, 0);
  assert.equal(byFk(off, "speakTry"), undefined);
  const on = await speech();
  assert.deepEqual(on.byClass("row-label").map(text), ["Which news", "Nobi's voice", "Speed", "Loudness", "How it sounds"]);
  fire(byFk(on, "speakTry"), "click");
  assert.deepEqual(asked, ["hear"]);
  fire(byFk(on, "speak"), "click");
  assert.equal(settings().speak, false);
});

test("each kind of news is a check, and what is ticked is kept in the list's order", async () => {
  const card = await speech();
  const checks = card.byClass("news-grid")[0].byTag("input");
  assert.equal(checks.length, SPEAK_NEWS.length);
  assert.deepEqual(checks.map((c) => c.checked), [true, true, true, true, false, false, false]);
  const tick = (kind, on) => {
    const box = byFk(card, `speak:${kind}`);
    box.checked = on;
    fire(box, "change");
  };
  tick("morning", true);
  tick("timer", true);
  tick("done", false);
  assert.deepEqual(settings().speakNews, ["request", "question", "failed", "timer", "morning"]);
});

test("speed, loudness and tone are the user's, and the voice is one of the computer's", async () => {
  const card = await speech();
  const set = (fk, value) => {
    const input = byFk(card, fk);
    input.value = String(value);
    fire(input, fk === "speakVoice" ? "change" : "input");
  };
  set("speakRate", 150);
  set("speakVolume", 30);
  set("speakVoice", "Hazel");
  fire(byFk(card, "speakTone:plain"), "click");
  const { speakRate, speakVolume, speakVoice, speakTone } = settings();
  assert.deepEqual([speakRate, speakVolume, speakVoice, speakTone], [1.5, 0.3, "Hazel", "plain"]);
});

test("without a voice for the language there is one press to where the system adds one, and no paragraph", async () => {
  voices = [];
  setLang("tr");
  const card = await speech();
  assert.deepEqual(card.byClass("row-label").map(text), ["Türkçe konuşan ses yok"]);
  assert.equal(byFk(card, "speakTry"), undefined, "nothing to listen to");
  fire(byFk(card, "speechAdd"), "click");
  assert.deepEqual(asked, ["open speech"]);
  assert.ok(text(card).length < 60, text(card));
  // Linux has no such page: the two packages, to copy.
  setPlatform("linux");
  const linux = speechCard(settings(), () => {});
  assert.equal(byFk(linux, "speechAdd"), undefined);
  assert.equal(text(linux.byTag("code")[0]), "speech-dispatcher espeak-ng");
  assert.ok(byFk(linux, "speechPackages"));
});

test("while all of Nobi's sounds are off the card says so, and leads to that switch", async () => {
  const card = await speech({ soundEnabled: false });
  fire(byFk(card, "speechMuted"), "click");
  assert.deepEqual(went, [{ tab: "bildirimler", fk: "soundEnabled" }]);
  assert.equal(byFk(await speech(), "speechMuted"), undefined);
});

test("Listen goes through the kinds that are ticked, one press after the other, in the page's language", () => {
  const all = { ...DEFAULT_SETTINGS, speakNews: [...SPEAK_NEWS] };
  const lines = new Set(SPEAK_NEWS.map(() => sampleNow(all).line));
  assert.equal(lines.size, SPEAK_NEWS.length, [...lines].join(" | "));
  for (const line of lines) assert.doesNotMatch(line, /^[✓✗]/, "read as somebody would say it");
  assert.ok(lines.has("shop web needs your approval") || [...lines].some((line) => /shop web/.test(line)));
  assert.ok(lines.has("Good morning") && lines.has("Team meeting, in five minutes"));
  const one = { ...DEFAULT_SETTINGS, speakNews: ["morning"] };
  assert.deepEqual([sampleNow(one).line, sampleNow(one).line], ["Good morning", "Good morning"]);
  setLang("tr");
  assert.equal(sampleNow(one).line, "Günaydın");
  const { seconds } = sampleNow({ ...one, speakRate: 2 });
  assert.ok(seconds >= 1.2 && seconds <= 6);
});
