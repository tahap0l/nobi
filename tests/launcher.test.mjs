// Starting an agent from the island (src/core/launcher.ts): what is remembered, and what a worktree is called.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { atHome, comesAlong, idleTrees, readHabits, showsHere, treeIn, treeName, withHabit } from "../src/core/launcher.ts";
import { aloud, plainName, sessionName } from "../src/core/state.ts";

test("a worktree in its project's folder says whose it is, whichever tool made it", () => {
  assert.deepEqual(treeIn("/src/shop/.nobi/worktrees/fix-login/api"), { of: "shop", name: "fix-login" });
  assert.deepEqual(treeIn("C:\\src\\shop\\.claude\\worktrees\\menu"), { of: "shop", name: "menu" });
  assert.deepEqual(treeIn("/src/shop/.qwen/worktrees/menu/"), { of: "shop", name: "menu" });
  for (const folder of ["/src/shop", "/src/shop/.nobi", "/src/shop/worktrees/x", ""]) assert.equal(treeIn(folder), null, folder);
});

test("the project's name isn't said twice", () => {
  assert.deepEqual(treeName("shop", "shop-next"), { of: "shop", name: "next" });
  assert.deepEqual(treeName("shop", "shop"), { of: "shop", name: "shop" });
  assert.deepEqual(treeName("shop", "shopping"), { of: "shop", name: "shopping" }, "another word");
  assert.deepEqual(treeName("a", "apply"), { of: "a", name: "apply" });
});

test("a folder in a worktree stands for the project's own", () => {
  assert.equal(atHome("/src/shop/.nobi/worktrees/fix-login/api"), "/src/shop/api");
  assert.equal(atHome("C:\\src\\shop\\.claude\\worktrees\\menu"), "C:\\src\\shop");
  assert.equal(atHome("/src/shop/api"), "/src/shop/api");
});

test("sessions in worktrees are called by project and worktree, and both can be shown apart", () => {
  const tree = { of: "shop", name: "fix-login" };
  const cwd = "/src/shop/.nobi/worktrees/fix-login";
  assert.equal(sessionName({ cwd, tree }, "Session"), "shop · fix-login");
  const name = sessionName({ cwd, tree, agent: "Codex" }, "Session");
  assert.equal(name, "Codex · shop · fix-login");
  assert.equal(sessionName({ title: "Login", cwd, tree }, "Session"), "Login");
  assert.equal(plainName({ name, no: 1, tree }), "Codex · shop");
  assert.equal(plainName({ name: `${name} (2)`, no: 2, tree }), "Codex · shop");
  assert.equal(plainName({ name: "Login", no: 1, tree }), "Login");
  // Others hear of the project, and not what the agent was asked, which the worktree is called after.
  assert.equal(aloud({ title: "", name, cwd, tree }), "Codex · shop");
  assert.equal(aloud({ title: "", name: `${name} (2)`, cwd, tree }), "Codex · shop");
  assert.equal(aloud({ title: "Fix the salary export", name: "Fix the salary export", cwd, tree }), "shop");
});

test("what was chosen for a project is remembered, and nothing else read as that", () => {
  let habits = readHabits(null);
  habits = withHabit(habits, "/src/shop", { here: true });
  habits = withHabit(habits, "/src/web", { along: [".env"] });
  habits = withHabit(habits, "/src/shop", { along: [".env", "api/.env"] });
  assert.deepEqual([...habits], [["/src/shop", { here: true, along: [".env", "api/.env"] }], ["/src/web", { along: [".env"] }]]);
  assert.deepEqual(readHabits(JSON.stringify([...habits])).get("/src/shop"), { here: true, along: [".env", "api/.env"] });
  for (const odd of ["", "{", "{}", "[1,null]", '[["/x",null],[3,{}]]']) assert.equal(readHabits(odd).size, 0, odd);
  assert.deepEqual(readHabits('[["/x",{"here":"yes","along":[1,".env"]}]]').get("/x"), { here: false, along: [".env"] });
  for (let n = 0; n < 60; n++) habits = withHabit(habits, `/src/${n}`, { here: true });
  assert.equal(habits.size, 40);
});

test("a file with settings comes along only when the user has said so of that one", () => {
  assert.equal(comesAlong([".env"], undefined), false);
  assert.equal(comesAlong([".env"], { along: [".env", ".env.local"] }), true);
  assert.equal(comesAlong([".env", ".env.production"], { along: [".env"] }), false, "a new one is asked about");
  assert.equal(comesAlong([], { along: [] }), false);
});

test("a worktree where somebody works isn't offered", () => {
  const tree = (name, at) => ({ path: `/src/shop/.nobi/worktrees/${name}`, name, branch: `nobi/${name}`, agent: "codex", at, leaves: false });
  const left = [tree("fix", 1), tree("fix-2", 3), tree("menu", 2)];
  const names = (...cwds) => idleTrees(left, cwds.map((cwd) => ({ cwd }))).map((one) => one.name);
  assert.deepEqual(names(), ["fix-2", "menu", "fix"]);
  assert.deepEqual(names("/src/shop/.nobi/worktrees/fix/api", "/src/shop"), ["fix-2", "menu"]);
  assert.deepEqual(names("/src/shop/.nobi/worktrees/menu"), ["fix-2", "fix"]);
});

test("an agent that is started and not connected is known for one, the later ones too", () => {
  const hooks = { claude: true, codex: false, goose: true };
  assert.deepEqual(["claude", "codex", "goose", "pi"].map((id) => showsHere(id, hooks)), [true, false, true, false]);
  assert.equal(showsHere("pi", null), true, "nobody knows");
  // Rust speaks of them by the names of its other table.
  const read = (file) => readFileSync(new URL(`../src-tauri/src/${file}`, import.meta.url), "utf8");
  const started = [...read("launch/who.rs").matchAll(/\bagent\("(\w+)",/g)].map(([, id]) => id);
  const known = new Set(["claude", ...[...read("agent_hooks/table.rs").matchAll(/^ {8}name: "(\w+)",/gm)].map(([, name]) => name)]);
  assert.ok(started.length >= 15);
  assert.deepEqual(started.filter((id) => !known.has(id)), []);
});
