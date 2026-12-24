// How the island tells calls apart and brings waiting cards back
// (src/island/hooks.ts), and which requests it cannot allow at all
// (src/core/state.ts): the front end's side of where a request goes.

import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { State, DECISION_WINDOW_MS, terminalOnly } = await import("../src/core/state.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { callSignature, sameCall, notifyText, restorePending, injectHook, onMcpChanged } = await import(
  "../src/island/hooks.ts"
);

const declined = [];
const notified = [];
Bridge.approvalDecline = async (requestId, reason) => {
  declined.push([requestId, reason]);
};
Bridge.approvalAck = async () => true;
Bridge.notify = async (kind, title, body) => {
  notified.push({ kind, title, body });
};
Bridge.log = async () => {};

/** Just what the handler calls on the island. */
const flashed = [];
const island = {
  flash(text, tone) {
    flashed.push([text, tone]);
  },
  react() {},
  showApprovals() {},
  dropApproval() {},
  afterApprovalChange() {},
  tick() {},
  showSession() {},
  showRecap: async () => {},
  showNews: () => false,
};

const request = (id, extra = {}) => ({
  hook_event_name: "PermissionRequest",
  request_id: id,
  session_id: "s1",
  cwd: "/home/dev/app",
  tool_name: "Bash",
  tool_input: { command: "npm test" },
  risk: { level: "low", kind: "command", target: "npm test", preview: null, findings: [], truncated: false },
  ...extra,
});

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
  State.detailId = null;
  State.holdApprovals = true;
  State.quiet = null;
  declined.length = 0;
  notified.length = 0;
  flashed.length = 0;
  mock.timers.reset();
});

// ── Which call a result belongs to ──────────────────────────────────────────

const call = (tool, input, toolUseId) => callSignature({ tool_name: tool, tool_input: input, tool_use_id: toolUseId });

test("the call's id decides when both sides carry one", () => {
  const ls = call("Bash", { command: "ls" }, "toolu_1");
  assert.equal(sameCall(ls, call("Bash", { command: "ls" }, "toolu_2")), false, "same call, another id");
  assert.equal(sameCall(ls, call("Bash", { command: "ls -a" }, "toolu_1")), true, "the id, whatever the input");
});

test("without an id on both sides, the tool and its whole input decide", () => {
  // A PermissionRequest carries no tool_use_id; its PostToolUse does.
  const asked = call("Bash", { command: "ls" });
  assert.equal(sameCall(asked, call("Bash", { command: "ls" }, "toolu_9")), true);
  assert.equal(sameCall(asked, call("PowerShell", { command: "ls" })), false, "another tool");
  assert.equal(sameCall(asked, call("Bash", { command: "ls -a" })), false, "another input");
  assert.equal(sameCall(asked, call("Bash", { command: "ls", description: "list" })), false, "a field more");
});

test("a result the relay cut is matched by the start of every string in it", () => {
  const long = "x".repeat(1000);
  const asked = call("MultiEdit", { file_path: "/a", edits: [{ old_string: long, new_string: "y" }] });
  // The relay cuts a display-only event's strings, never to fewer than 500 characters.
  const cut = call("MultiEdit", { file_path: "/a", edits: [{ old_string: long.slice(0, 500), new_string: "y" }] });
  assert.equal(sameCall(asked, cut), false, "whole, they differ");
  assert.equal(sameCall(asked, cut, true), true, "by their first 400 characters, they don't");
  const elsewhere = call("MultiEdit", { file_path: "/b", edits: [{ old_string: long.slice(0, 500), new_string: "y" }] });
  assert.equal(sameCall(asked, elsewhere, true), false, "another file is another call");
  const early = call("MultiEdit", { file_path: "/a", edits: [{ old_string: `z${long.slice(1, 500)}`, new_string: "y" }] });
  assert.equal(sameCall(asked, early, true), false, "a difference inside the compared start counts");
});

// ── What a notification is handed ───────────────────────────────────────────

