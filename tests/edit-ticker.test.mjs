import test from "node:test";
import assert from "node:assert/strict";
import { tickLine, TICK_MS } from "../src/core/edit-ticker.ts";

const tick = (over = {}) => ({ file: "cart.ts", session: "shop", added: 12, removed: 3, created: false, until: 1000 + TICK_MS, ...over });

test("an edit is named with its counts while it lasts", () => {
  assert.deepEqual(tickLine(tick(), 1000, 1, "created {file}"), { label: "✎ cart.ts", added: "+12", removed: "−3" });
});

test("a tick that ran out, or none, says nothing", () => {
  assert.equal(tickLine(tick(), 1000 + TICK_MS, 1, "created {file}"), null);
  assert.equal(tickLine(null, 0, 1, "created {file}"), null);
  assert.equal(tickLine(tick({ file: "" }), 1000, 1, "created {file}"), null);
});

test("the session is named only when there is more than one", () => {
  assert.equal(tickLine(tick(), 1000, 3, "created {file}").label, "✎ shop · cart.ts");
  assert.equal(tickLine(tick({ session: "" }), 1000, 3, "created {file}").label, "✎ cart.ts");
});

test("a new file is said to be created, in the caller's wording", () => {
  assert.equal(tickLine(tick({ created: true }), 1000, 1, "{file} oluşturuldu").label, "✎ cart.ts oluşturuldu");
  assert.equal(tickLine(tick({ created: true, added: 48, removed: 0 }), 1000, 1, "created {file}").removed, "");
  assert.equal(tickLine(tick({ created: true }), 1000, 1, "created {file}").removed, "−3");
  assert.equal(tickLine(tick({ created: true, file: "$&.ts" }), 1000, 1, "{file} (new)").label, "✎ $&.ts (new)");
});

test("counts that are not whole positive numbers show as they can be read", () => {
  const line = tickLine(tick({ added: -4, removed: Number.NaN }), 1000, 1, "created {file}");
  assert.equal(line.added, "+0");
  assert.equal(line.removed, "−0");
});
