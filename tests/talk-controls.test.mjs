// The computer's own controls, asked for in the mascot's bubble (src/talk/controls.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.window ??= globalThis;
const { Bridge } = await import("../src/core/bridge.ts");
const { after } = await import("../src/core/controls.ts");
const { understand } = await import("../src/core/wish.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { control, offerControl } = await import("../src/talk/controls.ts");
setLang("en");

const LAPTOP = {
  sound: { level: 40, silent: false }, outputs: [], micOff: false, brightness: 70, dark: false, lock: true, shot: true, cup: true, awake: null,
  whileAgents: false,
};
let now = LAPTOP;
let deeds = [];
let works = true;
Bridge.controls = async () => now;
Bridge.control = async (deed) => {
  deeds.push(deed);
  if (works) now = after(now, deed);
  return works;
};
Bridge.talkClose = async () => void deeds.push("closed");

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const buttons = (el) => (el.byTag ? el.byTag("button").map((b) => b.textContent) : []);
/** What is said to a line, and the buttons under it. */
async function said(line, before = LAPTOP) {
  now = before;
  deeds = [];
  const [wish] = understand(line, new Date(2026, 11, 23, 10), "en");
  const el = await control(wish);
  const text = el.classList.contains("turn-body") ? el.childNodes[0].textContent : el.textContent;
  return { el, text, buttons: buttons(el) };
}

test("each says in a few words what it came to, and has the way back", async () => {
  const told = async (line, before) => {
    const { text, buttons } = await said(line, before);
    return [text, ...buttons].join(" | ");
  };
  assert.equal(await told("volume 40"), "Sound: 40% | Quieter | Louder");
  assert.equal(await told("louder"), "Sound: 50% | Quieter | Louder");
  assert.equal(await told("mute"), "The sound is off. | Sound on");
  assert.equal(await told("mute my microphone"), "The microphone is off. | Microphone on");
  assert.equal(await told("dark mode"), "Dark now. | Light look");
  assert.equal(await told("lock the screen"), "I locked the screen.");
  assert.equal(await told("brightness 0"), "Brightness: 1%", "nobody would find the way back in the dark");
  assert.match(await told("keep awake for 2 hours"), /^Awake until \d\d:\d\d \| While an agent works \| No end \| Let it sleep again$/);
});

test("the button does it, and says so in the same place", async () => {
  const { el } = await said("mute my microphone");
  const parent = document.createElement("div");
  parent.append(el);
  fire(el.byTag("button")[0], "click");
  await settle();
  assert.deepEqual(deeds, [{ do: "mic", off: true }, { do: "mic", off: false }]);
  assert.equal(parent.textContent, "The microphone is on.");
});

test("while an agent works: said so, whether one works just now or not", async () => {
  const { el } = await said("keep awake");
  const parent = document.createElement("div");
  parent.append(el);
  fire(el.byTag("button")[0], "click");
  await settle();
  assert.deepEqual(deeds.at(-1), { do: "awake", wish: "agents" });
  assert.equal(parent.childNodes[0].childNodes[0].textContent, "Awake while an agent works");
  assert.deepEqual(buttons(parent), ["No end", "Let it sleep again"]);
});

test("louder, while the sound is off, is heard again", async () => {
  const { text } = await said("louder", { ...LAPTOP, sound: { level: 40, silent: true } });
  assert.deepEqual(deeds, [{ do: "silent", on: false }, { do: "sound", to: 50 }]);
  assert.equal(text, "Sound: 50%");
});

test("a picture is taken once the bubble is out of it", async () => {
  await said("take a screenshot");
  assert.deepEqual(deeds, ["closed", { do: "shot" }]);
});

test("what this computer hasn't got, and what didn't work, are two things", async () => {
  assert.equal((await said("volume 40", { ...LAPTOP, sound: null })).text, "This computer doesn't let me do that.");
  assert.equal((await said("brightness 40", { ...LAPTOP, brightness: null })).text, "This computer doesn't let me do that.");
  assert.deepEqual(deeds, []);
  works = false;
  assert.equal((await said("mute my microphone")).text, "I couldn't do that.");
  works = true;
});

test("what Enter would do is said before", () => {
  const offers = ["volume 40", "louder", "mute", "keep awake for 2 hours", "dark mode"].map((line) => offerControl(understand(line, new Date(), "en")[0]).text);
  assert.deepEqual(offers, ["Sound: 40%", "Louder", "Sound off", "Keep awake for 2 hr", "Dark look"]);
});
