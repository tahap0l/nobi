// "Another session changed this file" (src/core/file-overlap.ts), and the
// events that feed it (src/island/hooks.ts): which paths compare, which
// requests may carry the notice, and how long it lasts.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { State } = await import("../src/core/state.ts");
const { Bridge } = await import("../src/core/bridge.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { OVERLAP_WINDOW_MS, findOverlap, pathKey, requestFileKey } = await import("../src/core/file-overlap.ts");

Bridge.approvalDecline = async () => {};
Bridge.approvalAck = async () => true;

const island = {
  react() {},
  showApprovals() {},
  dropApproval() {},
  afterApprovalChange() {},
  tick() {},
  showRecap: async () => {},
  showNews: () => false,
};

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
});

// ── Paths ───────────────────────────────────────────────────────────────────

test("a relative path is resolved against the event's cwd", () => {
  assert.equal(pathKey("src/cart.ts", "/home/dev/shop"), "posix:/home/dev/shop/src/cart.ts");
  assert.equal(pathKey("./src/../src/cart.ts", "/home/dev/shop/"), "posix:/home/dev/shop/src/cart.ts");
  assert.equal(pathKey("/home/dev/shop/src/cart.ts", "/elsewhere"), "posix:/home/dev/shop/src/cart.ts");
});

test("Windows paths ignore case and separator style; POSIX paths keep their case", () => {
  const key = pathKey("C:\\Users\\Dev\\shop\\src\\Cart.ts", null);
  assert.equal(key, "win:c:\\users\\dev\\shop\\src\\cart.ts");
  assert.equal(pathKey("src/cart.ts", "c:/users/dev/shop"), key);
  assert.equal(pathKey("\\\\srv\\share\\a\\b.ts", null), "win:\\\\srv\\share\\a\\b.ts");
  assert.notEqual(pathKey("/home/dev/Cart.ts", null), pathKey("/home/dev/cart.ts", null));
});

test("a Windows path and a POSIX path never equal one another", () => {
  assert.notEqual(pathKey("C:\\shop\\cart.ts", null), pathKey("/shop/cart.ts", null));
});

test("the same file name in another project or worktree is another file", () => {
  assert.notEqual(pathKey("src/cart.ts", "/home/dev/shop"), pathKey("src/cart.ts", "/home/dev/shop-wt"));
  assert.notEqual(pathKey("src\\cart.ts", "C:\\a\\shop"), pathKey("src\\cart.ts", "D:\\a\\shop"));
});

test("a path that cannot be compared reliably gives no key", () => {
  for (const [file, cwd] of [
    ["", "/home/dev"],
    [null, "/home/dev"],
    ["src/cart.ts", null],
    ["src/cart.ts", "relative/cwd"],
    ["~/cart.ts", "/home/dev"],
    ["C:cart.ts", "C:\\shop"],
    ["\\cart.ts", "C:\\shop"],
    ["//host/share/cart.ts", "/home/dev"],
    ["src/cart.ts", "//host/share"],
    ["src\\cart.ts", "/home/dev"],
    ["../../../cart.ts", "/home/dev"],
    ["/..", null],
    ["C:\\shop\\cart.ts:stream", null],
    ["a:b.ts", "C:\\shop"],
    ["src/ca\nrt.ts", "/home/dev"],
    ["x".repeat(5000), "/home/dev"],
  ]) {
    assert.equal(pathKey(file, cwd), null, `${JSON.stringify(file)} in ${JSON.stringify(cwd)}`);
  }
});

// ── Which request may carry the notice ──────────────────────────────────────

const writeReq = (over = {}) => ({
  tool: "Edit",
  input: { file_path: "/home/dev/shop/src/cart.ts" },
  cwd: "/home/dev/shop",
  realSession: true,
  risk: { kind: "write", target: "/home/dev/shop/src/cart.ts", truncated: false },
  ...over,
});

test("the four writing tools give a key; a notebook by its own field", () => {
  for (const tool of ["Edit", "MultiEdit", "Write"]) {
    assert.equal(requestFileKey(writeReq({ tool })), "posix:/home/dev/shop/src/cart.ts", tool);
  }
  const nb = "/home/dev/shop/a.ipynb";
  assert.equal(
    requestFileKey(writeReq({ tool: "NotebookEdit", input: { notebook_path: nb }, risk: { kind: "write", target: nb } })),
    "posix:/home/dev/shop/a.ipynb",
  );
});

