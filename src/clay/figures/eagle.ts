// The eagle, in the round.

import { eagle as flat } from "../../baykus/birds";
import { fading, mixed, plain, rgb, soft, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { profile, sheet } from "../relief";
import { ball, blown, both, front, join, rope, type Solid } from "../solids";
import { DOWN, eyeOf, talons, wing } from "./common";
import { fanTail, hackles, hook, ridge } from "./hawk";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// ── Head ─────────────────────────────────────────────────────────────────────

// A heavy white head; the bone of its brow stands out over each eye, and the dark ridge lies on that.
const dome = blown(
  profile([-44.8, 8], [-43.4, 18], [-39.5, 26], [-33, 31.6], [-25, 34.8], [-16, 36], [-8, 34.8], [-1, 31.4], [5, 25.4], [10, 15.5], [13.3, 7]),
  -44.8, 13.3, (y) => 0.95 + 0.3 * soft(y, -8, 13), 2.1, (y) => 2 + 3 * soft(y, -14, 12),
);
const EYE = { x: 14.6, y: -16, r: 10 };
const shelf = (side: number): Solid => rope(([[4.6, -24.6, 3], [14.8, -28.6, 4.2], [26, -28, 3.4]] as const).map(([x, y, r]) => [side * x, y, front(dome, x, y) - 0.6, r] as const), 3);
const skull = join(5, dome, shelf(1), shelf(-1));
const BEAK_Y = -8.2;

const head: Part = {
  on: "head",
  form: {
    // What is inside its neck feathers nobody sees.
    solid: skull, under: (x, y, z) => Math.max(-3 - y, out(x, z) - bell(y) + 5), from: [-40, -49, -38], to: [40, 17, 44], fine: 2.6,
    paint: (() => {
      const base = fading(-46, 12, C.headTop, C.headBottom);
      const shade = rgb("#B9C4DC");
      // White has no shade of its own: what looks down is a little blue, as snow is.
      return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), shade, 0.55 * soft(ny, 0.15, 0.85));
    })(),
  },
  stuff: { ...DOWN, size: 7.4, depth: 0.5 },
};

// ── Its neck: white feathers in three rows, each over the next, all the way round ─────────────────────

/** How far round a place is from the front (rad), and how far out from the middle of the neck. */
const NECK_Z = 1;
const NECK_DEEP = 0.84;
const round = (x: number, z: number): number => Math.atan2(x, z - NECK_Z);
const out = (x: number, z: number): number => { const d = (z - NECK_Z) / NECK_DEEP; return Math.sqrt(x * x + d * d); };
const bell = profile([-12, 26], [-6, 31.6], [0, 35.4], [8, 37.8], [16, 38.2], [24, 37], [30, 34.6]);
const THICK = 3.6;

