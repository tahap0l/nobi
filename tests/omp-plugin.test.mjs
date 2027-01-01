// Oh My Pi's extension (src-tauri/plugins/omp.js) with a relay and an Oh My Pi that only write down what they are told.
// The events are those of 19.9.1, which it was tried with.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { forget, load, relay, settled, toldOf } from "./plugin-relay.mjs";

const { default: extension } = await load("omp.js");
let done = [];

/** An extension of a session of its own, and what it listens to. A helper's is a second one in the same process. */
function opened() {
  const on = {};
  extension({
    supportsFinalToolCall: true,
    on: (event, does) => (on[event] = does),
    sendUserMessage: async (text, options) => void done.push(["say", text, options]),
  });
  return on;
}

const context = (id, more = {}) => ({
  cwd: "/w",
  hasUI: false,
  agent: { kind: "main", id: "Main", name: "main" },
  sessionManager: { getSessionId: () => id },
  abort: () => done.push(["abort"]),
  isIdle: () => false,
  resolveToolApproval: (...answer) => done.push(["resolve", ...answer]),
  ...more,
});
const call = { toolName: "bash", toolCallId: "c1", input: { command: "rm -rf dist" } };
const ctx = context("s1");

beforeEach(() => {
  forget();
  done = [];
});

test("a call goes on unless the word is no, and with Nobi closed", async () => {
  const on = opened();
  assert.equal(await on.tool_call_final(call, ctx), undefined);
  assert.deepEqual(relay.told, [{
    command: "/nobi-hook",
    args: ["omp", "tool.execute.before"],
    type: "tool.execute.before",
    properties: { sessionID: "s1", callID: "c1", tool: "bash", args: { command: "rm -rf dist" } },
    directory: "/w",
    hears: true,
    asks: false,
  }]);
  for (const word of ["missing", "not json", "null", undefined, { behavior: "allow" }]) {
    relay.words["tool.execute.before"] = word;
    assert.equal(await on.tool_call_final(call, ctx), undefined, String(word));
  }
  relay.words["tool.execute.before"] = { behavior: "deny", message: "Not here.", stop: false };
  assert.deepEqual(await on.tool_call_final(call, ctx), { block: true, reason: "Not here." });
  assert.deepEqual(done, []);
  relay.words["tool.execute.before"] = { behavior: "deny", message: "Stopped.", stop: true };
  await on.tool_call_final(call, ctx);
  assert.deepEqual(done, [["abort"]]);
});

test("what Nobi would have asked is asked in both places, and the first answer counts", async () => {
  const on = opened();
  const asked = [];
  let answers;
  const ui = {
    approve: (prompt, { signal }) => {
      asked.push(prompt);
      return new Promise((resolve) => {
        answers = resolve;
        signal.addEventListener("abort", () => (asked.push("closed"), resolve("deny")));
      });
    },
  };
  const window = context("s1", { hasUI: true, ui });
  relay.words["tool.execute.before"] = { behavior: "ask", message: "Nobi: HIGH" };

  // On the island: Oh My Pi's own question closes.
  relay.words["permission.asked"] = { behavior: "allow" };
  assert.equal(await on.tool_call_final(call, window), undefined);
  assert.deepEqual(asked, [
    { full: "Allow tool: bash\nReason: Nobi: HIGH\nrm -rf dist", compact: "Allow tool: bash\nReason: Nobi: HIGH\nrm -rf dist" },
    "closed",
  ]);
  assert.equal(toldOf("tool.execute.before")[0].asks, true);
  assert.deepEqual(toldOf("permission.asked")[0].properties.args, call.input);
  relay.words["permission.asked"] = { behavior: "deny", message: "Leave it.", stop: true };
  assert.deepEqual(await on.tool_call_final(call, window), { block: true, reason: "Leave it." });
  assert.deepEqual(done.splice(0), [["abort"]]);

  // In Oh My Pi: nobody is left to answer on the island.
  relay.words["permission.asked"] = "waits";
  for (const [answer, lets] of [["once", true], ["deny", false]]) {
    const ended = relay.ended;
    const waits = on.tool_call_final(call, window);
    await settled();
    answers(answer);
    const word = await waits;
    assert.equal(word === undefined, lets, answer);
    assert.equal(word?.block, lets ? undefined : true);
    assert.equal(relay.ended, ended + 1);
  }
  // Nobi has nothing to say any more, closed or handed back: the question stays where it is.
  relay.words["permission.asked"] = {};
  const waits = on.tool_call_final(call, window);
  await settled();
  answers("once");
  assert.equal(await waits, undefined);
});

