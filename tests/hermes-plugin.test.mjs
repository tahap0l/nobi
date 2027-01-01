// Hermes' plugin (src-tauri/plugins/hermes) with a relay and a Hermes that only write down what they are told. What the
// relay makes of it is tested in Rust (hook/src/spelling.rs), and both with the real Hermes by hand.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const PYTHON = ["python3", "python"].find((name) => spawnSync(name, ["--version"]).status === 0);
const options = { skip: !PYTHON && "there is no Python here" };
const FILE = fileURLToPath(new URL("../src-tauri/plugins/hermes/__init__.py", import.meta.url));

// Hermes' side: its hooks one after another, with a relay that says `words[type]`.
const HERMES = `
import json, subprocess, sys, types
play = json.load(sys.stdin)
told, injected, results, hooks = [], [], [], {}

def run(command, input=None, timeout=None, **_):
    event = json.loads(input)
    told.append({"args": command[1:], "timeout": timeout, **event})
    word = play["words"].get(event["type"])
    if word == "missing":
        raise FileNotFoundError(command[0])
    if word == "waits":
        raise subprocess.TimeoutExpired(command, timeout)
    said = word if isinstance(word, str) else json.dumps(word) if word is not None and event["hears"] else ""
    return subprocess.CompletedProcess(command, 0, stdout=said.encode())

subprocess.run = run
if "mode" in play:
    tools, approval = types.ModuleType("tools"), types.ModuleType("tools.approval")
    approval.is_approval_bypass_active = lambda: play["mode"] == "off"
    approval._get_approval_mode = lambda: play["mode"]
    approval.detect_dangerous_command = lambda command: ("rm -rf" in command, None, None)
    tools.approval = approval
    sys.modules.update({"tools": tools, "tools.approval": approval})

class Context:
    _manager = types.SimpleNamespace(_cli_ref=object() if play.get("window", True) else None)
    def register_hook(self, event, does):
        hooks[event] = does
    def inject_message(self, text):
        injected.append(text)

plugin = {"__name__": "nobi"}
source = open(play["file"], encoding="utf-8").read().replace("__RELAY__", '"/nobi-hook"')
exec(compile(source, "nobi", "exec"), plugin)
plugin["register"](Context())
for event, given in play["steps"]:
    results.append(hooks[event](telemetry_schema_version=1, **given))
json.dump({"told": told, "results": results, "injected": injected, "hooks": list(hooks)}, sys.stdout)
`;

function played(steps, { words = {}, ...more } = {}) {
  const { status, stdout, stderr } = spawnSync(PYTHON, ["-I", "-c", HERMES], {
    input: JSON.stringify({ file: FILE, steps, words, ...more }), encoding: "utf8",
  });
  assert.equal(status, 0, stderr);
  return JSON.parse(stdout);
}

const call = { session_id: "s", tool_call_id: "c1", tool_name: "terminal", args: { command: "rm -rf dist" } };
const over = { ...call, result: '{"output": "ok", "exit_code": 0}', status: "ok" };

test("a call goes on unless the word is no, and a relay that fails refuses none", options, () => {
  for (const word of [undefined, {}, [], "not json", "missing", "waits"]) {
    const { results, told } = played([["pre_tool_call", call]], { words: { "tool.execute.before": word }, mode: "smart" });
    assert.deepEqual(results, [null], String(word));
    // Hermes itself gives up after thirty seconds, and refuses then.
    assert.ok(told[0].timeout < 30 && told[0].hears === true);
    assert.deepEqual(told[0].args, ["hermes", "tool.execute.before"]);
    assert.deepEqual(told[0].properties, { sessionID: "s", callID: "c1", tool: "terminal", args: call.args });
  }
  const no = { "tool.execute.before": { behavior: "deny", message: "Not here." } };
  assert.deepEqual(played([["pre_tool_call", call]], { words: no }).results, [{ action: "block", message: "Not here." }]);
  const ask = { "tool.execute.before": { behavior: "ask", message: "Nobi: HIGH" } };
  const asks = played([["pre_tool_call", call]], { words: ask, mode: "smart" });
  assert.deepEqual(asks.results, [{ action: "approve", message: "Nobi: HIGH" }]);
  assert.equal(asks.told[0].asks, true);
});