interface Row {
  /** How far out of the bell it lies, and where it begins. */
  off: number; top: number;
  /** Where its points end: at its sides and its back, how much lower in front; how deep it is cut between them, how many there are, and how far round they are moved. */
  low: number; front: number; notch: number; points: number; shift: number;
}
const ROWS: readonly Row[] = [
  { off: 0, top: -11, low: 8.5, front: 6.5, notch: 8.5, points: 10, shift: 0 },
  { off: -2.6, top: -6, low: 17.5, front: 8.5, notch: 9, points: 10, shift: 0.5 },
];
/** Where each row ends at a place round the neck: pointed at its tips, round between them. Looked up: it is asked very often. */
const HEMS = ROWS.map((r) => Float32Array.from({ length: 721 }, (_, i) => {
  const turn = (i / 720) * 2 * Math.PI - Math.PI;
  return r.low + r.front * (0.5 + 0.5 * Math.cos(turn)) ** 1.6 - r.notch * Math.abs(Math.sin((r.points * turn) / 2 + r.shift * Math.PI));
}));
const hem = (i: number, turn: number): number => {
  const at = ((turn + Math.PI) / (2 * Math.PI)) * 720;
  const k = Math.max(0, Math.min(719, Math.floor(at)));
  return HEMS[i][k] + (HEMS[i][k + 1] - HEMS[i][k]) * (at - k);
};
/** One row: a shell of the bell, from where it begins down to its hem. */
const row = (i: number, far: number, turn: number, y: number): number => {
  const r = ROWS[i];
  const shell = (Math.abs(far - bell(y) - r.off) - THICK / 2) * NECK_DEEP;
  return meet3(shell, 0.55 * (y - hem(i, turn)), r.top - y);
};
/** Only where all three are, with a soft edge. */
const meet3 = (a: number, b: number, c: number): number => {
  const soften = (d: number, e: number): number => { const h = Math.max(1.3 - Math.abs(d - e), 0) / 1.3; return Math.max(d, e) + (h * h * 1.3) / 4; };
  return soften(soften(a, b), c);
};
/** Which row is nearest at a place, and how near. */
const nearest = (x: number, y: number, z: number): [which: number, d: number] => {
  const [far, turn] = [out(x, z), round(x, z)];
  let [which, d] = [0, row(0, far, turn, y)];
  for (let i = 1; i < ROWS.length; i++) { const e = row(i, far, turn, y); if (e < d) [which, d] = [i, e]; }
  return [which, d];
};
const ruff: Part = {
  on: "head", root: [0, -2, NECK_Z], loose: [3, 0.3],
  form: {
    solid: (x, y, z) => nearest(x, y, z)[1], from: [-45, -15, -40], to: [45, 31, 42], fine: 1.8,
    // What lies against the body nobody sees, nor what is inside the head (with room to bristle).
    under: (x, y, z) => Math.min(out(x, z) - bell(y) - ROWS[1].off + THICK / 2 - 1, skull(x, y, z) + 2.5),
    paint: (() => {
      const [white, pale, shade] = [rgb(C.headTop), rgb(C.headBottom), rgb("#B4C0DA")];
      return (x, y, z) => {
        const [i] = nearest(x, y, z);
        // Each row is white at its tips and in the shade of the row above it where it comes out from under that.
        const tip = soft(y - hem(i, round(x, z)), -10, -2);
        const shaded = i === 0 ? 0 : soft(y - hem(i - 1, round(x, z)), 9, 0);
        return mixed(mixed(pale, white, tip), shade, 0.32 * shaded + 0.1 * i);
      };
    })(),
    gives: (_x, y) => unit((y - 2) / 24),
  },
  stuff: { ...DOWN, size: 6.5, depth: 0.32 },
  bend: ({ g }) => [0.2 * g.lag, 0, 0],
  // It stands out when it bristles.
  moves: ({ g }) => ({ size: [1 + 0.06 * g.puff, 1 + 0.03 * g.puff, 1 + 0.06 * g.puff], about: [0, -8, NECK_Z] }),
};

// ── Body ─────────────────────────────────────────────────────────────────────

