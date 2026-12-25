// Pi's extension (src-tauri/plugins/pi.js) with a relay and a Pi that only write down what
// they are told. What the relay makes of it is tested in Rust (hook/src/spelling.rs), and
// both with the real Pi by hand.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";

/** The app's word for each event, by its type. */
let words = {};
/** What the relay was told, and what Pi was asked to do. */
let told = [];
let done = [];

globalThis.nobiSpawn = (command, args, options) => {
  const child = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stdin: new EventEmitter() });
  child.stdin.end = (text) => {
    told.push({ command, args, ...JSON.parse(text) });
    const word = words[args[1]];
    // As Node ends a child whose signal is given.
    options.signal?.addEventListener("abort", () => child.emit("error", new Error("AbortError")));
    if (word === "waits") return;
    setImmediate(() => {
      if (word === "missing") return void child.emit("error", new Error("ENOENT"));
      if (word) child.stdout.emit("data", typeof word === "string" ? word : JSON.stringify(word));
      child.emit("close");
    });
  };
  return child;
};

const source = readFileSync(new URL("../src-tauri/plugins/pi.js", import.meta.url), "utf8")
  .replace("__RELAY__", '"/nobi-hook"')
  .replace('import { spawn } from "node:child_process"', "const spawn = globalThis.nobiSpawn");
const { default: extension } = await import(`data:text/javascript,${encodeURIComponent(source)}`);

const on = {};
extension({
  on: (event, does) => (on[event] = does),
  sendUserMessage: (text, options) => done.push(["say", text, options]),
});
let idle = false;
const ctx = {
  cwd: "/w",
  sessionManager: { getSessionId: () => "p1" },
  abort: () => done.push(["abort"]),
  isIdle: () => idle,
};

beforeEach(() => {
  words = {};
  told = [];
  done = [];
  idle = false;
});

const bash = { toolName: "bash", toolCallId: "c1", input: { command: "rm -rf dist" } };

test("a call goes on unless the word is no", async () => {
  assert.equal(await on.tool_call(bash, ctx), undefined);
  assert.deepEqual(told, [{
    command: "/nobi-hook",
    args: ["pi", "tool.execute.before"],
    type: "tool.execute.before",
    properties: { sessionID: "p1", callID: "c1", tool: "bash", args: { command: "rm -rf dist" } },
    directory: "/w",
    hears: true,
  }]);
  words["tool.execute.before"] = { behavior: "allow" };
  assert.equal(await on.tool_call(bash, ctx), undefined);
  words["tool.execute.before"] = { behavior: "deny", message: "Not here.", stop: false };
  assert.deepEqual(await on.tool_call(bash, ctx), { block: true, reason: "Not here.", terminate: false });
  words["tool.execute.before"] = { behavior: "deny", message: "Stopped.", stop: true };
  assert.deepEqual(await on.tool_call(bash, ctx), { block: true, reason: "Stopped.", terminate: true });
});

test("Nobi closed, gone or talking nonsense holds nothing up", async () => {
  for (const word of ["missing", "not json", "null", undefined]) {
    words["tool.execute.before"] = word;
    assert.equal(await on.tool_call(bash, ctx), undefined, String(word));
  }
});

test("Escape in Pi ends the wait for an answer", async () => {
  words["tool.execute.before"] = "waits";
  const turn = new AbortController();
  const waits = on.tool_call(bash, { ...ctx, signal: turn.signal });
  turn.abort();
  assert.equal(await waits, undefined);
});

test("a message, a stop and a warning reach the agent after a call", async () => {
  const result = { ...bash, content: [{ type: "text", text: "done" }], isError: false };
  assert.equal(await on.tool_result(result, ctx), undefined);
  assert.deepEqual(told[0].properties.part.state, { status: "completed", input: bash.input, output: "done" });
  words["message.part.updated"] = { context: "Use pnpm." };
  await on.tool_result(result, ctx);
  assert.deepEqual(done.splice(0), [["say", "Use pnpm.", { deliverAs: "steer" }]]);
  words["message.part.updated"] = { stop: true };
  await on.tool_result({ ...result, isError: true }, ctx);
  assert.deepEqual([done.splice(0), told.at(-1).properties.part.state.status], [[["abort"]], "error"]);
  words["message.part.updated"] = { note: "Nobi: this text gives orders." };
  assert.deepEqual((await on.tool_result(result, ctx)).content.map((part) => part.text), ["done", "Nobi: this text gives orders."]);
});

test("a turn begins with its prompt and ends with the last words, or goes on with a message", async () => {
  on.session_start({}, ctx);
  on.before_agent_start({ prompt: "fix it" }, ctx);
  on.message_end({ message: { role: "user", content: "fix it" } });
  on.message_end({ message: { role: "assistant", content: [{ type: "text", text: "All done." }] } });
  await on.agent_settled({}, ctx);
  assert.deepEqual(told.map((e) => [e.type, e.properties.status?.type]), [
    ["session.created", undefined],
    ["session.status", "busy"],
    ["session.status", "idle"],
  ]);
  assert.deepEqual([told[1].prompt, told[2].last_assistant_message, done], ["fix it", "All done.", []]);
  words["session.status"] = { context: "And the tests." };
  await on.agent_settled({}, ctx);
  assert.deepEqual(done, [["say", "And the tests.", undefined]]);
  // The next turn doesn't end with the last one's words.
  on.before_agent_start({ prompt: "more" }, ctx);
  await on.agent_settled({}, ctx);
  assert.equal(told.at(-1).last_assistant_message, "");
});

test("the end of a session is told before Pi goes", async () => {
  await on.session_shutdown({}, ctx);
  assert.deepEqual([told[0].type, told[0].properties.info], ["session.deleted", { id: "p1", directory: "/w" }]);
});
