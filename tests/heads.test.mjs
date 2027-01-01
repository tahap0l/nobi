// A mascot of its own for each project, in the small heads of its sessions: who gets which (src/core/heads.ts), what is kept of
// it (src/ui/heads.ts), and the ones to choose from on a session's page.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, String(value)), removeItem: (key) => void kept.delete(key) };
await import("./fake-window.mjs");
const { fire } = await import("./fake-dom.mjs");
const { headFor, projectOf, readHeads, withHead } = await import("../src/core/heads.ts");
const { MASCOT_KINDS, MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { State } = await import("../src/core/state.ts");
const { forgetHeads, headOf, headPicker } = await import("../src/ui/heads.ts");

const KEY = "nobi.heads";
const ALL = Object.keys(MASCOT_THEMES);
const at = (cwd, root = "") => ({ id: cwd, cwd, root });

afterEach(() => {
  State.settings.projectHeads = false;
  State.settings.mascotTheme = "owl";
  headOf(at("/w/shop"));
});

test("as Nobi comes every session has its user's own mascot, and nothing is kept", () => {
  assert.equal(State.settings.projectHeads, false);
  assert.equal(headOf(at("/w/shop")), "owl");
  assert.equal(localStorage.getItem(KEY), null);
});

test("switched on, each project has another one of the kind its user likes, and keeps it", () => {
  State.settings.projectHeads = true;
  const names = ["shop", "blog", "nobi", "ml-pipeline", "docs", "api"];
  const heads = names.map((name) => headOf(at(`/w/${name}`)));
  assert.equal(new Set(heads).size, names.length, "no two projects look the same");
  const [, animals] = MASCOT_KINDS.find(([, kind]) => kind.includes("owl"));
  for (const head of heads) assert.ok(animals.includes(head) && head !== "owl", head);
  // In any order, later, in a worktree, in a folder below its root, and with another mascot of its user's own.
  State.settings.mascotTheme = "tea";
  assert.deepEqual([...names].reverse().map((name) => headOf(at(`/w/${name}`))), [...heads].reverse());
  assert.equal(headOf(at("/w/shop/.nobi/worktrees/fix-login")), heads[0]);
  assert.equal(headOf(at("/w/shop/src/cart", "/w/shop")), heads[0]);
  assert.deepEqual(readHeads(localStorage.getItem(KEY)).get("/w/shop"), heads[0]);
  // Whoever has something else than an animal gets more of those.
  const [, others] = MASCOT_KINDS.find(([, kind]) => kind.includes("tea"));
  assert.ok(others.includes(headOf(at("/w/new"))));
  // Switched off it is as if it had never been, and nothing of it is kept, with no session there to draw either.
  forgetHeads();
  assert.ok(localStorage.getItem(KEY));
  State.settings.projectHeads = false;
  forgetHeads();
  assert.equal(localStorage.getItem(KEY), null);
  assert.equal(headOf(at("/w/shop")), "tea");
  assert.equal(localStorage.getItem(KEY), null);
});

test("the same project gets the same one on another computer, and there are never too few", () => {
  assert.equal(headFor("/w/shop", "owl", new Map()), headFor("/home/ada/shop", "owl", new Map()));
  let heads = new Map();
  for (let i = 0; i < 100; i++) heads = withHead(heads, `/w/p${i}`, headFor(`/w/p${i}`, "owl", heads));
  assert.equal(heads.size, 60);
  for (const theme of ALL) assert.ok(ALL.includes(headFor("/w/x", theme, heads)) && headFor("/w/x", theme, heads) !== theme, theme);
});

test("a folder is the same however it is spelled, and what can't be read is nobody's head", () => {
  assert.equal(projectOf(at("C:\\Src\\Shop\\")), projectOf(at("c:/src/shop")));
  assert.equal(projectOf(at("")), "");
  for (const bad of [null, "no", "{}", '[["/w/a","toString"],["/w/b",3],[1,"owl"],null]']) assert.equal(readHeads(bad).size, 0, String(bad));
  State.settings.projectHeads = true;
  assert.equal(headOf(at("")), "owl", "nobody knows where it works");
});

test("another one is a press away, for all of the project's sessions", () => {
  State.settings.projectHeads = true;
  let told = 0;
  const picker = headPicker(() => told++);
  picker.toggle(at("/w/shop"));
  const all = [...picker.el.descendants()].filter((e) => e.tagName === "BUTTON");
  assert.equal(all.length, ALL.length);
  assert.deepEqual(all.filter((e) => e.getAttribute("aria-checked") === "true").map((e) => e.dataset.theme), [headOf(at("/w/shop"))]);
  fire(all.find((e) => e.dataset.theme === "robot"), "click");
  assert.ok(told > 0 && !picker.open, "it folds away again");
  assert.equal(headOf(at("/w/shop/.claude/worktrees/x")), "robot");
  assert.notEqual(headOf(at("/w/blog")), "robot");
});
