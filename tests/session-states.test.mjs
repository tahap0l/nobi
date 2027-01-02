// What a session does, as far as the island can know it: who asks and where, when a
// turn is really over, and why one failed (src/island/hooks.ts, src/core/attention.ts,
// src/ui/pill.ts). The events are the ones Claude Code 2.1.357 and Codex 0.180 send.

import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { MAX_QUEUE, State, plainName } = await import("../src/core/state.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { failureText, giveUp, injectHook, leaveToAgent, onPulse, taskNote } = await import("../src/island/hooks.ts");
const { byNeed } = await import("../src/core/attention.ts");
const { leftOf, stillRunning } = await import("../src/core/left.ts");
const { overLine } = await import("../src/ui/turn-line.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { setLang } = await import("../src/i18n/core.ts");

await setLang("en");
const notified = [];
const flashed = [];
const declined = [];
Bridge.notify = async (kind, title, body) => void notified.push({ kind, title, body });
Bridge.log = async () => {};
Bridge.approvalAck = async () => true;
Bridge.approvalDecline = async (id, reason) => void declined.push([id, reason]);
const island = {
  flash: (text, tone) => void flashed.push([text, tone]),
  react() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showSession() {},
  showRecap: async () => {},
  showNews: () => false,
};

const send = (event, extra = {}) =>
  injectHook(island, { hook_event_name: event, session_id: "s1", cwd: "/w/app", ...extra });
const pulse = (says, sessionId = "s1") => onPulse(island, { sessionId, says });
const s1 = () => State.session("s1");
const last = (s = s1()) => State.lastStep(s);
const RISK = { level: "low", engineLevel: "low", kind: "command", target: "x", findings: [], preview: null };
let asked = 0;
/** A request on the island, as Rust hands it on. */
const asks = (command, extra = {}) =>
  send("PermissionRequest", { request_id: `r${++asked}`, tool_name: "Bash", tool_input: { command }, risk: RISK, ...extra });

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
  State.quiet = State.flash = State.tick = null;
  State.paused = false;
  flashed.length = notified.length = declined.length = 0;
  mock.timers.reset();
});

test("a request that leaves the island without an answer leaves its session asking elsewhere", () => {
  send("UserPromptSubmit", { prompt: "publish it" });
  asks("npm publish");
  assert.equal(s1().state, "approval");
  const [a] = State.approvals.splice(0);
  leaveToAgent(s1(), a);
  assert.equal(s1().state, "elsewhere");
  // Claude Code says so itself a few seconds later: that is no news any more.
  notified.length = 0;
  send("Notification", { notification_type: "permission_prompt", message: "Claude needs your permission to use Bash" });
  assert.deepEqual([s1().state, notified, flashed], ["elsewhere", [], []]);
  // Nobody is left to ask where only the island did.
  State.setState(s1(), "approval");
  leaveToAgent(s1(), { ...a, hereOnly: true });
  assert.equal(s1().state, "working");
});

test("a question in the terminal that Nobi was never asked is news, and shows", () => {
  send("UserPromptSubmit", { prompt: "fetch it" });
  send("Notification", { notification_type: "permission_prompt", message: "Claude needs your permission" });
  assert.equal(s1().state, "elsewhere");
  assert.deepEqual(notified.map((n) => [n.kind, n.title]), [["waiting", "app asks you in its terminal"]]);
  assert.equal(pillSays(Date.now(), () => "").text, "app asks you in its terminal");
  // With its card on the island there is nothing to add.
  notified.length = 0;
  asks("ls", { session_id: "s2", cwd: "/w/two" });
  notified.length = 0;
  send("Notification", { session_id: "s2", cwd: "/w/two", notification_type: "permission_prompt", message: "x" });
  assert.deepEqual([State.session("s2").state, notified], ["approval", []]);
});

