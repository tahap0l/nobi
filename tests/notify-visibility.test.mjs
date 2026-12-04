// Whether the open island already shows a session's news (src/core/state.ts
// `showsSession`): only then may a desktop notification about it be left out.

import { test } from "node:test";
import assert from "node:assert/strict";

import { showsSession } from "../src/core/state.ts";

const at = (mode, view, detailId = null) => ({ mode, view, detailId });

test("a hidden island and the pill never show it", () => {
  for (const mode of ["hidden", "compact"]) {
    for (const view of ["overview", "session"]) assert.equal(showsSession(at(mode, view, "a"), "a"), false, `${mode} ${view}`);
  }
});

test("the open session list shows every session", () => {
  assert.equal(showsSession(at("expanded", "overview"), "a"), true);
  assert.equal(showsSession(at("expanded", "overview", "b"), "a"), true);
});

test("a session's page shows that session only", () => {
  assert.equal(showsSession(at("expanded", "session", "a"), "a"), true);
  assert.equal(showsSession(at("expanded", "session", "b"), "a"), false);
  assert.equal(showsSession(at("expanded", "session", null), "a"), false);
});

test("the assistant, a card, the agenda, the greeting and the recap don't", () => {
  for (const view of ["assistant", "approval", "empty", "greeting", "recap"]) {
    assert.equal(showsSession(at("expanded", view, "a"), "a"), false, view);
  }
});
