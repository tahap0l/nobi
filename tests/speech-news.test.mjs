// What Nobi says in words (src/core/speech.ts): which news, how fast, how loud and in what tone; and the sentences
// for what the user has set themselves (src/island/spoken.ts).

import assert from "node:assert/strict";
import { test } from "node:test";
import { toneOf } from "../src/core/character.ts";
import { DEFAULT_SETTINGS, SPEAK_NEWS, SPEAK_RATE } from "../src/core/settings-model.ts";
import { Speech, toneFor } from "../src/core/speech.ts";
import { setLang } from "../src/i18n/core.ts";
import { dueLines, microphone, timerLine, timerSaid, together } from "../src/island/spoken.ts";

const ON = { ...DEFAULT_SETTINGS, speak: true, soundEnabled: true };

/** What the speaker would read with these settings, for the news it is told of. */
function said(settings, news) {
  const lines = [];
  const { later } = Speech;
  Speech.later = (line) => void lines.push(line);
  try {
    Speech.setQuiet(false);
    Speech.hold(false);
    Speech.apply(settings, "en");
    for (const [line, kind] of news) Speech.say(line, 0, false, kind);
  } finally {
    Speech.later = later;
  }
  return lines;
}

const NEWS = SPEAK_NEWS.map((kind) => [`a ${kind}`, kind]);

test("what was always said is said at first, and the new kinds only once they are ticked", () => {
  assert.deepEqual(DEFAULT_SETTINGS.speakNews, ["request", "question", "done", "failed"]);
  assert.deepEqual(said(ON, NEWS), ["a request", "a question", "a done", "a failed"]);
  assert.deepEqual(said({ ...ON, speakNews: ["timer", "morning"] }, NEWS), ["a timer", "a morning"]);
  assert.deepEqual(said({ ...ON, speakNews: [] }, NEWS), [], "nothing ticked, nothing said");
  assert.deepEqual(said({ ...ON, speak: false, speakNews: [...SPEAK_NEWS] }, NEWS), [], "the switch is off");
  assert.deepEqual(said({ ...ON, soundEnabled: false }, NEWS), [], "all of Nobi's sounds are off");
});

test("news of no kind is said as before: whoever has not heard of kinds loses nothing", () => {
  assert.deepEqual(said({ ...ON, speakNews: [] }, [["a line of old"]]), ["a line of old"]);
  // An older page names neither kinds nor a loudness of its own.
  const old = { speak: true, soundEnabled: true, soundVolume: 0.35, speakVoice: "", mascotTheme: "owl" };
  assert.deepEqual(said(old, NEWS), ["a request", "a question", "a done", "a failed"]);
});

test("Speech.says tells whether a kind would be heard now", () => {
  Speech.apply({ ...ON, speakNews: ["meeting"] }, "en");
  Speech.setQuiet(false);
  assert.equal(Speech.says("meeting"), true);
  assert.equal(Speech.says("timer"), false);
  Speech.setQuiet(true);
  assert.equal(Speech.says("meeting"), false, "quiet hours, a call, a full screen");
  Speech.setQuiet(false);
  Speech.apply({ ...ON, speakNews: ["meeting"], speakVolume: 0 }, "en");
  assert.equal(Speech.says("meeting"), false);
});

/** What the engine is handed: the page's own engine stands in, and keeps the sentence it was given. */
function read(settings) {
  const heard = [];
  const had = { synth: globalThis.speechSynthesis, utterance: globalThis.SpeechSynthesisUtterance };
  globalThis.speechSynthesis = { getVoices: () => [{ name: "Test", lang: "en-GB", localService: true }], cancel() {}, speak: (u) => heard.push(u) };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  try {
    Speech.apply(settings, "en");
    Speech.read("shop web finished");
  } finally {
    Speech.hush();
    globalThis.speechSynthesis = had.synth;
    globalThis.SpeechSynthesisUtterance = had.utterance;
  }
  return heard[0];
}

test("a sentence is read as fast, as loud and in the tone the user chose", () => {
  const owl = toneOf("owl");
  const first = read({ ...ON, mascotTheme: "owl" });
  assert.equal(first.text, "shop web finished");
  assert.deepEqual([first.pitch, first.rate, first.volume], [owl.pitch, owl.rate, 0.65], "as it always was, at first");
  const plain = read({ ...ON, mascotTheme: "canary", speakTone: "plain" });
  assert.deepEqual([plain.pitch, plain.rate], [1, 1], "the voice as it is");
  const quick = read({ ...ON, mascotTheme: "canary", speakRate: 1.5, speakVolume: 0.2 });
  assert.ok(Math.abs(quick.rate - toneOf("canary").rate * 1.5) < 1e-9);
  assert.equal(quick.pitch, toneOf("canary").pitch);
  assert.equal(quick.volume, 0.2, "its own loudness, whatever the tones'");
  // An older page: as loud as it was while it went by the tones'.
  const old = read({ speak: true, soundEnabled: true, soundVolume: 0.5, speakVoice: "", mascotTheme: "owl" });
  assert.equal(old.volume, 0.8);
});

