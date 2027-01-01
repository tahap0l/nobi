// The launcher (src/ui/launcher.ts) as another agent goes on with a session's work, and what comes along into a new
// worktree: for this once, always in this project, or not at all.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
setLang("en");

const HOME = "/src/shop";
const TREE = "/src/shop/.nobi/worktrees/fix-login";
const wishes = [];
let left = [];
Bridge.launchPlace = async () => ({ home: HOME, from: "main", changes: 2, settings: [".env", "api/.env"], left });
Object.assign(IslandBridge, {
  launchAgents: async () => [{ id: "claude", name: "Claude Code" }, { id: "codex", name: "Codex" }],
  launchFiles: async () => [],
  launchSession: async (wish) => (wishes.push(wish), { tree: wish.tree ? "new-one" : null }),
});
const { buildLauncher } = await import("../src/ui/launcher.ts");
const settled = () => new Promise((done) => setTimeout(done, 5));
const make = async () => {
  const launcher = buildLauncher({ focus() {}, back() {}, say() {}, changed() {}, openSettings() {} });
  launcher.open(true);
  await settled();
  return launcher;
};
const chip = (launcher, text) => [...launcher.rows.descendants()].find((e) => e.tagName === "BUTTON" && e.textContent.startsWith(text));

test("files with settings come along for this once, always in this project, or not", async () => {
  const launcher = await make();
  launcher.aim(HOME, "claude");
  await settled();
  assert.equal(chip(launcher, ".env").textContent, ".env +1");
  await launcher.start("a");
  assert.deepEqual([wishes.at(-1).tree, wishes.at(-1).along], [true, { settings: false, changes: false }], "nobody said they may");

  fire(chip(launcher, ".env"), "click");
  assert.equal(chip(launcher, ".env").textContent, ".env +1 · this time");
  await launcher.start("b");
  assert.equal(wishes.at(-1).along.settings, true);
  await launcher.start("c");
  assert.equal(wishes.at(-1).along.settings, false, "once is once");

  fire(chip(launcher, ".env"), "click");
  fire(chip(launcher, ".env"), "click");
  assert.equal(chip(launcher, ".env").textContent, ".env +1 · always");
  await launcher.start("d");
  await launcher.start("e");
  assert.equal(wishes.at(-1).along.settings, true);
  fire(chip(launcher, ".env"), "click");
  assert.equal(chip(launcher, ".env").textContent, ".env +1");
  await launcher.start("f");
  assert.equal(wishes.at(-1).along.settings, false);
});

test("another agent goes on in the very folder the last one worked in, and what is usual there stays", async () => {
  left = [{ path: TREE, name: "fix-login", at: 1, branch: "fix-login" }];
  const launcher = await make();
  launcher.aim(HOME, "claude", TREE);
  await launcher.start("go on");
  assert.deepEqual([wishes.at(-1).agent, wishes.at(-1).folder, wishes.at(-1).tree], ["codex", TREE, false]);
  launcher.aim(HOME, "codex", HOME);
  await launcher.start("go on");
  assert.deepEqual([wishes.at(-1).agent, wishes.at(-1).folder, wishes.at(-1).tree], ["claude", HOME, false]);
  launcher.aim(HOME, "claude");
  await launcher.start("something new");
  assert.equal(wishes.at(-1).tree, true, "a new session has a worktree of its own again");
});

test("one task goes to several agents, each in a worktree of its own", async () => {
  const { raceAt } = await import("../src/island/races.ts");
  left = [];
  const launcher = await make();
  launcher.aim(HOME, "claude");
  await settled();
  fire(chip(launcher, "Several"), "click");
  assert.equal(chip(launcher, "Claude Code").getAttribute("aria-checked"), "true");
  assert.equal(chip(launcher, "Codex").getAttribute("aria-checked"), "true");
  assert.ok(chip(launcher, "2 new worktrees"));
  const before = wishes.length;
  let n = 0;
  IslandBridge.launchSession = async (wish) => (wishes.push(wish), { tree: `task-${++n}` });
  assert.deepEqual(await launcher.start("add a cart"), { ok: true, stays: false });
  assert.deepEqual(wishes.slice(before).map(({ agent, prompt, tree, folder }) => [agent, prompt, tree, folder]), [["claude", "add a cart", true, HOME], ["codex", "add a cart", true, HOME]]);
  assert.deepEqual(raceAt(`${HOME}/.nobi/worktrees/task-2/src`).runs.map((run) => [run.name, run.tree]), [["Claude Code", "task-1"], ["Codex", "task-2"]]);
  assert.equal(raceAt(HOME), null);
  // The next one is for one of them again.
  assert.ok(!chip(launcher, "2 new worktrees"));
  await launcher.start("alone");
  assert.equal(wishes.length, before + 3);

  // One that doesn't start is named, and the others go on.
  fire(chip(launcher, "Several"), "click");
  IslandBridge.launchSession = async (wish) => { if (wish.agent === "codex") throw new Error("codex isn't there"); wishes.push(wish); return { tree: "task-9" }; };
  assert.deepEqual(await launcher.start("again"), { ok: false, stays: true });
  assert.equal(raceAt(`${HOME}/.nobi/worktrees/task-9`), null, "alone it is no comparison");
});
