// The computer's own controls: what a page makes of them (src/core/controls.ts), and the row on the
// system card (src/ui/cards/controls.ts).

import { mock, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const { Bridge } = await import("../src/core/bridge.ts");
const { after, Computer, louder, oneAtATime, quieter } = await import("../src/core/controls.ts");
const { awakeSays, buildControls } = await import("../src/ui/cards/controls.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
setLang("en");

const LAPTOP = {
  sound: { level: 40, silent: false },
  outputs: [{ id: "a", name: "Hoparlör", chosen: true }, { id: "b", name: "Kulaklık", chosen: false }],
  micOff: false, brightness: 70, dark: false, lock: true, shot: true, cup: true, awake: null, whileAgents: false,
};
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test("what is done shows at once, and nothing else changes", () => {
  const change = (deed) => {
    const next = after(LAPTOP, deed, 1_000);
    return Object.fromEntries(Object.entries(next).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(LAPTOP[key])));
  };
  assert.deepEqual(change({ do: "sound", to: 55 }), { sound: { level: 55, silent: false } });
  assert.deepEqual(change({ do: "silent", on: true }), { sound: { level: 40, silent: true } });
  assert.deepEqual(change({ do: "output", id: "b" }).outputs.map((o) => o.chosen), [false, true]);
  assert.deepEqual(change({ do: "mic", off: true }), { micOff: true });
  assert.deepEqual(change({ do: "awake", wish: { for: 60 } }), { awake: { until: 3_601_000, agents: false } });
  assert.deepEqual(change({ do: "awake", wish: "always" }), { awake: { until: null, agents: false } });
  assert.deepEqual(change({ do: "awake", wish: "agents" }), { whileAgents: true }, "nobody may be at work just now");
  const kept = { ...LAPTOP, awake: { until: null, agents: true }, whileAgents: true };
  assert.deepEqual(after(kept, { do: "awake", wish: "off" }), LAPTOP);
  assert.deepEqual(change({ do: "lock" }), {});
  assert.equal(after({ ...LAPTOP, sound: null }, { do: "sound", to: 5 }).sound, null, "a screen on a cable has no volume");
});

test("louder and quieter go by tens and stop at the ends", () => {
  assert.deepEqual([louder(40), louder(95), louder(130)], [50, 100, 130], "what is above 100 isn't made quieter by louder");
  assert.deepEqual([quieter(40), quieter(4), quieter(130)], [30, 0, 90]);
});

test("a slider sends one value at a time, and the last one always", async () => {
  const sent = [];
  const open = [];
  const send = oneAtATime((value) => (sent.push(value), new Promise((done) => open.push(done))));
  for (const value of [1, 2, 3, 4]) send(value);
  assert.deepEqual(sent, [1]);
  open.shift()();
  await settle();
  assert.deepEqual(sent, [1, 4], "what came in between is past");
  open.shift()();
  await settle();
  send(9);
  assert.deepEqual(sent, [1, 4, 9]);
});

test("a reading that began before a press doesn't undo it on the screen", async () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const asked = [];
  Bridge.controls = () => new Promise((done) => asked.push(done));
  Bridge.control = async () => true;
  Computer.want();
  Computer.want();
  assert.equal(asked.length, 1, "one question at a time");
  asked[0](LAPTOP);
  await settle();
  mock.timers.tick(2_000);
  Computer.want();
  await Computer.act({ do: "mic", off: true });
  assert.equal(Computer.now().micOff, true);
  asked[1](LAPTOP);
  await settle();
  assert.equal(Computer.now().micOff, true, "that one still said it was on");
  // It didn't work: what is so is asked for at once.
  Bridge.control = async () => false;
  assert.equal(await Computer.act({ do: "dark", on: true }), false);
  asked[2](LAPTOP);
  await settle();
  assert.deepEqual([Computer.now().dark, Computer.now().micOff], [false, false]);
  mock.timers.reset();
});

test("turned up while it is silent, it is heard again", async () => {
  const deeds = [];
  Bridge.controls = async () => ({ ...LAPTOP, sound: { level: 20, silent: true } });
  Bridge.control = async (deed) => (deeds.push(deed), true);
  await Computer.read();
  await Computer.sound(30);
  assert.deepEqual(deeds, [{ do: "silent", on: false }, { do: "sound", to: 30 }]);
  assert.deepEqual(Computer.now().sound, { level: 30, silent: false });
});

/** The names of the buttons and levels that are there. */
const names = (row) => row.el.childNodes.filter((node) => !node.hidden).map((node) => node.title ?? node.getAttribute("title"));

