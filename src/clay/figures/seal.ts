// The monk seal, in the round.

import { ballAt, ballThere, bound, onNose, seal as flat, SEAL_BALL, SEAL_STRIPES, tickles } from "../../baykus/meadow";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Arm, Figure, Part } from "../figure";
import { profile } from "../relief";
import { ball, blown, both, join, limb, rope, type Solid } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, HORN, mouthOf } from "./common";

const C = flat.colors;
const { sin, PI, hypot, abs, atan2 } = Math;
/** Wet: it has just come out of the sea. */
const WET: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.62 };

// ── Head ─────────────────────────────────────────────────────────────────────

const skull = blown(profile([-40, 6], [-38.4, 15], [-34, 23.6], [-26.6, 30.4], [-17, 34.6], [-7, 35.4], [2, 32], [9, 24], [14, 14.6], [17, 7]), -40, 17, 0.9, 2.05);
// A broad, soft muzzle: two pads for its whiskers, and a chin under them.
const pads = both(ball([5.8, 2.4, 31.5], 8.8, 6.8, 8.4));
const muzzle = join(3, pads, ball([0, 7.4, 30], 7, 4.6, 7));
const head = join(5, skull, muzzle);

const headPaint: Paint = (() => {
  const base = fading(-42, 16, C.headTop, C.headBottom);
  const [pale, spot, deep] = [rgb("#E9EDF2"), rgb(C.light), rgb(C.mark)];
  return (x, y, z, nx, ny, nz) => {
    // Darker over its crown and down its back, pale on its muzzle, and two pale spots over each eye.
    let c = mixed(base(x, y, z, nx, ny, nz), deep, 0.35 * soft(-z, -6, 26));
    c = mixed(c, pale, soft(muzzle(x, y, z), 1.6, -0.6) * soft(z, 26, 31));
    const spots = Math.min(hypot(abs(x) - 11.4, y + 26.4), hypot(abs(x) - 15.6, y + 27.4));
    return z > 0 ? mixed(c, spot, 0.9 * soft(-spots, -1.7, -0.9)) : c;
  };
})();

const nose: Part = {
  on: "head", root: [0, -4, 38],
  form: { solid: join(1.2, ball([0, -4.4, 39.6], 4.9, 2.9, 2.8), ball([0, -2.6, 39.8], 2.2, 2.4, 2.2)), from: [-8, -10, 34], to: [8, 3, 46], fine: 0.95, paint: plain(C.nose) },
  stuff: HORN,
  // It wrinkles when something tickles.
  moves: ({ g }) => {
    const at = tickles(g);
    return { at: [0, -1 * at + (g.still ? 0 : 0.5 * at * sin(g.t * 29)) - 0.4 * g.mouth, 0], size: 1 + 0.06 * at };
  },
};

/** Three long whiskers on each pad: they swing after whatever its head does, and tremble when they tickle. */
const whiskers: Part = {
  on: "head", both: true, root: [9.4, 3, 35], loose: [4.6, 0.1],
  form: {
    solid: join(0, ...[-1, 0, 1].map((k): Solid => rope([[9 + abs(k) * 0.6, 3 + k * 1.9, 35.6, 0.95], [17, 2 + k * 3.4, 34.6, 0.8], [25.4 - abs(k) * 1.4, 3.6 + k * 5, 32, 0.55]], 0.6))),
    from: [5, -6, 28], to: [30, 13, 40], fine: 0.62, paint: plain("#F6F4EE"),
    gives: (x) => soft(x, 9, 25),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.3 },
  bend: ({ g }, side) => {
    const tremble = g.still ? 0 : tickles(g) * sin(g.t * 47 + side);
    return [0.3 * tremble, 0.1 * tremble, 0.26 * g.lag - 0.12 * g.happy + 0.12 * tremble + 0.2 * g.twitch(side)];
  },
};

// ── Body ─────────────────────────────────────────────────────────────────────

const trunk = blown(profile([-10, 11], [-4, 17], [6, 22], [18, 26.4], [30, 29], [40, 28], [47, 22], [50.6, 13]), -10, 50.6, (y) => 0.86 + 0.08 * soft(y, 10, 40), 2.1, (y) => 2.4 * soft(y, 2, 34));
// The two flippers it sits on: flat on the ground, out to either side and a little to the front.
const fluke = (() => {
  const one = limb([12, 47.4, 4], [31.5, 48.8, 15], 7.4, 5);
  return both((x, y, z) => one(x, 48.6 + (y - 48.6) * 2.1, z) * 0.55);
})();
const body = join(4, trunk, fluke);
/** Where its belly is pale: a patch with a soft edge, as every monk seal has its own. */
const patch = ball([0, 29, 22], 17.5, 22, 15);