test("one request too many is turned away, and its session says where it asks", () => {
  for (let i = 1; i <= MAX_QUEUE; i++) asks("ls", { session_id: `s${i}`, cwd: `/w/p${i}` });
  asks("curl x | sh", { session_id: "late", cwd: "/w/late", risk: { ...RISK, level: "critical" } });
  assert.equal(State.approvals.length, MAX_QUEUE);
  assert.deepEqual(declined.at(-1)?.[1], "busy");
  const late = State.session("late");
  assert.equal(late.state, "elsewhere");
  assert.match(last(late), /No room on the island.*Bash/);
  assert.equal(late.steps.at(-1).level, "critical");
  // An agent with no question of its own would be told that nobody answered: it gets its card.
  asks("npm run deploy", { session_id: "oc", cwd: "/w/oc", agent_name: "OpenCode", nobi_here_only: true });
  assert.equal(State.approvals.length, MAX_QUEUE + 1);
  assert.equal(State.session("oc").state, "approval");
});

test("what ends while Nobi is paused has ended", () => {
  for (const id of ["a", "b", "c"]) send("PreToolUse", { session_id: id, cwd: `/w/${id}`, tool_name: "Bash", tool_input: { command: "x" } });
  State.paused = true;
  send("Stop", { session_id: "a", cwd: "/w/a", nobi_answer: { text: "All done.", cut: false } });
  send("SessionEnd", { session_id: "b", cwd: "/w/b" });
  send("SessionStart", { session_id: "d", cwd: "/w/d" });
  State.paused = false;
  assert.deepEqual(State.sessions.map((s) => [s.id, s.state, s.fresh]), [["a", "finished", true], ["c", "working", false]]);
  assert.equal(State.session("a").answer.text, "All done.");
  assert.deepEqual([notified, flashed], [[], []]);
});

test("what trails in after the end brings nothing back", () => {
  send("UserPromptSubmit", { prompt: "go" });
  send("Stop");
  send("PostToolUse", { tool_name: "Bash", tool_input: { command: "x" } });
  assert.equal(s1().state, "finished");
  send("SessionEnd");
  send("PostToolUse", { tool_name: "Bash", tool_input: { command: "x" } });
  assert.deepEqual(State.sessions, []);
  // The same session resumed is there again.
  send("SessionStart", { source: "resume" });
  assert.equal(State.sessions.length, 1);
});

test("an answer in the terminal settles the card at once, long before the command is done", () => {
  send("UserPromptSubmit", { prompt: "test it" });
  asks("npm test");
  pulse("waiting");
  assert.equal(s1().state, "approval", "its card says it already");
  pulse("busy");
  assert.equal(State.approvals.length, 0);
  assert.deepEqual(declined.at(-1)?.[1], "resolved");
  assert.equal(s1().state, "working");
  assert.match(last(), /Answered in the terminal · x$/);
});

test("a call held before it runs is asked about on the island alone", () => {
  send("UserPromptSubmit", { prompt: "go" });
  asks("git push", { nobi_via: "PreToolUse" });
  pulse("busy");
  assert.equal(State.approvals.length, 1, "Claude Code hasn't asked about it: being busy says nothing");
  // And another agent's request says nothing about Claude Code's window.
  asks("git push", { session_id: "s2", cwd: "/w/two", agent_name: "Codex" });
  assert.deepEqual(State.approvals.map((a) => a.asksThere), [false, false]);
});

test("Escape ends the turn, and is no news", () => {
  send("UserPromptSubmit", { prompt: "go" });
  asks("npm test");
  notified.length = 0;
  pulse("idle");
  assert.deepEqual([s1().state, State.approvals.length, notified, flashed], ["idle", 0, [], []]);
  assert.match(last(), /Stopped in the terminal/);
  // Claude Code reminds of the prompt a minute later: whoever pressed Escape knows.
  send("Notification", { notification_type: "idle_prompt", message: "Claude is waiting for your input" });
  assert.deepEqual([s1().state, notified], ["idle", []]);
  // A result that comes in late doesn't set it to work again.
  send("PostToolUseFailure", { tool_name: "Bash", tool_input: { command: "npm test" } });
  assert.equal(s1().state, "idle");
  send("UserPromptSubmit", { prompt: "again" });
  assert.equal(s1().state, "thinking");
});

