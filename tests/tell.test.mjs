// The box on a session's page (src/ui/tell.ts): what stands under it when a message
// wouldn't go straight in, before anything is written.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
// Nothing here has the keyboard.
globalThis.HTMLElement ??= class {};
const { State } = await import("../src/core/state.ts");
const { buildTell } = await import("../src/ui/tell.ts");
const { t } = await import("../src/i18n/island.ts");

/** A Claude Code session whose turn is over. */
const session = (more = {}) => ({ id: "a", agent: "", hears: true, over: true, state: "done", parents: [], told: [], draft: "", files: [], going: [], shut: null, ...more });

function box(tell = async () => true) {
  const did = [];
  const { el, sync } = buildTell({
    tell,
    untell: () => {},
    looksForTheWay: (id) => did.push(id),
    openSettings: (tab) => did.push(tab),
  });
  return { el, sync, did };
}

test("the way is looked for as a Claude Code comes to wait, and not again with every step", () => {
  const { sync, did } = box();
  sync(session({ over: false, state: "working" }));
  assert.deepEqual(did, [], "at work it reads its messages by itself");
  sync(session());
  sync(session());
  assert.deepEqual(did, ["a"]);
  // Another turn, and another connection.
  sync(session({ over: false, state: "thinking" }));
  sync(session());
  State.hooks = { claude: true };
  sync(session());
  assert.deepEqual(did, ["a", "a", "a"]);
  sync(session({ id: "b" }));
  sync(session({ id: "c", agent: "Codex" }));
  assert.deepEqual(did.slice(3), ["b"], "Codex has a way of its own");
});

test("what is in the way stands under the box in a sentence, with a button where Nobi has one", () => {
  const { el, sync, did } = box();
  const line = () => [...el.descendants()].find((n) => n.className === "tell-shut") ?? null;
  sync(session({ shut: "renew" }));
  assert.equal(line().firstChild.textContent, t("tell.renew"));
  const button = line().lastChild;
  assert.equal(button.textContent, t("tell.renewBtn"));
  fire(button, "click");
  assert.equal(did.at(-1), "ajanlar/claude");
  for (const way of ["reload", "restart"]) {
    sync(session({ shut: way }));
    assert.equal(line().textContent, t(`tell.${way}`));
  }
  sync(session({ shut: "reload", over: false, state: "working" }));
  assert.equal(line(), null, "it works: a message is read at its next step");
  sync(session());
  assert.equal(line(), null);
});

test("the box is free at once, messages go one by one, and one that went nowhere stands there again", async () => {
  const told = [];
  const answers = [];
  const { el, sync } = box((_id, text) => new Promise((went) => { told.push(text); answers.push(went); }));
  const s = session();
  sync(s);
  const all = [...el.descendants()];
  const [field, form] = [all.find((n) => n.className === "tell-box"), all.find((n) => n.className === "tell-form")];
  const later = () => new Promise((done) => setTimeout(done, 0));
  const write = async (text) => {
    field.value = text;
    fire(field, "input");
    fire(form, "submit");
    await later();
  };
  await write("first");
  assert.equal(field.value, "", "nobody waits for Claude Code to say that it has it");
  await write("second");
  assert.deepEqual(told, ["first"], "the second waits for the first");
  field.value = "third, half wr";
  fire(field, "input");
  answers[0](true);
  await later();
  assert.deepEqual([told, field.value], [["first", "second"], "third, half wr"]);
  answers[1](false);
  await later();
  assert.equal(field.value, "second\nthird, half wr");
  assert.equal(s.draft, field.value);
});
