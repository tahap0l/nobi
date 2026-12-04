// The keyboard of the island's and Settings' radio groups and tab lists
// (rovingIndex in src/ui/dom.ts): the APG radio and tab patterns.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { rovingIndex } = await import("../src/ui/dom.ts");

test("the arrow keys step and wrap at both ends", () => {
  assert.equal(rovingIndex("ArrowRight", 0, 3), 1);
  assert.equal(rovingIndex("ArrowRight", 2, 3), 0);
  assert.equal(rovingIndex("ArrowLeft", 0, 3), 2);
  assert.equal(rovingIndex("ArrowLeft", 2, 3), 1);
  assert.equal(rovingIndex("ArrowDown", 1, 3), 2);
  assert.equal(rovingIndex("ArrowUp", 1, 3), 0);
  assert.equal(rovingIndex("Home", 2, 3), 0);
  assert.equal(rovingIndex("End", 0, 3), 2);
});

test("a row of tabs moves with Left and Right only", () => {
  assert.equal(rovingIndex("ArrowDown", 0, 3, false), -1);
  assert.equal(rovingIndex("ArrowUp", 0, 3, false), -1);
  assert.equal(rovingIndex("ArrowRight", 0, 3, false), 1);
  assert.equal(rovingIndex("End", 0, 3, false), 2);
});

test("other keys, and a focus outside the row, move nothing", () => {
  for (const key of ["Enter", " ", "Tab", "a", "PageDown"]) assert.equal(rovingIndex(key, 1, 3), -1);
  assert.equal(rovingIndex("ArrowRight", -1, 3), -1);
  assert.equal(rovingIndex("ArrowRight", 3, 3), -1);
  assert.equal(rovingIndex("Home", 0, 0), -1);
});
