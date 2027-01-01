// DeepSeek Harness' plugin (src-tauri/plugins/dsh.mjs) with a relay and a harness that only write down what they are
// told. The events and decisions are those of 0.4.0-rc.2, which it was tried with.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { forget, load, relay, settled, toldOf } from "./plugin-relay.mjs";

const plugin = await load("dsh.mjs");
let done = [];
let policy = "ask";

/** An agent at work, in a session that says who sent it. */
const agentOf = (id, header = {}) => ({
  id,
  session: { id, header: { cwd: "/w", ...header } },
  steer: (message) => done.push(["steer", message.content[0].text, message.source.kind]),
  cancel: (cause) => done.push(["cancel", cause.kind]),
});
const lead = agentOf("s1");
const helper = agentOf("h1", { origin: "subagent", parentSession: "s1" });
const below = agentOf("h2", { origin: "subagent", parentSession: "h1" });
const aside = agentOf("s2", { origin: "rewind", parentSession: "s1" });
const agents = new Map([lead, helper, below, aside].map((agent) => [agent.id, agent]));

const on = {};
const services = { agents: { get: (id) => agents.get(id) }, approval: { effectivePolicy: () => policy } };
const withoutInject = (name) => { throw new Error(`cannot get property "${name}" without inject`); };
const harness = (hooks, has = services) => ({
  on: (event, does) => (hooks[event] = does),
  get: (name) => has[name],
  // So the real one answers a plugin that hasn't asked to wait for them.
  get agents() { return withoutInject("agents"); },
  get approval() { return withoutInject("approval"); },
});
plugin.apply(harness(on));

const exec = { agent: lead, callId: "c1", name: "bash", arguments: { command: "rm -rf dist" }, signal: new AbortController().signal };
const lets = async () => ({ kind: "allow" });

beforeEach(() => {
  forget();
  done = [];
  policy = "ask";
});

test("a call the harness lets through goes on unless Nobi's word is no", async () => {
  assert.equal(plugin.name, "nobi");
  for (const word of [undefined, "missing", "not json", { behavior: "allow" }]) {
    relay.words["tool.execute.before"] = word;
    assert.deepEqual(await on["tools/pre-execute"](exec, lets), { kind: "allow" }, String(word));
  }
  assert.deepEqual(relay.told[0], {
    command: "/nobi-hook",
    args: ["dsh", "tool.execute.before"],
    type: "tool.execute.before",
    properties: { sessionID: "s1", callID: "c1", tool: "bash", args: { command: "rm -rf dist" } },
    directory: "/w",
    hears: true,
    asks: true,
  });
  relay.words["tool.execute.before"] = { behavior: "deny", message: "Not here.", stop: false };
  assert.deepEqual(await on["tools/pre-execute"](exec, lets), { kind: "deny", reason: "Not here." });
  assert.deepEqual(done, []);
  relay.words["tool.execute.before"] = { behavior: "deny", message: "Stopped.", stop: true };
  await on["tools/pre-execute"](exec, lets);
  assert.deepEqual(done, [["cancel", "user"]]);
  relay.words["tool.execute.before"] = { behavior: "ask", message: "Nobi: HIGH" };
  assert.deepEqual(await on["tools/pre-execute"](exec, lets), { kind: "ask", reason: "Nobi: HIGH" });
  // Told never to ask, it would refuse by itself: the island holds the call then.
  policy = "never";
  assert.deepEqual(await on["tools/pre-execute"](exec, lets), { kind: "allow" });
  assert.equal(relay.told.at(-1).asks, false);
});

test("a profile without these services has its sessions shown all the same", async () => {
  assert.equal(plugin.inject, undefined, "else this file would wait for them for good");
  const bare = {};
  plugin.apply(harness(bare, {}));
  assert.deepEqual(await bare["tools/pre-execute"]({ ...exec, agent: helper }, lets), { kind: "allow" });
  assert.deepEqual([relay.told[0].asks, relay.told[0].properties.sessionID], [false, "s1"]);
  bare["session/event"]({ id: "s1" }, { type: "user/message", data: { content: "Fix it", source: { kind: "user" } } });
});

test("what the harness refuses or asks about by itself stays its own", async () => {
  relay.words["tool.execute.before"] = { behavior: "deny", message: "?" };
  for (const theirs of [{ kind: "deny", reason: "sandbox" }, { kind: "cancel" }]) {
    assert.deepEqual(await on["tools/pre-execute"](exec, async () => theirs), theirs);
  }
  assert.deepEqual(relay.told, []);
  const asks = { kind: "ask", reason: "leaves the sandbox" };
  assert.deepEqual(await on["tools/pre-execute"](exec, async () => asks), asks);
  assert.equal(toldOf("tool.execute.before")[0].hears, false);
});

/** The harness' question, as its service asks it: its window, if it has one, answers until the signal goes. */
function question(theirs) {
  const request = { agent: lead, toolName: "bash", callId: "c1", reason: "why", signal: new AbortController().signal };
  const seen = { withdrawn: false };
  const next = () => {
    request.signal.addEventListener("abort", () => (seen.withdrawn = true));
    return typeof theirs === "function" ? theirs() : theirs;
  };
  return { seen, answer: on["approval/request"](request, next) };
}

