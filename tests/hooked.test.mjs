// Whether the island waits for a session or asks for an agent to be connected
// (src/core/state.ts `hooked`): any agent's hooks count, and the stored
// `hooksInstalled` preference only stands in when Rust doesn't say.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { State } = await import("../src/core/state.ts");

const AGENTS = ["claude", "codex", "cursor", "gemini", "qwen", "copilot", "antigravity", "amp", "opencode"];
const none = Object.fromEntries(AGENTS.map((agent) => [agent, false]));

afterEach(() => {
  State.hooks = null;
  State.settings.hooksInstalled = false;
});

test("any connected agent counts, Claude Code's or another's", () => {
  for (const agent of AGENTS) {
    State.hooks = { ...none, [agent]: true };
    assert.equal(State.hooked, true, agent);
  }
  State.hooks = none;
  assert.equal(State.hooked, false);
});

test("a stale stored preference doesn't override what Rust says", () => {
  State.settings.hooksInstalled = true;
  State.hooks = none;
  assert.equal(State.hooked, false, "removed by hand before Nobi started");
  State.settings.hooksInstalled = false;
  State.hooks = { ...none, codex: true };
  assert.equal(State.hooked, true, "Codex only");
});

test("without Rust's word, the stored preference stands", () => {
  State.settings.hooksInstalled = true;
  assert.equal(State.hooked, true);
  State.settings.hooksInstalled = false;
  assert.equal(State.hooked, false);
});
