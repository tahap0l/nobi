// A permission request's card (src/island/hooks.ts onPermissionRequest): the
// hook event and the boot's list of waiting requests can both bring the same
// request; it gets one card, and a full queue never declines it as "busy".

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { State, MAX_QUEUE } = await import("../src/core/state.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { injectHook, lastCall } = await import("../src/island/hooks.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { setLang } = await import("../src/i18n/core.ts");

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
  showNews: () => false,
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

test("before the time runs out it calls once more, unless somebody is at it", () => {
  setLang("en");
  const told = [];
  Bridge.notify = async (...args) => void told.push(args);
  const at = { isUnderPointer: false, react() {} };
  injectHook(island, request("r1"));
  injectHook(island, { ...request("r2"), session_id: "s2", cwd: "/home/dev/shop" });
  told.length = 0;
  const [first, second] = State.approvals;
  const end = first.expiresAt;
  second.expiresAt = end + 60_000;
  assert.equal(lastCall(at, end - 30_000), false);
  assert.equal(lastCall(at, end - 20_000), true);
  // With a notification even while the card is up: that alone has reached nobody.
  assert.deepEqual(told, [["approval", "app: 20 seconds left to answer", "Wants to run a command: npm test", false, false]]);
  assert.deepEqual([pillSays(Date.now(), () => "").text, pillSays(Date.now(), () => "").tone], ["app: time is running out", "warn"]);
  assert.equal(lastCall(at, end - 5_000), false, "once");
  // The pointer is on the open card: whoever it is sees the ring.
  State.mode = "expanded";
  assert.equal(lastCall({ ...at, isUnderPointer: true }, second.expiresAt - 10_000), true);
  assert.equal(told.length, 1);
  State.mode = "compact";
});