test("a pace is a factor the engine can take", () => {
  assert.deepEqual(toneFor("owl", true, 1), { pitch: 1, rate: 1 });
  assert.equal(toneFor("owl", true, 99).rate, SPEAK_RATE.max);
  assert.equal(toneFor("owl", true, 0).rate, SPEAK_RATE.min);
  assert.equal(toneFor("owl", true, Number.NaN).rate, 1);
  for (const pace of [SPEAK_RATE.min, 1, SPEAK_RATE.max]) {
    for (const theme of ["tortoise", "squirrel"]) {
      const { rate } = toneFor(theme, false, pace);
      assert.ok(rate >= 0.3 && rate <= 3, `${theme} at ${pace}: ${rate}`);
    }
  }
});

// ── What the user has set themselves ──────────────────────────────────────────

const event = (title, start) => ({ id: title, calendar: "work", title, start, end: start, allDay: false, place: "", meet: null, free: false, early: 5, over: false });
const note = (text) => ({ id: 1, text, date: "2027-01-04", time: "09:00" });

test("a timer is said once, however often it rings", () => {
  setLang("en");
  assert.equal(timerLine({ text: "tea" }), "Tea: time's up!");
  assert.equal(timerLine({ text: "" }), "Time's up!");
  assert.equal(timerSaid({ id: "t-once", text: "tea" }), "Tea: time's up!");
  assert.equal(timerSaid({ id: "t-once", text: "tea" }), null, "it rings again, it isn't said again");
  assert.equal(timerSaid({ id: "t-other", text: "" }), "Time's up!");
  setLang("tr");
  assert.equal(timerLine({ text: "çay" }), "Çay: süre doldu!");
  setLang("en");
});

test("what is due is a sentence each: a meeting by its name and when, a note by its words", () => {
  setLang("en");
  const now = new Date(2027, 0, 4, 8, 55);
  const lines = dueLines([event("Team sync", "2027-01-04T09:00"), note("call the dentist")], now);
  assert.deepEqual(lines.map((line) => line.kind), ["meeting", "timer"]);
  assert.equal(lines[0].line, "Team sync, in 5 minutes", "in whole words: a voice reads an abbreviation letter by letter");
  assert.equal(lines[1].line, "Call the dentist");
  assert.equal(dueLines([event("Team sync", "2027-01-04T10:55")], now)[0].line, "Team sync, in 2 hours");
  assert.equal(dueLines([event("Team sync", "2027-01-04T08:55")], now)[0].line, "Team sync", "it begins now");
  setLang("tr");
  assert.equal(dueLines([event("Ekip toplantısı", "2027-01-04T09:00")], now)[0].line, "Ekip toplantısı, 5 dakika sonra");
  setLang("en");
  assert.deepEqual(dueLines([note("")], now), [], "nothing to say of a note without words");
});

test("only the kinds the user ticked are said, as one sentence after the other", () => {
  const lines = [{ kind: "meeting", line: "Team sync, in 5 minutes" }, { kind: "timer", line: "Call the dentist!" }];
  assert.equal(together(lines, () => true), "Team sync, in 5 minutes. Call the dentist");
  assert.equal(together(lines, (kind) => kind === "timer"), "Call the dentist");
  assert.equal(together(lines, () => false), "", "and then the speaker is told nothing");
});

test("while a talk or a dictation has the microphone, nothing is said into it", () => {
  const held = [];
  const hush = (on) => void held.push(on);
  microphone("dictation", true, hush);
  microphone("talk", true, hush);
  microphone("dictation", false, hush);
  assert.deepEqual(held, [true, true, true], "the talk still listens");
  microphone("talk", false, hush);
  microphone("dictation", false, hush);
  assert.deepEqual(held.slice(3), [false, false]);
  // What came up meanwhile is said once it is closed.
  const lines = [];
  const { later } = Speech;
  Speech.later = (line) => void lines.push(line);
  try {
    Speech.setQuiet(false);
    Speech.apply(ON, "en");
    microphone("dictation", true, (on) => Speech.hold(on));
    Speech.say("shop-web finished", 0, false, "done");
    assert.deepEqual(lines, []);
    microphone("dictation", false, (on) => Speech.hold(on));
    assert.deepEqual(lines, ["shop-web finished"]);
  } finally {
    Speech.later = later;
  }
});