test("a turn that ended with a word of its own isn't ended twice", () => {
  send("UserPromptSubmit", { prompt: "go" });
  send("Stop");
  const steps = s1().steps.length;
  pulse("idle");
  assert.deepEqual([s1().state, s1().steps.length], ["finished", steps]);
});

test("a program that died takes its session and its cards with it", () => {
  send("UserPromptSubmit", { prompt: "go" });
  asks("npm test");
  pulse("gone");
  assert.deepEqual([State.sessions, State.approvals], [[], []]);
});

test("while an agent asks in its terminal, a helper's work doesn't hide it", () => {
  send("UserPromptSubmit", { prompt: "go" });
  pulse("busy");
  pulse("waiting");
  assert.equal(s1().state, "elsewhere");
  send("PreToolUse", { agent_id: "h1", tool_name: "Read", tool_input: { file_path: "/w/a" } });
  send("PostToolUse", { agent_id: "h1", tool_name: "Read", tool_input: { file_path: "/w/a" } });
  assert.equal(s1().state, "elsewhere");
  pulse("busy");
  assert.equal(s1().state, "working");
  // Where Claude Code's own word isn't at hand, whatever comes next has to do.
  State.setState(s1(), "elsewhere");
  s1().watched = false;
  send("PreToolUse", { tool_name: "Read", tool_input: { file_path: "/w/a" } });
  assert.equal(s1().state, "working");
});

test("a line typed while a request waits changes nothing about the request or the turn", () => {
  send("UserPromptSubmit", { prompt: "one", prompt_id: "t1" });
  send("PreToolUse", { prompt_id: "t1", tool_name: "Read", tool_input: { file_path: "/w/a" } });
  asks("npm test", { prompt_id: "t1" });
  const began = s1().turn.at;
  send("UserPromptSubmit", { prompt: "and update the docs", prompt_id: "t1" });
  assert.deepEqual([State.approvals.length, s1().state, s1().turn.at], [1, "approval", began]);
  assert.match(last(), /» and update the docs/);
  // A prompt with an id of its own is another turn: what was asked before is over.
  send("UserPromptSubmit", { prompt: "two", prompt_id: "t2" });
  assert.deepEqual([State.approvals.length, s1().state], [0, "thinking"]);
});

test("a message that waited for the turn's end begins the next without a word of its own", () => {
  send("UserPromptSubmit", { prompt: "one", prompt_id: "t1" });
  send("PreToolUse", { tool_name: "Read", tool_input: { file_path: "/w/a" } });
  send("Stop");
  assert.equal(s1().lastTurn.tools, 1);
  send("PreToolUse", { tool_name: "Read", tool_input: { file_path: "/w/b" } });
  assert.deepEqual([s1().state, s1().lastTurn, s1().fresh], ["working", null, false]);
  send("Stop");
  assert.equal(s1().lastTurn.tools, 1, "its own, not both turns'");
});

const HELPER = { id: "a1", type: "subagent", status: "running", description: "look around", agent_type: "general-purpose" };
const NOTE = "<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>\n<summary>Agent \"look around\" finished</summary>\n</task-notification>";

test("a turn is over when the last helper is, and is announced once", () => {
  send("UserPromptSubmit", { prompt: "audit it", prompt_id: "t1" });
  send("PreToolUse", { tool_name: "Agent", tool_input: {} });
  send("SubagentStart", { agent_id: "a1", agent_type: "general-purpose" });
  send("Stop", { background_tasks: [HELPER, { ...HELPER, id: "a2" }] });
  assert.deepEqual([s1().state, s1().helpers, notified, flashed], ["working", 2, [], []]);
  assert.match(last(), /Waits for 2 subagents/);
  send("PreToolUse", { agent_id: "a1", tool_name: "Read", tool_input: { file_path: "/w/a" } });
  send("SubagentStop", { agent_id: "a1", agent_type: "general-purpose" });
  send("UserPromptSubmit", { prompt: NOTE, prompt_id: "t2" });
  assert.deepEqual([s1().state, s1().helpers], ["thinking", 1]);
  assert.equal(last(), '• Agent "look around" finished');
  send("Stop", { background_tasks: [HELPER] });
  assert.equal(notified.length, 0);
  send("UserPromptSubmit", { prompt: NOTE, prompt_id: "t3" });
  send("Stop", { background_tasks: [] });
  assert.equal(s1().state, "finished");
  assert.deepEqual(notified.map((n) => n.kind), ["finished"]);
  assert.equal(s1().lastTurn.tools, 2, "all of the turn, its helpers' part too");
});

