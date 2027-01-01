// The hawk, in the round; and what it has in common with the eagle.

import { hawk as flat } from "../../baykus/birds";
import type { Palette } from "../../baykus/cast";
import { shape, sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, within, type Paint, type Rgb } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, front, join, rope, turn, type Solid, type V3 } from "../solids";
import { CLAY, DOWN, eyeOf, HORN, plume, QUILL, talons, wing } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

// ── Birds of prey ────────────────────────────────────────────────────────────

/**
 * A raptor's beak on a face that is `z` forward at `y`: a wax-yellow root, a heavy curve, and a tip that hooks over the
 * lower half. `k` is its size.
 */
export function hook(C: Palette, k: number, y: number, z: number): Part[] {
  const at = (dy: number, dz: number, r: number): [number, number, number, number] => [0, y + dy * k, z + dz * k, r * k];
  // Higher than it is wide, as a blade is.
  const slim = (s: Solid): Solid => (a, b, c) => s(a * 1.08, b, c);
  const upper = slim(rope([at(0, -2.4, 6.5), at(0.9, 4.4, 5.9), at(4.6, 9.2, 4.5), at(10, 10.8, 2.9), at(14.8, 9, 1.1)], 3 * k));
  const lower = slim(rope([at(6, -1.6, 4.6), at(8.8, 4.2, 3.7), at(11, 7.4, 1.7)], 2 * k));
  const cere = rgb(C.nose);
  const horn = fading(y + 1 * k, y + 15 * k, C.beak, C.beakDark);
  const nostril = (x: number, py: number, pz: number): number => Math.hypot(Math.abs(x) - 2.9 * k, py - (y - 2.5 * k), pz - (z + 3.2 * k)) - 1.15 * k;
  const top: Part = {
    on: "head", root: [0, y + 2 * k, z - 2 * k],
    form: {
      solid: upper, from: [-8 * k - 2, y - 7 * k - 3, z - 9 * k - 2], to: [8 * k + 2, y + 16 * k + 3, z + 14 * k + 3], fine: 1.05 * Math.max(1, k) ** 1.7,
      paint: (x, py, pz, nx, ny, nz) => {
        // The wax lies round its root and a little way along its ridge.
        const c = mixed(cere, horn(x, py, pz, nx, ny, nz), soft(py - y + 0.45 * (pz - z), 1.9 * k, 3.1 * k));
        return mixed(c, rgb(C.line), 0.85 * soft(-nostril(x, py, pz), -0.45, 0.25));
      },
    },
    stuff: HORN,
    moves: ({ g }) => ({ turn: [-0.2 * g.mouth, 0, 0] }),
  };
  const low: Part = {
    on: "head",
    form: { solid: lower, from: [-6 * k - 2, y + 1 * k - 3, z - 7 * k - 2], to: [6 * k + 2, y + 13 * k + 3, z + 10 * k + 3], fine: 1.05 * Math.max(1, k) ** 1.7, paint: fading(y + 4 * k, y + 12 * k, C.beak, C.beakDark) },
    stuff: HORN,
    moves: ({ g }) => ({ turn: [0.8 * g.mouth, 0, 0], about: [0, y + 4 * k, z - 3 * k] }),
  };
  /** What is in an open beak. */
  const maw: Part = {
    on: "head",
    form: { solid: ball([0, y + 6.6 * k, z + 1.4 * k], 4.2 * k, 3.6 * k, 3.2 * k), from: [-7 * k, y + 1 * k, z - 4 * k], to: [7 * k, y + 12 * k, z + 7 * k], fine: 1, paint: plain(C.mouth) },
    stuff: CLAY,
    moves: ({ g }) => (g.mouth > 0.04 ? { at: [0, 2.4 * k * g.mouth, 0.5], size: 0.7 + 0.5 * g.mouth, about: [0, y + 6 * k, z + 1 * k] } : null),
  };
  return [low, maw, top];
}

/** How far a keen brow is turned down towards the beak when nothing is the matter. */
const KEEN = 0.24;

/**
 * A raptor's brow: a ridge over the eye that lies on the face. Keen at rest, a frown when stern, raised with joy or
 * surprise, worried when sad, flat asleep.
 */
