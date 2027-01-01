// The satchel, the hourglass, the door and the watch in the round (src/clay/things/day.ts): every piece is whole inside
// the box it is cast in, weighs little, and the satchel hangs on the body of every figure there is.

import { test } from "node:test";
import assert from "node:assert/strict";

const { dayThings } = await import("../src/clay/things/day.ts");
const { weigh } = await import("../src/clay/things/kit.ts");
const { FIGURES } = await import("../src/clay/figures/index.ts");

/** How near a piece comes to the sides of its box: what reaches them is cut off there. */
function room({ form }) {
  const { solid, from, to } = form;
  let least = Infinity;
  const N = 14;
  for (let side = 0; side < 3; side++) {
    const [a, b] = [0, 1, 2].filter((i) => i !== side);
    for (const end of [from, to]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const at = [0, 0, 0];
      [at[side], at[a], at[b]] = [end[side], from[a] + ((to[a] - from[a]) * i) / N, from[b] + ((to[b] - from[b]) * j) / N];
      least = Math.min(least, solid(...at));
    }
  }
  return least;
}

const figures = Object.entries(FIGURES).filter(([, figure]) => figure);

test("no piece is cut off by the box it is cast in, and all of it together weighs less than a figure", () => {
  const [, figure] = figures[0];
  for (const [name, bits] of Object.entries(dayThings(figure))) {
    let corners = 0;
    for (const [i, bit] of bits.entries()) {
      assert.ok(room(bit) > 1, `${name}, piece ${i}: ${room(bit)}`);
      const { corners: n } = weigh(bit);
      assert.ok(n > 20, `${name}, piece ${i}: there is nothing of it`);
      corners += n;
    }
    assert.ok(corners < 9_000, `${name} has ${corners} corners`);
  }
});

test("there is something on every figure for the satchel to hang on, glass or all head as it may be, and a strap that is whole", () => {
  assert.ok(figures.length > 10);
  for (const [name, figure] of figures) {
    const strap = dayThings(figure).satchel.at(-1);
    const wide = strap.form.to.map((v, i) => v - strap.form.from[i]);
    assert.ok(wide.every((n) => n > 10 && n < 140), `${name}: ${wide.map(Math.round)}`);
    assert.ok(room(strap) > 1, `${name}: its strap is cut off`);
  }
});
