// Work from the phone, as the island's page has it (src/core/phone.ts, src/island/phone.ts): what it says of the sessions when
// it is asked, what of them never leaves, and what stands here of what was done from there. Who may ask is Rust's to know
// (src-tauri/src/phone).

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-window.mjs");
await import("./fake-dom.mjs");
const { IslandBridge } = await import("../src/core/bridge.ts");
const { howItIs, nameIn, numbered, within } = await import("../src/core/phone.ts");
const { Plans } = await import("../src/core/planned.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { answerTo, deskNow, did } = await import("../src/island/phone.ts");
const { tellPhone } = await import("../src/island/phone-line.ts");

await setLang("en");

const HOME = "/home/ada/shop-web";
const flashes = [];
const host = { flash: (...news) => void flashes.push(news), halts: () => [] };

/** A session of this project, called after what its user wrote, in a worktree that is, too. */
function session(id, more = {}, cwd = `${HOME}/.nobi/worktrees/acme-refunds`) {
  const s = State.touch(id, cwd, "Refund the ACME webhook");
  Object.assign(s, { root: cwd, title: "Refund the ACME webhook", hears: true, state: "working", over: false, ...more });
  return s;
}
const answer = (text, asks) => ({ text, cut: false, line: text.split("\n")[0], ...(asks ? { asks } : {}) });

beforeEach(() => {
  State.settings = { ...DEFAULT_SETTINGS, phoneApprovals: true, phoneWork: true };
});
afterEach(() => {
  State.sessions = [];
  State.approvals = [];
  State.plans = {};
  State.paused = false;
  State.quiet = null;
  Plans.heard([]);
  flashes.length = 0;
});

test("a session goes by its project's name and by nothing that anybody has written", () => {
  session("a", { startedAt: 1 });
  session("b", { startedAt: 2, state: "finished", over: true, fresh: true, answer: answer("All tests pass.") });
  session("c", { startedAt: 3, agent: "Codex" }, "/home/ada/api");
  const desk = deskNow();
  assert.deepEqual(desk.sessions.map(({ id, name, agent, is, says, stops }) => [id, name, agent, is, says, stops]), [
    ["b", "shop-web 2", "Claude Code", "done", "All tests pass.", false],
    ["a", "shop-web", "Claude Code", "works", "", true],
    ["c", "api", "Codex", "works", "", true],
  ]);
  const all = JSON.stringify(desk);
  for (const theirs of ["ACME", "acme", "Refund", "worktrees"]) assert.ok(!all.includes(theirs), `${theirs}: ${all}`);
  // What is read on a phone stays true: the first one ends, and the second keeps its number.
  State.endSession("a");
  session("d", { startedAt: 4 });
  const names = Object.fromEntries(deskNow().sessions.map(({ id, name }) => [id, name]));
  assert.deepEqual(names, { b: "shop-web 2", c: "api", d: "shop-web" });
});

test("numbers are given to nobody twice, whoever goes", () => {
  const all = (...ids) => ids.map((id) => ({ id, project: id.startsWith("x") ? "x" : "p" }));
  const first = numbered(all("a", "b", "x1", "c"), new Map());
  assert.deepEqual([...first], [["a", 1], ["b", 2], ["x1", 1], ["c", 3]]);
  const then = numbered(all("c", "new", "b"), first);
  assert.deepEqual(Object.fromEntries(then), { c: 3, b: 2, new: 1 });
});

test("how one stands is told apart where it counts: who asks in a window of its own hears nothing from there", () => {
  const s = session("a");
  const is = (state, waits = false, more = {}) => howItIs(Object.assign(s, { state, ...more }), waits);
  assert.deepEqual(
    ["working", "thinking", "approval", "question", "finished", "error", "ratelimit", "idle", "elsewhere"].map((state) => is(state)),
    ["works", "works", "waits", "asks", "done", "failed", "failed", "idle", "elsewhere"],
  );
  assert.deepEqual([is("working", true), is("elsewhere", true)], ["waits", "elsewhere"]);
});

test("a request that waits, a question and a failure are said as that", () => {
  const s = session("a", { state: "approval" });
  State.approvals = [{ sessionId: "a", requestId: "r", kind: "permission" }];
  assert.deepEqual([deskNow().sessions[0].is, deskNow().sessions[0].stands], ["waits", "Needs approval"]);
  State.approvals = [];
  Object.assign(s, { state: "question", over: true, answer: answer("I've fixed it.\n\nShall I push?", "Shall I push?") });
  const [asks] = deskNow().sessions;
  assert.deepEqual([asks.is, asks.stands, asks.says], ["asks", "Has a question", "I've fixed it.\n\nShall I push?"]);
  Object.assign(s, { state: "error", failure: "Overloaded" });
  assert.deepEqual([deskNow().sessions[0].is, deskNow().sessions[0].says], ["failed", "Overloaded"]);
});

test("limits and plans are a line each, and a plan says when, who and where, not what", () => {
  const at = new Date(2027, 0, 1, 12, 0).getTime();
  const window = (used, hours) => ({ used, resetsAt: at + hours * 3_600_000, at });
  State.plans = { claude: { fiveHour: window(41, 2), sevenDay: null }, codex: { fiveHour: null, sevenDay: window(92.4, 5) } };
  const desk = deskNow(at);
  assert.deepEqual(desk.limits, ["Claude · 5-hour limit 41% · resets at 14:00", "Codex · weekly limit 92% · resets at 17:00"]);
  const plan = (id, more) => ({
    id, name: "ACME refunds", wish: { folder: "/w/api", prompt: "refund ACME", agent: "codex" }, agent: "Codex", files: [], when: { on: "time", at: at + 3 * 3_600_000 },
    next: null, awake: false, paused: false, asks: null, begins: false, run: null, last: null, says: "", ...more,
  });
  Plans.heard([plan(1), plan(2, { paused: true })]);
  assert.deepEqual(deskNow(at).planned, ["15:00 · Codex · api"]);
});

test("whom it can start is looked for when somebody there asks: the launcher is opened by nobody", async () => {
  const before = IslandBridge.launchAgents;
  const offered = async () => (await answerTo({ ask: 1, what: "desk" })).agents.map(({ name }) => name);
  State.hooks = { claude: true };
  try {
    IslandBridge.launchAgents = async () => [];
    assert.deepEqual(await offered(), []);
    // It is installed while Nobi runs.
    IslandBridge.launchAgents = async () => [{ id: "claude", name: "Claude Code" }];
    assert.deepEqual(await offered(), ["Claude Code"]);
    // Whoever looks and fails, or never comes back, holds nobody up.
    IslandBridge.launchAgents = async () => { throw new Error("gone"); };
    assert.deepEqual(await offered(), ["Claude Code"]);
    const begun = performance.now();
    await within(new Promise(() => {}), 30);
    assert.ok(performance.now() - begun < 1_000);
  } finally {
    IslandBridge.launchAgents = before;
    State.hooks = null;
  }
});

test("what has changed is told by name and number, and its lines only when that one is asked for", async () => {
  const s = session("a", {}, HOME);
  s.changes = [
    { file: `${HOME}/src/cart.ts`, added: 3, removed: 1, diff: "+a\n-b", cut: false, created: false, t: 1 },
    { file: "/etc/hosts", added: 1, removed: 0, diff: "+x", cut: false, created: false, t: 1 },
    { file: "/tmp/hosts", added: 2, removed: 0, diff: "+y", cut: false, created: false, t: 1 },
    { file: `${HOME}/logo.png`, added: 0, removed: 0, diff: "", cut: false, created: true, t: 1 },
  ];
  const ask = (what, file) => answerTo({ ask: 1, what, session: "a", file });
  assert.deepEqual(await ask("changes"), [
    { file: "src/cart.ts", added: 3, removed: 1, diff: true },
    { file: "hosts", added: 1, removed: 0, diff: true },
    { file: "hosts", added: 2, removed: 0, diff: false },
    { file: "logo.png", added: 0, removed: 0, diff: false },
  ]);
  assert.equal(await ask("diff", "src/cart.ts"), "+a\n-b");
  assert.equal(await ask("diff", "hosts"), "+x");
  for (const other of ["cart.ts", `${HOME}/src/cart.ts`, "../../etc/passwd", ""]) assert.equal(await ask("diff", other), "", other);
  // What git says of the turn comes before what its tools have told.
  s.result = { turned: { root: HOME, files: [{ file: "src/a.ts", added: 1, removed: 0, diff: "@@\n+z", created: false, gone: false }], more: 0 } };
  assert.deepEqual(await ask("changes"), [{ file: "src/a.ts", added: 1, removed: 0, diff: true }]);
  assert.equal(await answerTo({ ask: 1, what: "changes", session: "gone" }), null);
});

test("a file goes by its way in its project, and one from outside by its name", () => {
  for (const [root, file, name] of [
    ["/w/shop", "/w/shop/src/a.ts", "src/a.ts"], ["/w/shop/", "/w/shop/a.ts", "a.ts"], ["/w/shop", "src/a.ts", "src/a.ts"], ["/w/shop", "./a.ts", "a.ts"],
    ["/w/shop", "/w/shop-web/a.ts", "a.ts"], ["C:\\w\\Shop", "c:\\w\\shop\\src\\a.ts", "src/a.ts"], ["", "/home/ada/.ssh/id", "id"],
  ]) assert.equal(nameIn(root, file), name, file);
});

test("what was done from there stands here: on the timeline, with what waits, and for a moment on the island", () => {
  const s = session("a", { fresh: true });
  const last = () => s.steps.at(-1).text;
  did(host, { what: "told", session: "a", text: "Use pnpm", picture: false, id: 7 });
  did(host, { what: "told", session: "a", text: "", picture: true, id: 8 });
  assert.deepEqual(s.told, [{ id: 7, text: "Use pnpm" }, { id: 8, text: "", files: ["Picture"] }]);
  assert.deepEqual([last(), s.fresh], ["» From the phone: Picture", false]);
  assert.deepEqual(flashes[0].slice(0, 2), ["From the phone · Refund the ACME webhook: Use pnpm", "info"]);
  // It waits for an answer at the computer first: its agent isn't about to read it any more.
  did(host, { what: "held", session: "a", id: 7 });
  assert.deepEqual(s.told.map(({ id }) => id), [8]);
  did(host, { what: "stopped", session: "a" });
  assert.equal(last(), "■ Stopped from the phone");
  did(host, { what: "started", name: "Codex", project: "api" });
  assert.equal(flashes.at(-1)[0], "Started from the phone: Codex · api");
  // A long one is cut there, and whole on hover.
  const long = "word ".repeat(200).trim();
  did(host, { what: "told", session: "a", text: long, picture: false, id: null });
  assert.ok(last().length < 120 && last().endsWith("…") && s.steps.at(-1).title.endsWith(long), last());
  assert.ok(flashes.at(-1)[0].length < 150 && flashes.at(-1)[3] === true);
  // Of a session that is gone there is nothing to say.
  flashes.length = 0;
  did(host, { what: "told", session: "gone", text: "x", picture: false, id: 1 });
  assert.equal(flashes.length, 0);
});

test("whoever wants quiet isn't told of each message, and always that the door was shut", () => {
  const s = session("a");
  State.quiet = "hours";
  did(host, { what: "told", session: "a", text: "Use pnpm", picture: false, id: null });
  assert.deepEqual([flashes.length, s.told.length, s.steps.at(-1).text], [0, 0, "» From the phone: Use pnpm"]);
  did(host, { what: "flood" });
  assert.match(flashes[0][0], /too many wrong messages/);
  assert.deepEqual([flashes[0][1], flashes[0][3]], ["warn", true]);
});

test("a turn that ends with a question goes to whoever works from there, in the agent's words", () => {
  const told = [];
  const before = IslandBridge.phoneDone;
  IslandBridge.phoneDone = async (...news) => void told.push(news);
  try {
    const s = session("a", { state: "question", over: true, answer: answer("I've fixed it.\n\nShall I push?", "Shall I push?") });
    const asks = { project: "shop-web", agent: "Claude Code", says: "I've fixed it.\n\nShall I push?" };
    tellPhone(s);
    assert.deepEqual(told.splice(0), [["? shop-web: Has a question", "a", asks]]);
    State.settings = { ...State.settings, phoneWork: false };
    tellPhone(s);
    assert.deepEqual(told, [], "as it has always been: nothing, unless it was asked for");
    State.settings = { ...State.settings, phoneDone: true };
    tellPhone(s);
    assert.deepEqual(told.splice(0), [["? shop-web: Has a question", "a", null]], "and then not what it asks");
    State.settings = { ...State.settings, phoneWork: true, phoneDone: false };
    Object.assign(s, { state: "finished", answer: answer("Done.") });
    tellPhone(s);
    State.paused = true;
    s.state = "question";
    s.answer = answer("Shall I?", "Shall I?");
    tellPhone(s);
    State.paused = false;
    State.settings = { ...State.settings, phoneApprovals: false };
    tellPhone(s);
    assert.deepEqual(told, []);
  } finally {
    IslandBridge.phoneDone = before;
  }
});
