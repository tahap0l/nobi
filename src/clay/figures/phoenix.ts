// The phoenix, in the round: made of light, brightest where it ends, as bright as it is fresh.

import { phoenix as flat } from "../../baykus/wild";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint, type Rgb } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, front, join, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { CLAY, DOWN, eyeOf, HORN, QUILL, spine, talons, wing } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number): number => { const t = unit(v); return t * t * (3 - 2 * t); };
const [EMBER, FLAME, GOLD, DULL, ODD] = [rgb("#B3122A"), rgb("#F26A1C"), rgb("#FFD45A"), rgb("#2A0810"), rgb("#3BE0C8")];
/** Feathers that give light of their own. */
const AGLOW: Stuff = { ...DOWN, size: 9, depth: 0.14, glows: 0.5 };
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
      // And gold round its edge, as seen from the front: it is brightest where it ends.
      return (x, y, z, nx, ny, nz): Rgb => mixed(mixed(base(x, y, z, nx, ny, nz), GOLD, 0.85 * soft(Math.hypot(Math.abs(x) - 11, (y + 12) * 0.92), 13, 6) * soft(z, 2, 12)), GOLD, 0.5 * soft(Math.abs(nz), 0.26, 0.04));
    })(),
  },
  stuff: AGLOW, tint: lit, moves: drawnIn,
};

