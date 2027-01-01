// The honey bee, in the round.

import { aloft, bee as flat, buzzes, dipperThere, flutter } from "../../baykus/meadow";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { profile } from "../relief";
import { ball, blown, join, limb, ring, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { arm, eyeOf, FUR, mouthOf, PLUSH } from "./common";

const C = flat.colors;
const { sin, abs } = Math;
/** A wing: glass with the light in it. */
const WING: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.9, clear: 0.62 };
/** What a wing is while it is too fast to see: hardly there, and bright. */
const BLUR: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.3, clear: 0.3, glows: 0.7 };

// ── Head ─────────────────────────────────────────────────────────────────────

const head = blown(profile([-40, 8], [-38.4, 17], [-33, 25.6], [-24.6, 30.8], [-14, 33], [-4, 31.6], [4, 26], [10, 17], [14, 7]), -40, 14, 0.9, 2.05);
const headPaint: Paint = (() => {
  const base = fading(-42, 14, C.headTop, C.headBottom);
  const pale = rgb(C.belly);
  return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), pale, 0.55 * soft(-Math.hypot(x * 0.8, y + 5), -22, -8) * soft(z, 8, 22));
})();

/** A feeler: a thin stalk with a bead at its end. It swings by its weight, and says how the bee is. */
const FEELER: V3 = [8, -36, 9];
const feeler: Part = {
  on: "head", both: true, root: FEELER, loose: [3.3, 0.1],
  form: {
    solid: join(0.8, rope([[FEELER[0], FEELER[1] + 3, FEELER[2], 1.5], [8.4, -46, 11, 1.25], [12.4, -54.6, 12.4, 1.15]], 1), ball([13.6, -56.4, 12.6], 3.1)),
    from: [3, -63, 4], to: [20, -30, 19], fine: 0.85,
    paint: (() => { const [stalk, bead] = [rgb(C.feet), rgb(C.wing)]; return (_x, y): Rgb => mixed(stalk, bead, soft(-y, 52, 55)); })(),
    gives: (_x, y) => soft(-y, 36, 56),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.45 },
  bend: ({ g }, side) => [0.4 * g.down - 0.25 * g.up + 0.5 * g.lag, 0, 0.2 * g.up - 0.5 * g.down - 0.6 * g.twitch(side) - g.quiver * side],
};

// ── Body ─────────────────────────────────────────────────────────────────────

const WAIST: V3 = [0, 8, 0];
const trunk = blown(profile([-4, 9], [2, 15.6], [11, 21], [21, 22.6], [31, 19.6], [40, 12.6], [46, 5], [48, 2]), -4, 48, 0.96, 2.05, (y) => -0.12 * (y - 8));
const bodyPart: Part = {
  on: "body", root: WAIST, loose: [3.1, 0.22],
  form: {
    solid: trunk, from: [-27, -9, -30], to: [27, 53, 27], fine: 2.2,
    // Amber and brown, by turns; its end is the darkest.
    paint: (() => {
      const [amber, deep, brown, end] = [rgb(C.bodyTop), rgb(C.bodyBottom), rgb(C.mark), rgb("#3E2810")];
      return (_x, y): Rgb => {
        const band = soft(y, 13.4, 15) * (1 - soft(y, 24, 25.6)) + soft(y, 30, 31.6) * (1 - soft(y, 38.6, 40.2));
        return mixed(mixed(mixed(amber, deep, soft(y, 0, 44)), brown, band), end, soft(y, 43.6, 46));
      };
    })(),
    gives: (_x, y) => soft(y, 12, 48),
  },
  stuff: { ...FUR, size: 0.8, depth: 0.22 },
  // It wags what it has for a tail: that is how it tells the others.
  bend: ({ g }) => [0.3 * g.lag, 1.1 * g.wag, 0.5 * g.wag],
};

/** The fur at its neck. */
const ruff: Part = {
  on: "body",
  form: { solid: join(2, ring([0, 6.4, 0], 14.6, 6.6, "y", 5.4), ball([0, 8, 12], 9, 5.6, 6)), from: [-25, -3, -25], to: [25, 18, 25], fine: 2, paint: fading(0, 14, "#FFFFFF", C.light) },
  stuff: { ...FUR, size: 0.7, depth: 0.5 },
};

/** Two legs a side, which hang and come after it. */
const legs: Part = {
  on: "body", both: true, root: [8, 27, 6], loose: [3.6, 0.12],
  form: {
    solid: join(0, ...[[8, 12], [-4, 14]].map(([z, x]): Solid => join(0.8, rope([[x - 4, 26, z, 2.1], [x, 40, z + 1.6, 1.7], [x + 0.6, 50, z + 2.4, 1.5]], 1), ball([x + 1.2, 51.4, z + 4, ], 2.5, 1.9, 3)))),
    from: [3, 21, -10], to: [20, 56, 20], fine: 1.05, paint: fading(26, 52, C.wing, C.feet),
    gives: (_x, y) => soft(y, 28, 52),
  },
  stuff: PLUSH,
  bend: ({ g }) => [0.5 * g.lag + 0.4 * abs(g.pace), 0, -0.3 * g.pace],
};

// ── Wings ────────────────────────────────────────────────────────────────────