test("with no window to ask in, a word that it should isn't a no", async () => {
  const on = opened();
  // Nobi ended while the island held the call.
  relay.words["tool.execute.before"] = { behavior: "ask", message: "Nobi: HIGH" };
  assert.equal(await on.tool_call_final(call, ctx), undefined);
  assert.equal(toldOf("permission.asked").length, 0);
});

test("what Oh My Pi asks by itself can be answered on the island, and is asked once", async () => {
  const on = opened();
  const request = { ...call, approvalId: "a1", answerable: true, signal: new AbortController().signal };
  relay.words["permission.asked"] = { behavior: "allow" };
  assert.equal(on.tool_approval_requested(request, ctx), undefined, "its own question isn't held up");
  await settled();
  assert.deepEqual(done.splice(0), [["resolve", "a1", "once"]]);
  on.tool_approval_resolved({ ...request, approved: true }, ctx);
  // The brake has no second question for a call somebody has just allowed.
  relay.words["tool.execute.before"] = { behavior: "deny", message: "?" };
  assert.equal(await on.tool_call_final(call, ctx), undefined);
  assert.equal(toldOf("tool.execute.before").at(-1).hears, false);
  // That holds for this call and no other.
  assert.equal((await on.tool_call_final(call, ctx)).block, true);

  relay.words["permission.asked"] = { behavior: "deny", message: "No.", stop: true };
  on.tool_approval_requested({ ...request, approvalId: "a2" }, ctx);
  await settled();
  assert.deepEqual(done.splice(0), [["resolve", "a2", "deny", { reason: "No." }], ["abort"]]);

  // Answered there, or gone with its turn: the island has nothing left to ask.
  relay.words["permission.asked"] = "waits";
  on.tool_approval_requested({ ...request, approvalId: "a3" }, ctx);
  on.tool_approval_resolved({ ...request, approvalId: "a3", approved: false }, ctx);
  const turn = new AbortController();
  on.tool_approval_requested({ ...request, approvalId: "a4", signal: turn.signal }, ctx);
  turn.abort();
  assert.equal(relay.ended, 2);
  // What only the window itself may answer isn't Nobi's to ask.
  const before = relay.told.length;
  const theirs = { ...request, approvalId: "a5", answerable: false };
  on.tool_approval_requested(theirs, ctx);
  assert.equal(relay.told.length, before);
  // An editor around it may say yes by itself: Nobi's word on that call is still asked for.
  on.tool_approval_resolved({ ...theirs, approved: true }, ctx);
  relay.words["tool.execute.before"] = { behavior: "deny", message: "No." };
  assert.equal((await on.tool_call_final(call, ctx)).block, true);
});

test("a helper's work is that of the session that sent it", async () => {
  const main = opened();
  main.session_start({}, ctx);
  main.before_subagent_spawn({}, ctx);
  const helper = opened();
  const its = context("h1", { agent: { kind: "sub", id: "One", name: "task", parentId: "Main" } });
  helper.session_start({}, its);
  helper.before_agent_start({ prompt: "look around" }, its);
  await helper.tool_call_final(call, its);
  await helper.tool_result({ ...call, content: [{ type: "text", text: "done" }], isError: false }, its);
  await helper.agent_end({ messages: [] }, its);
  await helper.session_shutdown({}, its);
  const who = { sessionID: "s1", agentID: "One", agentType: "task" };
  assert.deepEqual(relay.told.map(({ type, properties: p }) => [type, p.agentID ?? p.info?.id, p.sessionID ?? p.part?.sessionID]), [
    ["session.created", "s1", undefined],
    ["subagent.started", "One", "s1"],
    ["tool.execute.before", "One", "s1"],
    ["message.part.updated", "One", "s1"],
    ["subagent.ended", "One", "s1"],
  ]);
  assert.deepEqual(toldOf("subagent.started")[0].properties, who);
});