test("no key for a read, a command, a cut request, a missing session id or an unclear target", () => {
  assert.equal(requestFileKey(writeReq({ tool: "Read" })), null);
  assert.equal(requestFileKey(writeReq({ tool: "Bash", input: { command: "cat src/cart.ts" } })), null);
  assert.equal(requestFileKey(writeReq({ realSession: false })), null);
  assert.equal(requestFileKey(writeReq({ risk: { kind: "write", target: "/home/dev/shop/src/cart.ts", truncated: true } })), null);
  assert.equal(requestFileKey(writeReq({ risk: { kind: "write", target: "/home/dev/shop/src/other.ts" } })), null);
  assert.equal(requestFileKey(writeReq({ risk: { kind: "command", target: "/home/dev/shop/src/cart.ts" } })), null);
  assert.equal(requestFileKey(writeReq({ risk: null })), null);
  assert.equal(requestFileKey(writeReq({ input: { file_path: 7 } })), null);
  assert.equal(requestFileKey(writeReq({ input: null })), null);
});

// ── Matching ────────────────────────────────────────────────────────────────

const KEY = "posix:/home/dev/shop/src/cart.ts";
const NOW = 1_000_000_000;
const req = (over = {}) => ({ kind: "permission", sessionId: "me", tool: "Edit", fileKey: KEY, risk: { truncated: false }, ...over });
const sess = (id, ...changes) => ({ id, changes });
const ch = (ageMs, key = KEY) => ({ file: "src/cart.ts", key, t: NOW - ageMs });

test("another session's change to the same file is found", () => {
  const other = sess("other", ch(42_000));
  const hit = findOverlap(req(), [sess("me"), other], NOW);
  assert.equal(hit.session, other);
  assert.equal(hit.change, other.changes[0]);
  assert.equal(hit.others, 0);
});

test("the window: exactly five minutes still counts, one millisecond more does not", () => {
  assert.equal(OVERLAP_WINDOW_MS, 300_000);
  assert.ok(findOverlap(req(), [sess("o", ch(OVERLAP_WINDOW_MS))], NOW));
  assert.equal(findOverlap(req(), [sess("o", ch(OVERLAP_WINDOW_MS + 1))], NOW), null);
  assert.ok(findOverlap(req(), [sess("o", ch(0))], NOW));
  assert.equal(findOverlap(req(), [sess("o", ch(-1))], NOW), null, "a change dated in the future");
});

test("the same notice expires as the clock moves on", () => {
  const sessions = [sess("o", ch(0))];
  assert.ok(findOverlap(req(), sessions, NOW + OVERLAP_WINDOW_MS));
  assert.equal(findOverlap(req(), sessions, NOW + OVERLAP_WINDOW_MS + 1), null);
});

test("never the request's own session, another file, or a change without a key", () => {
  assert.equal(findOverlap(req(), [sess("me", ch(1000))], NOW), null);
  assert.equal(findOverlap(req(), [sess("o", ch(1000, "posix:/home/dev/shop-wt/src/cart.ts"))], NOW), null);
  assert.equal(findOverlap(req(), [sess("o", ch(1000, null)), sess("p", { file: "src/cart.ts", t: NOW })], NOW), null);
});

test("no claim for a question, a plan, a read, a cut request or a request without a key", () => {
  const sessions = [sess("o", ch(1000))];
  assert.equal(findOverlap(req({ kind: "question" }), sessions, NOW), null);
  assert.equal(findOverlap(req({ kind: "plan" }), sessions, NOW), null);
  assert.equal(findOverlap(req({ tool: "Read" }), sessions, NOW), null);
  assert.equal(findOverlap(req({ risk: { truncated: true } }), sessions, NOW), null);
  assert.equal(findOverlap(req({ fileKey: null }), sessions, NOW), null);
  assert.equal(findOverlap(req({ fileKey: undefined }), sessions, NOW), null);
});

test("several sessions: the latest one is named, the rest are counted", () => {
  const a = sess("a", ch(200_000));
  const b = sess("b", ch(10_000), ch(90_000));
  const c = sess("c", ch(60_000));
  const stale = sess("d", ch(OVERLAP_WINDOW_MS + 5));
  const hit = findOverlap(req(), [a, b, c, stale, sess("me", ch(1))], NOW);
  assert.equal(hit.session, b);
  assert.equal(hit.change.t, NOW - 10_000);
  assert.equal(hit.others, 2);
});

// ── The events that feed it ─────────────────────────────────────────────────

const DIFF = "@@ -1 +1 @@\n-a\n+b";
const changed = (session_id, cwd, file, over = {}) => ({
  hook_event_name: "PostToolUse",
  session_id,
  cwd,
  tool_name: "Edit",
  tool_input: { file_path: file },
  nobi_changes: [{ file, added: 1, removed: 1, created: false, diff: DIFF, cut: false }],
  ...over,
});
const asks = (session_id, cwd, file, over = {}) => ({
  hook_event_name: "PermissionRequest",
  request_id: `r-${session_id}`,
  session_id,
  cwd,
  tool_name: "Edit",
  tool_input: { file_path: file, old_string: "a", new_string: "c" },
  risk: { level: "low", kind: "write", target: file, preview: "c", findings: [], truncated: false },
  ...over,
});
const overlapOf = (requestId) => {
  const a = State.approvals.find((x) => x.requestId === requestId);
  return findOverlap(a, State.sessions, Date.now());
};