test("it says how Hermes would take the call", options, () => {
  const mode = (mode, args = call.args) => {
    const { permission_mode, asks } = played([["pre_tool_call", { ...call, args }]], { mode }).told[0];
    return [permission_mode, asks];
  };
  assert.deepEqual(mode("manual"), ["default", true], "it asks about this one itself");
  assert.deepEqual(mode("manual", { command: "ls" }), ["auto", true]);
  assert.deepEqual(mode("smart"), ["auto", true]);
  assert.deepEqual(mode("off"), ["bypassPermissions", false], "nobody is asked there, whatever a plugin says");
  // A Hermes that keeps it somewhere else: Nobi asks.
  assert.equal(played([["pre_tool_call", call]]).told[0].permission_mode, "auto");
});

test("what you wrote stands below the result, and the result stays whole", options, () => {
  assert.deepEqual(played([["transform_tool_result", over]]).results, [null]);
  const words = { "message.part.updated": { context: "Use pnpm.", note: "Not from the user." } };
  const { results, told } = played([["transform_tool_result", over]], { words });
  assert.deepEqual(results, [`${over.result}\n\nNot from the user.\n\nUse pnpm.`]);
  assert.deepEqual(told[0].properties.part.state, { status: "completed", input: call.args, output: over.result });
  assert.equal(played([["transform_tool_result", { ...over, status: "error" }]]).told[0].properties.part.state.status, "error");
});

test("a turn is told, and a message as it ends begins the next one where Hermes can", options, () => {
  const turn = [
    ["on_session_start", { session_id: "s" }],
    ["pre_llm_call", { session_id: "s", user_message: "Fix it" }],
    ["post_llm_call", { session_id: "s", assistant_response: "Done." }],
    ["on_session_end", { session_id: "s", interrupted: false }],
  ];
  const words = { "session.status": { context: "And test it." } };
  const { told, injected, results } = played(turn, { words });
  assert.deepEqual(told.map(({ type, properties }) => [type, properties.status?.type]), [
    ["session.created", undefined], ["session.status", "busy"], ["session.status", "idle"],
  ]);
  assert.deepEqual([told[1].prompt, told[2].last_assistant_message, told[2].hears], ["Fix it", "Done.", true]);
  assert.deepEqual([injected, results], [["And test it."], [null, null, null, null]]);
  // In its other windows nobody could pass it on: then it stays with Nobi.
  const other = played(turn, { words, window: false });
  assert.deepEqual([other.injected, other.told[2].hears], [[], false]);
  const cut = played([turn[1], ["on_session_end", { session_id: "s", interrupted: true }]]);
  assert.equal(cut.told[1].properties.status.type, "interrupted");
});

test("a helper's work is its session's", options, () => {
  const { told } = played([
    ["subagent_start", { parent_session_id: "s", child_session_id: "h1", child_role: "leaf" }],
    ["subagent_start", { parent_session_id: "h1", child_session_id: "h2", child_role: "leaf" }],
    ["pre_llm_call", { session_id: "h2", user_message: "x" }],
    ["pre_tool_call", { ...call, session_id: "h2" }],
    ["on_session_end", { session_id: "h2" }],
    ["subagent_stop", { child_session_id: "h1", child_role: "leaf" }],
  ]);
  assert.deepEqual(told.map(({ type, properties: { sessionID, agentID } }) => [type, sessionID, agentID]), [
    ["subagent.started", "s", "h1"], ["subagent.started", "s", "h2"], ["tool.execute.before", "s", "h2"], ["subagent.ended", "s", "h1"],
  ]);
});

test("what Hermes asks is told with the call it is about, and answered by nobody here", options, () => {
  const words = { "permission.asked": { behavior: "allow" } };
  const asked = (surface) => played([["pre_tool_call", call], ["pre_approval_request", { tool_call_id: "c1", surface }]], { words });
  const { told, results } = asked("cli");
  assert.deepEqual([told[1].type, told[1].properties], ["permission.asked", told[0].properties]);
  assert.deepEqual(results, [null, null]);
  assert.equal(asked("smart").told.length, 1, "a model decides there, and nobody is asked yet");
});

test("no hook of its can fail Hermes", options, () => {
  // Fields it has never heard of, and none of those it knows.
  const { hooks } = played([]);
  assert.ok(hooks.length >= 10);
  const { results } = played(hooks.map((event) => [event, { something: "new" }]), { words: { "session.status": [1] } });
  assert.deepEqual(results, hooks.map(() => null));
  assert.match(readFileSync(FILE, "utf8"), /^# nobi-plugin hermes\n/);
});
