// What is to be remembered of a project, in the launcher (src/ui/project-notes.ts): written down as it is typed, and in
// the message only when the user says so, as it stands there.

import { mock, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { IslandBridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
await setLang("en");
const pages = new Map([["/w", "Uses pnpm."]]);
const wrote = [];
IslandBridge.projectNotes = async (at) => ({ text: pages.get(at) ?? "" });
IslandBridge.projectNotesSet = async (at, text) => {
  wrote.push([at, text]);
  const clean = text.replace(/ghp_\w+/, "•••");
  pages.set(at, clean);
  return { text: clean, masked: clean !== text, cut: false };
};
const { buildProjectNotes, noteDown } = await import("../src/ui/project-notes.ts");
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const make = async (folder = "/w") => {
  const said = [];
  const notes = buildProjectNotes(() => {}, () => {}, (text) => said.push(text));
  notes.show(folder);
  await settle();
  const chips = () => notes.el.byClass("asst-chip");
  return { notes, said, page: notes.el.byClass("notes-page")[0], fold: chips()[0], withIt: chips()[1] };
};
const type = (page, text) => { page.value = text; fire(page, "input"); };

test("notes go along only when the user says so, and once", async () => {
  const { notes, withIt } = await make();
  assert.equal(notes.along(), "", "they are there, and stay there");
  fire(withIt, "click");
  assert.equal(notes.along(), "Uses pnpm.");
  assert.equal(notes.el.byClass("notes-sheet")[0].hidden, false, "what goes is to be seen");
  notes.sent();
  assert.equal(notes.along(), "");
  const empty = await make("/nothing");
  assert.equal(empty.withIt.hidden, true, "nothing to send");
});

test("a line that is added from a card meanwhile isn't written over by the open page", async () => {
  pages.set("/shop", "Uses pnpm.");
  const { page } = await make("/shop");
  const other = await make("/else");
  assert.equal(await noteDown("/shop", "- 26 Dec: tabs, verified"), true);
  assert.equal(page.value, "Uses pnpm.\n- 26 Dec: tabs, verified");
  assert.equal(other.page.value, "", "a page of another project has nothing to do with it");
  type(page, `${page.value}!`);
  fire(page, "blur");
  await settle();
  assert.equal(pages.get("/shop"), "Uses pnpm.\n- 26 Dec: tabs, verified!");
});

test("what is typed is written down a moment later, and a key isn't", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { notes, said, page } = await make();
  wrote.length = 0;
  type(page, "Uses pnpm.\nNever touch");
  type(page, "Uses pnpm.\nNever touch legacy/");
  assert.equal(wrote.length, 0);
  mock.timers.tick(800);
  await settle();
  assert.deepEqual(wrote, [["/w", "Uses pnpm.\nNever touch legacy/"]]);
  type(page, "key ghp_abc");
  // Another project is chosen before that moment is over: it isn't lost, and doesn't land there.
  notes.show("/other");
  await settle();
  assert.deepEqual([pages.get("/w"), pages.get("/other")], ["key •••", undefined]);
  notes.show("/w");
  await settle();
  type(page, "key ghp_def");
  mock.timers.tick(800);
  await settle();
  assert.deepEqual([page.value, said], ["key •••", ["What looked like a key or a password was masked."]]);
  mock.timers.reset();
});

test("switched off, there is nothing to see and nothing goes along", async () => {
  const { notes, withIt } = await make();
  fire(withIt, "click");
  State.settings = { ...State.settings, projectNotes: false };
  notes.show("/w");
  assert.deepEqual([notes.el.hidden, notes.along()], [true, ""]);
  State.settings = { ...State.settings, projectNotes: true };
});

test("a finished task is added as a line, under what stands there", async () => {
  pages.set("/w", "Uses pnpm.\n");
  assert.equal(await noteDown("/w", "- 2026-12-26: tabs (Verified)"), true);
  assert.equal(pages.get("/w"), "Uses pnpm.\n- 2026-12-26: tabs (Verified)");
  assert.equal(await noteDown("/new", "- a"), true);
  assert.equal(pages.get("/new"), "- a");
});
