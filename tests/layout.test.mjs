// Where things stand on the island (src/island/layout.ts).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { fitRows, HEADER_H, owlPlacement, setMascotScale } = await import("../src/island/layout.ts");

afterEach(() => setMascotScale(100));

test("a mascot made bigger keeps out of the heading, on a low island too", () => {
  const views = [["listen", 186], ["overview", 310], ["approval", 400], ["session", 480], ["assistant", 330]];
  for (const percent of [80, 100, 115, 130]) {
    setMascotScale(percent);
    for (const [view, height] of views) {
      const { cy, size } = owlPlacement("expanded", view, height);
      assert.ok(cy - size / 2 >= HEADER_H, `${view} at ${percent} %: its top is at ${cy - size / 2}`);
      assert.ok(cy + size / 2 <= height, `${view} at ${percent} %: its feet are at ${cy + size / 2} of ${height}`);
    }
  }
});

test("where there is room it is as big as the user made it", () => {
  setMascotScale(130);
  assert.equal(owlPlacement("expanded", "overview", 310).size, Math.round(108 * 1.3));
  setMascotScale(80);
  assert.equal(owlPlacement("expanded", "listen", 186).size, Math.round(108 * 0.8));
});

test("a list shows whole rows, and keeps room for the line that counts the rest", () => {
  const rows = (tall, small) => [...Array(tall).fill(46), ...Array(small).fill(30)];
  assert.deepEqual(fitRows(rows(5, 3), 340, 2, 28), { height: 334, rows: 8, more: false }, "eight in one look");
  assert.deepEqual(fitRows(rows(5, 3), 333, 2, 28), { height: 330, rows: 7, more: true });
  assert.deepEqual(fitRows([], 300, 2, 28), { height: 0, rows: 0, more: false });
  assert.deepEqual(fitRows(rows(3, 0), 20, 2, 28), { height: 74, rows: 1, more: true }, "one always shows");
  for (let n = 1; n <= 30; n++) {
    for (const room of [120, 233, 340, 400]) {
      const heights = rows(Math.ceil(n / 2), Math.floor(n / 2));
      const fit = fitRows(heights, room, 2, 28);
      assert.ok(fit.height <= room, `${n} rows in ${room}: ${fit.height}`);
      assert.equal(fit.more, fit.rows < n);
      // One row more would not have fitted.
      if (fit.more) assert.ok(fit.height + 2 + heights[fit.rows] > room, `${n} rows in ${room}: one more fits`);
    }
  }
});
