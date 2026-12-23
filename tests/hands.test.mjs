// Computer use on the island: whose screen an agent clicks on, for how long that is said,
// and what the timeline tells of it (src/core/hands.ts, src/island/hooks.ts, src/ui/pill.ts).

import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { SESSION_QUIET_MS, State, outcomeStep } = await import("../src/core/state.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { activityOf } = await import("../src/core/activity.ts");
const { asksFor, handsOn, saysOf } = await import("../src/core/hands.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { Agenda, dayKey } = await import("../src/core/agenda.ts");
const { setLang } = await import("../src/i18n/core.ts");

await setLang("en");
const notified = [];
Bridge.notify = async (_, title, body) => void notified.push([title, body]);
Bridge.log = async () => {};
Bridge.approvalAck = async () => true;
Bridge.approvalDecline = async () => {};
const island = {
  flash() {}, react() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showSession() {},
  showRecap: async () => {},
  showNews: () => false,
};

const send = (event, extra = {}) =>
  injectHook(island, { hook_event_name: event, session_id: "s1", cwd: "/w/app", nobi_check: true, ...extra });
/** A click as Rust hands it on: it says whose screen it is. */
const click = (event, extra = {}) =>
  send(event, {
    tool_name: "mcp__computer-use__left_click", tool_input: { coordinate: [8, 4], action_summary: "Opens the Filters menu" },
    tool_use_id: "c1", nobi_screen: "computer", ...extra,
  });
const RISK = { level: "high", engineLevel: "high", kind: "mcp", target: '{"coordinate":[8,4]}', findings: [], preview: null };
const s1 = () => State.session("s1");
const says = () => pillSays(Date.now(), () => "calm");

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
  State.quiet = State.flash = State.tick = null;
  State.paused = false;
  notified.length = 0;
  mock.timers.reset();
});

test("from the first click of a turn to its end the pill says whose computer it is, with a stop beside it", () => {
  send("UserPromptSubmit", { prompt: "clean up my notes" });
  // Looking changes nothing: Rust says of no such call that it works the screen.
  click("PreToolUse", { tool_name: "mcp__computer-use__screenshot", tool_input: {}, nobi_screen: undefined });
  assert.equal(says().text, "1/1 working");
  click("PreToolUse");
  assert.deepEqual([says().text, says().hands, says().who?.id], ["Claude Code is using your computer", true, "s1"]);
  click("PostToolUse");
  // What it does in between doesn't take its hands away.
  send("PreToolUse", { tool_name: "Read", tool_input: { file_path: "a.md" } });
  assert.equal(says().text, "Claude Code is using your computer");
  send("Stop");
  assert.equal(handsOn(s1(), Date.now()), null);
  // Nor are they on it while the context is compacted at the prompt.
  send("PreCompact", { trigger: "manual" });
  assert.deepEqual([s1().state, handsOn(s1(), Date.now())], ["thinking", null]);
  send("PostCompact");
  // The next turn begins with its hands off.
  send("UserPromptSubmit", { prompt: "and now the tests" });
  assert.equal(says().text, "1/1 working");
});

test("a reminder nobody has answered stands back while somebody else has the mouse", async () => {
  await Agenda.put({ id: "bank", text: "Call the bank", date: dayKey(new Date()), time: "00:00", done: false });
  send("UserPromptSubmit", { prompt: "clean up my notes" });
  assert.match(says().text, /^Call the bank/);
  click("PreToolUse");
  assert.deepEqual([says().text, says().hands], ["Claude Code is using your computer", true]);
  send("Stop");
  assert.match(says().text, /^Call the bank/, "and is back when that is over");
  await Agenda.remove("bank");
});

test("the browser is told from the computer, and each agent by its name", () => {
  send("UserPromptSubmit", { prompt: "book it" });
  click("PreToolUse", { tool_name: "mcp__claude-in-chrome__computer", nobi_screen: "browser" });
  assert.equal(says().text, "Claude Code is using your browser");
  // Of two, the one that did something last.
  const now = Date.now();
  mock.timers.enable({ apis: ["Date"], now: now + 5_000 });
  send("UserPromptSubmit", { session_id: "s2", cwd: "/w/two", prompt: "go", agent_name: "Copilot" });
  click("PreToolUse", { session_id: "s2", cwd: "/w/two", agent_name: "Copilot", tool_name: "mcp__computer-use__exec_js" });
  assert.equal(says().text, "Copilot is using your computer");
});