export function ridge(skull: Solid, { x, y, r }: { x: number; y: number; r: number }, color: string, thick: number): Part {
  const base = y - r - 1.2;
  const [outer, inner] = [base - KEEN * r * 0.42, base + KEEN * r * 0.95];
  const on = (px: number, py: number, out: number, w: number): [number, number, number, number] => [px, py, front(skull, px, py) + out, w];
  const solid = rope([on(x - 0.95 * r, inner, 1.5, thick * 0.6), on(x + 0.05 * r, outer - thick * 0.2, 2.4, thick * 0.84), on(x + 0.9 * r, outer - 0.2, 1.5, thick * 0.66), on(x + r + 4.2, outer + 1.8, 0.6, thick * 0.42)], thick);
  return {
    on: "head", both: true, root: [x, y, front(skull, x, y)],
    form: { solid, from: [x - r - 6, base - 9, front(skull, x + r + 4, outer) - 6], to: [x + r + 9, base + 9, front(skull, x - r, inner) + 8], fine: 1.1, paint: plain(color) },
    stuff: CLAY,
    moves: ({ g }) => {
      const tilt = (KEEN + 0.46 * g.slant) * (1 - 0.8 * g.happy) * (0.35 + 0.65 * Math.min(1, g.open)) - 0.24 * g.happy - 0.1 * g.down;
      const lift = r * (0.32 * g.surprise + 0.2 * g.happy + 0.08 * g.up - 0.1 * (1 - Math.min(1, g.open)));
      return { at: [0, -lift, 0], turn: [0, 0, KEEN - tilt] };
    },
  };
}

/**
 * Crown feathers: a raptor has no ears to move. They lie back along its head, `laid` (rad) from upright, and stand up when
 * it is alert; `rest` is how far they stand anyway. `at` is where the middle one grows.
 */
export function hackles(at: V3, paint: Paint, rest: number, long = 13, laid = 1.87): Part {
  const blades = [0, -1, 1, -2, 2].map((k): Solid => {
    const far = long * (k === 0 ? 1.15 : 1 - Math.abs(k) * 0.12);
    const from: [number, number] = [at[0] + k * 3.1, at[1] + 2 + Math.abs(k) * 0.7];
    return plume(from, [from[0] + Math.sin(k * 0.26) * (far - 1.2), from[1] - Math.cos(k * 0.26) * (far - 1.2)], 3.7, at[2] - Math.abs(k) * 1.1, 3.4, 0.3, 0.86);
  });
  const far = (x: number, y: number, z: number): number => Math.hypot(x - at[0], y - at[1], z - at[2]);
  return {
    on: "head", root: at, loose: [5, 0.45],
    // Cast as they lie at rest: what is put on its head has to know where they are.
    form: {
      solid: turn(join(0.5, ...blades), [-laid, 0, 0], at), from: [at[0] - 15, at[1] - 9, at[2] - long * 1.15 - 7], to: [at[0] + 15, at[1] + 10, at[2] + 10], fine: 1.25,
      paint: (x, y, z, nx, ny, nz) => paint(x, at[1] - far(x, y, z), z, nx, ny, nz), gives: (x, y, z) => unit(far(x, y, z) / long),
    },
    stuff: QUILL,
    bend: ({ g }) => [0.4 * g.lag, 1.5 * g.quiver, 0],
    moves: ({ g }) => {
      // Under a hat they lie flat, whatever it feels.
      const up = (rest + (1 - rest) * Math.min(1, g.up * 1.2 + Math.abs(g.flick) * 0.8)) * (1 - g.hat);
      return { turn: [(laid - 0.14) * up, 0, 0], size: [1, 1, 0.78 + 0.36 * up] };
    },
  };
}

/**
 * A tail of long feathers behind the body, a little spread, the middle one on top; it points `tilt` back from straight
 * down. `paint` is told how far along a feather a place is.
 */
export function fanTail(at: V3, paint: (along: number) => Rgb, { long, wide, tilt = 0.95, feathers = 5 }: { long: number; wide: number; tilt?: number; feathers?: number }): Part {
  const half = (feathers - 1) / 2;
  const hung = join(0.4, ...Array.from({ length: feathers }, (_, i): Solid => {
    const k = i - half;
    const far = long - Math.abs(k) * 1.5 - wide * 0.8;
    const from: [number, number] = [at[0] + k * 1.3, at[1]];
    const one = plume(from, [from[0] + Math.sin(k * 0.17) * far, from[1] + Math.cos(k * 0.17) * far], wide, at[2] + Math.abs(k) * 1.05, 3.3, 0.8, 0.7);
    // The outer ones fall away to either side, as a roof does: so it is something from the side as well.
    return turn(one, [0, -k * 0.34, 0], [from[0], at[1], at[2]]);
  }));
  const reach = long * Math.sin(0.17 * half) + wide + 4;
  return {
    on: "body", root: at, loose: [2.6, 0.3],
    form: {
      solid: turn(hung, [tilt, 0, 0], at), from: [at[0] - reach, at[1] - 6, at[2] - long - 5], to: [at[0] + reach, at[1] + long + 4, at[2] + 8], fine: 1.6,
      paint: (x, y, z) => paint(Math.hypot(x - at[0], y - at[1], z - at[2]) / long),
      gives: (x, y, z) => soft(Math.hypot(x - at[0], y - at[1], z - at[2]), 3, long),
    },
    stuff: QUILL,
    bend: ({ g }) => [0.25 * g.lag, 1.2 * g.wag, 0],
  };
}