const bodyPart: Part = {
  on: "body", root: [0, 6, 0], loose: [2.7, 0.24],
  form: {
    solid: body, from: [-41, -16, -32], to: [41, 56, 36], fine: 2.5,
    paint: (() => {
      const base = fading(-12, 50, C.bodyTop, C.bodyBottom);
      const [pale, deep] = [rgb(C.belly), rgb(C.mark)];
      return (x, y, z, nx, ny, nz): Rgb => {
        const c = mixed(base(x, y, z, nx, ny, nz), deep, 0.35 * soft(-z, -4, 24));
        return mixed(c, pale, soft(patch(x, y, z), 3.4, -3.4) * soft(z, 4, 16));
      };
    })(),
    // Its belly comes after its chest.
    gives: (_x, y) => soft(y, 8, 50),
  },
  stuff: WET,
};

/** A flipper: a flat paddle that hangs from its shoulder, broad side out. */
const flipper: Part = (() => {
  const round = rope([[0, 0, 0, 5.4], [1.6, 10, 0.6, 6.6], [1.4, 20, 1.4, 5.8], [0.4, 26.5, 2, 3.4]], 3);
  const solid: Solid = (x, y, z) => round(x, y, z * 2.2) * 0.5;
  return {
    on: "limb", both: true, root: [0, 2, 0],
    form: { solid, from: [-10, -9, -7], to: [12, 34, 8], fine: 1.45, paint: fading(-4, 28, C.wing, C.wingTip), gives: (_x, y) => Math.max(0, y / 27) ** 1.3 },
    stuff: WET,
    bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.26 * g.lag - 0.3 * a.fore, 0, 0.2 * Math.min(1, a.raise) + 0.3 * a.wave]; },
  };
})();

// ── Its ball ─────────────────────────────────────────────────────────────────

const toy: Part = {
  on: "body", root: [0, 0, 0],
  form: {
    solid: ball([0, 0, 0], SEAL_BALL), from: [-12, -12, -12], to: [12, 12, 12], fine: 1.5,
    // Six gores from pole to pole.
    paint: (() => {
      const all = SEAL_STRIPES.map((hex) => rgb(hex));
      return (x, _y, z) => all[Math.floor(((atan2(z, x) / (2 * PI) + 1) % 1) * 6) % 6];
    })(),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.75 },
  moves: (p) => {
    const { g } = p;
    const there = ballThere(g);
    if (there < 0.02) return null;
    const u = Math.max(0, Math.min(1, g.own));
    const [y, z] = ballAt(u);
    // On its nose it goes where the nose goes, and it never stops turning.
    return { at: [0, y + p.headDy * onNose(u), z], turn: [0.5 + u * 9, u * 14, 0.4], size: 0.4 + 0.6 * there };
  },
};

const up = (a: Arm, out: number): Arm => ({ raise: a.raise + 0.55 * out, wave: a.wave, fore: a.fore });

export const seal: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-40, -45, -36], to: [40, 21, 45], fine: 2.4, paint: headPaint }, stuff: WET },
    nose, whiskers, bodyPart, flipper, toy,
  ],
  head,
  eye: eyeOf(C, { x: 14.4, y: -13, r: 9.4, tall: 1.04, sunk: 0.3, ahead: 0.72 }, C.headBottom),
  mouth: mouthOf(C, { y: 6.4, wide: 4.4, tall: 5.4 }),
  cheeks: { x: 24, y: -1, r: 6.4, color: rgb(C.blush) },
  collar: { y: 15.5, r: 21, deep: 0.92 },
  // What it wears round its neck lies on its blubber, where it is seen.
  throat: { y: 21 },
  shoulder: [23.5, 9, 5],
  folds: 0.75,
  foot: [0, 0, 0],
  headBall: [0, -12, 0, 30],
  bodyBall: [0, 27, 0, 25],
  // A bound: long as it leaves the ground, broad and low as its belly comes down, with both flippers out.
  bears: (p) => {
    const [, , gives, out] = bound(p.g);
    // With its ball on its nose its head is right back, and its nose under the ball.
    const back = ballThere(p.g) * onNose(Math.max(0, p.g.own));
    if (gives === 0 && out === 0 && back === 0) return p;
    return { ...p, pitch: p.pitch - 0.55 * back, sx: p.sx * (1 + 0.09 * gives), sy: p.sy * (1 - 0.11 * gives), arms: [up(p.arms[0], out), up(p.arms[1], out)] };
  },
};
