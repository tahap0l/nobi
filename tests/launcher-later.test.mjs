// The launcher (src/ui/launcher.ts) set to start an agent later: what is planned is what was chosen, and nothing starts.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { Plans } = await import("../src/core/planned.ts");
const { State } = await import("../src/core/state.ts");
await setLang("en");

const HOME = "/src/shop";
const HOUR = 3_600_000;
let did = [];
let refuses = "";
Bridge.launchPlace = async () => ({ home: HOME, from: "main", changes: 2, settings: [".env"], left: [] });
Bridge.plannedPut = async (asked, files) => {
  did.push(["plans", asked, files]);
  if (refuses) throw new Error(refuses);
  return { id: asked.id ?? 7, all: [], masked: asked.wish.prompt.includes("sk-") };
};
Bridge.plannedDrop = async (id) => (did.push(["drops", id]), []);
Object.assign(IslandBridge, {
  launchAgents: async () => [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }],
  launchFiles: async () => [],
  launchSession: async (wish) => (did.push(["starts", wish]), { tree: null }),
  plannedFiles: async (id) => void did.push(["files", id]),
});
const { buildLauncher } = await import("../src/ui/launcher.ts");
const settled = () => new Promise((done) => setTimeout(done, 5));

let said = [];
let filled = [];
async function make() {
  const launcher = buildLauncher({ focus() {}, back() {}, say: (text, kind) => said.push([text, kind ?? ""]), changed() {}, openSettings() {}, fill: (text) => filled.push(text), send() {}, showSession() {} });
  launcher.open(true);
  launcher.aim(HOME, "codex");
  await settled();
  return launcher;
}
const all = (launcher) => [...launcher.rows.descendants(), ...launcher.clock.descendants()];
const shown = (el) => { for (let at = el; at; at = at.parentNode) if (at.hidden) return false; return true; };
const button = (launcher, text) => all(launcher).find((e) => e.tagName === "BUTTON" && e.textContent.startsWith(text) && shown(e));
const clock = (launcher) => all(launcher).find((e) => e.classList.contains("asst-clock"));
const field = (launcher, name = "when-field") => all(launcher).find((e) => e.classList.contains(name));
const types = (launcher, text, name) => {
  const it = field(launcher, name);
  it.value = text;
  fire(it, "input");
};
const understood = (launcher) => all(launcher).find((e) => e.classList.contains("when-said")).textContent;
const press = (launcher, text) => {
  const it = button(launcher, text);
  assert.ok(it, `${text}: ${launcher.rows.textContent}`);
  fire(it, "click");
};
const planned = () => did.filter(([what]) => what === "plans").map(([, asked]) => asked);

beforeEach(() => {
  [did, said, filled, refuses] = [[], [], [], ""];
  State.sessions = [];
  State.plans = {};
});

test("who never needs it sees a clock and nothing else", async () => {
  const launcher = await make();
  assert.ok(shown(clock(launcher)));
  assert.equal(launcher.button().text, "Start");
  assert.ok(!button(launcher, "Now") && !button(launcher, "Every day"));
  await launcher.start("fix the login test");
  assert.deepEqual(did.map(([what]) => what), ["starts"]);
});

test("with a time it is planned, as it was chosen, and nothing starts", async () => {
  const launcher = await make();
  fire(clock(launcher), "click");
  assert.deepEqual([launcher.button().text, launcher.button().ready], ["Schedule", false], "there is no time yet");
  assert.deepEqual(await launcher.start("fix the login test"), { ok: null, stays: true });
  assert.deepEqual(did, []);

  types(launcher, "in 2 hours");
  assert.equal(launcher.button().ready, true);
  assert.match(launcher.button().title, /^Start Codex in shop: /);
  press(launcher, "Keep the computer awake");
  const before = Date.now();
  assert.deepEqual(await launcher.start("fix the login test"), { ok: true, stays: true });
  assert.deepEqual(did.map(([what]) => what), ["plans"], "with a press it starts, and only with one");
  const [[, { when, ...asked }, files]] = did;
  assert.deepEqual(asked, {
    id: undefined, name: "", awake: true,
    wish: { folder: HOME, prompt: "fix the login test", agent: "codex", tree: true, along: { settings: false, changes: false }, bounds: { only: [], keep: [], network: false, commands: false, minutes: 0 } },
  });
  assert.equal(files, true, "what lies in the launcher goes along");
  assert.ok(when.on === "time" && Math.abs(when.at - before - 2 * HOUR) < 2_000, JSON.stringify(when));
  assert.match(said.at(-1)[0], /^Codex, shop: /);
  // The next one is for now again.
  assert.equal(launcher.button().text, "Start");
  assert.ok(!button(launcher, "Now"));
});

