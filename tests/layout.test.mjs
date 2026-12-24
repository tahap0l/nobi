// Where things stand on the island (src/island/layout.ts).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { fitRows, HEADER_H, islandSize, owlPlacement, PILL_LINE, PILL_MAX, setMascotScale } = await import("../src/island/layout.ts");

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

test("the folded island is a line high, and grows by what each line more takes", () => {
  const { h: one } = islandSize("compact", "overview", 0, PILL_MAX);
  assert.deepEqual(islandSize("compact", "overview", 0, PILL_MAX, 3), { w: PILL_MAX, h: one + 2 * PILL_LINE });
  assert.equal(owlPlacement("compact", "overview", one).cy + PILL_LINE, owlPlacement("compact", "overview", one + 2 * PILL_LINE).cy, "the mascot stays in its middle");
  assert.ok(owlPlacement("compact", "overview", 0).cy > 0, "also while it comes out of the edge");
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

test("Rust hears twice of an opening, not of every step, and no click on the island is lost on the way", async () => {
  const { toTell, HIT_MARGIN, PANEL_W } = await import("../src/island/layout.ts");
  const { Tracked } = await import("../src/core/anim.ts");
  const place = (w, h) => ({ x: (PANEL_W - w) / 2, y: 0, w, h });
  /** Moves from one size to another as island.ts does; every rect Rust is told on the way. */
  const move = (from, to, told, start) => {
    const [width, height] = [new Tracked(from[0]), new Tracked(from[1])];
    start(width, height);
    const heard = [];
    for (let now = 0, last = false; !last; now += 1000 / 60) {
      width.step(1 / 60, now);
      height.step(1 / 60, now);
      last = !width.animating && !height.animating;
      const is = place(width.value, height.value);
      const rect = toTell(told, is, last ? null : place(Math.max(width.value, to[0]), Math.max(height.value, to[1])));
      if (rect) heard.push((told = rect));
      // Whoever clicks on it clicks on something Rust takes for the island.
      const m = HIT_MARGIN;
      assert.ok(is.x >= told.x - m && is.x + is.w <= told.x + told.w + m && is.h <= told.h + m, `${JSON.stringify(is)} is beside ${JSON.stringify(told)}`);
      assert.ok(now < 5000);
    }
    for (const [k, v] of Object.entries(place(...to))) assert.ok(Math.abs(told[k] - v) <= 0.5, `at the end ${k} is ${v}, and Rust knows ${told[k]}`);
    return heard.length;
  };
  const [pill, open] = [[300, 34], [680, 442]];
  const opened = move(pill, open, place(...pill), (w, h) => (w.springTo(680, 0.4, 0.7), h.springTo(442, 0.52, 0.8)));
  assert.ok(opened <= 2, `${opened} messages for an opening`);
  const closed = move(open, pill, place(...open), (w, h) => (w.curveTowards(300, 360, 0), h.curveTowards(34, 270, 0)));
  assert.equal(closed, 1, "closing: when it is done");
});
