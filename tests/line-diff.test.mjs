// An edit shown as a change (src/core/line-diff.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { changed, countLines, folded, lineDiff } = await import("../src/core/line-diff.ts");

const told = (rows) => rows.map((r) => ({ same: " ", add: "+", del: "-", fold: "~" })[r.kind] + (r.kind === "fold" ? r.rows.length : r.text));
const marked = (rows) => rows.filter((r) => r.mark).map((r) => r.text.slice(...r.mark));

test("one character that changed is marked, and the rest of the edit stays quiet", () => {
  const before = "function free(sum) {\n  if (sum > 50) return true;\n  return false;\n}";
  const rows = lineDiff(before, before.replace("sum > 50", "sum >= 50"));
  assert.deepEqual(told(rows), [
    " function free(sum) {", "-  if (sum > 50) return true;", "+  if (sum >= 50) return true;", "   return false;", " }",
  ]);
  assert.deepEqual(marked(rows), ["", "="]);
  assert.deepEqual(countLines(rows), { added: 1, removed: 1 });
});

test("what goes and what comes need not be alike", () => {
  assert.deepEqual(told(lineDiff("", "a\nb")), ["+a", "+b"]);
  assert.deepEqual(told(lineDiff("a\nb", "")), ["-a", "-b"]);
  assert.deepEqual(told(lineDiff("a", "a")), [" a"]);
  const rows = lineDiff("const a = 1;", "return cart.total;");
  assert.deepEqual([told(rows), marked(rows)], [["-const a = 1;", "+return cart.total;"], []]);
  // A block that moved is gone from one place and there in the other.
  assert.deepEqual(told(lineDiff("one\ntwo\nthree", "three\none\ntwo")), ["+three", " one", " two", "-three"]);
});

test("putting it together again gives both texts", () => {
  let seed = 7;
  const next = (n) => (seed = (seed * 16807) % 2147483647) % n;
  for (let round = 0; round < 300; round++) {
    const some = () => Array.from({ length: next(14) }, () => "abcd"[next(4)].repeat(1 + next(3))).join("\n");
    const [before, after] = [some(), some()];
    const rows = lineDiff(before, after);
    const side = (gone) => rows.filter((r) => r.kind !== gone).map((r) => r.text).join("\n");
    assert.equal(side("add"), before);
    assert.equal(side("del"), after);
  }
});

test("a character of two units is never cut in half", () => {
  const [a, b] = changed("status: 🦉 on watch here", "status: 🦊 on watch here");
  assert.deepEqual(["status: 🦉 on watch here".slice(...a), "status: 🦊 on watch here".slice(...b)], ["🦉", "🦊"]);
});

test("long unchanged stretches fold away, short ones stay", () => {
  const many = Array.from({ length: 20 }, (_, i) => `line ${i}`);
  const after = many.map((l, i) => (i === 10 ? "changed 10" : l));
  assert.deepEqual(told(folded(lineDiff(many.join("\n"), after.join("\n")))), [
    "~8", " line 8", " line 9", "-line 10", "+changed 10", " line 11", " line 12", "~7",
  ]);
  assert.deepEqual(told(folded(lineDiff("a\nb\nc\nx", "a\nb\nc\ny"))), [" a", " b", " c", "-x", "+y"], "folding two lines saves nothing");
});

test("a text too long to compare here is left to the two blocks", () => {
  const long = "x\n".repeat(700);
  assert.equal(lineDiff(long, long + "y"), null);
});
