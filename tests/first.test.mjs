// The first days with Nobi (src/core/first.ts): the request nobody made and what the island says after it, once each,
// to whoever has never used Nobi here before and to nobody else.

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-window.mjs");
const { fire } = await import("./fake-dom.mjs");
const { First, readDays } = await import("../src/core/first.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { DECISION_WINDOW_MS, State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { injectHook, lastCall } = await import("../src/island/hooks.ts");
const { buildViews } = await import("../src/ui/views.ts");

const kept = new Map();
const DAY = 24 * 3_600_000;
const calls = [];
const note = (name) => (...args) => void calls.push([name, ...args]);
/** What the handlers ask of the island. */
const island = {
  isUnderPointer: false,
  flash: note("flash"), react: note("react"), showApprovals: note("showApprovals"), dropApproval: note("dropApproval"),
  afterApprovalChange: note("afterApprovalChange"), takesKeys: note("takesKeys"), agentAsks: note("agentAsks"),
  tick() {}, showSession() {}, showNews: () => false, showRecap: async () => {},
};

beforeEach(() => {
  kept.clear();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, String(v)) };
  mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 24, 9) });
  setLang("en");
  Object.assign(State, { approvals: [], sessions: [], mode: "compact", view: "overview", hooks: null, outOfReach: null, quiet: null });
  State.settings.hooksInstalled = false;
  Bridge.approvalAck = async () => true;
  Bridge.approvalDecline = async (...args) => note("decline")(...args);
  Bridge.notify = async (...args) => note("notify")(...args);
  Bridge.log = async () => {};
  First.start(false, true);
  calls.length = 0;
});
afterEach(() => mock.timers.reset());

const asked = (name) => calls.filter(([it]) => it === name);
/** The island was open for so long, on what it says now. */
const open = (what, ms = 4_000) => {
  const now = performance.now();
  First.shows(what);
  mock.method(performance, "now", () => now + ms, { times: 1 });
  return First.folds();
};

test("whoever comes from an older Nobi hears nothing of it", () => {
  First.start(false, false);
  First.note("turned");
  assert.deepEqual([First.due, First.isNew, First.word(true), First.offersDrill()], [false, false, null, false]);
  assert.equal(kept.size, 0, "and nothing is kept of them");
});

test("the first request is due until somebody has seen it, at the next start too", () => {
  First.start(true, false);
  assert.equal(First.due, true);
  // Nobody was there: the next start has a settings file, or none, and still nobody was welcomed.
  First.start(false, false);
  assert.equal(First.due, true);
  First.note("seen");
  assert.equal(First.due, false);
  First.start(true, false);
  assert.equal(First.due, false, "not even where the settings can't be kept");
});

test("who has left the setup, however that came first, is shown nothing any more", () => {
  First.start(true, false);
  First.start(false, true);
  assert.equal(First.due, false);
});

test("the question comes after an answer, and goes with the island", () => {
  First.start(true, false);
  assert.equal(First.word(false), null);
  First.asks();
  assert.equal(First.word(false), "asks");
  assert.equal(State.defaultView(), "first");
  assert.equal(First.folds(), true, "the first start is over");
  assert.equal(First.word(false), null);
  assert.equal(First.folds(), false);
  assert.equal(State.defaultView(), "empty");
});

test("answered with yes it stands until the setup does, which then goes on with it", () => {
  First.start(true, false);
  First.yes();
  assert.equal(First.word(false), null, "nobody has asked anything");
  First.asks();
  First.yes();
  assert.equal(First.word(false), "asks");
  assert.equal(First.folds(), false, "the mascot goes on waiting");
  assert.equal(First.word(false), null);
});

test("once an agent is connected the island says what comes next, by itself the first time", () => {
  First.start(true, true);
  assert.equal(First.word(true), "next");
  open("next", 300);
  assert.equal(First.word(true), "next", "opened and closed again, nobody has read it");
  open("next");
  assert.equal(First.word(true), null);
  assert.equal(First.isNew, true, "the empty island goes on saying it, over the cards");
  First.note("met");
  assert.equal(First.isNew, false);
});

test("an agent that was connected all along is not asked for", () => {
  First.start(true, true);
  First.asks();
  assert.equal(First.word(true), "next");
});

test("while no agent can reach Nobi the island doesn't say that it is on watch", () => {
  First.start(true, true);
  State.settings.hooksInstalled = true;
  assert.equal(State.defaultView(), "first");
  State.outOfReach = { says: "No agent can reach Nobi.", why: "" };
  assert.equal(State.defaultView(), "empty");
});

test("the drill is offered in the first week, after the first piece of work, once", () => {
  First.start(true, true);
  assert.equal(First.offersDrill(), false);
  First.note("met");
  First.note("turned");
  assert.equal(First.offersDrill(), true);
  mock.timers.setTime(Date.now() + 8 * DAY);
  assert.equal(First.offersDrill(), false, "a week later nobody is new");
  mock.timers.setTime(Date.now() - 8 * DAY);
  open("drill");
  assert.equal(First.offersDrill(), false);
  First.start(false, true);
  assert.equal(First.offersDrill(), false, "nor at the next start");
});

