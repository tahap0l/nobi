// A message for when the turn that runs is over (src/ui/tell.ts, src-tauri/src/tell.rs `tell_after`): the clock beside
// the arrow, who has one, and what stands under the box until then.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { fire } = await import("./fake-dom.mjs");
// Nothing here has the keyboard.
globalThis.HTMLElement ??= class {};
const { buildTell, ONE_MOMENT } = await import("../src/ui/tell.ts");
const { t } = await import("../src/i18n/island.ts");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** A Claude Code session at work. */
const session = (more = {}) => ({ id: "a", agent: "", hears: true, over: false, state: "working", parents: [], told: [], draft: "", files: [], going: [], shut: null, ...more });
const settled = () => new Promise((done) => setTimeout(done, 0));

function box(went = true) {
  const sent = [];
  const back = [];
  const { el, sync } = buildTell({
    tell: async (id, text, files = [], after = false) => (sent.push([id, text, after, ...files]), went),
    untell: (id, note) => back.push([id, note]),
    looksForTheWay: () => {},
    openSettings: () => {},
  });
  const find = (name) => [...el.descendants()].find((n) => n.className.split(" ").includes(name));
  const write = (text) => {
    find("tell-box").value = text;
    fire(find("tell-box"), "input");
  };
  return { sync, sent, back, find, write, all: (name) => [...el.descendants()].filter((n) => n.className === name) };
}

test("the clock beside the arrow sends for the end of the turn, and Enter and the arrow as ever", async () => {
  const { sync, sent, find, write } = box();
  const s = session();
  sync(s);
  const clock = find("tell-later");
  assert.equal(clock.hidden, true, "nothing is written yet");
  write("then run the tests");
  assert.equal(clock.hidden, false);
  assert.equal(clock.getAttribute("aria-label"), t("tell.after"));
  fire(clock, "click");
  await settled();
  assert.deepEqual([find("tell-box").value, s.draft, clock.hidden], ["", "", true], "the box is free for the next one");
  write("use pnpm");
  fire(find("tell-form"), "submit");
  await settled();
  assert.deepEqual(sent, [["a", "then run the tests", true], ["a", "use pnpm", false]]);
});

test("what lies in the box goes along at the end of the turn as well", async () => {
  const { sync, sent, find } = box();
  sync(session({ files: [{ id: "7", name: "shot.png", what: "picture" }] }));
  assert.equal(find("tell-later").hidden, false, "a picture needs no word");
  fire(find("tell-later"), "click");
  await settled();
  assert.deepEqual(sent, [["a", "", true, "7"]]);
});

test("one that went nowhere stands in the box again", async () => {
  const { sync, find, write } = box(false);
  sync(session());
  write("then run the tests");
  fire(find("tell-later"), "click");
  await settled();
  assert.equal(find("tell-box").value, "then run the tests");
  assert.equal(find("tell-later").hidden, false);
});

test("there is a clock only while a turn runs whose end can be waited for", () => {
  const { sync, find, write } = box();
  const clock = find("tell-later");
  const s = session();
  sync(s);
  write("then run the tests");
  const shown = (more) => (sync(Object.assign(s, { agent: "", hears: true, state: "working", over: false }, more)), !clock.hidden);
  for (const state of ["working", "thinking", "approval"]) assert.ok(shown({ state }), state);
  for (const more of [{ state: "done", over: true }, { state: "idle", over: true }, { hears: false }]) assert.ok(!shown(more), JSON.stringify(more));
  assert.ok(shown({ agent: "Codex" }));
  for (const agent of ONE_MOMENT) assert.ok(!shown({ agent }), agent);
});

test("until then it stands under the box with its own word, and can be taken back", () => {
  const { sync, back, all } = box();
  sync(session({ told: [{ id: 4, text: "use pnpm" }, { id: 5, text: "then run the tests", after: true }] }));
  assert.deepEqual(all("tell-when").map((n) => n.textContent), [t("tell.waits"), t("tell.after")]);
  fire(all("tell-back")[1], "click");
  assert.deepEqual(back, [["a", 5]]);
});

test("who has no such choice are those the relay asks for a word at one of the two only", () => {
  const rows = read("hook/src/table.rs").split("pub const ROWS")[1].split("\n];")[0];
  const blocks = [...rows.matchAll(/Row \{([\s\S]*?)\.\.(SHOWN|PLUGIN)/g)].map(([, own, base]) => ({ own, base }));
  assert.ok(blocks.length > 20);
  const one = [];
  for (const { own, base } of blocks) {
    const name = own.match(/name: "([^"]+)"/)?.[1] ?? "";
    const step = base === "PLUGIN" || /\btell: Tell::/.test(own);
    const end = base === "PLUGIN" || /\bend: End::/.test(own);
    if (step !== end) one.push(name);
  }
  // Cursor's app reads Claude Code's hooks after a step, by a row of its own; those that hear nothing have no box at work.
  assert.ok(!/\bend: End::/.test(read("hook/src/table.rs").split("pub const CURSOR_AS_CLAUDE")[1].split("};")[0]));
  assert.deepEqual([...ONE_MOMENT].sort(), [...one, "Cursor"].sort());
});
