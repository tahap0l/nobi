// The lantern's light as the island opens, folds and changes (src/island/light.ts), and the times it goes by
// (src/core/tempo.ts): what a button answers for has been in the light before it can be pressed.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-dom.mjs");
globalThis.getComputedStyle ??= () => ({ getPropertyValue: () => "#0a0a0a" });
const { HOOD } = await import("../src/baykus/lantern.ts");
const { cubicBezier } = await import("../src/core/anim.ts");
const { D, easeIn, easeOut, easeSpring } = await import("../src/core/tempo.ts");
const { CARD_H, EXPANDED_W, owlPlacement } = await import("../src/island/layout.ts");
const { FAR, Light, NEAR, hoodScale } = await import("../src/island/light.ts");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("script moves by the times and curves of the style sheets", () => {
  const tones = read("../src/tones.css");
  const times = Object.fromEntries([...tones.matchAll(/--d-(\w+): (\d+)ms/g)].map(([, name, ms]) => [name, Number(ms)]));
  assert.deepEqual(times, { ...D });
  for (const [name, curve] of Object.entries({ out: easeOut, in: easeIn, spring: easeSpring })) {
    const points = new RegExp(`--ease-${name}: cubic-bezier\\(([^)]*)\\)`).exec(tones)[1].split(",").map(Number);
    const same = cubicBezier(...points);
    for (let t = 0; t <= 1; t += 0.05) assert.equal(curve(t), same(t), `${name} at ${t}`);
  }
});

test("the dark covers the island to its last corner, however near the light still is", () => {
  for (const front of [0, 20, 80, 300, FAR]) {
    for (const [w, h] of [[204, 34], [330, 80], [520, 200], [680, 232], [682, 492]]) {
      for (const [x, y] of [[24, 18], [50, 60], [88, 120]]) {
        const s = hoodScale(front, { x, y, w, h });
        const at = `${front} px in ${w}x${h} from ${x},${y}`;
        assert.ok(x - HOOD.left * s <= 0.001 && y - HOOD.top * s <= 0.001, `left and top, ${at}`);
        assert.ok(x + (HOOD.width - HOOD.left) * s >= w - 0.001 && y + (HOOD.height - HOOD.top) * s >= h - 0.001, `right and bottom, ${at}`);
        assert.ok(HOOD.r * s >= front - 0.001, `no smaller than the light, ${at}`);
      }
    }
  }
});

/** A light over the tallest card, by a clock of its own. */
function lamp() {
  const content = document.createElement("div");
  const light = new Light(content);
  const { cx, cy } = owlPlacement("expanded", "approval", CARD_H);
  const at = { x: cx, y: cy, w: EXPANDED_W, h: CARD_H };
  let now = 1000;
  return {
    light, content,
    shows(what) { light.shows(what, now); },
    goes(ms) { for (const end = now + ms; now < end; ) light.step(0.01, (now += 10), at); },
    /** From the mascot to the island's last corner. */
    far: Math.hypot(EXPANDED_W - cx, CARD_H - cy),
  };
}

test("a card is in the light before one of its buttons can be pressed", () => {
  const arm = Number(/const ARM_MS = (\d+)/.exec(read("../src/ui/views.ts"))[1]);
  const opens = lamp();
  opens.shows("approval 1");
  opens.goes(arm);
  assert.ok(opens.light.now().front >= opens.far, `opening it has come ${opens.light.now().front} px of ${Math.round(opens.far)}`);
  const next = lamp();
  next.shows("approval 1");
  next.goes(1000);
  next.shows("approval 2");
  next.goes(10);
  assert.ok(next.light.now().front >= NEAR, "what is next to the mascot is there at once");
  next.goes(arm - 10);
  assert.ok(next.light.now().front >= next.far, "the next one, all of it");
});

test("at rest there is no veil, and nothing moves", () => {
  const l = lamp();
  assert.ok(!l.light.moves && l.content.style.opacity === "0", "folded it is dark");
  l.shows("overview");
  assert.ok(l.light.moves);
  l.goes(D.light + 100);
  assert.ok(!l.light.moves && l.light.veil.hidden && Number(l.content.style.opacity) === 1);
  l.shows("overview");
  assert.ok(!l.light.moves, "the same once more is no change");
  l.shows(null);
  l.goes(D.fast / 2);
  assert.ok(!l.light.veil.hidden, "on its way back");
  l.goes(D.fast);
  assert.ok(!l.light.moves && l.light.veil.hidden && Number(l.content.style.opacity) === 0);
});

test("folded in the middle of opening it turns round where it is", () => {
  const l = lamp();
  l.shows("overview");
  l.goes(120);
  const { front } = l.light.now();
  assert.ok(front > 50 && front < FAR);
  l.shows(null);
  l.goes(10);
  assert.ok(l.light.now().front <= front && l.light.now().front > front * 0.8);
  l.shows("overview");
  l.goes(20);
  assert.ok(l.light.now().front > 0);
});

test("the lantern is turned away with a card, and back onto the next in its colour", () => {
  const l = lamp();
  l.shows("approval 1");
  l.goes(1000);
  l.light.leaves(false, 104, 2010);
  l.goes(120);
  assert.deepEqual([l.light.now().away, l.light.now().glow], [-26, 0], "nothing is lit as the cards change");
  l.shows("approval 2");
  l.goes(10);
  assert.ok(l.light.now().away < -15);
  l.goes(700);
  const { away, glow, wide } = l.light.now();
  assert.deepEqual([away, glow, wide], [0, 100, 100]);
  assert.ok(!l.light.moves);
});

test("a hold closes the beam by the time that is held, and letting go opens it", () => {
  const l = lamp();
  l.shows("approval 1");
  l.goes(1000);
  l.light.pointsAt(90);
  l.light.falls({ x: 80, y: 90, w: 460, h: 42 }, 120);
  l.light.holds(0, 2000);
  l.light.holds(0.5, 2000);
  l.goes(500);
  assert.equal(l.light.now().wide, 67, "half held, half closed");
  assert.ok(Math.abs(l.light.now().aim - 120) <= 1, "onto what will run");
  l.light.holds(1, 2500);
  assert.equal(l.light.now().wide, 34);
  l.light.holds(null, 2510);
  l.goes(1200);
  assert.deepEqual([l.light.now().wide, l.light.now().aim], [100, 90]);
  assert.ok(!l.light.moves);
});
