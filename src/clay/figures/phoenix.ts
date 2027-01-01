// The phoenix, in the round: made of light, brightest where it ends, as bright as it is fresh.

import { phoenix as flat } from "../../baykus/wild";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, front, join, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { CLAY, DOWN, eyeOf, HORN, QUILL, talons, wing } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number): number => { const t = unit(v); return t * t * (3 - 2 * t); };
const [EMBER, FLAME, GOLD, DULL, ODD] = [rgb("#B3122A"), rgb("#F26A1C"), rgb("#FFD45A"), rgb("#2A0810"), rgb("#3BE0C8")];
/** Feathers that give light of their own. */
const AGLOW: Stuff = { ...DOWN, size: 5.6, depth: 0.3, glows: 0.42 };
const PLUME: Stuff = { ...QUILL, glows: 0.6 };

/** How bright it is, from dull coals to about 1.4: as fresh as it is, lower after something went wrong, more under a hand, in a joy, and as it comes out of its egg. */
function bright({ g }: Pose): number {
  const fresh = 0.3 + 0.7 * ease((g.vigor - 0.12) / 0.7);
  const wakes = Math.sin(Math.PI * unit(g.asleep));
  return Math.max(0.12, Math.min(1.4, fresh * (1 - 0.5 * g.error) + 0.3 * g.pet + 0.35 * g.joy + 0.3 * g.happy + 0.5 * wakes + 0.55 * g.own + 0.3 * g.scare));
}
/** How much of an egg it is: asleep, or burnt down by a trick. */
const burnt = ({ g }: Pose): number => (g.alone ? 0 : unit(Math.max(ease(g.asleep), g.other)));
/** Dull when it is worn out, and a little gold over it when it is at its brightest. */
const lit = (p: Pose): readonly [number, number, number, number] => {
  const l = bright(p);
  return l < 0.95 ? [DULL[0], DULL[1], DULL[2], 0.8 * (0.95 - l)] : [GOLD[0], GOLD[1], GOLD[2], 0.45 * (l - 0.95)];
};
/** The same for its plumes, whose tips take other colours for a breath. */
const plumed = (p: Pose): readonly [number, number, number, number] => { const odd = unit(-p.g.other); return odd > 0.05 ? [ODD[0], ODD[1], ODD[2], 0.6 * odd] : lit(p); };
/** Burnt down, its head is drawn in and down. */
const drawnIn = (p: Pose): Move => { const egg = burnt(p); return { at: [0, 24 * egg, 0], size: 1 - 0.22 * egg, about: [0, -14, 0] }; };

// ── Head ─────────────────────────────────────────────────────────────────────

const skull = blown(
  profile([-37.8, 6], [-36.4, 13], [-33, 19], [-27, 23.6], [-20, 25.9], [-13, 26.3], [-6, 24.2], [0, 19.6], [4.5, 13.5], [8.3, 6]),
  -37.8, 8.3, (y) => 1 + 0.2 * soft(y, -8, 8), 2.05, (y) => 2 + 2 * soft(y, -12, 8),
);
const EYE = { x: 11.2, y: -14.4, r: 8.6 };
const head: Part = {
  on: "head",
  form: {
    solid: skull, from: [-31, -42, -31], to: [31, 13, 35], fine: 2,
    paint: (() => {
      const base = fading(-38, 8, C.headTop, C.headBottom);
      // Gold round its eyes and down its cheeks: the light comes through there.
      return (x, y, z, nx, ny, nz): Rgb => mixed(base(x, y, z, nx, ny, nz), GOLD, 0.85 * soft(Math.hypot(Math.abs(x) - 11, (y + 12) * 0.92), 13, 6) * soft(z, 2, 12));
    })(),
  },
  stuff: AGLOW, tint: lit, moves: drawnIn,
};

