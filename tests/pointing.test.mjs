// The mascot shows the user something on the screen: which wing goes out to it, and how high (src/baykus/owl.ts).
// Where it stands for that is decided and tested in src-tauri/src/point/mascot.rs.

import { test } from "node:test";
import assert from "node:assert/strict";

const { OwlEngine } = await import("../src/baykus/owl.ts");
const { CAST } = await import("../src/baykus/cast.ts");

/** An engine that has come to rest, and what `for` seconds do to it. */
function calm(theme = "owl") {
  const owl = new OwlEngine(4);
  owl.ambient = false;
  owl.setSkin(theme);
  const run = (seconds) => { for (let i = 0; i < seconds * 60; i++) owl.update(1 / 60); };
  run(5);
  assert.ok(owl.calm, theme);
  return { owl, run };
}

/** How far each limb is turned up from hanging down (rad): the left one's and the right one's. */
function wings(owl) {
  const { shoulder } = CAST[owl.theme];
  // One whose limbs go with what swims in it has them where that is.
  const [ax, ay, k] = CAST[owl.theme].limbsAt?.(owl.stage) ?? [0, 0, 1];
  const found = {};
  let side = null;
  const ctx = new Proxy({}, {
    get: (_, name) => {
      if (name === "translate") return (x, y) => { side = Math.abs(Math.abs(x - ax) - shoulder.x * k) < 4 && y - ay >= shoulder.y * k && y - ay < shoulder.y * k + 4 ? (x < ax ? "left" : "right") : null; };
      if (name === "rotate") return (a) => { if (side) found[side] ??= a; side = null; };
      if (name === "createLinearGradient" || name === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set: () => true,
  });
  owl.draw(ctx, 96, 163);
  return found;
}

const LEVEL = Math.PI / 2;
const near = (a, b, by = 0.03) => Math.abs(a - b) < by;

test("the wing on the side of the thing goes out to it, and the other one hangs", () => {
  const { owl, run } = calm();
  // As high as its shoulders.
  const level = -CAST.owl.shoulder.y / 100;
  owl.points = [-0.8, level];
  run(3);
  let { left, right } = wings(owl);
  assert.ok(near(left, LEVEL), `level: ${left}`);
  assert.ok(right < 0.3, `hanging: ${right}`);
  owl.points = [0.8, level];
  run(3);
  ({ left, right } = wings(owl));
  assert.ok(near(right, LEVEL) && left < 0.3, `now the other one: ${left} ${right}`);
});

test("it points where the thing is, but not across its own face", () => {
  const { owl, run } = calm();
  const { x, y } = CAST.owl.shoulder;
  const at = (up) => { owl.points = [0.01 * (x + 60), 0.01 * (60 * Math.tan(up) - y)]; run(3); return wings(owl).right; };
  for (const up of [-0.7, -0.3, 0, 0.2, 0.4]) assert.ok(near(at(up), LEVEL + up), `${up}`);
  assert.ok(near(at(1.4), LEVEL + 0.5), "straight up it stops before its head");
});

test("it dabs at it twice, and then it holds still until that is over", () => {
  const { owl, run } = calm();
  owl.points = [0.8, 0];
  run(0.3);
  assert.ok(!owl.calm);
  let [low, dabs] = [false, 0];
  for (let i = 0; i < 100; i++) {
    run(1 / 60);
    const down = wings(owl).right < LEVEL - 0.05;
    if (down && !low) dabs++;
    low = down;
  }
  assert.equal(dabs, 2);
  run(3);
  assert.ok(owl.calm, "it costs nothing to stand there");
  owl.points = null;
  run(3);
  assert.ok(owl.calm && wings(owl).right < 0.3);
});

test("with reduced motion the wing is out, and nothing dabs", () => {
  const { owl, run } = calm();
  owl.reducedMotion = true;
  run(0.1);
  owl.points = [0.8, 0];
  run(1.2);
  const { right } = wings(owl);
  run(0.2);
  assert.ok(near(right, wings(owl).right, 0.005) && right > LEVEL, `${right}`);
});

test("every mascot can do it, with whatever it has for a wing", () => {
  for (const theme of Object.keys(CAST)) {
    const { owl, run } = calm(theme);
    owl.points = [-0.8, 0];
    run(3);
    const { left } = wings(owl);
    assert.ok(left > 1.4, `${theme}: ${left}`);
  }
});