/** So dark a bar is at that place along a feather, for bars at `where`. */
export const barred = (along: number, where: readonly number[], wide = 0.045): number => Math.max(...where.map((at) => soft(Math.abs(along - at), wide + 0.02, wide - 0.012)));

// ── The hawk ─────────────────────────────────────────────────────────────────

// A narrow head with a flat crown; its face stands nearly upright under the brow.
const skull = blown(
  profile([-42.4, 8], [-41, 17.5], [-37, 25], [-31, 29.8], [-23, 32.6], [-14, 33.2], [-6, 31.4], [1, 27.6], [7, 21], [12, 13], [15, 6]),
  -42.4, 15, (y) => 0.96 + 0.34 * soft(y, -8, 14), 2.1, (y) => 2 + 3.5 * soft(y, -14, 12),
);
const EYE = { x: 14, y: -15.6, r: 10.2 };
const LID = mixed(rgb(C.light), rgb(C.headBottom), 0.42);
const BEAK_Y = -6.4;

// The pale of its face: cheeks and throat, up to the middle of its eyes, and a dark stripe down from each of them.
const FACE = field(sym([0, -10], [6, -14], [14, -13.4], [23, -15.5], [30, -19], [31.8, -9], [28.6, 3], [19.5, 9.6], [8, 11.8], [0, 12.2]), 0.9);
const STRIPE = field(shape([9.6, -6.8], [16, -6.6], [20.6, -1.6], [19.6, 6.8, 1], [15.4, 4.8], [11, 0.6]), 0.5);
const face: Part = {
  on: "head",
  form: {
    solid: sheet(skull, FACE, 1.1), under: skull, from: [-35, -23, -3], to: [35, 17, 42], fine: 1.8,
    paint: (() => {
      const [pale, warm] = [rgb(C.light), rgb("#F3D3A4")];
      // Warmer towards its edge and under the beak, as the breast is.
      return (x, y) => mixed(pale, warm, 0.7 * soft(-FACE(x, y), -5.5, -0.5) + 0.3 * soft(y, 4, 15));
    })(),
  },
  stuff: { ...DOWN, size: 5, depth: 0.28 },
};
const masked = join(0, skull, face.form.solid);
const stripes: Part = {
  on: "head",
  form: { solid: sheet(masked, (x, y) => STRIPE(Math.abs(x), y), 0.8, false, 2), under: masked, from: [-26, -11, 16], to: [26, 13, 41], fine: 1.1, paint: plain(C.mark) },
  stuff: { ...DOWN, size: 4, depth: 0.2 },
};

const head: Part = {
  on: "head",
  form: {
    solid: skull, under: face.form.solid, from: [-37, -46, -36], to: [37, 19, 41], fine: 2.4,
    paint: (() => {
      const base = fading(-32, 14, C.headTop, C.headBottom);
      const nape = rgb(C.wingTip);
      // A little paler down its nape, where the feathers of its crown end.
      return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), nape, 0.3 * soft(-z, 8, 26) * soft(y, -30, -6));
    })(),
  },
  stuff: { ...DOWN, size: 7, depth: 0.45 },
};

const crest = hackles([0, -42.8, -6], fading(-57, -44, C.wingEdge, C.headTop), 0);

