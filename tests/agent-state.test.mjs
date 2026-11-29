// When the sidebar warns about a Codex or Cursor connection (src/settings/agent-state.ts).

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { needsAttention } = await import("../src/settings/agent-state.ts");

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

test("entries that still run Nöbetçi's relay, or no relay where they point, are", () => {
  assert.equal(needsAttention(status({ stale: true })), true);
  assert.equal(needsAttention(status({ hookReady: false })), true);
});