test("a first click that waits for leave is none yet, and one that is refused never was", () => {
  send("UserPromptSubmit", { prompt: "reply to Pat" });
  click("PreToolUse");
  click("PermissionRequest", { request_id: "r1", risk: RISK });
  assert.equal(says().text, "1 high-risk request waiting");
  // Denied: the agent goes on without it.
  State.approvals = [];
  State.setState(s1(), "working");
  assert.equal(says().text, "1/1 working");
  // Allowed, it has been made once its result is there.
  click("PostToolUse");
  assert.equal(says().text, "Claude Code is using your computer");
  // From then on a request in between is only that.
  click("PreToolUse", { tool_use_id: "c2" });
  click("PermissionRequest", { request_id: "r2", risk: RISK });
  State.approvals = [];
  State.setState(s1(), "working");
  assert.equal(says().text, "Claude Code is using your computer");
});

test("the stop is there where the agent can be stopped, and says when it is on its way", () => {
  // Its hooks take no word.
  send("UserPromptSubmit", { nobi_check: undefined });
  click("PreToolUse", { nobi_check: undefined });
  assert.deepEqual([says().text, says().hands], ["Claude Code is using your computer", false]);
  click("PostToolUse");
  assert.equal(says().hands, true);
  s1().stopping = true;
  assert.deepEqual([says().text, says().hands], ["Stopping…", false]);
});

test("nobody clicks for minutes: its hands are somewhere else", () => {
  const now = Date.now();
  mock.timers.enable({ apis: ["Date"], now });
  send("UserPromptSubmit", { prompt: "go" });
  click("PreToolUse");
  click("PostToolUse");
  mock.timers.setTime(now + SESSION_QUIET_MS - 1);
  send("PreToolUse", { tool_name: "Bash", tool_input: { command: "npm test" } });
  assert.equal(says().text, "Claude Code is using your computer");
  mock.timers.setTime(now + SESSION_QUIET_MS);
  assert.equal(says().text, "1/1 working");
  // Paused, nothing is watched, and nothing is said of it.
  State.paused = true;
  assert.equal(says().text, "Paused");
});

test("a click is told in the agent's own words, and nothing that was typed is", () => {
  assert.equal(saysOf({ coordinate: [8, 4] }), "");
  assert.equal(saysOf({ action_summary: " Opens the menu " }), "“Opens the menu”");
  assert.equal(saysOf({ action_summary: 7, actions: "x" }), "");
  const batch = { actions: [{ action: "wait" }, { action: "left_click", action_summary: "Opens the cart" }, null, { name: "computer", input: { action_summary: "Pays" } }] };
  assert.equal(saysOf(batch), "“Opens the cart” +1");

  send("UserPromptSubmit", { prompt: "go" });
  click("PreToolUse");
  assert.equal(State.lastStep(s1()), "“Opens the Filters menu”");
  const typed = { action_summary: "Types the password", text: "hunter2" };
  const findings = [{ category: "screen_secret", level: "high", label: "Has to do with a password", excerpt: "", detail: "“Types the password”" }];
  click("PermissionRequest", { request_id: "r3", tool_name: "mcp__computer-use__type", tool_input: typed, risk: { ...RISK, target: JSON.stringify(typed), findings } });
  const [line, , whole] = outcomeStep("✓ Allowed", State.approvals[0]);
  assert.deepEqual([line, whole], ["✓ Allowed · “Types the password”", "✓ Allowed · “Types the password”"]);
  assert.deepEqual(notified, [["⚠ app needs approval", "Has to do with a password: “Types the password”"]]);
  // Of a batch, the step that makes it risky; a finding of another kind has other things to say.
  assert.equal(asksFor({ ...RISK, findings: [{ ...findings[0], detail: "3/3 “Pays”" }] }, batch), "3/3 “Pays”");
  assert.equal(asksFor({ ...RISK, findings: [{ ...findings[0], category: "mcp_changed", detail: "was: x" }] }, batch), "“Opens the cart” +1");
  assert.equal(asksFor({ ...RISK }, { command: "ls" }), "");
});

test("the mascot isn't on the web while an agent works the user's own computer", () => {
  assert.equal(activityOf("mcp__computer-use__left_click", {}), null);
  assert.equal(activityOf("mcp__cua_repl__js", {}), null);
  assert.equal(activityOf("mcp__claude-in-chrome__computer", {}), "web");
  assert.equal(activityOf("mcp__github__get_me", {}), "web");
});