// Its crest: three plumes swept back, each with an ember at its end.
const crest: Part = (() => {
  const tongue = (k: number, long: number): Solid => join(1.5,
    rope([[k * 2.6, -35, -1, 3.8], [k * 4.6, -35 - 0.42 * long, -4 - 0.2 * long, 3.1], [k * 6.4, -35 - 0.7 * long, -4 - 0.62 * long, 2.1], [k * 7.4, -35 - 0.78 * long, -4 - long, 1.1]], 2.5),
    ball([k * 7.4, -35 - 0.79 * long, -5 - long], 2.5),
  );
  const far = (y: number, z: number): number => Math.hypot(y + 35, z + 1);
  return {
    on: "head", root: [0, -35, -1], loose: [3, 0.2],
    form: {
      solid: join(1, tongue(0, 27), tongue(-1, 21), tongue(1, 21)), from: [-14, -63, -38], to: [14, -28, 6], fine: 1.3,
      paint: (_x, y, z): Rgb => { const u = far(y, z) / 34; return mixed(mixed(EMBER, FLAME, soft(u, 0, 0.5)), GOLD, soft(u, 0.45, 0.85)); },
      gives: (_x, y, z) => unit(far(y, z) / 32),
    },
    stuff: PLUME, tint: plumed,
    bend: ({ g }) => [0.5 * g.lag - 0.3 * g.up + 0.35 * g.down + (g.still ? 0 : 0.05 * Math.sin(g.t * 6.3)), 0.5 * g.twitch(1) + 0.4 * g.quiver, 0],
    moves: (p) => { const m = drawnIn(p); return { ...m, size: (m.size as number) * (1 + 0.14 * p.g.up - 0.2 * p.g.down) * (1 - burnt(p)) }; },
  };
})();

const BEAK_Y = -0.6;
const FACE_Z = front(skull, 0, BEAK_Y);
const beakTop: Part = {
  on: "head", root: [0, BEAK_Y - 2, FACE_Z - 2], loose: 0,
  form: { solid: rope([[0, BEAK_Y - 1.6, FACE_Z - 2.5, 4.6], [0, BEAK_Y, FACE_Z + 3.4, 3.2], [0, BEAK_Y + 2.8, FACE_Z + 7, 1.1]], 2.5), from: [-8, BEAK_Y - 9, FACE_Z - 10], to: [8, BEAK_Y + 8, FACE_Z + 11], fine: 1.05, paint: fading(BEAK_Y - 5, BEAK_Y + 4, C.beak, C.beakDark), gives: () => 1 },
  stuff: HORN,
  bend: ({ g }) => [-0.2 * g.mouth, 0, 0],
  moves: drawnIn,
};
const beakLow: Part = {
  on: "head", root: [0, BEAK_Y + 1, FACE_Z - 3], loose: 0,
  form: { solid: rope([[0, BEAK_Y + 1.8, FACE_Z - 2, 3.4], [0, BEAK_Y + 3, FACE_Z + 2.6, 2.4], [0, BEAK_Y + 3.6, FACE_Z + 5, 1]], 2), from: [-6, BEAK_Y - 3, FACE_Z - 8], to: [6, BEAK_Y + 8, FACE_Z + 9], fine: 1.05, paint: plain(C.beakDark), gives: () => 1 },
  stuff: HORN,
  bend: ({ g }) => [0.8 * g.mouth, 0, 0],
  moves: drawnIn,
};
const maw: Part = {
  on: "head",
  form: { solid: ball([0, BEAK_Y + 1.8, FACE_Z + 0.4], 2.9, 2.6, 2.4), from: [-5, BEAK_Y - 3, FACE_Z - 4], to: [5, BEAK_Y + 7, FACE_Z + 5], fine: 1, paint: plain(C.mouth) },
  stuff: CLAY,
  moves: (p) => (p.g.mouth > 0.04 && burnt(p) < 0.1 ? { at: [0, 2 * p.g.mouth, 0.4], size: 0.7 + 0.5 * p.g.mouth, about: [0, BEAK_Y + 2, FACE_Z] } : null),
};

// ── Body ─────────────────────────────────────────────────────────────────────