test("a helper's request stays on the island when the agent that sent it out stops talking", () => {
  send("UserPromptSubmit", { prompt: "audit it" });
  asks("npm test", { agent_id: "a1" });
  send("Stop", { background_tasks: [HELPER] });
  assert.deepEqual([State.approvals.length, s1().state], [1, "approval"]);
});

test("a dev server in the back holds no turn open, and is named", () => {
  send("UserPromptSubmit", { prompt: "start it" });
  // It is known as soon as it begins, and by the end of the turn at the latest.
  send("PostToolUse", { tool_name: "Bash", tool_input: { command: "npm run dev", run_in_background: true }, nobi_task: "b1" });
  assert.deepEqual(leftOf(s1()).map((left) => [left.task, left.command]), [["b1", "npm run dev"]]);
  const server = { id: "b1", type: "shell", status: "running", command: "npm run dev", description: "Start it" };
  send("Stop", { background_tasks: [server, { id: "b0", type: "shell", status: "completed", command: "make" }] });
  assert.deepEqual([s1().state, stillRunning(s1()), notified.length], ["finished", 1, 1]);
  assert.deepEqual([notified[0].title, flashed[0]], ["✓ app finished · 1 still running", ["✓ app finished · 1 still running", "ok"]]);
  assert.equal(pillSays(Date.now(), () => undefined).text, "✓ app finished · 1 still running");
  // What Nobi has seen since counts more: it was stopped, and another one got loose that the agent has forgotten.
  const loose = { id: 7, task: "", command: "python3 -m http.server", ports: [8000], since: 1, stop: true };
  s1().left = [loose, { ...loose, id: 8 }];
  assert.equal(overLine(s1()), "✓ app finished · 2 still running");
  s1().left = [];
  assert.equal(overLine(s1()), "✓ app finished");
  // The next turn's end says anew what there is; an agent that says nothing leaves it as it was.
  send("UserPromptSubmit", { prompt: "go on" });
  send("Stop", { background_tasks: [server] });
  assert.deepEqual([s1().left, stillRunning(s1())], [null, 1]);
  send("Stop", { background_tasks: [] });
  assert.equal(stillRunning(s1()), 0);
  send("SessionStart", { source: "resume" });
  assert.equal(s1().tasks, null, "another process: what the one before had in the back went with it");
});

test("what Claude Code writes to itself is read for its one line", () => {
  assert.equal(taskNote(NOTE), '• Agent "look around" finished');
  assert.equal(taskNote("<task-notification><summary>a &lt;b&gt; &amp;c"), "• a <b> &c", "cut on the way here");
  assert.equal(taskNote("<task-notification></task-notification>"), "");
  assert.equal(taskNote("fix <task-notification> in the docs"), null);
});