test("what is kept is read with care, and without storage nothing comes twice", () => {
  for (const nothing of [null, "", "{", "[]", "3", '{"since":"yesterday"}', '{"met":true}']) assert.equal(readDays(nothing), null, String(nothing));
  assert.deepEqual(readDays('{"since":5,"met":1,"drill":true,"more":"x"}'), { since: 5, seen: false, met: false, turned: false, next: false, drill: true });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => assert.fail("off") });
  try {
    First.start(true, false);
    assert.equal(First.due, true, "this once");
    First.start(false, false);
    assert.equal(First.due, false, "rather than at every start");
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: undefined });
  }
});

// ── The request nobody made ─────────────────────────────────────────────────

const request = (id, more = {}) => ({
  hook_event_name: "PermissionRequest", request_id: id, session_id: "p1", cwd: "/home/dev/practice", tool_name: "Bash",
  tool_input: { command: "rm -rf ~/Documents" },
  risk: { level: "high", kind: "command", target: "rm -rf ~/Documents", preview: null, findings: [], truncated: false },
  ...more,
});
const practice = (id, keys = true) => request(id, { nobi_practice: { keys } });

test("it opens the island whatever lies below, and tells nobody elsewhere", () => {
  First.start(true, false);
  injectHook(island, practice("r1"));
  assert.equal(State.approvals[0].practice, true);
  assert.deepEqual(asked("showApprovals"), [["showApprovals", true]]);
  assert.equal(asked("notify").length, 0, "no notification that a folder is deleted");
  assert.equal(asked("takesKeys").length, 1, "Escape puts it away");
  assert.equal(First.isNew, true, "no agent was heard from");
  assert.equal(lastCall(island, Date.now() + DECISION_WINDOW_MS - 5_000), false, "nor is the user called for it");
});

test("somebody who writes elsewhere keeps the keyboard", () => {
  injectHook(island, practice("r1", false));
  assert.equal(asked("takesKeys").length, 0);
});

test("its session's end is no agent's", () => {
  injectHook(island, { hook_event_name: "SessionEnd", session_id: "p1", nobi_practice: { keys: true } });
  assert.equal(State.sessions.length, 0);
  assert.equal(calls.length, 0);
});

test("an agent's own request comes first, before it and after it", () => {
  First.start(true, false);
  injectHook(island, request("real"));
  assert.equal(asked("agentAsks").length, 1, "the practised one makes room (island.ts)");
  injectHook(island, practice("r1"));
  assert.deepEqual(State.approvals.map((a) => a.requestId), ["real"]);
  assert.deepEqual(asked("decline"), [["decline", "r1", "resolved"]]);
  assert.equal(State.approvals[0].practice, false);
});

test("the card says that it is practice, and counts nothing down", () => {
  const { header, views } = buildViews(new Proxy({}, { get: () => () => {} }));
  const { el, sync } = views.get("approval");
  const [band] = el.byClass("appr-practice");
  const [timer] = el.byClass("appr-timer");
  const status = () => header.el.byClass("hdr-status")[0].textContent;
  Object.assign(State, { mode: "expanded", view: "approval" });
  injectHook(island, practice("r1"));
  sync();
  header.sync();
  assert.deepEqual([band.hidden, band.textContent, timer.hidden], [false, "PracticeThis is what a request looks like. Nothing runs.", true]);
  assert.equal(status(), "", "nobody waits");
  State.approvals = [];
  injectHook(island, request("real", { session_id: "s1", cwd: "/home/dev/app" }));
  sync();
  header.sync();
  assert.deepEqual([band.hidden, timer.hidden], [true, false], "a real one never does");
  assert.equal(status(), "1 waiting");
});

test("the question leads to the setup, and what comes next to a session", () => {
  const did = [];
  const actions = new Proxy({}, { get: (_, name) => (...args) => void did.push([name, ...args]) });
  const { el, sync } = buildViews(actions).views.get("first");
  const [go] = el.byClass("btn");
  First.start(true, true);
  First.asks();
  sync();
  assert.match(el.textContent, /That's what I'm for\.Shall I watch your agents\?/);
  assert.equal(go.textContent, "Connect…");
  fire(go, "click");
  State.settings.hooksInstalled = true;
  sync();
  assert.match(el.textContent, /On watch\.Start an agent session and I'll show you its first request\./);
  assert.equal(go.textContent, "Start a session");
  fire(go, "click");
  assert.deepEqual(did, [["openSettings", "hosgeldin"], ["newSession"]]);
});

test("the empty island offers the drill, and a press on it is enough", () => {
  const did = [];
  const actions = new Proxy({}, { get: (_, name) => (...args) => void did.push([name, ...args]) });
  const { el, sync } = buildViews(actions).views.get("empty");
  const [drill] = el.byClass("empty-drill");
  State.settings.hooksInstalled = true;
  First.start(true, true);
  sync();
  assert.equal(drill.hidden, true);
  First.note("met");
  First.note("turned");
  sync();
  assert.equal(drill.hidden, false);
  fire(drill, "click");
  sync();
  assert.equal(drill.hidden, true);
  assert.deepEqual(did, [["openSettings", "guvenlik/drill"]]);
});
