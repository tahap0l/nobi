// A permission request's card (src/island/hooks.ts onPermissionRequest): the
// hook event and the boot's list of waiting requests can both bring the same
// request; it gets one card, and a full queue never declines it as "busy".

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { State, MAX_QUEUE } = await import("../src/core/state.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { injectHook } = await import("../src/island/hooks.ts");

const declined = [];
Bridge.approvalDecline = async (requestId, reason) => {
  declined.push([requestId, reason]);
};
Bridge.approvalAck = async () => true;

/** Just what the handler calls on the island. */
const island = {
  react() {},
  showApprovals() {},
  dropApproval() {},
  showRecap: async () => {},
};

const request = (id) => ({
  hook_event_name: "PermissionRequest",
  request_id: id,
  session_id: "s1",
  cwd: "/home/dev/app",
  tool_name: "Bash",
  tool_input: { command: "npm test" },
  risk: { level: "low", kind: "command", target: "npm test", preview: null, findings: [], truncated: false },
});

afterEach(() => {
  State.approvals = [];
  declined.length = 0;
});

test("the same request twice gets one card", () => {
  injectHook(island, request("r1"));
  injectHook(island, request("r1"));
  assert.deepEqual(State.approvals.map((a) => a.requestId), ["r1"]);
  assert.deepEqual(declined, []);
});

test("a full queue declines a new request, never one it already shows", () => {
  for (let i = 1; i <= MAX_QUEUE; i++) injectHook(island, request(`r${i}`));
  assert.equal(State.approvals.length, MAX_QUEUE);
  injectHook(island, request("r1"));
  assert.deepEqual(declined, []);
  injectHook(island, request("r-new"));
  assert.deepEqual(declined, [["r-new", "busy"]]);
  assert.equal(State.approvals.length, MAX_QUEUE);
});