test("what this computer hasn't got has no button", async () => {
  const row = buildControls(() => {});
  Bridge.controls = async () => LAPTOP;
  await Computer.read();
  assert.equal(row.draw(true), false);
  assert.deepEqual(names(row), ["Sound", "Sound output: Hoparlör", "Microphone off", "Keep awake", "Dark look", "Screen brightness", "Lock the screen", "Take a screenshot"]);
  Bridge.controls = async () => ({ ...LAPTOP, sound: null, outputs: [LAPTOP.outputs[0]], micOff: null, brightness: null, dark: null, shot: false });
  await Computer.read();
  row.draw(true);
  assert.deepEqual(names(row), ["Keep awake", "Lock the screen"], "with one loudspeaker there is nothing to choose");
});

test("the wheel turns the sound up and down", async () => {
  const deeds = [];
  Bridge.controls = async () => LAPTOP;
  Bridge.control = async (deed) => (deeds.push(deed), true);
  await Computer.read();
  const row = buildControls(() => {});
  row.draw(true);
  const [sound] = row.el.childNodes;
  const turn = async (init) => { fire(sound, "wheel", init); await settle(); return deeds.at(-1)?.to; };
  assert.equal(await turn({ deltaY: -90 }), 46);
  assert.equal(await turn({ deltaY: 90 }), 40);
  assert.equal(await turn({ deltaY: -3, deltaMode: 1 }), 46, "a mouse that counts lines");
  const before = deeds.length;
  await turn({ deltaY: -2 });
  assert.equal(deeds.length, before, "a finger's width on a touchpad is no notch yet");
  assert.equal(await turn({ deltaY: -9_000 }), 100);
  assert.equal(sound.byClass("ctl-number")[0].textContent, "100%");
});

test("the cup asks for how long, and pressed again it lets the computer sleep", async () => {
  const deeds = [];
  let now = LAPTOP;
  Bridge.controls = async () => now;
  Bridge.control = async (deed) => (deeds.push(deed), (now = after(now, deed)), true);
  await Computer.read();
  const row = buildControls(() => {});
  row.draw(true);
  const cup = row.el.childNodes[3];
  fire(cup, "click");
  assert.equal(row.draw(true), true, "the answers stand where the readings were");
  const answers = () => row.choice.childNodes[1].childNodes.map((node) => `${node.textContent}${node.classList.contains("on") ? " (on)" : ""}`);
  assert.deepEqual(answers(), ["30 min", "1 hr", "2 hr", "While an agent works", "No end"]);
  fire(row.choice.childNodes[1].childNodes[1], "click");
  assert.deepEqual(deeds.at(-1), { do: "awake", wish: { for: 60 } });
  await settle();
  assert.equal(row.draw(true), false);
  assert.equal(cup.getAttribute("aria-pressed"), "true");
  assert.match(cup.title, /^Awake until \d\d:\d\d · Let it sleep again$/);
  fire(cup, "click");
  assert.deepEqual(deeds.at(-1), { do: "awake", wish: "off" });
  await settle();
  // "While an agent works" stays as it was chosen, though nobody is at work: pressed again, it is over.
  now = { ...LAPTOP, whileAgents: true };
  await Computer.read();
  fire(cup, "click");
  row.draw(true);
  assert.equal(answers()[3], "While an agent works (on)");
  fire(row.choice.childNodes[1].childNodes[3], "click");
  assert.deepEqual(deeds.at(-1), { do: "awake", wish: "off" });
  await settle();
  // Chosen, and the cable was pulled: it isn't in force there, and a press puts it in force.
  State.settings.awakeAgents = true;
  fire(cup, "click");
  row.draw(true);
  assert.equal(answers()[3], "While an agent works");
  fire(row.choice.childNodes[1].childNodes[3], "click");
  assert.deepEqual(deeds.at(-1), { do: "awake", wish: "agents" });
  await settle();
  State.settings.awakeAgents = false;
  fire(cup, "click");
  row.draw(false);
  assert.equal(row.draw(true), false, "a card that was closed asks nothing when it is opened again");
});

test("a system that won't be kept awake: the cup goes with its first no", async () => {
  let now = LAPTOP;
  Bridge.controls = async () => now;
  Bridge.control = async () => { now = { ...LAPTOP, cup: false }; return false; };
  await Computer.read();
  const row = buildControls(() => {});
  row.draw(true);
  const cup = row.el.childNodes[3];
  fire(cup, "click");
  row.draw(true);
  fire(row.choice.childNodes[1].childNodes[0], "click");
  await settle();
  assert.equal(row.draw(true), false);
  assert.deepEqual([cup.hidden, Computer.awake()], [true, null]);
});

test("in words", () => {
  assert.equal(awakeSays({ until: null, agents: true }), "Awake while an agent works");
  assert.equal(awakeSays({ until: null, agents: false }), "Awake until you end it");
});