// Broad shoulders and a deep breast over two feathered legs.
const trunk = blown(
  profile([-12, 16], [-8, 22], [-2, 28.4], [6, 33.4], [14, 35.7], [22, 36], [30, 34.8], [38, 31.2], [44, 26], [48.4, 19], [50.4, 12]),
  -12, 50.4, (y) => 0.72 + 0.16 * soft(y, 2, 30), 2.1, (y) => -3 + 5 * soft(y, 2, 32),
);
const thighs = both(ball([11.4, 42.4, 13.5], 10.2, 8.2, 11));
const torso = join(4, trunk, thighs);
/** The tips of its breast feathers: small bows in rows. */
const TIPS: readonly (readonly [y: number, xs: readonly number[]])[] = [[28.6, [-8.6, 0, 8.6]], [35.4, [-12.9, -4.3, 4.3, 12.9]], [41.6, [-8.4, 0, 8.4]]];
const tips = (x: number, y: number): number => {
  let best = 9;
  for (const [at, xs] of TIPS) {
    if (Math.abs(y - at) > 6) continue;
    for (const bx of xs) {
      const dx = Math.max(-3.1, Math.min(3.1, x - bx));
      const [u, v] = [x - bx - dx, y - at - 1.5 + 0.3 * dx * dx];
      best = Math.min(best, Math.sqrt(u * u + v * v) - 1);
    }
  }
  return best;
};
const marks: Part = {
  on: "body",
  form: { solid: sheet(torso, tips, 0.7, false, 2), under: torso, from: [-20, 23, 14], to: [20, 48, 38], fine: 1.2, paint: plain(C.bellyMark) },
  stuff: { ...DOWN, size: 5, depth: 0.2 },
};
const body: Part = {
  on: "body",
  form: {
    solid: torso, from: [-41, -16, -36], to: [41, 55, 38], fine: 3,
    paint: (() => {
      const base = fading(-12, 50, C.bodyTop, C.bodyBottom);
      const [belly, legs] = [rgb(C.belly), rgb(C.bodyBottom)];
      // A little paler down its front, and its legs paler again.
      return (x, y, z, nx, ny, nz) => mixed(mixed(base(x, y, z, nx, ny, nz), belly, 0.6 * soft(nz, 0.2, 0.8) * soft(y, 10, 26)), legs, soft(-thighs(x, y, z), -2.5, 0.5));
    })(),
  },
  stuff: { ...DOWN, size: 7.8, depth: 0.5 },
};

const tail = fanTail([0, 35, -24.5], (() => {
  const [white, root] = [rgb(C.headTop), rgb(C.inner)];
  return (along) => mixed(root, white, soft(along, 0.1, 0.6));
})(), { long: 23, wide: 4.9 });

// Broad wings, dark above with a pale edge to every feather; a little lighter below.
const wings = wing((() => {
  const [dark, mid, pale, under] = [rgb(C.wing), rgb(C.wingTip), rgb(C.wingEdge), rgb(C.bodyBottom)];
  return ({ row, which, along, across, under: below }): Rgb => {
    const above = row === 2 ? dark : row === 1 ? mixed(mixed(dark, mid, 0.8 * along), pale, 0.7 * soft(along, 0.76, 0.93)) : mixed(mixed(dark, mid, 0.2 + 0.4 * along), pale, 0.4 * soft(along, 0.94, 0.99));
    // Below, its front edge and the edge of every feather are dark: what shows of it while it is folded.
    const lead = Math.max(soft(which, 0.22, 0.1), 0.9 * soft(across, 0.28, 0.58));
    const lower = row === 2 ? mid : mixed(row === 1 ? mixed(under, pale, 0.3 + 0.45 * soft(along, 0.7, 0.9)) : mixed(mixed(under, pale, 0.2), dark, 0.8 * soft(along, 0.86, 0.95)), dark, lead);
    return mixed(above, lower, below);
  };
})(), { long: 36, wide: 6.5, shuts: 0.78, grows: 0.2 });

export const eagle: Figure = {
  parts: [
    body, marks, tail, wings, talons(C, { long: 10, thick: 3.3, spread: 6.6 }),
    head, ruff, ridge(skull, EYE, C.mark, 3.9), hackles([0, -45.2, -6], fading(-60, -46, C.headTop, C.headBottom), 0.35),
    ...hook(C, 1.24, BEAK_Y, front(skull, 0, BEAK_Y)),
  ],
  head: skull,
  // Shut, it is one pale grey, with a dark line.
  eye: { ...eyeOf(C, { ...EYE, tilt: 0.12, sunk: 0.26, ahead: 0.5 }), face: rgb(C.lid) },
  collar: { y: 9.5, r: 40, deep: NECK_DEEP, z: NECK_Z },
  shoulder: [32, 9, 0],
  foot: [11.4, 0, 14],
  headBall: [0, -15, 2, 31],
  bodyBall: [0, 24, 1, 30],
};