test("a failed turn says why, in words and with the agent's own sentence", () => {
  const fails = (error, last_assistant_message) => {
    send("UserPromptSubmit", { prompt: "go" });
    notified.length = 0;
    send("StopFailure", { error, last_assistant_message });
    return [s1().state, s1().failure];
  };
  assert.deepEqual(fails("unknown", "API Error: 400 The request is not valid"), ["error", "400 The request is not valid"]);
  assert.deepEqual(fails("authentication_failed", "Invalid API key · Fix external API key"), [
    "error", "The sign-in isn't valid: Invalid API key · Fix external API key",
  ]);
  assert.match(notified[0].body, /sign-in isn't valid/);
  const [state, why] = fails("rate_limit", "API Error: Request rejected (429) · This request would exceed your account's rate limit");
  assert.equal(state, "ratelimit");
  assert.match(why, /^The usage limit is reached: Request rejected/);
  // An agent without Claude Code's codes says it in its own words, or not at all.
  assert.deepEqual([failureText("exit status 7", undefined), failureText(undefined, undefined), failureText("server_error", undefined)], [
    "exit status 7", null, "The service is overloaded or doesn't answer",
  ]);
  send("UserPromptSubmit", { prompt: "again" });
  assert.equal(s1().failure, null);
});

/** The plan's limit, as the relay reads it in Claude Code's transcript, 40 minutes from now. */
const limited = (goes_on, extra = {}) =>
  send("StopFailure", { error: "rate_limit", last_assistant_message: "You've hit your 5-hour limit", nobi_limit: { resets_at: Date.now() / 1000 + 2_400, goes_on }, ...extra });
const GOES_ON = "Your claude.ai usage limit has reset. Continue the task you were working on when the limit was reached; do not repeat work that is already complete.";
const fired = () => send("Notification", { notification_type: "quota_auto_resume_fired", message: "Usage limit reset — Claude is continuing your task" });

test("a plan's limit says when the session goes on by itself, and its going on is not the user's doing", () => {
  for (const [first, second] of [[fired, () => send("UserPromptSubmit", { prompt: GOES_ON })], [() => send("UserPromptSubmit", { prompt: GOES_ON }), fired]]) {
    send("UserPromptSubmit", { prompt: "go" });
    flashed.length = 0;
    limited(true);
    assert.equal(s1().state, "ratelimit");
    assert.match(flashed[0][0], /^app · limit reached, goes on at \d\d:\d\d$/);
    assert.equal(flashed[0][1], "warn");
    assert.notEqual(State.mood, "question", "nobody is asked anything");
    // Its two events come within a few milliseconds of each other, in either order.
    first();
    second();
    assert.deepEqual([s1().prompt, s1().limit, s1().over], ["go", null, false]);
    assert.deepEqual(s1().steps.filter((step) => /went on by itself/i.test(step.text)).length, 1);
    assert.deepEqual(flashed.at(-1), ["app went on by itself", "info"]);
    assert.doesNotMatch(s1().steps.map((step) => step.text).join(), /usage limit has reset/);
    State.sessions = [];
  }
});

test("where nobody goes on by itself nobody says so", () => {
  send("UserPromptSubmit", { prompt: "go" });
  limited(false);
  assert.deepEqual([s1().limit.goesOn, flashed[0]], [false, ["app · hit a usage limit", "error"]]);
  assert.equal(State.mood, "question");
  // It went on three times and ran into it each time: 40 ms after the limit it says that this was it.
  send("UserPromptSubmit", { prompt: "go" });
  limited(true);
  send("Notification", { notification_type: "quota_auto_resume_disabled", message: "Automatic continue stopped" });
  assert.deepEqual([s1().state, s1().limit.goesOn, last()], ["ratelimit", false, "Won't go on by itself any more"]);
  // The computer slept through the reset: it wants Enter, there.
  notified.length = 0;
  send("Notification", { notification_type: "quota_auto_resume_stale", message: "Press Enter to continue" });
  assert.deepEqual([s1().state, s1().limit.wantsEnter, notified.length], ["elsewhere", true, 1]);
  assert.equal(overLine(s1()), "app · press Enter in its window to go on");
  send("UserPromptSubmit", { prompt: GOES_ON });
  assert.deepEqual([s1().state, s1().limit, s1().prompt], ["thinking", null, "go"], "somebody pressed it");
  assert.doesNotMatch(last(), /by itself$/);
  // Another agent, or a relay from before: no more than that there is a limit.
  limited(true, { nobi_limit: undefined });
  assert.deepEqual([s1().limit.at, s1().limit.goesOn], [null, false]);
});

test("the way a compaction leaves the context is told by nobody", () => {
  send("UserPromptSubmit", { prompt: "go" });
  const figures = (context_used) => injectHook(island, { hook_event_name: "StatusLine", session_id: "s1", model: "Opus 5.6", context_used, cost_usd: 0.2 });
  figures(63);
  assert.equal(s1().usage.context, 63);
  send("PreCompact", { trigger: "auto" });
  send("PostCompact", { trigger: "auto" });
  assert.deepEqual([s1().usage.context, s1().usage.costUsd], [null, 0.2]);
  // The status line says 0 until there is an answer to go by.
  figures(0);
  assert.equal(s1().usage.context, null);
  figures(8);
  assert.equal(s1().usage.context, 8);
});

test("a compaction asked for at the prompt leaves the session as it was", () => {
  send("UserPromptSubmit", { prompt: "go" });
  send("Stop");
  notified.length = 0;
  send("PreCompact", { trigger: "manual" });
  assert.equal(s1().state, "thinking");
  // Two agents of its own that nobody heard start.
  send("SubagentStop", { agent_id: "x1" });
  send("PostCompact", { trigger: "manual" });
  assert.equal(s1().state, "finished");
  assert.doesNotMatch(last(), /subagent/);
  send("Notification", { notification_type: "idle_prompt", message: "Claude is waiting for your input" });
  assert.deepEqual([s1().state, notified], ["finished", []]);
  // One that comes of itself is part of the turn.
  send("UserPromptSubmit", { prompt: "go on" });
  send("PreCompact", { trigger: "auto" });
  send("PostCompact", { trigger: "auto" });
  assert.equal(s1().state, "thinking");
});

test("a session that is resumed stands at an empty prompt", () => {
  send("UserPromptSubmit", { prompt: "go" });
  send("PreToolUse", { tool_name: "Bash", tool_input: { command: "sleep 30" } });
  send("SessionStart", { source: "compact" });
  assert.equal(s1().state, "working", "its own compaction, in the middle of a turn");
  send("SessionStart", { source: "resume" });
  assert.equal(s1().state, "idle");
});

test("a start that is heard behind the first prompt ends no turn", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  send("UserPromptSubmit", { prompt: "go" });
  send("SessionStart", { source: "startup" });
  assert.deepEqual([s1().state, s1().over, s1().result], ["thinking", false, null]);
  send("Stop");
  assert.ok(s1().result, "its turn has an end of its own, and with it what came of it");
  // Later than that it is another process, at an empty prompt.
  send("UserPromptSubmit", { prompt: "go on" });
  mock.timers.tick(4_000);
  send("SessionStart", { source: "resume" });
  assert.deepEqual([s1().state, s1().over], ["idle", true]);
});

