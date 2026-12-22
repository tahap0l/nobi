// The island's chip for a newer version: when it shows, and what it offers.

import { test } from "node:test";
import assert from "node:assert/strict";

import { NO_UPDATE } from "../src/core/bridge.ts";
import { updateChip } from "../src/core/update.ts";

const state = (more) => ({ ...NO_UPDATE, newer: "4.4.0", here: true, ...more });

test("nothing newer, no chip", () => {
  assert.equal(updateChip(NO_UPDATE, false), null);
  assert.equal(updateChip({ ...NO_UPDATE, updated: "4.4.0" }, false), null, "an update that is done offers nothing");
});

test("a newer version is offered until it is put away", () => {
  assert.deepEqual(updateChip(state(), false), { kind: "offer", percent: null, closable: true });
  assert.equal(updateChip(state({ here: false }), false).kind, "page", "where it can't be installed, the page is");
  assert.equal(updateChip(state({ failed: "signature" }), false).kind, "failed");
  assert.equal(updateChip(state({ putAway: true }), false), null);
});

test("an install under way shows even after its offer was put away, and can't be closed", () => {
  assert.deepEqual(updateChip(state({ step: "download", percent: 42, putAway: true }), false), { kind: "busy", percent: 42, closable: false });
  assert.equal(updateChip(state({ step: "download", percent: null }), false).percent, null, "the size isn't known yet");
  for (const step of ["waiting", "install"]) assert.equal(updateChip(state({ step, percent: null }), false).percent, 100);
});

test("a request's card has the header to itself", () => {
  for (const s of [state(), state({ step: "download", percent: 5 }), state({ failed: "install" })]) assert.equal(updateChip(s, true), null);
});
