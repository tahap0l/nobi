// What starts later, and again, in Settings → Agents (src/settings/planned.ts): each says who, where, when and how it ended,
// and its buttons do that and nothing else.

import { test } from "node:test";
import assert from "node:assert/strict";

process.env.TZ = "Europe/Istanbul";
const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Plans } = await import("../src/core/planned.ts");
const { at } = await import("../src/core/starts.ts");
const { api } = await import("../src/settings/api.ts");
const { plannedCard } = await import("../src/settings/planned.ts");
const { dayKey } = await import("../src/core/agenda.ts");
await setLang("en");

const did = [];
Object.assign(api, {
  plannedStart: async (id) => void did.push(["start", id]),
  plannedPause: async (id, on) => (did.push(["pause", id, on]), null),
  plannedDrop: async (id) => (did.push(["drop", id]), []),
  plannedShow: async (id) => (did.push(["show", id]), null),
});
const today = dayKey(new Date());
const wish = { folder: "/w/shop-web", prompt: "Look at the CI.\nSay what broke.", agent: "claude", tree: true, along: { settings: false, changes: false } };
const ONCE = { id: 1, name: "", wish, agent: "Codex", files: [], when: { on: "after", session: "s", name: "blog" }, next: null, awake: false, paused: false, asks: null, begins: false, run: null, last: null, says: "" };
const AGAIN = {
  ...ONCE, id: 2, name: "CI", agent: "Claude Code", when: { on: "again", time: "09:00", rule: { every: "day", since: "2026-01-01" }, day: today }, next: at(today, "23:59"),
  last: { at: at(today, "00:01"), seal: "verified" }, says: "Two runs broke.",
};
const rows = (card) => card.byClass("planned-row");
const button = (el, name) => el.byTag("button").find((b) => b.getAttribute("title") === name || b.textContent === name);

test("who, where, when, the text, and how it ended the last time", () => {
  Plans.heard([AGAIN, ONCE]);
  const [once, again] = rows(plannedCard());
  assert.match(once.textContent, /^Look at the CI\. ?Codex · shop-webWhen blog is done/);
  assert.match(again.textContent, /^CIClaude Code · shop-web · every day, 09:00Look at the CI\. Say what broke\.Verified · 00:01Two runs broke\.23:59/);
  assert.equal(again.byClass("planned-seal")[0].dataset.seal, "verified");
  Plans.heard([{ ...ONCE, asks: { is: "stuck", says: "Codex wasn't found on this computer." } }]);
  const [stuck] = rows(plannedCard());
  assert.equal(stuck.dataset.is, "asks");
  assert.match(stuck.textContent, /Codex wasn't found on this computer\./);
});

test("each button does what it is called, and nothing goes without a second press", async () => {
  Plans.heard([AGAIN]);
  const card = plannedCard();
  const [row] = rows(card);
  for (const name of ["Start now", "Change", "Pause"]) fire(button(row, name), "click");
  fire(button(card, "New"), "click");
  fire(button(row, "Delete"), "click");
  assert.deepEqual(did, [["start", 2], ["show", 2], ["pause", 2, true], ["show", null]]);
  fire(button(row, "Delete"), "click");
  assert.deepEqual(did.at(-1), ["drop", 2]);
  // One that works isn't started a second time; one that rests goes on.
  Plans.heard([{ ...AGAIN, run: { at: 1, session: "s", folder: "/w", tree: null }, paused: true }]);
  const [works] = rows(plannedCard());
  assert.ok(button(works, "Start now").disabled);
  fire(button(works, "Resume"), "click");
  assert.deepEqual(did.at(-1), ["pause", 2, false]);
});