test("what isn't understood is not guessed at, and a press on the clock is now again", async () => {
  const launcher = await make();
  fire(clock(launcher), "click");
  for (const [line, says] of [["whenever", ""], ["tomorrow", ""], ["3 am", "03:00"], ["3", "03:00"]]) {
    types(launcher, line);
    assert.equal(understood(launcher).slice(-5), says, line);
    assert.equal(launcher.button().ready, !!says, line);
  }
  fire(clock(launcher), "click");
  await launcher.start("fix the login test");
  assert.deepEqual(did.map(([what]) => what), ["starts"]);
});

test("the limit is offered where somebody knows when it is over, for the agent that has one", async () => {
  const launcher = await make();
  fire(clock(launcher), "click");
  assert.ok(!button(launcher, "When the limit"), "nobody knows");
  const now = Date.now();
  State.plans = { codex: { fiveHour: { used: 60, resetsAt: now + HOUR, at: now }, sevenDay: null, at: now } };
  launcher.sync();
  press(launcher, "When the limit resets");
  await launcher.start("go on with the cart");
  assert.deepEqual(planned()[0].when, { on: "limit", at: now + HOUR });
  // The week is used up: then it is over once that comes back.
  State.plans = { codex: { fiveHour: { used: 60, resetsAt: now + HOUR, at: now }, sevenDay: { used: 100, resetsAt: now + 50 * HOUR, at: now }, at: now } };
  fire(clock(launcher), "click");
  press(launcher, "When the limit resets");
  await launcher.start("go on with the cart");
  assert.deepEqual(planned()[1].when, { on: "limit", at: now + 50 * HOUR });
  launcher.aim(HOME, "claude");
  fire(clock(launcher), "click");
  assert.ok(!button(launcher, "When the limit"), "that is another plan");
});

test("a session that is at work can be waited for, one that rests can't", async () => {
  const launcher = await make();
  const web = State.touch("s1", "/src/shop-web", "shop-web");
  const docs = State.touch("s2", "/src/docs", "docs");
  Object.assign(web, { over: false, state: "working" });
  Object.assign(docs, { over: true, state: "finished" });
  fire(clock(launcher), "click");
  launcher.sync();
  assert.ok(!button(launcher, "When docs is done"));
  press(launcher, "When shop-web is done");
  // It is done while the line is still being written: it stays what was chosen.
  Object.assign(web, { over: true, state: "finished" });
  launcher.sync();
  await launcher.start("write the tests for it");
  assert.deepEqual(planned()[0].when, { on: "after", session: "s1", name: "shop-web" });
});

test("a rhythm is one press more, and has a name", async () => {
  const launcher = await make();
  fire(clock(launcher), "click");
  types(launcher, "9:00");
  assert.ok(!shown(field(launcher, "when-name")));
  press(launcher, "Weekdays");
  assert.ok(shown(field(launcher, "when-name")));
  assert.ok(!button(launcher, "Keep the computer awake"), "it would never sleep");
  types(launcher, "Last night's CI", "when-name");
  await launcher.start("look at last night's CI");
  const [{ name, when }] = planned();
  assert.equal(name, "Last night's CI");
  assert.deepEqual([when.on, when.time, when.rule.every, when.rule.on], ["again", "09:00", "week", [1, 2, 3, 4, 5]]);
  // Typed, it says the same.
  fire(clock(launcher), "click");
  types(launcher, "every Monday and Thursday at 9");
  await launcher.start("look at last night's CI");
  assert.deepEqual(planned()[1].when.rule.on, [1, 4]);
});

const DAILY = {
  id: 4, name: "CI", agent: "Claude Code", files: ["a.png"], next: Date.now() + HOUR, awake: false, paused: false, asks: null, begins: false, run: null, last: null, says: "",
  wish: { folder: HOME, prompt: "look at the CI\n\nIn this task, work only in: src", agent: "claude", tree: false, along: { settings: false, changes: false }, bounds: { only: ["src"], keep: [], network: true, commands: false, minutes: 0 } },
  when: { on: "again", time: "09:00", rule: { every: "week", on: [1, 4], since: "2026-01-01" }, day: "2027-01-04" },
};

