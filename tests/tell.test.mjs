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
const session = (more = {}) => ({ id: "a", agent: "", hears: true, over: true, state: "done", parents: [], told: [], draft: "", shut: null, ...more });

function box() {
  const did = [];
  const { el, sync } = buildTell({
    tell: async () => true,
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
