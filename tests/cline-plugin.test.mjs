// Cline's plugin (src-tauri/plugins/cline.js) with a relay and a Cline that only write down what they are told. The events
// are those of 3.0.77, which it was tried with.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { forget, load, relay, settled, toldOf } from "./plugin-relay.mjs";

const { default: plugin } = await load("cline.js");
const { hooks } = plugin;
let over = [];

/** A session of its own; without an id what Cline's settings look at. */
const opens = (sessionId) =>
  plugin.setup({}, { session: sessionId && { sessionId }, cwd: "/w", onDispose: (does) => over.push(does) });
const snapshot = (more = {}) => ({ agentId: "agent_1", messages: [], ...more });
const call = (input, tool = "run_commands", toolCallId = "c1") => ({ snapshot: snapshot(), tool: { name: tool }, toolCall: { toolCallId }, input });
const denies = (why, more) => ({ hookSpecificOutput: { permissionDecision: "deny", permissionDecisionReason: why }, ...more });
const says = (type, word) => (relay.words[type] = word);

beforeEach(() => {
  over = [];
  opens("s1");
  forget();
});

test("a call goes on unless the word is no, and with Nobi closed", async () => {
  const asks = call({ commands: ["rm -rf dist"] });
  assert.equal(await hooks.beforeTool(asks), undefined);
  assert.deepEqual(relay.told, [{
    command: "/nobi-hook",
    args: ["cline", "tool.execute.before"],
    type: "tool.execute.before",
    properties: { sessionID: "s1", callID: "c1", tool: "run_commands", args: { commands: ["rm -rf dist"] } },
    directory: "/w",
    hears: true,
  }]);
  for (const word of ["missing", "not json", "null", undefined, {}, { hookSpecificOutput: { permissionDecision: "ask" } }]) {
    says("tool.execute.before", word);
    assert.equal(await hooks.beforeTool(asks), undefined, String(word));
  }
  says("tool.execute.before", denies("Not here."));
  assert.deepEqual(await hooks.beforeTool(asks), { skip: true, reason: "Not here." });
  // Cline tells of a call it skipped as of one that failed: nothing came of it.
  relay.told = [];
  await hooks.afterTool({ ...asks, result: { output: { error: "Not here." }, isError: true } });
  assert.deepEqual(relay.told, []);
  says("tool.execute.before", denies("Stopped.", { continue: false }));
  assert.deepEqual(await hooks.beforeTool(asks), { stop: true, skip: true, reason: "Stopped." });
});

test("a word that is too late counts as none, before Cline's own time is up", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  says("tool.execute.before", "waits");
  const goes = hooks.beforeTool(call({ commands: ["ls"] }));
  t.mock.timers.tick(2_900);
  assert.equal(await goes, undefined);
});

test("what came of a call is told, and what the user wrote goes back with it", async () => {
  const after = (result, id) => hooks.afterTool({ ...call({ commands: ["false", "ls"] }, "run_commands", id), result });
  const failed = { query: "false", result: "[Command exited with code 1]", error: "Command exited with code 1", success: false };
  assert.equal(await after({ output: [failed, { query: "ls", result: "a", success: true }] }, "c2"), undefined);
  const [{ properties }] = toldOf("message.part.updated");
  assert.deepEqual(properties.part, {
    type: "tool", sessionID: "s1", callID: "c2", tool: "run_commands",
    state: { input: { commands: ["false", "ls"] }, status: "completed", output: "[Command exited with code 1]\nCommand exited with code 1\na", exit: 1 },
  });
  says("message.part.updated", { hookSpecificOutput: { additionalContext: "Use pnpm." } });
  assert.deepEqual(await after({ output: "ok" }, "c3"), { appendContext: "Use pnpm." });
  assert.equal(toldOf("message.part.updated").at(-1).properties.part.state.exit, undefined);
  says("message.part.updated", { continue: false, stopReason: "Stopped from the island." });
  assert.deepEqual(await after({ output: "ok" }, "c4"), { stop: true, reason: "Stopped from the island." });
});

test("a turn is told from what was typed to what was said last", async () => {
  const typed = (text) => snapshot({ messages: [{ role: "assistant", content: "before" }, { role: "user", content: [{ type: "text", text }] }] });
  hooks.beforeRun({ snapshot: typed('<user_input mode="act">fix <it></user_input>') });
  hooks.beforeRun({ snapshot: typed('<user_input mode="plan">think</user_input>') });
  hooks.beforeRun({ snapshot: typed("as it is") });
  const begun = toldOf("session.status").map(({ prompt, permission_mode }) => [prompt, permission_mode]);
  assert.deepEqual(begun, [["fix <it>", undefined], ["think", "plan"], ["as it is", undefined]]);
  relay.told = [];
  await hooks.afterRun({ snapshot: snapshot(), result: { status: "completed", outputText: "Done." } });
  await hooks.afterRun({ snapshot: snapshot(), result: { status: "aborted", outputText: "" } });
  const ended = relay.told.map(({ properties, last_assistant_message }) => [properties.status.type, last_assistant_message]);
  assert.deepEqual(ended, [["idle", "Done."], ["interrupted", ""]]);
  // How it ends a run of its own is no call to look at.
  relay.told = [];
  assert.equal(await hooks.beforeTool(call({ summary: "x" }, "submit_and_exit")), undefined);
  assert.equal(await hooks.afterTool({ ...call({ summary: "x" }, "submit_and_exit"), result: { output: "ok" } }), undefined);
  assert.deepEqual(relay.told, []);
});

test("a helper's work is that of the session that sent it", async () => {
  const helper = snapshot({ agentId: "agent_2", parentAgentId: "agent_1", messages: [{ role: "user", content: "help" }] });
  hooks.beforeRun({ snapshot: helper });
  await hooks.beforeTool({ ...call({ commands: ["ls"] }, "run_commands", "c9"), snapshot: helper });
  await hooks.afterTool({ ...call({ commands: ["ls"] }, "run_commands", "c9"), snapshot: helper, result: { output: "a" } });
  await hooks.afterRun({ snapshot: helper, result: { status: "completed" } });
  const told = relay.told.map(({ type, properties: { sessionID, agentID, part } }) => [type, sessionID ?? part.sessionID, agentID]);
  assert.deepEqual(told, [
    ["subagent.started", "s1", "agent_2"], ["tool.execute.before", "s1", "agent_2"],
    ["message.part.updated", "s1", "agent_2"], ["subagent.ended", "s1", "agent_2"],
  ]);
});

test("a session comes and goes, and what Cline's settings look at is none", async () => {
  opens("s2");
  assert.equal(over.at(-1)(), undefined, "nothing that Cline would wait for as it ends");
  await settled();
  assert.deepEqual(relay.told.map(({ type, properties }) => [type, properties.info]), [
    ["session.created", { id: "s2", directory: "/w" }], ["session.deleted", { id: "s2", directory: "/w" }],
  ]);
  forget();
  opens(undefined);
  hooks.beforeRun({ snapshot: snapshot() });
  await hooks.beforeTool(call({ commands: ["ls"] }));
  await hooks.afterTool({ ...call({ commands: ["ls"] }), result: {} });
  await hooks.afterRun({ snapshot: snapshot(), result: {} });
  assert.deepEqual(relay.told, []);
});
