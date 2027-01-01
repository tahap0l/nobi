// What becomes of what was planned (src/island/planned.ts): the island finds its session, says how it ended and when another
// one is done, and the mascot has it in its morning and in its letter. And the rows it stands in (src/ui/planned-rows.ts).
// When it starts is decided in src-tauri/src/planned.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { Plans } = await import("../src/core/planned.ts");
const { State } = await import("../src/core/state.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { tellLetter } = await import("../src/island/letters.ts");
const { factsFor } = await import("../src/island/nudges.ts");
const { began, lookAtPlans, planWaits, watchPlans } = await import("../src/island/planned.ts");
const { buildPlannedRows } = await import("../src/ui/planned-rows.ts");
await setLang("en");

const HOUR = 3_600_000;
let told = [];
let letters = [];
Bridge.notify = Bridge.log = async () => {};
Bridge.letterHas = async (letter) => void letters.push(letter);
Bridge.planned = async () => [];
Object.assign(IslandBridge, {
  plannedHeard: async (...all) => void told.push(["heard", ...all]),
  plannedOver: async (...all) => void told.push(["over", ...all]),
  plannedAfter: async (session, done, at) => void told.push(["after", session, done, Math.abs(Date.now() - at) < 1_000]),
  plannedLimit: async (...all) => void told.push(["limit", ...all]),
});
watchPlans();

const island = { flash() {}, react() {}, showSession() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showRecap: async () => {}, showNews: () => false };
const send = (id, event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: id, cwd: "/w/shop/.nobi/worktrees/ci", nobi_parents: [{ pid: 7, name: "zsh" }], ...extra });
const begins = (id, extra) => send(id, "UserPromptSubmit", { prompt: "look at the CI", ...extra });
const ends = (id, text = "Two runs broke. Both for the same reason.", extra = {}) => send(id, "Stop", { nobi_answer: { text, cut: false }, ...extra });

const wish = { folder: "/w/shop", prompt: "look at the CI", agent: "claude", tree: true, along: { settings: false, changes: false } };
const ONE = { id: 1, name: "", wish, agent: "Claude Code", files: [], when: { on: "time", at: 0 }, next: null, awake: false, paused: false, asks: null, begins: false, run: null, last: null, says: "" };
const again = (more = {}) => ({ ...ONE, id: 2, name: "CI", when: { on: "again", time: "09:00", rule: { every: "day", since: "2026-01-01" }, day: "2027-01-02" }, next: Date.now() + HOUR, ...more });
const run = (session = null, at = Date.now()) => ({ at, session, folder: "/w/shop/.nobi/worktrees/ci", tree: "ci" });
const facts = () => told.splice(0);

beforeEach(() => {
  Plans.heard([]);
  State.sessions = [];
  State.approvals = [];
  State.plans = {};
  Object.assign(State, { paused: false, mode: "compact", view: "overview", detailId: null });
  Object.assign(State.settings, { buddy: true, saysBack: true, talkLevel: "normal", expandOnFinish: false, staleMinutes: 45 });
  tellLetter();
  [told, letters] = [[], []];
});

test("its session is found, and how it ended goes to its row: a seal and one sentence", () => {
  const r = run();
  Plans.heard([again({ run: r })]);
  assert.deepEqual(facts(), [], "nobody was heard of yet");
  send("other", "UserPromptSubmit", { cwd: "/w/blog", prompt: "x" });
  begins("s1");
  lookAtPlans();
  assert.deepEqual(facts(), [["heard", 2, r.at, "s1"]], "and told once");
  Plans.heard([again({ run: { ...r, session: "s1" } })]);
  ends("s1");
  lookAtPlans();
  lookAtPlans();
  assert.deepEqual(facts(), [["over", 2, r.at, "said", false, "Two runs broke."]]);
  // Somebody has looked at what came of it.
  Plans.heard([again({ last: { at: r.at, seal: "said" } })]);
  const check = { id: "t", line: "npm test", env: "e", moved: false };
  Object.assign(State.session("s1").result, {
    turned: { files: [{ file: "a.ts", added: 1, removed: 0 }], more: 0, print: "p", root: "/w/shop" }, now: null, checks: { checks: [check] },
    ran: [{ check: "t", outcome: "passed", tree: "p", env: "e", line: "npm test" }], running: null,
  });
  lookAtPlans();
  assert.deepEqual(facts(), [["over", 2, r.at, "verified", false, "Two runs broke."]]);
});

