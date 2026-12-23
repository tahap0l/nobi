// The curve on the large weather card (src/core/curve.ts).
import assert from "node:assert/strict";
import test from "node:test";
import { smooth, turns, warmth } from "../src/core/curve.ts";

const numbers = (path) => path.match(/-?[\d.]+/g).map(Number);

test("a curve goes through its points and never past them", () => {
  const points = [[0, 10], [10, 10], [20, 30], [30, 30], [40, 5]];
  const path = smooth(points);
  assert.equal(path.match(/C/g).length, 4);
  const ys = numbers(path).filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...ys) >= 5 && Math.max(...ys) <= 30, path);
  assert.deepEqual(numbers(path).slice(-2), [40, 5]);
  // Level at a height that two hours share: no hump between them.
  assert.deepEqual(numbers(path).slice(2, 8), [3.3, 10, 6.7, 10, 10, 10]);
  assert.deepEqual([smooth([]), smooth([[1, 2]])], ["", "M1 2"]);
});

test("where it turns: the highs and lows worth a number", () => {
  const at = (values, by = 2) => turns(values, by).map((t) => `${t.at}${t.high ? "↑" : "↓"}`).join(" ");
  assert.equal(at([7, 7, 6, 5, 3, 2, -1, 0, 4, 8, 7, 5]), "0↑ 6↓ 9↑ 11↓");
  assert.equal(at([5, 4.5, 5, 5.5, 5]), "3↑", "nothing turns: one number for all of it");
  assert.equal(at([1, 2, 3, 4]), "0↓ 3↑");
  assert.equal(at([]), "");
});

test("the colour of a temperature, between two and beyond the ends", () => {
  assert.equal(warmth(6), "rgb(58, 164, 232)");
  assert.equal(warmth(-40), warmth(-12));
  assert.equal(warmth(50), "rgb(230, 72, 58)");
  assert.equal(warmth(22), "rgb(235, 155, 43)");
});