const codex = { agent_name: "Codex" };

test("Codex: a helper's orders are nobody's prompt, and the turn ends with the last helper", () => {
  send("UserPromptSubmit", { ...codex, prompt: "look into it" });
  asks("git push", codex);
  send("SubagentStart", { ...codex, agent_id: "h1", agent_type: "worker" });
  send("UserPromptSubmit", { ...codex, prompt: "you are a helper: sleep 8", agent_id: "h1" });
  assert.deepEqual([State.approvals.length, s1().prompt], [1, "look into it"], "its card stays");
  State.approvals = [];
  State.setState(s1(), "working");
  notified.length = 0;
  send("Stop", { ...codex, nobi_answer: { text: "It runs.", cut: false } });
  assert.deepEqual([s1().state, notified], ["working", []]);
  send("PreToolUse", { ...codex, agent_id: "h1", tool_name: "Bash", tool_input: { command: "sleep 8" } });
  send("PostToolUse", { ...codex, agent_id: "h1", tool_name: "Bash", tool_input: { command: "sleep 8" } });
  send("SubagentStop", { ...codex, agent_id: "h1", agent_type: "worker" });
  assert.equal(s1().state, "finished");
  assert.deepEqual(notified.map((n) => n.kind), ["finished"]);
  send("PreToolUse", { ...codex, agent_id: "h9", tool_name: "Bash", tool_input: { command: "x" } });
  assert.equal(s1().state, "finished", "a straggler is no new turn");
});

test("Codex: a question with choices is news, and says what it asks", () => {
  send("UserPromptSubmit", { ...codex, prompt: "plan it" });
  const question = { tool_name: "request_user_input", tool_input: { questions: [{ header: "Database", question: "Which database should I use?", options: [] }] } };
  send("PreToolUse", { ...codex, ...question });
  assert.deepEqual([s1().state, last()], ["elsewhere", "Which database should I use?"]);
  assert.deepEqual(notified, [{ kind: "waiting", title: "Codex · app asks you in its terminal", body: "Which database should I use?" }]);
  send("PostToolUse", { ...codex, ...question });
  assert.equal(s1().state, "working");
});