test("red tests are a failure of whoever changed the files, and not of a run that only looked", () => {
  const check = { id: "t", line: "npm test", env: "e", moved: false };
  const turned = (files) => ({ files, more: 0, print: "p", root: "/w/shop" });
  const red = { now: null, checks: { checks: [check] }, ran: [{ check: "t", outcome: "failed", tree: "p", env: "e", line: "npm test" }], running: null };
  for (const [files, failed] of [[[{ file: "a.ts", added: 1, removed: 0 }], true], [[], false]]) {
    const r = run("s1");
    begins("s1");
    Plans.heard([again({ run: r })]);
    send("s1", "PreToolUse", { tool_name: "Bash", tool_use_id: "t", tool_input: { command: "npm test" } });
    send("s1", "PostToolUse", { tool_name: "Bash", tool_use_id: "t", tool_input: { command: "npm test" }, nobi_failed: true });
    ends("s1");
    Object.assign(State.session("s1").result, { ...red, turned: turned(files) });
    lookAtPlans();
    assert.deepEqual(facts().at(-1), ["over", 2, r.at, "failed", failed, "Two runs broke."], `${files.length} changed`);
    Plans.heard([]);
    State.sessions = [];
  }
});

test("a run that failed says why, and one that ran into its plan's limit has failed, unless it goes on by itself", () => {
  for (const [extra, seal] of [[{ error: "overloaded", last_assistant_message: "Overloaded" }, "failed"], [{ error: "rate_limit" }, "failed"], [{ error: "rate_limit", nobi_limit: { resets_at: Date.now() / 1000 + 600, goes_on: true } }, null]]) {
    const r = run("s1");
    begins("s1");
    Plans.heard([again({ run: r })]);
    send("s1", "StopFailure", extra);
    lookAtPlans();
    assert.deepEqual(facts().map(([what, , , how, failed]) => [what, how, failed]), seal ? [["over", seal, true]] : [], JSON.stringify(extra));
    Plans.heard([]);
    State.sessions = [];
  }
});

test("one that asks as it ends has ended with that, one that asks in between waits", () => {
  const r = run("s1");
  begins("s1");
  Plans.heard([again({ run: r })]);
  State.setState(State.session("s1"), "elsewhere");
  lookAtPlans();
  assert.equal(planWaits(Plans.all()[0]), true);
  assert.deepEqual(facts(), []);
  State.setState(State.session("s1"), "working");
  ends("s1", "I found the cause.\n\nShall I fix it?");
  lookAtPlans();
  assert.deepEqual(facts(), [["over", 2, r.at, "asks", false, "Shall I fix it?"]]);
});

test("what waits for a session begins once that is done, and asks where it came to nothing", () => {
  const waits = (session) => ({ ...ONE, when: { on: "after", session, name: "shop" } });
  const after = (session, ...ending) => {
    begins(session);
    Plans.heard([waits(session)]);
    assert.deepEqual(facts(), [], "it is still at work");
    for (const step of ending) step();
    lookAtPlans();
    lookAtPlans();
    const last = facts();
    Plans.heard([]);
    return last;
  };
  assert.deepEqual(after("s1", () => ends("s1")), [["after", "s1", true, true]]);
  assert.deepEqual(after("s2", () => ends("s2", "Shall I?")), [], "it goes on with the answer");
  assert.deepEqual(after("s3", () => send("s3", "StopFailure", { error: "overloaded" })), [["after", "s3", false, true]]);
  assert.deepEqual(after("s4", () => send("s4", "SessionEnd")), [["after", "s4", false, true]], "its terminal was closed");
  assert.deepEqual(after("s5", () => send("s5", "Stop", { nobi_stopped: true })), [["after", "s5", false, true]], "its user stopped it");
  // One of another agent's that was there before the island: what it is at nobody knows.
  State.touch("s6", "/w/shop", "shop");
  Plans.heard([waits("s6")]);
  lookAtPlans();
  assert.deepEqual(facts(), []);
});

