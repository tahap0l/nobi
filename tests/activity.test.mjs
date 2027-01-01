// What the mascot does for a tool call (src/core/activity.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

const { ACTIVITY_LINGERS_MS, activityOf, asDoing, ofDoing } = await import("../src/core/activity.ts");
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

test("there are as many helpers as work for it, and each window hears how many", () => {
  const now = Date.now();
  const session = (id, helpers, more = {}) => ({
    id, state: "working", activity: { kind: "agents", doneAt: null }, lastEventAt: now, turn: { at: now - 60_000 },
    subagents: new Set(Array.from({ length: helpers }, (_, i) => i)), subagentAt: now - 1_000, ...more,
  });
  const was = State.sessions;
  try {
    State.sessions = [session("a", 2, { lastEventAt: now - 9_000 }), session("b", 4)];
    assert.equal(State.helpersOf(State.sessions), 4, "those of the session it is seen with, and not everybody's");
    assert.equal(State.helpersOf([State.sessions[0]]), 2);
    State.sessions = [session("a", 0)];
    assert.equal(State.helpersOf(State.sessions), 1, "the one that is being called in");
    State.sessions = [session("a", 3, { subagentAt: now - 90_000, activity: { kind: "read", doneAt: null } })];
    assert.equal(asDoing(State.activity, State.helpersOf(State.sessions)), "read", "left over from an earlier turn");
  } finally {
    State.sessions = was;
  }
  for (const [word, is] of [["agents 4", ["agents", 4]], ["agents", ["agents", 1]], ["agents -2", ["agents", 1]], ["write", ["write", 0]], [null, [null, 0]], ["constructor", [null, 0]]]) {
    assert.deepEqual(ofDoing(word), is, String(word));
  }
  assert.deepEqual(ofDoing(asDoing("agents", 5)), ["agents", 5]);
  assert.equal(asDoing(null, 0), null);
});

test("so many little ones are in the air, five at most; one that is done leaves the others there", async () => {
  const { Room } = await import("./room.mjs");
  const { OwlEngine } = await import("../src/baykus/owl.ts");
  const { MOST_HELPERS } = await import("../src/baykus/props.ts");
  const COLORS = ["#8FB4FF", "#FFB35C", "#7BE3A4", "#F29BC1", "#B9A2FF"];
  assert.equal(MOST_HELPERS, COLORS.length);
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.setSkin("owl");
  engine.setMood("working");
  const inTheAir = () => {
    for (let i = 0; i < 150; i++) engine.update(1 / 60);
    return COLORS.filter((color) => {
      const room = new Room(new Set([color]));
      engine.draw(room, 200, 340);
      return room.painted > 0;
    }).length;
  };
  for (const [many, seen] of [[1, 1], [3, 3], [2, 2], [5, 5], [12, 5]]) {
    engine.setActivity("agents", many);
    assert.equal(inTheAir(), seen, `${many} work`);
  }
});