test("Grok's question has no other event either, and Qwen Code's has", () => {
  const question = { tool_name: "ask_user_question", tool_input: { questions: [{ question: "Which one?", options: [] }] } };
  send("PreToolUse", { agent_name: "Grok", ...question });
  assert.deepEqual([s1().state, last()], ["elsewhere", "Which one?"]);
  assert.equal(notified.length, 1);
  send("PostToolUse", { agent_name: "Grok", ...question });
  assert.equal(s1().state, "working");
  notified.length = 0;
  send("PreToolUse", { session_id: "q", agent_name: "Qwen", ...question });
  assert.deepEqual(notified, [], "its request says so");
});

test("Codex: Escape, and a model that refuses for good", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  send("UserPromptSubmit", { ...codex, prompt: "go" });
  send("Interrupt", { ...codex, turn_id: "t" });
  assert.deepEqual([s1().state, s1().stopped, notified], ["idle", true, []]);
  send("UserPromptSubmit", { ...codex, prompt: "go" });
  const refused = { ...codex, status: "failed", error: "stream disconnected: 503" };
  send("PostModelRequest", refused);
  mock.timers.tick(5_000);
  giveUp(island, Date.now());
  assert.equal(s1().state, "thinking", "it may try again");
  send("PostModelRequest", { ...codex, status: "completed" });
  mock.timers.tick(20_000);
  giveUp(island, Date.now());
  assert.equal(s1().state, "thinking", "and it did");
  send("PostModelRequest", refused);
  mock.timers.tick(13_000);
  giveUp(island, Date.now());
  assert.deepEqual([s1().state, s1().failure], ["error", "stream disconnected: 503"]);
});

test("an error outlives the prompt that follows at once, and Gemini's words before every step", () => {
  send("UserPromptSubmit", { agent_name: "Qwen", prompt: "go" });
  send("StopFailure", { agent_name: "Qwen", error: "invalid_request", last_assistant_message: "[API Error: 400 Overloaded]" });
  notified.length = 0;
  send("Notification", { agent_name: "Qwen", notification_type: "idle_prompt", message: "Qwen Code is waiting for your input" });
  assert.deepEqual([s1().state, notified], ["error", []]);
  const gemini = { session_id: "g", cwd: "/w/g", agent_name: "Gemini" };
  send("UserPromptSubmit", { ...gemini, prompt: "go" });
  send("PreToolUse", { ...gemini, tool_name: "Bash", tool_input: { command: "ls" } });
  const steps = State.session("g").steps.length;
  send("PreCompact", { ...gemini, trigger: "auto" });
  assert.deepEqual([State.session("g").state, State.session("g").steps.length], ["working", steps]);
  // Escape while a command runs has no event of its own there: its result says so.
  send("PostToolUse", { ...gemini, tool_name: "Bash", tool_input: { command: "ls" }, is_interrupt: true });
  assert.equal(State.session("g").state, "idle");
});

const edited = (added, removed, more = {}) =>
  send("PostToolUse", {
    tool_name: "Edit", tool_input: { file_path: "/w/app/a.ts" },
    nobi_changes: [{ file: "/w/app/a.ts", added, removed, created: false, diff: `@@\n+${added}\n-${removed}`, cut: false, ...more }],
  });

test("a file edited twice counts each line once, and keeps both edits", () => {
  send("UserPromptSubmit", { prompt: "go" });
  edited(1, 5);
  edited(1, 1);
  send("Stop");
  const { files, added, removed } = s1().lastTurn;
  assert.deepEqual([files, added, removed], [1, 2, 6]);
  const [c] = s1().changes;
  assert.deepEqual([c.added, c.removed, c.diff], [2, 6, "@@\n+1\n-1"]);
  assert.deepEqual(c.earlier.map((e) => [e.added, e.removed, e.diff]), [[1, 5, "@@\n+1\n-5"]]);
  // The next turn counts its own.
  send("UserPromptSubmit", { prompt: "again" });
  edited(1, 1);
  send("Stop");
  assert.deepEqual([s1().lastTurn.added, s1().lastTurn.removed], [1, 1]);
  for (let i = 0; i < 20; i++) edited(1, 0);
  assert.deepEqual([s1().changes[0].earlier.length, s1().changes[0].dropped], [11, 11]);
});