test("a limit that is over at another time than was known moves it, one that has begun anew doesn't", () => {
  const at = Date.now() + HOUR;
  const five = (resetsAt, used = 100) => ({ claude: { fiveHour: { used, resetsAt, at: Date.now() }, sevenDay: null, at: Date.now() } });
  State.plans = five(at);
  Plans.heard([{ ...ONE, when: { on: "limit", at } }]);
  assert.deepEqual(facts(), []);
  State.plans = five(at + 30_000);
  lookAtPlans();
  assert.deepEqual(facts(), [], "the same one, some seconds apart");
  State.plans = five(at + 2 * HOUR);
  lookAtPlans();
  lookAtPlans();
  assert.deepEqual(facts(), [["limit", 1, at + 2 * HOUR]]);
  // It is over, and somebody's use has begun another one.
  State.plans = five(at + 7 * HOUR, 2);
  lookAtPlans(at + 1_000);
  assert.deepEqual(facts(), []);
});

const sent = { agent: "claude", name: "Claude Code", home: "/w/shop", folder: "/w/shop/.nobi/worktrees/ci", tree: "ci" };

test("what began by itself comes back as a letter and stays on the list; whoever pressed has it before them", () => {
  Plans.heard([{ ...ONE, name: "Night" }]);
  Plans.heard([]);
  began({ id: 1, at: Date.now(), pressed: false, sent });
  begins("s1");
  ends("s1");
  tellLetter();
  assert.equal(letters.at(-1)?.sessions[0], "s1", "after a minute as after ten");
  // Nobody is there, and the list lets go of what is quiet.
  const s = State.session("s1");
  const other = State.touch("s9", "/w/blog", "blog");
  s.lastEventAt = other.lastEventAt = Date.now() - 3 * HOUR;
  lookAtPlans();
  State.pruneStale();
  assert.deepEqual(State.sessions.map(({ id }) => id), ["s1"]);
  s.fresh = false;
  lookAtPlans();
  State.pruneStale();
  assert.deepEqual(State.sessions, [], "its user has seen it");

  letters = [];
  began({ id: 1, at: Date.now(), pressed: true, sent });
  begins("s2");
  ends("s2");
  tellLetter();
  assert.ok(!letters.some((letter) => letter?.sessions.includes("s2")));
});

test("the morning names what waits for an answer, then what couldn't start, then what is done", () => {
  State.settings.islandHidden = ["weather"];
  const since = Date.now() - 8 * HOUR;
  const morning = () => factsFor("morning", since, new Date())?.rows.map(({ text, is }) => `${text}: ${is}`);
  begins("m1");
  ends("m1");
  begins("m2");
  State.setState(State.session("m2"), "elsewhere");
  Plans.heard([
    again({ id: 2, name: "Done", last: { at: 11, seal: "said" } }),
    again({ id: 3, name: "Waits", run: run("m2", 12) }),
    { ...ONE, id: 4, name: "Login", asks: { is: "stuck", says: "Codex wasn't found on this computer." } },
    again({ id: 5, name: "Later" }),
  ]);
  assert.deepEqual(morning(), ["Waits: Has a question", "Login: Codex wasn't found on this computer."]);
  assert.deepEqual(factsFor("back", since)?.rows.map(({ text }) => text)[0], "Login", "and whoever is back hears what couldn't start");
  // That one's session is known by its run.
  Plans.heard([again({ id: 2, name: "Done", run: run("m1") }), again({ id: 5, name: "Later" })]);
  assert.deepEqual(morning(), ["Done: Done"]);
  State.session("m1").fresh = false;
  Plans.heard([again({ id: 5, name: "Later" })]);
  assert.equal(morning(), undefined, "nothing was so worth a word");
  // One that was for once is off the list by then, and its name is still known.
  Plans.heard([{ ...ONE, id: 8, name: "Tidy up" }]);
  Plans.heard([]);
  began({ id: 8, at: Date.now(), pressed: false, sent: { ...sent, folder: "/w/shop/.nobi/worktrees/tidy", tree: "tidy" } });
  begins("m3", { cwd: "/w/shop/.nobi/worktrees/tidy" });
  State.setState(State.session("m3"), "elsewhere");
  lookAtPlans();
  assert.deepEqual(morning(), ["Tidy up: Has a question"]);
  State.setState(State.session("m3"), "working");
  ends("m3", "Done.", { cwd: "/w/shop/.nobi/worktrees/tidy" });
  lookAtPlans();
  assert.equal(morning(), undefined, "the mascot has that in a letter");
});

