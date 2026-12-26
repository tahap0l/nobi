// The desktop mascot coming, going and hiding (src/buddy/scenes.ts), and what its
// window is cut to on a Linux display without a compositor (src/buddy/outline.ts).

import assert from "node:assert/strict";
import { test } from "node:test";

const { COMES, GOES, HURRIES, behind, ducking, ducksFrom, glancing, hurriesFrom, hurrying, peeking, peeks, peering, rising, tuckFor } = await import("../src/buddy/scenes.ts");
const { covers, outlineOf, rectsOf } = await import("../src/buddy/outline.ts");

const steps = (length) => Array.from({ length: 200 }, (_, i) => (i / 199) * length);

test("it comes up from out of sight to its place, and never jumps there", () => {
  assert.equal(rising(0), 1);
  assert.ok(Math.abs(rising(COMES)) < 1e-9);
  let last = rising(0);
  for (const t of steps(COMES)) {
    const now = rising(t);
    assert.ok(now <= 1 && now > -0.1, `${t}: ${now}`);
    assert.ok(Math.abs(now - last) < 0.06, `${t}: from ${last} to ${now}`);
    last = now;
  }
  // It looks both ways while only its eyes are over the edge.
  const looks = steps(COMES).map((t) => [t, glancing(t)]);
  assert.ok(looks.some(([, x]) => x < -0.9) && looks.some(([, x]) => x > 0.9));
  for (const [t, x] of looks) if (Math.abs(x) > 0.05) assert.ok(rising(t) > 0.4 && rising(t) < 0.6, `${t}`);
});

test("it goes out of sight without a jump", () => {
  assert.ok(Math.abs(ducking(0)) < 1e-9);
  assert.equal(ducking(GOES), 1);
  let last = 0;
  for (const t of steps(GOES)) {
    const now = ducking(t);
    assert.ok(Math.abs(now - last) < 0.09, `${t}: from ${last} to ${now}`);
    last = now;
  }
});

test("for a look about it ducks under its window's edge, is away for a moment, and comes as it always comes", () => {
  for (const away of [0.3, 0.7, 1.2]) {
    const whole = peeks(away);
    assert.ok(Math.abs(peeking(0, away)) < 1e-9 && Math.abs(peeking(whole, away)) < 1e-9, "from its place, and back to it");
    let [last, hidden, looks] = [0, 0, new Set()];
    // Frame by frame, at half the pace of a display.
    for (let t = 0; t <= whole; t += 1 / 120) {
      const now = peeking(t, away);
      assert.ok(now <= 1 && now > -0.1, `${t}: ${now}`);
      assert.ok(Math.abs(now - last) < 0.09, `${away}, ${t}: from ${last} to ${now}`);
      if (now === 1) hidden += 1 / 120;
      const look = peering(t, away);
      if (Math.abs(look) > 0.05) assert.ok(now > 0.4 && now < 0.6, `${t}: it looks about with its eyes over the edge`);
      looks.add(Math.sign(Math.round(look)));
      last = now;
    }
    assert.ok(Math.abs(hidden - away) < 0.05, `out of sight for ${hidden} of ${away}`);
    assert.deepEqual([...looks].sort(), [-1, 0, 1], "to both sides");
    assert.ok(whole < away + 2, "and not for long");
  }
});

test("called from under the edge it comes up at once from where it is, and doesn't stop to look", () => {
  assert.ok(Math.abs(hurrying(HURRIES)) < 1e-9 && hurrying(0) === 1);
  assert.ok(HURRIES < 0.8, `${HURRIES} s`);
  let last = 1;
  for (const t of steps(HURRIES)) {
    const now = hurrying(t);
    assert.ok(Math.abs(now - last) < 0.06, `${t}: from ${last} to ${now}`);
    if (now > 0) assert.ok(now <= last + 1e-9, `${t}: it stops on its way up`);
    last = now;
  }
  // At any moment of a peek.
  const away = 0.8;
  for (const t of steps(peeks(away))) {
    const down = peeking(t, away);
    const from = hurriesFrom(down);
    assert.ok(Math.abs(hurrying(from) - Math.max(down, -0.08)) < 0.004, `${t}: it is ${down} down, and goes on at ${hurrying(from)}`);
    assert.ok(from >= 0 && from <= HURRIES);
    const left = HURRIES - from;
    assert.ok(left <= HURRIES + 1e-9 && (down < 0.5 ? left < 0.5 : true), `${t}: ${left} s from ${down}`);
  }
  // And to go for good from there is no jump either.
  for (const down of [-0.05, 0, 0.2, 0.5, 0.8, 1]) {
    assert.ok(Math.abs(ducking(ducksFrom(down)) - down) < 0.004, `${down}: it goes on at ${ducking(ducksFrom(down))}`);
  }
});

test("behind the edge its face peeks out, and further back nothing does", () => {
  // The window's width in its own, and half of the head with its ears.
  const half = 124 / 96 / 2;
  const head = (tuck) => {
    const { out, lean } = behind(tuck);
    return out - Math.sin(lean) * 0.72;
  };
  assert.deepEqual(behind(0), { out: 0, lean: 0 });
  assert.ok(half - head(1) > 0.05 && half - head(1) < 0.4, `the middle of its face is ${half - head(1)} from the edge`);
  assert.ok(behind(2).out - 0.62 > half, "nothing of it is left");
  for (const t of steps(2)) assert.ok(Math.abs(behind(t).out - behind(Math.max(0, t - 0.01)).out) < 0.02);
  for (const out of [0, 0.3, 0.6]) assert.ok(Math.abs(behind(tuckFor(out)).out - out) < 1e-9, `let go of ${out} past the edge`);
});

/** A picture as `getImageData` has it. */
const picture = (rows) => new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((c) => [0, 0, 0, c === "#" ? 255 : c === "+" ? 60 : 0])));

test("the window shows what is drawn, with room around it", () => {
  const rows = ["........", "...#....", "..##....", "...+....", "........", "........"];
  const tight = outlineOf(picture(rows), 8, 6, 0);
  assert.deepEqual(rectsOf(tight), [[3, 1, 1, 1], [2, 2, 2, 1]], "a faint edge is left out");
  const roomy = outlineOf(picture(rows), 8, 6, 1);
  assert.deepEqual(rectsOf(roomy).sort(), [[2, 0, 3, 1], [1, 1, 4, 3]].sort());
  const everywhere = rectsOf(roomy).reduce((sum, [, , w, h]) => sum + w * h, 0);
  assert.equal(everywhere, roomy.mask.reduce((a, b) => a + b, 0), "no pixel twice, none left out");
  assert.deepEqual(rectsOf(outlineOf(picture(["....", "...."]), 4, 2, 3)), [], "nothing drawn: nothing shown");
});

test("the next frame of a movement still fits, a jump does not", () => {
  const at = (x) => picture([".".repeat(x) + "#" + ".".repeat(9 - x)]);
  const outline = outlineOf(at(3), 10, 1, 2);
  assert.ok(covers(outline, at(3), 10, 1) && covers(outline, at(5), 10, 1));
  assert.ok(!covers(outline, at(6), 10, 1));
  assert.ok(!covers(outline, at(3), 5, 2), "another size is another picture");
});