const WING_AT: V3 = [8, 4, -12];
/** A long wing and a short one behind it, out to our right and a little up: thin, and no thinner than its mesh can be. */
const blade = (to: V3, wide: number, at: number): Solid => {
  const [dx, dy] = [to[0] - WING_AT[0], to[1] - WING_AT[1]];
  const long = Math.hypot(dx, dy);
  const [ux, uy] = [dx / long, dy / long];
  const lens = ball([long * 0.54, 0, 0], long * 0.5, wide, 1.5);
  return (x, y, z) => { const [px, py] = [x - WING_AT[0], y - WING_AT[1]]; return lens(px * ux + py * uy, -px * uy + py * ux, z - at); };
};
const wingSolid = join(0.6, blade([40, -12, 0], 8.6, -12.5), blade([32, 9, 0], 6.6, -15));
const wing: Part = {
  on: "body", both: true, root: WING_AT,
  form: { solid: wingSolid, from: [2, -26, -21], to: [46, 20, -7], fine: 0.95, paint: (() => { const [a, b] = [rgb("#FFFFFF"), rgb(C.inner)]; return (x): Rgb => mixed(b, a, soft(x, 8, 40)); })() },
  stuff: WING,
  // Folded, they lie back along its sides; in the air one of them shows now and then, where it happens to be.
  moves: ({ g }, side) => {
    const goes = buzzes(g);
    const fly = Math.min(1, goes);
    const at = (flutter(g, side) - 0.5) * (0.9 + 0.3 * (goes - 1));
    return { about: WING_AT, turn: [0.1 * g.lag, -1.15 * (1 - fly) - 0.16 * fly, 0.42 * (1 - fly) + fly * (at - 0.1)] };
  },
  shows: ({ g }, side) => { const fly = Math.min(1, buzzes(g)); return 1 - fly * (0.45 + 0.4 * flutter(g, side + 5)); },
};
/** All the places a wing is in while it beats: a wedge of light. */
const fan: Part = {
  on: "body", both: true, root: WING_AT,
  form: {
    solid: (() => { const s = ball([25, -2, -13.5], 19.6, 15, 2.7); const root = limb([WING_AT[0], WING_AT[1], -13.5], [25, -2, -13.5], 2.6, 12); return join(3, s, root); })(),
    from: [1, -22, -21], to: [49, 18, -6], fine: 1.6, paint: plain("#F4FBFF"),
  },
  stuff: BLUR,
  moves: ({ g }) => (aloft(g) < 0.03 ? null : { about: WING_AT, turn: [0, -0.16, -0.06], size: [1, 1 + 0.16 * (buzzes(g) - 1), 1] }),
  shows: ({ g }, side) => Math.min(1, buzzes(g)) * (0.28 + 0.12 * buzzes(g) + 0.1 * flutter(g, side + 11)),
};

// ── What it holds ────────────────────────────────────────────────────────────

/** Its honey dipper, in its right hand: a wooden handle, and a grooved head with honey on it. */
const dipper: Part = {
  on: "limb", root: [1.4, 15, 4],
  form: {
    solid: join(0.5, limb([1.4, 13, 4], [1.4, 23.5, 4.6], 0.95), ...[24, 26.4, 28.8].map((y, i) => ball([1.4, y, 4.7], i === 1 ? 3.5 : 2.8, 1.25, i === 1 ? 3.5 : 2.8)), ball([1.4, 31, 4.8], 1.3, 2, 1.3)),
    from: [-4, 10, -1], to: [7, 35, 10], fine: 0.8,
    paint: (() => { const [wood, gold, light] = [rgb("#B98450"), rgb("#F2A01E"), rgb("#FFD873")]; return (_x, y, _z, _nx, ny): Rgb => (y < 23 ? wood : mixed(gold, light, soft(-ny, 0.2, 0.9))); })(),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.85 },
  moves: ({ g }) => { const there = dipperThere(g); return there < 0.02 ? null : { about: [1.4, 15, 4], size: 0.4 + 0.6 * there }; },
};

export const bee: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-37, -45, -34], to: [37, 18, 34], fine: 2.4, paint: headPaint }, stuff: { ...FUR, size: 0.8, depth: 0.2 } },
    feeler, bodyPart, ruff, legs, arm(C, { long: 15, thick: 3.3, paw: 3.5, sock: C.feet, from: 0.7 }), dipper, wing, fan,
  ],
  head,
  eye: eyeOf(C, { x: 13, y: -12.4, r: 8.6, tall: 1.06, sunk: 0.28, ahead: 0.6 }, C.headBottom),
  mouth: { ...mouthOf(C, { y: 2.6, wide: 3.6, tall: 4.6 }), two: 0 },
  cheeks: { x: 21.5, y: -1.5, r: 5.8, color: rgb(C.blush) },
  collar: { y: 14.5, r: 19, deep: 0.95, thick: 1.7 },
  shoulder: [17.5, 9.5, 8],
  foot: [0, 0, 0],
  headBall: [0, -12, 0, 28],
  bodyBall: [0, 24, 0, 19],
  // In the air it is never quite where it was: a little to one side, and back.
  bears: (p) => {
    const { g } = p;
    const fly = aloft(g);
    return fly < 0.02 || g.still ? p : { ...p, aside: p.aside + 1.5 * fly * g.live * sin(g.t * 0.9 + 0.6 * sin(g.t * 0.37)) };
  },
};