// ── The rows ─────────────────────────────────────────────────────────────────

const shown = (el) => { for (let at = el; at; at = at.parentNode) if (at.hidden) return false; return true; };
const buttons = (el) => el.byTag("button").filter(shown);
const find = (el, text) => buttons(el).find((e) => e.textContent === text);
const settled = () => new Promise((done) => setTimeout(done, 5));

test("under the sessions one line stands for them, and what asks is never behind it", () => {
  const rows = buildPlannedRows({ changePlanned() {}, showSession() {} }, false);
  const lines = () => rows.el.byClass("plan-row").map((row) => row.byClass("plan-title")[0].textContent);
  rows.sync();
  assert.ok(rows.el.hidden);
  const at = (hours) => ({ when: { on: "time", at: Date.now() + hours * HOUR }, next: Date.now() + hours * HOUR });
  Plans.heard([again(), { ...ONE, id: 3, name: "b", ...at(2) }, { ...ONE, id: 4, name: "a", ...at(1) }, { ...ONE, id: 5, name: "c", ...at(3) }]);
  rows.sync();
  assert.deepEqual(lines(), ["a"], "the next one; what comes again is in the launcher");
  fire(find(rows.el, "+2 scheduled"), "click");
  assert.deepEqual(lines(), ["a", "b", "c"]);
  fire(rows.el.byClass("plan-more")[0], "click");
  Plans.heard([{ ...ONE, id: 4, name: "a", ...at(1) }, { ...ONE, id: 5, name: "c", asks: { is: "missed", at: Date.now() } }, again({ asks: { is: "failed" }, paused: true, next: null }), { ...ONE, id: 6, name: "d", ...at(9) }]);
  rows.sync();
  assert.deepEqual(lines(), ["CI", "c"]);
});

test("a row does what it says, and why it can't stands below it", async () => {
  const did = [];
  let why = "";
  Object.assign(Bridge, {
    plannedStart: async (id) => { did.push(["start", id]); if (why) throw new Error(why); },
    plannedDrop: async (id) => (did.push(["drop", id]), []),
    plannedPause: async (id, on) => (did.push(["pause", id, on]), [again({ paused: on })]),
  });
  const rows = buildPlannedRows({ changePlanned: (one) => did.push(["change", one.id]), showSession: (id) => did.push(["show", id]) }, true);
  Plans.heard([again({ last: { at: Date.now() - HOUR, seal: "verified" }, says: "Two runs broke." })]);
  rows.sync();
  const [line] = rows.el.byClass("plan-line");
  assert.match(line.textContent, /^CIClaude Code · shop.*Verified · .*Two runs broke\.$/);
  assert.equal(rows.el.byClass("plan-seal")[0].dataset.seal, "verified");
  fire(line, "click");
  assert.match(rows.el.byClass("plan-whole")[0].textContent, /^look at the CIevery day, 09:00 · New worktree/);
  for (const text of ["Start now", "Change", "Pause"]) fire(find(rows.el, text), "click");
  await settled();
  rows.sync();
  fire(find(rows.el, "Resume"), "click");
  fire(find(rows.el, "Delete"), "click");
  assert.ok(!did.some(([what]) => what === "drop"), "it is asked first");
  fire(find(rows.el, "Delete it?"), "click");
  assert.deepEqual(did, [["start", 2], ["change", 2], ["pause", 2, true], ["pause", 2, false], ["drop", 2]]);

  did.length = 0;
  await settled();
  why = "planned_runs";
  Plans.heard([{ ...ONE, id: 3, name: "Login", asks: { is: "stuck", says: "“a.png” isn't there any more." } }]);
  rows.sync();
  assert.match(rows.el.textContent, /“a\.png” isn't there any more\./);
  fire(find(rows.el, "Start"), "click");
  await settled();
  assert.match(rows.el.byClass("plan-why")[0].textContent, /^The last one is still working\.$/);
  Plans.heard([again({ paused: true, asks: { is: "failed" }, next: null })]);
  rows.sync();
  fire(find(rows.el, "Resume"), "click");
  assert.deepEqual(did, [["start", 3], ["pause", 2, false]], "what it asks about are its days");
});
