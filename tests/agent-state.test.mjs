// When the sidebar warns about a Codex or Cursor connection (src/settings/agent-state.ts).

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { lostInMove, needsAttention } = await import("../src/settings/agent-state.ts");

const status = (patch = {}) => ({
  provider: "cursor",
  installed: true,
  settingsPath: "/home/dev/.cursor/hooks.json",
  hookPath: "/home/dev/.local/share/nobi/bin/nobi-hook",
  hookReady: true,
  events: ["beforeShellExecution"],
  stale: false,
  ...patch,
});

test("a current connection, or none at all, is no warning", () => {
  assert.equal(needsAttention(status()), false);
  assert.equal(needsAttention(status({ installed: false, events: [] })), false, "not connecting is a choice");
  assert.equal(needsAttention(null), false, "a status that could not be read");
  assert.equal(needsAttention(undefined), false, "not read yet");
});

test("entries that still run an old relay, or no relay where they point, are", () => {
  assert.equal(needsAttention(status({ stale: true })), true);
  assert.equal(needsAttention(status({ hookReady: false })), true);
});

test("a connection the move from 2.x took out is, until it is back", () => {
  const gone = status({ installed: false, events: [] });
  assert.equal(lostInMove(gone, true), true);
  assert.equal(needsAttention(gone, true), true);
  // Connected again: nothing to point at, whatever the move did.
  assert.equal(lostInMove(status(), true), false);
  assert.equal(needsAttention(status(), true), false);
  // The move took nothing, or the status could not be read.
  assert.equal(lostInMove(gone, false), false);
  assert.equal(lostInMove(null, true), false);
  assert.equal(needsAttention(null, true), false);
});

test("an agent file that is there but can't be read is, and says nothing about the move", () => {
  const broken = status({ installed: false, events: [], readError: "expected value at line 1 column 2" });
  assert.equal(needsAttention({ ...broken, mentionsUs: true }), true, "it names Nobi: it was connected");
  assert.equal(needsAttention(broken), false, "a file that never named Nobi is the agent's own business");
  // Whether the move took the entries out can't be told from a file nobody can read.
  assert.equal(lostInMove(broken, true), false);
  assert.equal(needsAttention(status({ readError: null })), false, "null is no error");
});