test("a finished edit in one session, then a request for that file in another", () => {
  injectHook(island, changed("s1", "/home/dev/shop", "src/cart.ts"));
  injectHook(island, asks("s2", "/home/dev/shop/src", "/home/dev/shop/src/cart.ts"));
  const hit = overlapOf("r-s2");
  assert.equal(hit.session.id, "s1");
  assert.equal(hit.change.diff, DIFF);
  assert.equal(hit.others, 0);
  assert.equal(State.approvals[0].risk.level, "low", "the notice changes no risk level");
});

test("the order does not matter: a change that lands while the card waits is found", () => {
  injectHook(island, asks("s2", "/home/dev/shop", "src/cart.ts"));
  assert.equal(overlapOf("r-s2"), null);
  injectHook(island, changed("s1", "/home/dev/shop", "/home/dev/shop/src/cart.ts"));
  assert.equal(overlapOf("r-s2").session.id, "s1");
});

test("no notice: same session, a failed call, another worktree, no session id", () => {
  injectHook(island, changed("s2", "/home/dev/shop", "src/cart.ts"));
  injectHook(island, changed("s3", "/home/dev/shop", "src/cart.ts", { hook_event_name: "PostToolUseFailure" }));
  injectHook(island, changed("s4", "/home/dev/shop-wt", "src/cart.ts"));
  injectHook(island, changed(undefined, "/home/dev/shop", "src/cart.ts"));
  injectHook(island, asks("s2", "/home/dev/shop", "src/cart.ts"));
  assert.equal(overlapOf("r-s2"), null);
});

test("no notice for a request without a session id, a cut one, or a read", () => {
  injectHook(island, changed("s1", "/home/dev/shop", "src/cart.ts"));
  injectHook(island, asks(undefined, "/home/dev/other", "/home/dev/shop/src/cart.ts", { request_id: "r-anon" }));
  injectHook(
    island,
    asks("s5", "/home/dev/shop", "src/cart.ts", {
      risk: { level: "high", kind: "write", target: "src/cart.ts", preview: null, findings: [], truncated: true },
    }),
  );
  injectHook(
    island,
    asks("s6", "/home/dev/shop", "src/cart.ts", {
      tool_name: "Read",
      risk: { level: "low", kind: "read", target: "src/cart.ts", preview: null, findings: [], truncated: false },
    }),
  );
  for (const id of ["r-anon", "r-s5", "r-s6"]) assert.equal(overlapOf(id), null, id);
});

test("a changed cwd: the path keeps the meaning it had when the event was sent", () => {
  injectHook(island, changed("s1", "/home/dev/shop", "src/cart.ts"));
  // The session moves on; its earlier change still names /home/dev/shop/src/cart.ts.
  injectHook(island, { hook_event_name: "PreToolUse", session_id: "s1", cwd: "/home/dev/other", tool_name: "Bash", tool_input: { command: "ls" } });
  injectHook(island, asks("s2", "/home/dev/shop", "src/cart.ts"));
  assert.equal(overlapOf("r-s2").session.id, "s1");
  injectHook(island, asks("s7", "/home/dev/other", "src/cart.ts"));
  assert.equal(overlapOf("r-s7"), null);
});

test("a repeated edit: the last diff's own size, not the running total", () => {
  injectHook(island, changed("s1", "/home/dev/shop", "src/cart.ts"));
  injectHook(
    island,
    changed("s1", "/home/dev/shop", "src/cart.ts", {
      nobi_changes: [{ file: "src/cart.ts", added: 3, removed: 0, created: false, diff: "@@ -2 +2,4 @@\n+x\n+y\n+z", cut: false }],
    }),
  );
  injectHook(island, asks("s2", "/home/dev/shop", "src/cart.ts"));
  const { change } = overlapOf("r-s2");
  assert.deepEqual(change.last, { added: 3, removed: 0 });
  assert.equal(change.added, 4);
  assert.equal(change.removed, 1);
  assert.match(change.diff, /\+z$/);
  assert.equal(State.sessions.find((s) => s.id === "s1").changes.length, 1);
});

test("a cut diff stays marked as cut", () => {
  injectHook(
    island,
    changed("s1", "/home/dev/shop", "src/cart.ts", {
      nobi_changes: [{ file: "src/cart.ts", added: 900, removed: 0, created: true, diff: "@@ -0,0 +1,900 @@\n+a", cut: true }],
    }),
  );
  injectHook(island, asks("s2", "/home/dev/shop", "src/cart.ts"));
  assert.equal(overlapOf("r-s2").change.cut, true);
});
