// A session's name (src/core/state.ts sessionName): its title when Claude Code
// has one for it, else the folder it started in, under the agent's own name for
// any agent but Claude Code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { lastPathComponent, sessionName } from "../src/core/state.ts";

test("the title wins, then the folder the session started in, then the current one", () => {
  assert.equal(sessionName({ title: "Fix the login bug", root: "/srv/app", cwd: "/srv/app/web" }, "Session"), "Fix the login bug");
  assert.equal(sessionName({ title: "   ", root: "/srv/app", cwd: "/srv/app/web" }, "Session"), "app", "a blank title is none");
  assert.equal(sessionName({ root: "/srv/app", cwd: "/srv/app/web" }, "Session"), "app");
  assert.equal(sessionName({ cwd: "C:\\Users\\dev\\nobi\\" }, "Session"), "nobi");
  assert.equal(sessionName({}, "Session"), "Session");
});

test("another agent's sessions carry its name before the folder", () => {
  assert.equal(sessionName({ cwd: "/srv/app", agent: "Gemini" }, "Session"), "Gemini · app");
  assert.equal(sessionName({ agent: "aider" }, "Oturum"), "aider · Oturum");
});

test("a path's last part, whichever slashes it uses", () => {
  assert.equal(lastPathComponent("/a/b/c.ts"), "c.ts");
  assert.equal(lastPathComponent("C:\\a\\b\\"), "b");
  assert.equal(lastPathComponent("plain"), "plain");
  assert.equal(lastPathComponent(""), "");
});

test("others hear a session's folder, not what was written to it", async () => {
  const { aloud } = await import("../src/core/state.ts");
  const s = { title: "Fix the salary export for HR", name: "Fix the salary export for HR", cwd: "/home/ada/payroll" };
  assert.equal(aloud(s), "payroll");
  assert.equal(aloud({ ...s, cwd: "" }), s.name, "nothing else is known");
  assert.equal(aloud({ title: "", name: "Codex · payroll", cwd: "/home/ada/payroll/src" }), "Codex · payroll");
  assert.equal(aloud({ title: "", name: "x".repeat(200), cwd: "" }).length, 60);
});
