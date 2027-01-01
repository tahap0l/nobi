// Amp's plugin (src-tauri/plugins/amp.ts) with a relay and an Amp that only write down what they are told. The Amp
// here is made after its documents (https://ampcode.com/docs/plugin-api): it takes an account to try the real one.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { forget, load, relay, settled, toldOf } from "./plugin-relay.mjs";

const { default: plugin } = await load("amp.ts");

/** What Amp was asked to do. */
let done = [];
const handlers = {};
const amp = (more = {}) => ({
  on: (event, does) => (handlers[event] = does),
  system: { workspaceRoot: "file:///work/app", executor: { kind: "local" } },
  helpers: {
    filePathFromURI: (uri) => new URL(uri).pathname,
    shellCommandFromToolCall: ({ tool, input }) => (["Bash", "shell_command"].includes(tool) ? { command: input.cmd ?? input.command } : null),
  },
  threads: { get: (id) => thread(`${id} by its number`) },
  ...more,
});
const thread = (id) => ({
  id,
  appendUserMessage: async (message, options) => done.push(["say", id, message, options]),
  cancel: async () => done.push(["cancel", id]),
});
plugin(amp());

beforeEach(() => {
  forget();
  done = [];
});

const ctx = { thread: thread("T-1") };
const at = { thread: { id: "T-1" } };
const bash = { ...at, toolUseID: "t1", tool: "shell_command", input: { cmd: "rm -rf dist" } };

test("a call goes on unless the word is no", async () => {
  for (const word of [undefined, {}, { behavior: "ask", message: "x" }, "not json", "missing"]) {
    relay.words["tool.execute.before"] = word;
    assert.deepEqual(await handlers["tool.call"](bash, ctx), { action: "allow" }, String(word));
  }
  const [told] = toldOf("tool.execute.before");
  assert.deepEqual(told.args, ["amp", "tool.execute.before"]);
  assert.deepEqual([told.directory, told.hears, told.asks], ["/work/app", true, undefined]);
  // What it runs is read by Amp's own hand, whatever the tool calls it.
  assert.deepEqual(told.properties, { sessionID: "T-1", callID: "t1", tool: "bash", args: { cmd: "rm -rf dist", command: "rm -rf dist" } });
  assert.deepEqual(done, []);

  relay.words["tool.execute.before"] = { behavior: "deny", message: "Not here." };
  assert.deepEqual(await handlers["tool.call"](bash, ctx), { action: "reject-and-continue", message: "Not here." });
  assert.deepEqual(done, []);
  relay.words["tool.execute.before"] = { behavior: "deny", message: "Stopped.", stop: true };
  assert.equal((await handlers["tool.call"](bash, ctx)).action, "reject-and-continue");
  assert.deepEqual(done, [["cancel", "T-1"]], "and its turn ends");
});

test("any other tool is told as it is", async () => {
  const edit = { ...at, toolUseID: "t2", tool: "edit_file", input: { path: "/work/app/a.ts", old_str: "a", new_str: "b" } };
  await handlers["tool.call"](edit, ctx);
  const { tool, args } = toldOf("tool.execute.before")[0].properties;
  assert.deepEqual([tool, args], ["edit_file", edit.input]);
});

test("what came of a call is told, and a word for the agent goes into the thread", async () => {
  const over = { ...bash, status: "done", output: "gone" };
  assert.equal(await handlers["tool.result"](over, ctx), undefined, "its result stays as it is");
  const { part } = toldOf("message.part.updated")[0].properties;
  assert.deepEqual([part.sessionID, part.callID, part.tool, part.state.status, part.state.output], ["T-1", "t1", "bash", "completed", "gone"]);

  relay.words["message.part.updated"] = { context: "Use pnpm." };
  await handlers["tool.result"]({ ...over, status: "error", output: undefined, error: "no" }, ctx);
  assert.deepEqual(toldOf("message.part.updated")[1].properties.part.state.status, "error");
  assert.deepEqual(toldOf("message.part.updated")[1].properties.part.state.output, "no");
  assert.deepEqual(done, [["say", "T-1", { type: "user-message", content: "Use pnpm." }, { steer: true }]]);

  done = [];
  relay.words["message.part.updated"] = { stop: true };
  await handlers["tool.result"](over, ctx);
  assert.deepEqual(done, [["cancel", "T-1"]]);
  // A warning about the result stands right below it, where that is a text.
  relay.words["message.part.updated"] = { note: "Not from the user." };
  assert.deepEqual(await handlers["tool.result"](over, ctx), { status: "done", output: "gone\n\nNot from the user." });
  assert.equal(await handlers["tool.result"]({ ...over, output: { a: 1 } }, ctx), undefined);
});

test("without a thread at hand it is looked up, and an Amp without one costs nothing", async () => {
  relay.words["message.part.updated"] = { context: "Use pnpm." };
  await handlers["tool.result"]({ ...bash, status: "done", output: "" }, {});
  assert.equal(done[0][1], "T-1 by its number");
  relay.words["tool.execute.before"] = { behavior: "deny", message: "no", stop: true };
  assert.equal((await handlers["tool.call"](bash, {})).action, "reject-and-continue");
});

test("a turn is told, and goes on with what was written meanwhile", async () => {
  handlers["session.start"](at, ctx);
  handlers["agent.start"]({ ...at, message: "Fix it", id: "m1" }, ctx);
  await settled();
  assert.deepEqual(toldOf("session.created")[0].properties, { info: { id: "T-1", directory: "/work/app" } });
  const [began] = toldOf("session.status");
  assert.deepEqual([began.properties.status.type, began.prompt], ["busy", "Fix it"]);

  const messages = [
    { role: "user", content: [{ type: "text", text: "Fix it" }] },
    { role: "assistant", content: [{ type: "thinking", thinking: "hm" }, { type: "text", text: "Done." }] },
  ];
  assert.equal(await handlers["agent.end"]({ ...at, status: "done", messages }, ctx), undefined);
  const ended = toldOf("session.status")[1];
  assert.deepEqual([ended.properties.status.type, ended.last_assistant_message], ["idle", "Done."]);

  relay.words["session.status"] = { context: "And test it." };
  const on = await handlers["agent.end"]({ ...at, status: "done", messages }, ctx);
  assert.deepEqual([on.action, on.userMessage], ["continue", "And test it."]);
  assert.ok(on.maxContinuations > 5, "Amp stops after five of its own accord");
  relay.words = {};
  await handlers["agent.end"]({ ...at, status: "cancelled", messages: [] }, ctx);
  assert.equal(toldOf("session.status").at(-1).properties.status.type, "interrupted");
});

test("in the cloud there is nobody to tell", () => {
  const seen = [];
  plugin(amp({ on: (event) => seen.push(event), system: { executor: { kind: "remote" } } }));
  assert.deepEqual(seen, []);
});
