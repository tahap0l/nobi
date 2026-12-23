// Which part of its window the desktop mascot fills, so that a click beside it goes to what lies below (src/buddy/solid.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { outlineOf } = await import("../src/buddy/outline.ts");
const { FINE, Solid, fits, isOn, partsOf } = await import("../src/buddy/solid.ts");

const [W, H] = [60, 80];
/** Pixels in which only these rectangles are drawn. */
function drawn(...rects) {
  const pixels = new Uint8ClampedArray(4 * W * H);
  for (const [x, y, w, h] of rects) for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) pixels[4 * (row * W + col) + 3] = 255;
  return pixels;
}
const outline = (pixels) => outlineOf(pixels, W, H, 4);
const BODY = [20, 30, 20, 30];

test("the parts are where the drawing is in the window, with a little room round it", () => {
  const parts = partsOf(outline(drawn(BODY)), -62, -100);
  // 20 of the small pixels are 40 of the page's, less the 62 the picture begins further left.
  assert.ok(isOn(parts, 40 - 62, 60 - 100), "its upper left corner");
  assert.ok(isOn(parts, 40 - 62 - 7, 80 - 100), "a hand's breadth beside it");
  assert.ok(!isOn(parts, 40 - 62 - 9, 80 - 100), "and no more");
  assert.ok(!isOn(parts, 0 - 62, 0 - 100), "the corner of the box is empty");
  assert.equal(FINE, 0.5);
});

test("a breath changes nothing, a raised wing does, and so does one that has come down again", () => {
  const still = outline(drawn(BODY));
  const breath = drawn([19, 29, 22, 31]);
  assert.ok(fits(still, breath, outline(breath)));
  const wing = drawn(BODY, [40, 20, 14, 10]);
  assert.ok(!fits(still, wing, outline(wing)), "part of it would be out of reach");
  assert.ok(!fits(outline(wing), drawn(BODY), still), "the mouse would go on being held up beside it");
});

test("Rust hears of a change once, and that all of it is solid while something moves", () => {
  let pixels = drawn(BODY);
  const said = [];
  globalThis.document = { createElement: () => { const canvas = { width: 0, height: 0 }; canvas.getContext = () => ({ canvas, setTransform() {}, clearRect() {}, getImageData: () => ({ data: pixels }) }); return canvas; } };
  const solid = new Solid(W / FINE, H / FINE, (parts) => said.push(parts === null ? "all" : "parts"));
  const look = (now, soon) => solid.look(now, { left: 0, top: 0 }, () => {}, soon);
  assert.ok(!solid.isBeside(1, 1), "before the first look everything is solid");
  look(1000);
  assert.ok(solid.isBeside(1, 1) && !solid.isBeside(60, 90));
  look(1100);
  look(2000);
  assert.deepEqual(said, ["parts"], "nothing new, nothing said");
  pixels = drawn(BODY, [40, 20, 14, 10]);
  look(2100);
  assert.deepEqual(said, ["parts"], "twice a second is often enough");
  look(2110, true);
  assert.deepEqual(said, ["parts", "parts"], "but the last drawing for a while always counts");
  solid.whole();
  solid.whole();
  assert.deepEqual(said, ["parts", "parts", "all"]);
  assert.ok(!solid.isBeside(1, 1));
  pixels = drawn();
  look(9000);
  assert.ok(!solid.isBeside(1, 1), "nothing drawn at all: that is no window one can click through everywhere");
  delete globalThis.document;
});