test("a notification's text keeps at most 4000 code points and never half a surrogate pair", () => {
  assert.equal(notifyText("npm test"), "npm test");
  const owl = "\u{1F989}"; // two UTF-16 units
  // 8000 units end inside the 4000th owl: that half never reaches Rust.
  const out = notifyText(`a${owl.repeat(5000)}`);
  assert.equal(Array.from(out).length, 4000);
  assert.equal(out, `a${owl.repeat(3999)}`);
  assert.doesNotMatch(out, /[\uD800-\uDBFF]$/);
  assert.equal(Array.from(notifyText("y".repeat(1_000_000))).length, 4000, "a huge command");
  assert.equal(notifyText(owl.repeat(4000)), owl.repeat(4000), "exactly the limit, whole");
});

test("a request's notification carries its target through the same bound", () => {
  const owl = "\u{1F989}";
  const target = `a${owl.repeat(5000)}`;
  injectHook(island, request("r1", { risk: { ...request("r1").risk, target } }));
  assert.equal(notified.length, 1);
  assert.ok(notified[0].body.endsWith(`: a${owl.repeat(3999)}`), "the body ends with the bounded target");
});

// ── Requests the island cannot allow ────────────────────────────────────────

const approval = (kind, level) => ({ kind, risk: { level, kind: "command", target: "x", findings: [] } });

test("a request that needs a hold goes to the terminal where holds can't be vouched for", () => {
  for (const vouched of [true, false]) {
    State.holdApprovals = vouched;
    for (const level of ["low", "medium", "high", "critical"]) {
      for (const kind of ["permission", "question", "plan"]) {
        const expected = kind === "permission" && !vouched && (level === "high" || level === "critical");
        assert.equal(terminalOnly(approval(kind, level)), expected, `${kind} ${level}, holds vouched for: ${vouched}`);
      }
    }
  }
});

// ── Where the island opens ──────────────────────────────────────────────────

test("the island opens on a waiting card, else the session it was on, else the list", () => {
  assert.equal(State.defaultView(), "empty");
  injectHook(island, { hook_event_name: "SessionStart", session_id: "s1", cwd: "/home/dev/app" });
  assert.equal(State.defaultView(), "overview");
  State.detailId = "s1";
  assert.equal(State.defaultView(), "session");
  State.detailId = "gone";
  assert.equal(State.defaultView(), "overview", "a session that ended is not reopened");
  injectHook(island, request("r1"));
  assert.equal(State.defaultView(), "approval");
});

// ── Cards brought back after a reload ───────────────────────────────────────

test("a reload brings back each waiting request once, and nothing that isn't one", async () => {
  // The hook event got here before the boot's list did: that card is up already.
  injectHook(island, request("r0"));
  IslandBridge.approvalPending = async () => [
    request("r0"),
    request("r1"),
    null,
    "junk",
    { hook_event_name: "PermissionRequest" },
    request("r2"),
    request("r1"),
  ];
  assert.equal(await restorePending(island), 2);
  assert.deepEqual(State.approvals.map((a) => a.requestId), ["r0", "r1", "r2"]);
  assert.deepEqual(declined, []);
});

test("nothing waiting, or no answer from Rust, restores nothing", async () => {
  IslandBridge.approvalPending = async () => [];
  assert.equal(await restorePending(island), 0);
  IslandBridge.approvalPending = async () => null;
  assert.equal(await restorePending(island), 0);
  assert.deepEqual(State.approvals, []);
});

test("a restored request with no score is handed back, not shown", async () => {
  IslandBridge.approvalPending = async () => [request("r1", { risk: undefined })];
  assert.equal(await restorePending(island), 0);
  assert.deepEqual(declined, [["r1", "paused"]]);
});

test("a restored card keeps the time it already waited; a live one starts afresh", async () => {
  mock.timers.enable({ apis: ["Date"], now: 1_000_000_000 });
  const now = Date.now();
  IslandBridge.approvalPending = async () => [
    request("waited", { nobi_waited_ms: 30_000 }),
    request("overdue", { nobi_waited_ms: DECISION_WINDOW_MS + 5_000 }),
    request("odd", { nobi_waited_ms: -5 }),
    request("text", { nobi_waited_ms: "30000" }),
  ];
  assert.equal(await restorePending(island), 4);
  const card = (id) => State.approvals.find((a) => a.requestId === id);
  assert.equal(card("waited").receivedAt, now - 30_000);
  assert.equal(card("waited").expiresAt, now + DECISION_WINDOW_MS - 30_000);
  assert.equal(card("overdue").expiresAt, now + 1_000, "never less than a second to act on");
  assert.equal(card("odd").expiresAt, now + DECISION_WINDOW_MS);
  assert.equal(card("text").expiresAt, now + DECISION_WINDOW_MS);
  // A live event's wait is the relay's business: the card gets the whole window.
  injectHook(island, request("live", { nobi_waited_ms: 30_000 }));
  assert.equal(card("live").receivedAt, now);
  assert.equal(card("live").expiresAt, now + DECISION_WINDOW_MS);
  // Unless Rust itself spent some of it, looking its packages up.
  injectHook(island, request("checked", { nobi_spent_ms: 900 }));
  assert.equal(card("checked").expiresAt, now + DECISION_WINDOW_MS - 900);
});

