// A tool's result (PostToolUse) closes the card of the request it answers
// (src/island/hooks.ts). A permission request carries no tool_use_id, so the
// card is found by the tool and its input — and two identical requests can wait
// at once: parallel subagents share their parent's session.

import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

import "./fake-dom.mjs";
import { expectResult, injectHook } from "../src/island/hooks.ts";
import { State } from "../src/core/state.ts";

/** An island that does nothing: these tests look at the queue only. */
const island = new Proxy({}, { get: () => () => {} });
const risk = { level: "low", kind: "command", target: "npm test", preview: null, truncated: false, findings: [] };
const ask = (id, session = "s1", command = "npm test") =>
  injectHook(island, {
    hook_event_name: "PermissionRequest",
    request_id: id,
    session_id: session,
    cwd: "/work/app",
    tool_name: "Bash",
    tool_input: { command },
    risk: { ...risk, target: command },
  });
const done = (session = "s1", command = "npm test", extra = {}) =>
  injectHook(island, { hook_event_name: "PostToolUse", session_id: session, cwd: "/work/app", tool_name: "Bash", tool_input: { command }, tool_use_id: "toolu_1", ...extra });
const waiting = () => State.approvals.map((a) => a.requestId).sort();

beforeEach(() => {
  for (const a of [...State.approvals]) State.removeApproval(a.requestId);
  // A new prompt ends whatever the sessions were waiting for.
  for (const s of ["s1", "s2"]) injectHook(island, { hook_event_name: "UserPromptSubmit", session_id: s, cwd: "/work/app" });
});

test("one result closes one of two identical cards, the next the other", () => {
  ask("r1");
  ask("r2");
  done();
  assert.deepEqual(waiting(), ["r2"]);
  done();
  assert.deepEqual(waiting(), []);
});

test("the result of a call the island allowed closes no other card", () => {
  ask("r1");
  ask("r2");
  // The island allows r1: its card goes, and its result is expected.
  const r1 = State.approvals.find((a) => a.requestId === "r1");
  expectResult(r1);
  State.removeApproval("r1");
  done();
  assert.deepEqual(waiting(), ["r2"], "r2 is still waiting for an answer");
  done();
  assert.deepEqual(waiting(), []);
});

test("a cut result still finds its card by the start of its input", () => {
  const long = `echo ${"x".repeat(3000)}`;
  ask("r1", "s1", long);
  done("s1", long.slice(0, 600), { nobi_truncated: true, tool_input: { command: long.slice(0, 600) } });
  assert.deepEqual(waiting(), []);
});

test("an identical card in another session is not touched, and a new prompt clears its own", () => {
  ask("r1", "s1");
  ask("r2", "s2");
  ask("r3", "s2");
  done("s1");
  assert.deepEqual(waiting(), ["r2", "r3"]);
  // An expected result of s2 is forgotten when the turn moves on.
  expectResult(State.approvals.find((a) => a.requestId === "r2"));
  injectHook(island, { hook_event_name: "UserPromptSubmit", session_id: "s2", cwd: "/work/app" });
  assert.deepEqual(waiting(), []);
  ask("r4", "s2");
  done("s2");
  assert.deepEqual(waiting(), [], "no stale expectation kept r4 waiting");
});
