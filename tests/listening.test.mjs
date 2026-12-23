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
    // It was there as the user began to speak.
    ears.news({ state: "opening", held: true });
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

const question = { requestId: "q1", sessionId: "shop", kind: "question", risk: { level: "low" } };
const option = (n, label) => ears.news({ state: "heard", offer: { command: "option", option: n, label } });

/** A question on the card in front, as island.ts and its card would have it. */
function asked(asks) {
  State.approvals = [{ ...question }];
  State.view = "approval";
  island.asks = () => asks;
  island.pickSaid = (n, label) => {
    done.push(["pickSaid", n, label]);
    return asks.options[n] === label;
  };
  island.sendSaid = () => asks.ready && !!done.push(["sendSaid"]);
}

test("an answer that is said is chosen on the card, and goes out when that is said, too", async () => {
  Bridge.listenPhrases ??= async () => [];
  const asks = { options: ["Left", "Right"], ready: false };
  asked(asks);
  ears.news({ state: "opening", held: true });
  option(1, "Right");
  assert.deepEqual([did("pickSaid"), did("sendSaid")], [[[1, "Right"]], []], "chosen, not sent");
  assert.equal(State.hearing.answer, "Chosen. Now for the other question.");
  asks.ready = true;
  option(0, "Left");
  assert.match(State.hearing.answer, /^Chosen\. Say “.+” or press the button\.$/);
  assert.deepEqual(did("sendSaid"), []);
  hear("send");
  assert.equal(did("sendSaid").length, 1);
  assert.equal(State.hearing, null, "the card says what became of it");
});

test("what was said to one question answers no other", () => {
  const asks = { options: ["Left", "Right"], ready: true };
  asked(asks);
  ears.news({ state: "opening", held: true });
  // Answered in the terminal meanwhile, and another one has moved up.
  State.approvals = [{ ...question, requestId: "q2" }];
  option(1, "Right");
  hear("send");
  assert.deepEqual([did("pickSaid"), did("sendSaid")], [[], []]);
  assert.equal(State.hearing.tone, "warn");
  // The same request, but its next question.
  ears.news({ state: "opening", held: true });
  option(1, "Down");
  assert.equal(State.hearing.tone, "warn");
  // Nothing chosen yet.
  asks.ready = false;
  hear("send");
  assert.equal(State.hearing.answer, "Answer every question first");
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
  ears.news({ state: "opening", held: true });
  // A card that comes while it is said is not the one that is meant.
  State.approvals = [{ ...card }];
  hear("stop");
  assert.deepEqual([did("stop"), State.hearing.choices.length], [[], 3]);
  ears.news({ state: "opening", held: true });
  hear("stop");
  assert.deepEqual(did("stop"), [["shop", true]], "the one whose card is up");
});

test("others in the room hear a session's folder, never what the user wrote", () => {
  const said = [];
  const was = Speech.say;
  Speech.say = (line) => void said.push(line);
  try {
    const title = "Tell Ayse about the layoffs";
    State.sessions = [session("a", "working", { name: title, title, cwd: "/w/clinic" })];
    hear("status");
    assert.match(State.hearing.answer, /^Tell Ayse about the layoffs: /);
    hear("stop");
    assert.equal(State.hearing.answer, `Stopping: ${title}`);
    State.sessions[0].stopping = true;
    hear("stop");
    assert.equal(State.hearing.answer, `Stopping: ${title}`);
    assert.equal(said.length, 3);
    for (const line of said) assert.ok(line.includes("clinic") && !line.includes("Ayse"), line);
  } finally {
    Speech.say = was;
  }
});

test("what stops is said with its verb in every script", async () => {
  State.sessions = [session("shop", "working")];
  for (const lang of ["ru", "ja", "zh-Hans", "vi"]) {
    await setLang(lang);
    hear("stop");
    const { answer } = State.hearing;
    assert.match(answer, /^\p{L}/u, "without the pill's sign");
    assert.ok(answer.length > "shop".length + 3 && answer.includes("shop"), `${lang}: ${answer}`);
  }
  assert.match(State.hearing.answer, /^Đang/);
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

test("“deny” means no card that came while it was said", () => {
  State.sessions = [session("shop", "approval")];
  ears.news({ state: "opening", held: true });
  State.approvals = [{ ...card }];
  ears.news({ state: "thinking" });
  hear("deny");
  assert.deepEqual(did("onHotkey"), [], "nobody has seen it");
  assert.match(State.hearing.answer, /only just come, from shop/);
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
