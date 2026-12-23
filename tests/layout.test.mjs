// Where things stand on the island (src/island/layout.ts).

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { HEADER_H, owlPlacement, setMascotScale } = await import("../src/island/layout.ts");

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
