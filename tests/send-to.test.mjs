// A picture on the mascot's line goes to an agent that runs (src/talk/send-to.ts): to whom it can, and who is meant.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.HTMLElement ??= class {};
const { readSessions } = await import("../src/core/enclosed.ts");
const { State } = await import("../src/core/state.ts");
const { sessionsToSend } = await import("../src/island/chat-facts.ts");
const { SendTos } = await import("../src/talk/send-to.ts");
const { k } = await import("../src/i18n/talk.ts");

const SHOP = { id: "a", name: "shop-web", agent: "Claude Code" };
const API = { id: "b", name: "api", agent: "Codex" };

test("it can go to those that can be told of a picture, whoever was at work last first", () => {
  State.sessions = [];
  const put = (id, name, more) => Object.assign(State.touch(id, `/home/u/${name}`, name), { hears: true, ...more });
  put("old", "blog", { lastEventAt: 1 });
  put("new", "shop-web", { lastEventAt: 9 });
  put("codex", "api", { lastEventAt: 5, agent: "Codex" });
  put("strange", "x", { lastEventAt: 8, agent: "Droid" });
  put("deaf", "y", { lastEventAt: 7, hears: false, parents: [] });
  assert.deepEqual(sessionsToSend(), [
    { id: "new", name: "shop-web", agent: "Claude Code" }, { id: "codex", name: "api", agent: "Codex" }, { id: "old", name: "blog", agent: "Claude Code" },
  ]);
  for (let i = 0; i < 9; i++) put(`more${i}`, `p${i}`, {});
  assert.equal(sessionsToSend().length, 5, "and no more than can stand there");
  State.sessions = [];
});

test("what the island says of them is read only in its own shape", () => {
  const read = (sessions) => readSessions(JSON.stringify({ sends: {}, sessions }));
  assert.deepEqual(read([SHOP, { id: 3, name: "x", agent: "" }, null, "a", { id: "c" }]), [SHOP]);
  assert.deepEqual([read("a"), readSessions("{"), readSessions("null")], [[], [], []]);
});

test("one row says whose agent gets it, and the others are a press away", () => {
  let drawn = 0;
  const to = new SendTos(() => drawn++);
  const pressed = [];
  const row = () => to.row((one) => pressed.push(one.id));
  assert.equal(row(), null, "nobody is there");
  to.knows([SHOP]);
  assert.equal(row().text, k("k.given.send", { name: "shop-web" }));
  assert.equal(row().under, undefined, "with one there is nothing to choose");
  to.knows([SHOP, API]);
  const picks = [...row().under.descendants()].filter((n) => n.getAttribute?.("role") === "radio");
  assert.deepEqual(picks.map((n) => [n.textContent, n.getAttribute("aria-checked")]), [["shop-web", "true"], ["api", "false"]]);
  const before = drawn;
  fire(picks[1], "click");
  assert.equal(drawn, before + 1);
  assert.equal(row().text, k("k.given.send", { name: "api" }));
  assert.deepEqual(pressed, [], "choosing sends nothing");
  row().press();
  assert.deepEqual(pressed, ["b"]);
  // The session that was chosen has ended, or another picture has come.
  to.knows([SHOP]);
  assert.equal(row().text, k("k.given.send", { name: "shop-web" }));
  to.knows([SHOP, API]);
  to.forget();
  assert.equal(row().text, k("k.given.send", { name: "shop-web" }));
});