test("one that is changed stands there as it will go out, and only what is touched changes", async () => {
  const launcher = await make();
  Plans.heard([DAILY]);
  launcher.change(DAILY);
  await settled();
  assert.deepEqual(filled, [DAILY.wish.prompt]);
  assert.deepEqual(did, [["files", 4]], "what goes along lies there as well");
  assert.deepEqual([launcher.button().text, launcher.button().ready], ["Save", true]);
  await launcher.start(DAILY.wish.prompt);
  assert.deepEqual(planned()[0], { id: 4, name: "CI", wish: DAILY.wish, when: DAILY.when, awake: false }, "the task's bounds aren't said twice");
  // Another hour of the same days.
  launcher.change(DAILY);
  types(launcher, "10:30");
  await launcher.start(DAILY.wish.prompt);
  assert.deepEqual(planned()[1].when, { ...DAILY.when, time: "10:30" });
  // And once after all.
  launcher.change(DAILY);
  press(launcher, "Once");
  await launcher.start(DAILY.wish.prompt);
  assert.equal(planned()[2].when.on, "time");
  Plans.heard([]);
});

test("a time nobody touches stays as it is, to the second; one that is over is asked for anew", async () => {
  const launcher = await make();
  const soon = { ...DAILY, id: 5, name: "", when: { on: "time", at: Date.now() + HOUR + 12_345 } };
  launcher.change(soon);
  await launcher.start("look at the CI, and at the docs");
  assert.deepEqual([planned()[0].id, planned()[0].when], [5, soon.when]);
  const missed = { ...soon, id: 6, when: { on: "time", at: Date.now() - HOUR }, asks: { is: "missed", at: Date.now() - HOUR }, next: null };
  launcher.change(missed);
  assert.equal(field(launcher).value, "");
  assert.equal(launcher.button().ready, false);
  types(launcher, "in 2 hours");
  await launcher.start("look at the CI");
  assert.equal(planned()[1].id, 6);
  assert.ok(Math.abs(planned()[1].when.at - Date.now() - 2 * HOUR) < 60_000);
});

test("one for once that is started now after all isn't started again at its time", async () => {
  const launcher = await make();
  const once = { ...DAILY, id: 5, when: { on: "time", at: Date.now() + HOUR } };
  launcher.change(once);
  press(launcher, "Now");
  assert.equal(launcher.button().text, "Start");
  await launcher.start("look at the CI");
  assert.deepEqual(did.map(([what, it]) => (what === "drops" ? [what, it] : [what])), [["files"], ["starts"], ["drops", 5]]);
  did = [];
  // One that comes again has its days all the same.
  launcher.change(DAILY);
  press(launcher, "Now");
  await launcher.start("look at the CI");
  assert.deepEqual(did.map(([what]) => what), ["files", "starts"]);
  did = [];
  // And once it was put away, what stands there is a message like any other.
  launcher.change(once);
  fire(clock(launcher), "click");
  await launcher.start("something else");
  assert.deepEqual(did.map(([what]) => what), ["files", "starts"]);
});

test("where it can't be planned that is said, and all of it stays", async () => {
  const launcher = await make();
  for (const [why, says] of [["planned_full", "Ten can be scheduled at most."], ["That folder can't be used.", "That folder can't be used."]]) {
    refuses = why;
    if (!button(launcher, "Now")) fire(clock(launcher), "click");
    types(launcher, "in 2 hours");
    assert.deepEqual(await launcher.start("fix it"), { ok: false, stays: true });
    assert.deepEqual(said.at(-1), [says, "error"]);
    assert.equal(launcher.button().text, "Schedule");
  }
  // It began while somebody was changing it: what stands here is a new one.
  Plans.heard([DAILY]);
  launcher.change(DAILY);
  Plans.heard([]);
  refuses = "planned_gone";
  await launcher.start("fix it");
  assert.equal(launcher.button().text, "Schedule");
  refuses = "";
  await launcher.start("fix it with sk-ant-0000-1111-2222-3333-4444");
  assert.equal(planned().at(-1).id, undefined);
  assert.equal(said.at(-1)[1], "error", "a key was left out, and that is said");
});

test("things to begin with are texts for the box: none of them sends, pushes or closes anything", async () => {
  const launcher = await make();
  press(launcher, "Scheduled");
  for (const [name, at] of [["Last night's CI", "on weekdays, 09:00"], ["Dependencies", "every Monday, 10:00"], ["The week's log", "every Friday, 17:00"], ["New issues", "every Monday, 09:00"]]) {
    press(launcher, name);
    assert.equal(understood(launcher), at, name);
    assert.equal(field(launcher, "when-name").value, name);
    assert.match(filled.at(-1), /Don't (?:push|commit|answer)/, name);
  }
  assert.deepEqual(did, [], "and nothing is planned by that");
  await launcher.start(filled.at(-1));
  assert.deepEqual([planned()[0].name, planned()[0].when.rule.on], ["New issues", [1]]);
});