// A breast that stands out over two feathered legs; its shoulders are drawn in under the head.
const trunk = blown(
  profile([-12, 14], [-8, 19], [-2, 24.5], [6, 28.6], [14, 30.6], [22, 31], [30, 29.8], [38, 26.6], [44, 21.5], [48, 15], [49.6, 10]),
  -12, 49.6, (y) => 0.7 + 0.2 * soft(y, 2, 30), 2.1, (y) => -3.5 + 5.5 * soft(y, 2, 32),
);
const thighs = both(ball([10.5, 42, 13], 9.4, 8.2, 10.6));
const BREAST = field(sym([0, -4], [14, 0], [22.5, 14], [21, 30], [13.5, 41], [6, 45.6], [0, 46.6]), 0.9);
/** Its bars: short, a little bowed, in rows that take turns. */
const BARS: readonly (readonly [y: number, xs: readonly number[]])[] = [[12, [-9, 0, 9]], [19, [-13.4, -4.5, 4.5, 13.4]], [26, [-9, 0, 9]], [33, [-12.6, -4.3, 4.3, 12.6]], [39.6, [-7.6, 0, 7.6]]];
const bars = (x: number, y: number): number => {
  let best = 9;
  for (const [at, xs] of BARS) {
    if (Math.abs(y - at) > 6) continue;
    for (const bx of xs) {
      const dx = x - bx;
      const [u, v] = [Math.max(Math.abs(dx) - 2, 0), y - at - 0.08 * dx * dx + 0.4];
      best = Math.min(best, Math.sqrt(u * u + v * v) - 1.3);
    }
  }
  return best;
};
const bib: Part = {
  on: "body",
  form: { solid: sheet(trunk, BREAST, 1.3), under: trunk, from: [-27, -8, 4], to: [27, 50, 36], fine: 2, paint: fading(2, 46, C.belly, "#F1D5A6") },
  stuff: { ...DOWN, size: 6.4, depth: 0.42 },
};
const chest = join(0, trunk, bib.form.solid);
const marks: Part = {
  on: "body",
  form: { solid: sheet(chest, bars, 0.7, false, 2), under: chest, from: [-20, 7, 12], to: [20, 45, 37], fine: 1.2, paint: fading(8, 44, C.bellyMark, "#B5643A") },
  stuff: { ...DOWN, size: 5, depth: 0.2 },
};
const body: Part = {
  on: "body",
  form: {
    solid: join(4, trunk, thighs), under: bib.form.solid, from: [-36, -16, -32], to: [36, 54, 34], fine: 2.7,
    paint: within(fading(-12, 50, C.bodyTop, C.bodyBottom), (x, y, z) => thighs(x, y, z) - 1.2, fading(34, 50, C.wingEdge, "#B9733F"), 3),
  },
  stuff: { ...DOWN, size: 7.4, depth: 0.5 },
};

const tail = fanTail([0, 34, -21], (() => {
  const [own, dark, pale] = [rgb(C.wingTip), rgb(C.mark), rgb(C.wingEdge)];
  return (along) => mixed(mixed(own, dark, 0.85 * barred(along, [0.56, 0.78])), pale, 0.8 * soft(along, 0.9, 0.97));
})(), { long: 25, wide: 4.3 });

// Long wings: folded, they reach the tail. Dark above with bars on the long feathers; pale below, barred like its breast.
const wings = wing((() => {
  const [dark, mid, tan, cream, bar, deep] = [rgb(C.wing), rgb(C.wingTip), rgb(C.wingEdge), rgb("#F6E2BE"), rgb(C.bellyMark), rgb(C.mark)];
  return ({ row, which, along, across, under }) => {
    const striped = barred(along, [0.5, 0.68, 0.85]);
    const above = row === 2 ? dark : row === 1 ? mixed(mixed(dark, mid, 0.8 * along), tan, 0.75 * soft(along, 0.72, 0.92)) : mixed(mixed(mixed(dark, mid, 0.35 + 0.5 * along), deep, 0.8 * striped), tan, 0.5 * soft(along, 0.93, 0.99));
    // Below, its front edge is dark and so are its tips: what shows of it while it is folded.
    const lead = soft(which, 0.22, 0.1);
    // Each feather is dark along the edge that the next one leaves free: that is all that shows of it from behind.
    const edge = 0.92 * soft(across, 0.28, 0.58);
    const below = row === 2 ? mixed(tan, mid, 0.55) : row === 1 ? mixed(mixed(mixed(cream, bar, 0.55 * soft(along, 0.7, 0.9)), mid, lead), mid, edge) : mixed(mixed(mixed(mixed(cream, bar, 0.8 * striped), deep, 0.85 * soft(along, 0.88, 0.95)), mid, 0.9 * lead), deep, edge);
    return mixed(above, below, under);
  };
})(), { long: 40, wide: 5.7 });

export const hawk: Figure = {
  parts: [
    body, bib, marks, tail, wings, talons(C, { long: 9, spread: 6 }),
    head, face, stripes, ridge(skull, EYE, C.mark, 3.6), crest, ...hook(C, 0.92, BEAK_Y, front(skull, 0, BEAK_Y)),
  ],
  head: masked,
  // It lies half on the brown of its head and half on the pale of its face: shut, it is one colour between the two, with a dark line.
  eye: { ...eyeOf(C, { ...EYE, tilt: 0.12, sunk: 0.26, ahead: 0.5 }), lid: LID, face: LID, line: rgb(C.line) },
  collar: { y: 12.5 },
  shoulder: [27, 8, 1],
  foot: [10.5, 0, 13],
  headBall: [0, -14, 1, 29],
  bodyBall: [0, 24, 1, 27],
};