// A drop; gold down its breast, and brightest in the middle of that, where it glows from.
const trunk = blown(
  profile([-5.8, 7], [-3, 11.4], [2, 15.6], [8, 18.8], [15, 20.7], [22, 20.9], [29, 19.6], [36, 16.8], [42, 12], [46.9, 6]),
  -5.8, 46.9, (y) => 0.86 + 0.1 * soft(y, 4, 28), 2.05, (y) => -1.5 + 3 * soft(y, 4, 30),
);
const BREAST = field(sym([0, 2], [8, 4], [12, 14], [10.6, 28], [5, 38], [0, 40]), 0.8);
const breast: Part = {
  on: "body",
  form: {
    solid: sheet(trunk, BREAST, 1.1), under: trunk, from: [-16, -2, 6], to: [16, 44, 26], fine: 1.6,
    paint: (() => { const [top, low, core] = [rgb(C.belly), rgb(C.bellyMark), rgb("#FFF3C0")]; return (x, y): Rgb => mixed(mixed(top, low, soft(y, 6, 40)), core, 0.8 * soft(Math.hypot(x * 1.2, y - 21), 14, 2)); })(),
  },
  stuff: { ...AGLOW, glows: 0.6 }, tint: lit, shows: (p) => 1 - burnt(p),
};
const body: Part = {
  on: "body",
  form: {
    solid: trunk, under: breast.form.solid, from: [-25, -10, -25], to: [25, 51, 27], fine: 2.1,
    // Its edge is where it is brightest.
    paint: (() => { const base = fading(-6, 47, C.bodyTop, C.bodyBottom); return (x, y, z, nx, ny, nz): Rgb => mixed(base(x, y, z, nx, ny, nz), GOLD, 0.4 * soft(Math.abs(nx), 0.7, 1)); })(),
  },
  stuff: AGLOW, tint: lit, shows: (p) => 1 - ease(burnt(p) * 1.3),
};

// Three long plumes that leave it low, sweep out to its left and curl up, one over the other; a drop of gold with an emerald in it at the end of each.
const ribbon = (x: number, y: number, long: number, way: number, curl: number, z0: number): { solid: Solid; end: V3 } => {
  const points: [number, number, number, number][] = [];
  let [a, cx, cy] = [way, x, y];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    points.push([cx, cy, z0 - 15 * Math.sin(Math.PI * Math.min(1, u * 1.15) * 0.5) + 6 * u * u, 5.8 - 2.6 * u ** 0.8]);
    a += (curl * (0.4 + 1.5 * (u + 1 / 16))) / 8;
    [cx, cy] = [cx + (Math.cos(a) * long) / 8, cy + (Math.sin(a) * long) / 8];
  }
  const [ex, ey, ez] = points[8];
  return { solid: join(2, rope(points, 3), ball([ex, ey, ez], 6.4, 6.4, 4.4)), end: [ex, ey, ez] };
};
const RIBBONS = [ribbon(8, 36, 56, -0.1, -1.7, -12), ribbon(9, 39, 46, 0.2, -1.3, -15), ribbon(7, 41, 35, 0.56, -0.9, -18)];
const TAIL: V3 = [8, 38, -12];
const tail: Part = {
  on: "body", root: TAIL, loose: [2, 0.16],
  form: {
    // Ribbons: broader than they are thick.
    solid: ((s: Solid): Solid => (x, y, z) => s(x, y, -22 + (z + 22) * 1.6) * 0.75)(join(1, ...RIBBONS.map((r) => r.solid))), from: [-2, -24, -36], to: [68, 59, -6], fine: 1.6,
    paint: (x, y, z): Rgb => {
      const u = unit(Math.hypot(x - TAIL[0], y - TAIL[1]) / 50);
      const near = Math.min(...RIBBONS.map((r) => (Math.abs(-22 + (z + 22) * 1.6 - r.end[2]) < 7 ? Math.hypot(x - r.end[0], y - r.end[1]) : 99)));
      // Ember at its root, flame along it, and at its end the drop: gold, with the emerald in its middle, on both its sides.
      return mixed(mixed(mixed(mixed(EMBER, FLAME, soft(u, 0, 0.3)), rgb("#FFB23A"), soft(u, 0.3, 0.9)), GOLD, soft(near, 7.5, 5)), rgb(C.iris), soft(near, 3.3, 2.3));
    },
    gives: (x, y) => unit(Math.hypot(x - TAIL[0], y - TAIL[1]) / 46),
  },
  stuff: { ...PLUME, glows: 0.7 }, tint: plumed,
  // They stream behind it, and are never quite still: they are light.
  bend: ({ g }) => [0.5 * g.lag + (g.still ? 0 : 0.04 * Math.sin(g.t * 5.1)), 0.5 * g.wag, 1.2 * g.lag + 0.9 * g.wag + (g.still ? 0 : 0.05 * Math.sin(g.t * 3.7) + 0.05 * g.breath)],
  moves: (p) => { const out = 1 - burnt(p); return out < 0.04 ? null : { size: out }; },
};