// Its crest: three long plumes that rise from its crown and curl over to its left, each with a drop of gold at its end.
const CREST: V3 = [2, -35, -3];
const crest: Part = (() => {
  const one = (x: number, long: number, way: number, curl: number): Solid => {
    const line = spine(x, -34, long, way, 5.2, 2.4, (u) => curl * (0.4 + 1.5 * u), 10);
    const [ex, ey] = line[10];
    return join(1.2, rope(line.map(([px, py, r], i) => [px, py, -3 - 0.5 * i, r] as const), 2), ball([ex, ey, -8], 3));
  };
  const far = (x: number, y: number): number => Math.hypot(x - CREST[0], y - CREST[1]);
  return {
    on: "head", root: CREST, loose: [2.6, 0.18],
    form: {
      solid: join(0.8, one(-4, 27, -1.9, 1.5), one(2.6, 32, -1.66, 1.7), one(9, 26, -1.34, 1.8)), from: [-22, -66, -14], to: [36, -28, 4], fine: 1.05,
      paint: (x, y): Rgb => { const u = far(x, y) / 26; return mixed(mixed(EMBER, FLAME, soft(u, 0, 0.45)), GOLD, soft(u, 0.5, 0.95)); },
      gives: (x, y) => unit(far(x, y) / 28),
    },
    stuff: PLUME, tint: plumed,
    bend: ({ g }) => [0.5 * g.lag, 0, 0.5 * g.twitch(1) + 0.4 * g.quiver + 0.25 * g.down - 0.12 * g.up + (g.still ? 0 : 0.04 * Math.sin(g.t * 4.3))],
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
  stuff: { ...AGLOW, glows: 0.75 },
  // It glows from within, more as it breathes in and less as it breathes out.
  tint: (p) => { const l = bright(p); return l < 0.6 ? lit(p) : [1, 0.96, 0.78, Math.min(0.5, 0.16 * l + 0.14 * p.g.breath * l)]; },
  shows: (p) => 1 - burnt(p),
};
const body: Part = {
  on: "body",
  form: {
    solid: trunk, under: breast.form.solid, from: [-25, -10, -25], to: [25, 51, 27], fine: 2.4,
    // Its edge is where it is brightest.
    paint: (() => { const base = fading(-6, 47, C.bodyTop, C.bodyBottom); return (x, y, z, nx, ny, nz): Rgb => mixed(base(x, y, z, nx, ny, nz), GOLD, 0.5 * soft(Math.abs(nz), 0.26, 0.04)); })(),
  },
  stuff: AGLOW, tint: lit, shows: (p) => 1 - ease(burnt(p) * 1.3),
};

// Three long plumes that leave it low, sweep out to its left and curl up, each by itself: slender ribbons with gold along
// their edges, and at the end of each a drop of gold with an emerald in it. They stream behind it, and are never quite still.
const ribbon = (x: number, y: number, long: number, way: number, curl: number, z: number, hz: number, beat: number): Part => {
  const line = spine(x, y, long, way, 8.4, 4, (u) => curl * (0.4 + 1.5 * u), 12);
  const [ex, ey] = line[12];
  const root: V3 = [x, y, z];
  /** Broader than it is thick. */
  const flat2 = (of: Solid): Solid => (px, py, pz) => of(px, py, z + (pz - z) * 1.7) * 0.72;
  const band = flat2(join(1.5, rope(line.map(([px, py, r]) => [px, py, z, r] as const), 2.5), ball([ex, ey, z], 5.4)));
  // Their far ends lie further back than their roots.
  const solid: Solid = (px, py, pz) => band(px, py, pz + 0.33 * (px - x)) * 0.95;
  const xs = line.map((q) => q[0]);
  const ys = line.map((q) => q[1]);
  const eye = (px: number, py: number, pz: number): number => Math.hypot(px - ex, py - ey, (pz + 0.33 * (px - x) - z) * 0.2);
  const far = (px: number, py: number): number => Math.hypot(px - x, py - y) / (0.62 * long);
  return {
    on: "body", root, loose: [hz, 0.14],
    form: {
      solid, from: [Math.min(...xs) - 9, Math.min(...ys) - 9, z - 26], to: [Math.max(...xs) + 9, Math.max(...ys) + 9, z + 8], fine: 1.3,
      paint: (px, py, pz, _nx, _ny, nz): Rgb => {
        const [u, near] = [unit(far(px, py)), eye(px, py, pz)];
        const own = mixed(mixed(mixed(EMBER, FLAME, soft(u, 0, 0.3)), rgb("#FFB23A"), soft(u, 0.3, 0.95)), GOLD, 0.9 * soft(Math.abs(nz), 0.6, 0.25));
        return mixed(mixed(own, GOLD, soft(near, 6.4, 4.6)), rgb(C.iris), soft(near, 2.9, 2.1));
      },
      gives: (px, py) => unit(far(px, py)) ** 1.2,
    },
    stuff: { ...PLUME, glows: 0.7 }, tint: plumed,
    bend: ({ g }) => [0.5 * g.lag, 0.6 * g.wag, 1.2 * g.lag + 0.9 * g.wag + (g.still ? 0 : 0.06 * Math.sin(g.t * beat + hz) + 0.05 * g.breath)],
    moves: (p) => { const out = 1 - burnt(p); return out < 0.04 ? null : { size: out }; },
  };
};
const ribbons = [ribbon(8, 36, 62, -0.1, -1.7, -11, 1.7, 3.1), ribbon(9, 39, 50, 0.2, -1.3, -14, 2, 3.7), ribbon(7, 41, 38, 0.56, -0.9, -17, 2.4, 4.4)];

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
  parts: [body, breast, ...ribbons, wings, feet, head, crest, beakLow, maw, beakTop, egg],
  head: skull,
  eye: { ...eyeOf(C, { ...EYE, tall: 1.05, tilt: 0.12, sunk: 0.2, ahead: 0.45 }, C.headBottom), lid: rgb(C.lid), face: rgb(C.lid), rides: drawnIn },
  collar: { y: 8 },
  // A hat stays on top of whatever it is just now, its egg too; what it wears before its eyes goes in with its head.
  crown: (p) => ({ at: [0, 19 * burnt(p), 0] }),
  face: drawnIn,
  tucked: burnt,
  shoulder: [18.5, 6, -1],
  foot: [7, 0, 8],
  floor: true,
  headBall: [0, -14, 2, 24],
  bodyBall: [0, 22, 0, 19],
};