test("its question is asked in both places, and the first answer counts", async () => {
  await on["tools/pre-execute"](exec, lets);
  const never = new Promise(() => {});
  relay.words["permission.asked"] = { behavior: "allow" };
  let asked = question(never);
  assert.equal(await asked.answer, "allowed-once");
  assert.equal(asked.seen.withdrawn, true, "the question in its window goes");
  assert.deepEqual(toldOf("permission.asked")[0].properties.args, exec.arguments);

  relay.words["permission.asked"] = { behavior: "deny", message: "No.", stop: true };
  assert.equal(await question(never).answer, "rejected");
  assert.deepEqual(done, [["cancel", "user"]]);

  relay.words["permission.asked"] = "waits";
  assert.equal(await question(Promise.resolve("rejected")).answer, "rejected");
  assert.equal(relay.ended, 1, "and the one on the island goes as well");

  // With no window there is nobody else to answer; handed back, nobody at all.
  relay.words["permission.asked"] = { behavior: "allow" };
  assert.equal(await question(Promise.resolve("unavailable")).answer, "allowed-once");
  relay.words["permission.asked"] = {};
  assert.equal(await question(Promise.resolve("unavailable")).answer, "unavailable");
  assert.equal(await question(() => Promise.reject(new Error("gone"))).answer, "unavailable");

  // A question about a call nobody saw begin is the harness' alone.
  await on["tools/post-execute"](exec, { isError: false, content: [] }, async () => ({ kind: "accept" }));
  relay.words["permission.asked"] = { behavior: "allow" };
  assert.equal(await question(Promise.resolve("rejected")).answer, "rejected");
});

test("a turn begins with what was typed and ends with the last words, or goes on with a message", async () => {
  const event = (type, data) => on["session/event"]({ id: "s1" }, { type, data });
  event("user/message", { source: { kind: "user" }, content: [{ type: "text", text: "fix it" }] });
  event("user/message", { source: { kind: "time-context" }, content: [{ type: "text", text: "<system-reminder>" }] });
  event("assistant/message", { message: { content: [{ type: "tool-call" }] } });
  event("assistant/message", { message: { content: [{ type: "text", text: "All done." }] } });
  relay.words["session.status"] = { context: "And the tests." };
  await on["agent/turn-stopping"]({ agent: lead });
  on["agent/status"]({ agent: lead, status: "idle" });
  await settled();
  assert.deepEqual(relay.told.map((e) => [e.properties.status.type, e.prompt ?? e.last_assistant_message]), [
    ["busy", "fix it"],
    ["idle", "All done."],
  ]);
  assert.deepEqual(done, [["steer", "And the tests.", "user"]]);
  // Cut short it says no more than that it rests: nothing may have it go on.
  event("user/message", { source: { kind: "user" }, content: "more" });
  on["agent/status"]({ agent: lead, status: "running" });
  on["agent/status"]({ agent: lead, status: "idle" });
  await settled();
  assert.deepEqual([relay.told.at(-1).hears, relay.told.at(-1).last_assistant_message, done.length], [false, "", 1]);
});

test("a helper's work is that of the session you talk to, however many stand between", async () => {
  for (const agent of [lead, helper, below, aside]) on["agent/created"]({ agent });
  await on["tools/pre-execute"]({ ...exec, agent: below }, lets);
  on["session/event"]({ id: "h1" }, { type: "user/message", data: { source: { kind: "user" }, content: "look" } });
  on["agent/disposed"]({ agent: below });
  on["agent/disposed"]({ agent: lead });
  assert.deepEqual(relay.told.map(({ type, properties: p }) => [type, p.sessionID ?? p.info.id, p.agentID]), [
    ["session.created", "s1", undefined],
    ["subagent.started", "s1", "h1"],
    ["subagent.started", "s1", "h2"],
    ["session.created", "s2", undefined],
    ["tool.execute.before", "s1", "h2"],
    ["subagent.ended", "s1", "h2"],
    ["session.deleted", "s1", undefined],
  ]);
});

test("a message, a stop and a warning go along with a call's result", async () => {
  const result = { isError: false, content: [{ type: "text", text: "done" }], value: { exitCode: 2 } };
  const given = { kind: "accept", additionalContexts: [{ id: "theirs" }] };
  const after = () => on["tools/post-execute"](exec, result, async () => given);
  assert.equal(await after(), given);
  const { state } = relay.told[0].properties.part;
  assert.deepEqual(state, { status: "completed", input: exec.arguments, output: "done", exit: 2 });
  relay.words["message.part.updated"] = { context: "Use pnpm.", stop: false };
  assert.equal(await after(), given);
  relay.words["message.part.updated"] = { stop: true, note: "Nobi: this text gives orders." };
  const changed = await after();
  assert.deepEqual([changed.kind, changed.additionalContexts[0].id], ["accept", "theirs"]);
  assert.equal(changed.additionalContexts[1].content[0].text, "Nobi: this text gives orders.");
  assert.deepEqual(done, [["steer", "Use pnpm.", "user"], ["cancel", "user"]]);
});