test("a restored card is not announced again, and its old quiet flag is not taken", async () => {
  State.quiet = null;
  IslandBridge.approvalPending = async () => [request("r1", { nobi_quiet: "dnd" })];
  assert.equal(await restorePending(island), 1);
  assert.deepEqual(notified, []);
  assert.equal(State.quiet, null);
  injectHook(island, request("r2"));
  assert.equal(notified.length, 1, "a new request is announced");
});

// ── An MCP server that became another (src-tauri/src/mcp.rs) ────────────────

test("a changed MCP server is named on the island and on its session's timeline", () => {
  const servers = [{ name: "github", before: "npx -y @acme/gh@1", after: "node x.js" }];
  onMcpChanged(island, { sessionId: "s1", cwd: "/home/dev/app", servers });
  assert.equal(flashed.length, 1);
  assert.ok(flashed[0][0].includes("github") && flashed[0][1] === "warn");
  const said = State.session("s1").steps.at(-1).text;
  assert.ok(said.includes("npx -y @acme/gh@1") && said.includes("node x.js"), said);

  // In quiet hours the timeline says it; the island keeps still.
  State.quiet = { reason: "dnd" };
  onMcpChanged(island, { sessionId: "s1", cwd: "/home/dev/app", servers });
  assert.equal(flashed.length, 1);
});

// ── What a command deleted ──────────────────────────────────────────────────

const gone = (id, names, files, more = 0, changes = 0) =>
  ({ id, at: 1, session: "s1", project: "app", command: `rm ${names[0]}`, names, more, files, changes, bytes: 10 });

test("what a command deleted is on its session, with its way back, and in the turn's count", () => {
  const event = (extra) => injectHook(island, { session_id: "s1", cwd: "/home/dev/app", ...extra });
  event({ hook_event_name: "UserPromptSubmit", prompt: "clean up" });
  event({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "rm a.txt b.txt" } });
  event({ hook_event_name: "PostToolUse", tool_name: "Bash", nobi_deleted: [gone("1-1", ["a.txt", "b.txt"], 2)] });
  const s = State.session("s1");
  assert.deepEqual(s.deletes.map((d) => [d.id, d.name, d.files, d.state]), [["1-1", "a.txt +1", 2, "kept"]]);
  assert.match(s.steps.at(-1).text, /a\.txt \+1/);
  // One that ran on in the background is settled as the turn ends, and still counts.
  event({ hook_event_name: "Stop", nobi_deleted: [gone("1-2", Array.from({ length: 20 }, (_, i) => `f${i}`), 81, 61)] });
  assert.deepEqual(s.deletes.map((d) => d.name), ["f0 +80", "a.txt +1"]);
  assert.equal(s.lastTurn.deleted, 83);
  // Changes git threw away are on the list, and are no deleted files.
  event({ hook_event_name: "PostToolUse", tool_name: "Bash", nobi_deleted: [gone("1-3", ["a.ts"], 1, 0, 1)] });
  assert.deepEqual([s.deletes[0].changes, s.deletes[1].changes, s.deleted], [true, false, 83]);
  // A result without one changes nothing.
  event({ hook_event_name: "PostToolUse", tool_name: "Bash" });
  assert.equal(s.deletes.length, 3);
});

test("a card says whether what it deletes can be taken back, and nothing where that isn't known", () => {
  const kept = { files: 3, changes: 0, about: false };
  injectHook(island, request("kept", { nobi_undo: kept }));
  injectHook(island, request("unknown"));
  assert.deepEqual(State.approvals.map((a) => a.keeps), [kept, null]);
});
