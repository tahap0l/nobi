// What a voice command does on the island (src/island/listening.ts). A voice may
// come out of a video, so what matters most is what none of them does: allow a
// request, or pause Nobi without a click.

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
document.hasFocus ??= () => false;
const { State } = await import("../src/core/state.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { COMMANDS } = await import("../src/core/listen.ts");
const { Listening } = await import("../src/island/listening.ts");
const { Sound } = await import("../src/core/sound.ts");
const { Speech } = await import("../src/core/speech.ts");
const { setLang } = await import("../src/i18n/core.ts");

// The focus timer and the answers' own time on the island: no test waits for them.
mock.timers.enable({ apis: ["setTimeout", "setInterval"] });

/** What was asked of the island and of Rust, in order. */
const done = [];
const note = (name) => (...args) => void done.push([name, ...args]);
const island = new Proxy({ isUnderPointer: false }, {
  get: (real, name) => (name in real ? real[name] : note(name)),
});
for (const bridge of [Bridge, IslandBridge]) {
  for (const name of Object.keys(bridge)) if (typeof bridge[name] === "function") bridge[name] = async (...args) => void done.push([`rust.${name}`, ...args]);
}
const did = (name) => done.filter(([n]) => n === name).map(([, ...args]) => args);

const session = (id, state, more = {}) => ({
  id, name: id, state, hears: true, stopping: false, lastEventAt: 1, parents: [], activity: null, ...more,
});
const card = { requestId: "r1", sessionId: "shop", risk: { level: "low" } };

let ears;
const hear = (command) => ears.news({ state: "heard", offer: { command, label: `“${command}”` } });

beforeEach(() => {
  setLang("en");
  State.settings.speech = false;
  ears = new Listening(island);
});
afterEach(() => {
  ears.forget();
  State.approvals = [];
  State.sessions = [];
  State.paused = false;
  done.length = 0;
});

test("no command allows a request or pauses Nobi", () => {
  for (const command of COMMANDS) {
    State.approvals = [{ ...card }];
    State.sessions = [session("shop", "approval")];
    State.paused = false;
    done.length = 0;
    hear(command);
    const names = done.map(([name]) => name);
    assert.ok(!names.some((name) => /decide|allow|approve|togglePause|setPaused/i.test(name)), `${command}: ${names}`);
    assert.deepEqual(did("onHotkey"), command === "deny" ? [["deny"]] : [], command);
    ears.forget();
  }
});

test("“allow” shows the card and says how it is done", () => {
  State.approvals = [{ ...card }];
  hear("allow");
  assert.deepEqual(did("showApprovals"), [[true]]);
  assert.equal(State.hearing.tone, "warn");
});

test("“pause” waits for a click", () => {
  hear("pause");
  assert.deepEqual(did("togglePause"), []);
  const [choice] = State.hearing.choices;
  choice.go();
  assert.equal(did("togglePause").length, 1);
});

test("“stop” asks which, unless it is plain which one is meant", () => {
  State.sessions = [session("shop", "working"), session("pipeline", "thinking", { lastEventAt: 2 })];
  hear("stop");
  assert.deepEqual(did("stop"), []);
  assert.deepEqual(State.hearing.choices.map((c) => c.label), ["pipeline", "shop", "All of them"]);
  State.hearing.choices[1].go();
  assert.deepEqual(did("stop"), [["shop", true]]);

  done.length = 0;
  State.approvals = [{ ...card }];
  hear("stop");
  assert.deepEqual(did("stop"), [["shop", true]], "the one whose card is up");
});

test("what can't be stopped is not said to be idle", () => {
  hear("stopAll");
  assert.equal(State.hearing.answer, "No agent is working right now");
  // One was told already; the other hasn't taken a step since it was asked, so it can't be told yet.
  State.sessions = [session("shop", "working", { stopping: true }), session("pipeline", "thinking", { hears: false })];
  for (const command of ["stop", "stopAll"]) {
    hear(command);
    assert.equal(State.hearing.answer, "Stopping: shop\npipeline: This agent can't be stopped from here");
  }
  assert.deepEqual(did("stop"), []);
});

test("“deny” means the card that was there when it was said", () => {
  const [first, second] = [{ ...card, requestId: "r1" }, { ...card, requestId: "r2", sessionId: "bank" }];
  State.sessions = [session("shop", "approval"), session("bank", "approval")];
  State.approvals = [first, second];
  ears.news({ state: "opening", held: true });
  ears.news({ state: "listening", level: 0.4, held: true });
  // It was answered in its terminal meanwhile: the next one has moved up.
  State.approvals = [second];
  ears.news({ state: "thinking" });
  hear("deny");
  assert.deepEqual(did("onHotkey"), [], "nobody has looked at that one yet");
  assert.match(State.hearing.answer, /bank/);
  State.hearing.choices[0].go();
  assert.deepEqual(did("onHotkey"), [["deny"]]);
});

test("while the microphone is open Nobi is still, and tells the news right after", () => {
  const [played, said] = [[], []];
  const was = [Sound.force, Speech.later];
  Sound.force = (name) => void played.push(name);
  Speech.later = (line) => void said.push(line);
  Speech.apply({ ...State.settings, speak: true, soundEnabled: true, soundVolume: 0.35, speakVoice: "", mascotTheme: "owl" }, "en");
  try {
    ears.news({ state: "opening", held: false });
    for (const name of ["open", "approval", "blip"]) Sound.play(name);
    Speech.say("shop needs approval", 0.5, true);
    Speech.say("bank finished");
    assert.deepEqual([played, said], [[], []]);
    ears.news({ state: "listening", level: 0.2, held: false });
    ears.news({ state: "thinking" });
    assert.deepEqual([played, said], [["approval"], ["shop needs approval"]]);
    Sound.play("blip");
    assert.equal(played.length, 2);
  } finally {
    [Sound.force, Speech.later] = was;
  }
});

test("that it listens is said once it does", () => {
  ears.news({ state: "opening", held: true });
  assert.equal(State.hearing.phase, "opening");
  ears.news({ state: "listening", level: 0, held: true });
  assert.equal(State.hearing.phase, "listening");
  ears.news({ state: "failed", why: "late" });
  assert.equal(State.hearing.answer, "The microphone wasn't open yet: say it once more");
});
