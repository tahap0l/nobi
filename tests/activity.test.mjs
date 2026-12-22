// What the mascot does for a tool call (src/core/activity.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

const { ACTIVITY_LINGERS_MS, activityOf } = await import("../src/core/activity.ts");
const { State } = await import("../src/core/state.ts");

test("a tool call shows as what it does", () => {
  const cases = [
    ["Read", {}, "read"],
    ["Edit", { file_path: "a.ts" }, "write"],
    ["Bash", { command: "npm test" }, "run"],
    ["Bash", { command: "  rg -n TODO src" }, "search"],
    ["Bash", { command: "git grep foo" }, "search"],
    ["PowerShell", { command: "Get-ChildItem -Recurse" }, "search"],
    ["Bash", { command: "curl -s https://example.test" }, "web"],
    ["Grep", { pattern: "x" }, "search"],
    ["WebFetch", { url: "https://example.test" }, "web"],
    ["mcp__github__create_issue", {}, "web"],
    ["Task", { description: "review" }, "agents"],
    ["TodoWrite", {}, null],
  ];
  for (const [tool, input, want] of cases) assert.equal(activityOf(tool, input), want, `${tool} ${JSON.stringify(input)}`);
});

test("a word that only starts like a command is not one", () => {
  assert.equal(activityOf("Bash", { command: "lsof -i :3000" }), "run");
  assert.equal(activityOf("Bash", { command: "findings.sh" }), "run");
  assert.equal(activityOf("constructor", {}), null);
});

test("the mascot shows the session heard from last, and lets go a moment after the tool is done", () => {
  const now = Date.now();
  const session = (id, activity, more = {}) => ({
    id, state: "working", activity, lastEventAt: now, turn: { at: now - 60_000 }, subagents: new Set(), subagentAt: 0, ...more,
  });
  const was = State.sessions;
  try {
    State.sessions = [
      session("a", { kind: "write", doneAt: null }, { lastEventAt: now - 5_000 }),
      session("b", { kind: "search", doneAt: null }),
    ];
    assert.equal(State.activity, "search");
    State.sessions = [session("a", { kind: "run", doneAt: now - 500 })];
    assert.equal(State.activity, "run", "a quick call right after another keeps it going");
    State.sessions = [session("a", { kind: "run", doneAt: now - ACTIVITY_LINGERS_MS - 500 })];
    assert.equal(State.activity, null);
    State.sessions = [session("a", { kind: "run", doneAt: null }, { state: "finished" })];
    assert.equal(State.activity, null, "a session that is done holds nothing");
  } finally {
    State.sessions = was;
  }
});

test("with subagents at work it is seen with them, whatever tool they use", () => {
  const now = Date.now();
  const session = (subagentAt) => ({
    id: "a", state: "working", activity: { kind: "read", doneAt: null }, lastEventAt: now,
    turn: { at: now - 60_000 }, subagents: new Set(["x"]), subagentAt,
  });
  const was = State.sessions;
  try {
    State.sessions = [session(now - 1_000)];
    assert.equal(State.activity, "agents");
    State.sessions = [session(now - 90_000)];
    assert.equal(State.activity, "read", "one from an earlier turn, whose end was never heard of");
  } finally {
    State.sessions = was;
  }
});