test("a turn begins with its prompt and ends with the last words, or goes on with a message", async () => {
  const on = opened();
  on.before_agent_start({ prompt: "fix it" }, ctx);
  const last = { role: "assistant", content: [{ type: "text", text: "All done." }] };
  relay.words["session.status"] = { context: "And the tests." };
  await on.session_stop({ last_assistant_message: last }, ctx);
  // The same end, told once more.
  await on.agent_end({ messages: [last], willContinue: true }, ctx);
  await on.agent_end({ messages: [last] }, ctx);
  assert.deepEqual(relay.told.map((e) => [e.properties.status.type, e.prompt ?? e.last_assistant_message]), [
    ["busy", "fix it"],
    ["idle", "All done."],
  ]);
  assert.deepEqual(done, [["say", "And the tests.", { deliverAs: "followUp" }]]);

  // Cut short it has no other end, and with a helper still at work it has none yet.
  forget();
  on.before_agent_start({ prompt: "more" }, ctx);
  await on.agent_end({ messages: [], awaitingAsyncWork: true }, ctx);
  assert.equal(toldOf("session.status").length, 1);
  await on.agent_end({ messages: [{ role: "user", content: "x" }] }, ctx);
  assert.deepEqual([relay.told.at(-1).properties.status.type, relay.told.at(-1).last_assistant_message], ["idle", ""]);
});

test("a message, a stop, a warning and the diff of an edit go along with a call's result", async () => {
  const on = opened();
  const result = { ...call, content: [{ type: "text", text: "done" }], isError: false };
  assert.equal(await on.tool_result(result, ctx), undefined);
  assert.deepEqual(relay.told[0].properties.part.state, { status: "completed", input: call.input, output: "done" });
  relay.words["message.part.updated"] = { context: "Use pnpm." };
  await on.tool_result(result, ctx);
  assert.deepEqual(done.splice(0), [["say", "Use pnpm.", { deliverAs: "steer" }]]);
  relay.words["message.part.updated"] = { stop: true, note: "Nobi: this text gives orders." };
  const changed = await on.tool_result({ ...result, isError: true }, ctx);
  assert.deepEqual(changed.content.map((part) => part.text), ["done", "Nobi: this text gives orders."]);
  assert.deepEqual([done.splice(0), relay.told.at(-1).properties.part.state.status], [[["abort"]], "error"]);

  const details = {
    perFileResults: [
      { path: "/w/a.ts", op: "update", diff: " 1|one\n-2|two\n+2|TWO\n+3|a | b" },
      { path: "/w/b.ts", op: "create", diff: "+1|x" },
    ],
  };
  await on.tool_result({ ...result, toolName: "edit", details }, ctx);
  assert.deepEqual(relay.told.at(-1).properties.part.state.changes, [
    { file: "/w/a.ts", created: false, gone: false, diff: " one\n-two\n+TWO\n+a | b" },
    { file: "/w/b.ts", created: true, gone: false, diff: "+x" },
  ]);
  await on.tool_result({ ...result, toolName: "edit", details: { path: "/w/a.ts", op: "update", diff: "-1|x" } }, ctx);
  assert.equal(relay.told.at(-1).properties.part.state.changes.length, 1);
});

test("another session in the same window ends the one before", async () => {
  const on = opened();
  on.session_start({}, ctx);
  on.session_switch({ reason: "new" }, context("s2"));
  await on.session_shutdown({}, context("s2"));
  assert.deepEqual(relay.told.map((e) => [e.type, e.properties.info.id]), [
    ["session.created", "s1"],
    ["session.deleted", "s1"],
    ["session.created", "s2"],
    ["session.deleted", "s2"],
  ]);
});
