// The sessions that were there before the island (src/island/standing.ts): what a file of
// Claude Code's, or what the island kept itself, makes of the list.

import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-dom.mjs");
const { State } = await import("../src/core/state.ts");
const { isKept, showKept, showStanding } = await import("../src/island/standing.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { setLang } = await import("../src/i18n/core.ts");

await setLang("en");
const NOW = Date.UTC(2026, 11, 23, 12);
const minutes = (n) => n * 60_000;
const file = (more) => ({
  session_id: "s1", cwd: "/w/shop", nobi_title: "", entrypoint: "cli", term_program: "WezTerm", wt_session: "", vscode_pid: "",
  nobi_parents: [{ pid: 77, name: "claude" }, { pid: 70, name: "zsh" }], status: "idle", since: NOW - minutes(3), ...more,
});
const kept = (more) => ({
  id: "c1", cwd: "/w/api", title: "", agent: "Codex", terminal: "Ghostty", branch: "main", parents: [5, 4], pid: 5, at: NOW - minutes(2), ...more,
});

mock.timers.enable({ apis: ["Date"], now: NOW });
afterEach(() => {
  State.sessions = [];
});

test("what Claude Code says of its sessions stands on the list, as old as it is", () => {
  showStanding(file({ status: "busy", nobi_title: "Fix the cart" }));
  showStanding(file({ session_id: "s2", status: "waiting" }));
  showStanding(file({ session_id: "s3" }));
  const all = State.sessions.map((s) => [s.id, s.name, s.state, s.over, s.watched, s.agentPid]);
  assert.deepEqual(all, [
    ["s1", "Fix the cart", "working", false, true, 77],
    ["s2", "shop", "elsewhere", false, true, 77],
    ["s3", "shop (2)", "idle", true, true, 77],
  ]);
  assert.equal(State.session("s3").stateSince, NOW - minutes(3));
  assert.deepEqual([State.session("s1").terminal, State.lastStep(State.session("s1"))], ["WezTerm", "Was here before Nobi started"]);
  // One that has been heard of since says better itself how it is.
  State.session("s1").state = "finished";
  showStanding(file({ status: "busy" }));
  assert.equal(State.session("s1").state, "finished");
  assert.equal(State.sessions.length, 3);
});

test("one that has been quiet for longer than any stays on the list doesn't come back to it", () => {
  const long = State.settings.staleMinutes + 1;
  showStanding(file({ since: NOW - minutes(long) }));
  showKept(kept({ at: NOW - minutes(long) }));
  assert.deepEqual(State.sessions, []);
  showStanding(file({ since: NOW - minutes(long), status: "busy" }));
  assert.equal(State.sessions.length, 1, "at work for hours");
});

test("another agent's session comes back idle, and its next event finds it", () => {
  showKept(kept());
  const [s] = State.sessions;
  assert.deepEqual([s.agent, s.state, s.terminal, s.branch, s.parents, s.agentPid], ["Codex", "idle", "Ghostty", "main", [5, 4], 5]);
  const island = { flash() {}, react() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showSession() {}, showRecap: async () => {}, showNews: () => false };
  injectHook(island, { hook_event_name: "UserPromptSubmit", session_id: "c1", cwd: "/w/api", agent_name: "Codex", prompt: "go" });
  assert.deepEqual([State.sessions.length, s.state], [1, "thinking"]);
});

test("what was kept is only believed where it is whole", () => {
  assert.ok(isKept(kept()));
  for (const bad of [null, 1, "x", {}, kept({ id: "" }), kept({ pid: 0 }), kept({ pid: "5" }), kept({ parents: ["4"] }), kept({ title: null }), kept({ at: 1.5 })]) {
    assert.equal(isKept(bad), false, JSON.stringify(bad));
  }
});