// Wings of fire: ember above with flame at the tips, gold below.
const wings: Part = (() => {
  const fan = wing(({ row, along, across, under }): Rgb => {
    const above = row === 2 ? EMBER : mixed(mixed(EMBER, FLAME, row === 1 ? 0.3 + 0.5 * along : 0.5 * along + 0.3), GOLD, 0.75 * soft(along, row === 1 ? 0.74 : 0.88, 0.98));
    const below = mixed(mixed(GOLD, FLAME, row === 2 ? 0.5 : 0.25 + 0.3 * along), EMBER, 0.8 * soft(across, 0.3, 0.6));
    return mixed(above, below, under);
  }, { long: 32, wide: 5, feathers: 6, shuts: 0.8, grows: 0.25, fine: 1.4, stuff: { ...QUILL, glows: 0.5 } });
  // Burnt down, it has them in: and they are in before the egg has closed over them.
  return { ...fan, tint: lit, shows: (p) => 1 - ease(1.7 * burnt(p)) };
})();

const feet: Part = { ...talons(C, { long: 7, thick: 2.4, spread: 4.6, leg: 5, claws: false }), shows: (p) => 1 - burnt(p) };

// Burnt down: an egg of ash, with one seam of ember in it. As it wakes the seam opens.
const egg: Part = (() => {
  const shell = blown(profile([-15, 6], [-13, 12], [-8, 18.6], [0, 24], [10, 27.8], [20, 29], [30, 28], [38, 24.6], [44, 19], [48.4, 11], [50, 6]), -15, 50, 0.92, 2.05);
  const SEAM: readonly (readonly [number, number])[] = [[-17, 4], [-9, 11], [-3, 9], [4, 6], [9, 15], [13, 23], [20, 23]];
  const seam = (x: number, y: number): number => {
    let best = 99;
    for (let i = 1; i < SEAM.length; i++) {
      const [[ax, ay], [bx, by]] = [SEAM[i - 1], SEAM[i]];
      const u = unit(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
      best = Math.min(best, Math.hypot(x - ax - (bx - ax) * u, y - ay - (by - ay) * u));
    }
    return best;
  };
  const [ash, pale, dark] = [rgb("#8C8A92"), rgb("#C9C6CC"), rgb("#56525E")];
  const paint: Paint = (x, y, z) => {
    const grey = mixed(mixed(pale, ash, soft(Math.hypot(x + 8, y - 6), 4, 30)), dark, soft(y, 26, 50));
    const k = z > 0 ? seam(x, y) : 99;
    return mixed(mixed(grey, rgb("#FF7A1A"), soft(k, 3.4, 1.4)), [2.2, 1.7, 0.7], soft(k, 1.3, 0.4));
  };
  return {
    on: "body",
    form: { solid: shell, from: [-33, -19, -31], to: [33, 54, 31], fine: 2.6, paint },
    stuff: { ...CLAY, glows: 0.3 },
    moves: (p) => { const e = burnt(p); return e < 0.02 ? null : { size: 0.72 + 0.28 * ease(e), about: [0, 40, 0] }; },
    shows: (p) => ease(burnt(p) * 1.25),
  };
})();

export const phoenix: Figure = {
  parts: [body, breast, tail, wings, feet, head, crest, beakLow, maw, beakTop, egg],
  head: skull,
  eye: { ...eyeOf(C, { ...EYE, tall: 1.05, tilt: 0.12, sunk: 0.2, ahead: 0.45 }, C.headBottom), lid: rgb(C.lid), face: rgb(C.lid), rides: drawnIn },
  collar: { y: 8 },
  shoulder: [18.5, 6, -1],
  foot: [7, 0, 8],
  headBall: [0, -14, 2, 24],
  bodyBall: [0, 22, 0, 19],
};