test("a patch of Codex's counts every file it changes, and says what it took away", () => {
  const codex = { session_id: "cx", cwd: "/w/shop", agent_name: "Codex" };
  send("UserPromptSubmit", { ...codex, prompt: "go" });
  const part = (file, added, removed, more = {}) => ({ file, added, removed, created: false, diff: "+x", cut: false, ...more });
  send("PostToolUse", {
    ...codex, tool_name: "apply_patch", tool_input: { command: "*** Begin Patch" },
    nobi_changes: [part("src/cart.js", 2, 1), part("notes/new.md", 1, 0, { created: true }), part("old.txt", 0, 0, { diff: "", gone: true })],
  });
  const s = State.session("cx");
  assert.deepEqual(s.changes.map((c) => [c.file, c.added, c.removed]), [["old.txt", 0, 0], ["notes/new.md", 1, 0], ["src/cart.js", 2, 1]]);
  assert.ok(s.changes.every((c) => c.key), "another agent's change to one of them is noticed");
  assert.deepEqual(s.steps.slice(-3).map((step) => step.text), ["✎ cart.js +2 −1", "✎ created new.md +1 −0", "Deleted: old.txt (1 file)"]);
  send("Stop", codex);
  assert.deepEqual([s.lastTurn.files, s.lastTurn.added, s.lastTurn.removed], [3, 3, 1]);
});

test("the list begins with whoever needs the user, and keeps still", () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const at = (id, more) => {
    send("SessionStart", { session_id: id, cwd: `/w/${id}` });
    Object.assign(State.session(id), more);
    mock.timers.tick(10);
  };
  at("idle", { state: "idle" });
  at("works", { state: "working" });
  at("works2", { state: "working", lastEventAt: 9e12 });
  at("seen", { state: "finished", fresh: false });
  at("done", { state: "finished", fresh: true });
  at("failed", { state: "error", fresh: true });
  at("there", { state: "elsewhere" });
  at("card2", { state: "approval" });
  at("card1", { state: "approval", stateSince: 5 });
  at("trapped", { state: "working", traps: [{ id: "x" }] });
  const order = [...State.sessions].sort(byNeed).map((s) => s.id);
  assert.deepEqual(order, ["card1", "card2", "there", "failed", "trapped", "done", "works", "works2", "seen", "idle"]);
});

test("the pill says who needs what, the risk first", () => {
  const says = () => pillSays(Date.now(), () => "Wed, Dec 23").text;
  assert.equal(says(), "Wed, Dec 23");
  send("UserPromptSubmit", { prompt: "go" });
  assert.equal(says(), "1/1 working");
  asks("npm test");
  assert.equal(says(), "app needs approval");
  asks("git reset", { session_id: "s2", cwd: "/w/two", risk: { ...RISK, level: "high" } });
  assert.equal(says(), "1 high risk, 1 more waiting");
  State.approvals.shift();
  assert.equal(says(), "1 high-risk request waiting");
  State.approvals = [];
  State.sessions = [];
  send("UserPromptSubmit", { prompt: "go" });
  send("Stop");
  assert.equal(says(), "✓ app finished", "until it has been looked at");
  s1().fresh = false;
  assert.equal(says(), "Wed, Dec 23");
});

test("the number that tells namesakes apart stands by itself", () => {
  for (const id of ["a", "b", "c"]) send("SessionStart", { session_id: id, cwd: "/w/customer-notifications-service" });
  assert.deepEqual(State.sessions.map((s) => [plainName(s), s.no]), [1, 2, 3].map((n) => ["customer-notifications-service", n]));
  assert.equal(State.session("c").name, "customer-notifications-service (3)");
});
