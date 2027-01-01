// The cactus, in the round: a ribbed barrel with short soft spines, a flower that says how it feels, and a clay pot
// on two feet that was mended with gold once.

import { cactus as flat } from "../../baykus/things";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { profile } from "../relief";
import { ball, blown, facing, front, join, limb, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, halves } from "./common";

const C = flat.colors;
const { sin, cos, min, max, abs, atan2, hypot, PI } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Waxy, as the skin of a cactus is. */
const WAX: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.2 };
/** Fired clay: dull. */
const CLAY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.05 };

// ── The barrel ───────────────────────────────────────────────────────────────

const BARREL = sym([0, -45], [13, -44.4], [26, -39.6], [34.6, -27], [36.8, -9], [33.4, 8], [24, 20], [0, 23]);
const RIBS = 12;
const half = halves(BARREL);
const round = blown(half, -45, 22.6, 0.93, 2.05);
/** Where it has a face, it is smooth: 1 in the middle of that, 0 where its ribs are whole. */
const smooth = (x: number, y: number, z: number): number => (z > 0 ? soft(-hypot(x, 0.92 * (y + 8)), -31, -20) : 0);
/** Which way round the first rib stands: half a rib from the front, so that none of them stands in its middle. */
const FIRST = PI / RIBS;
/** How far a rib stands out there: all round it from pole to pole, and running out towards both. */
const ribbed = (x: number, y: number, z: number): number => cos(RIBS * (atan2(x, z) - FIRST)) * min(1, hypot(x, z) / 15) * (1 - smooth(x, y, z));
const barrel: Solid = (x, y, z) => { const d = round(x, y, z); return d > 3.5 || d < -3.5 ? d : d - 1.45 * ribbed(x, y, z); };

const skin: Paint = (() => {
  const base = fading(-45, 64, C.headTop, C.headBottom);
  const [groove, face] = [rgb(C.mark), rgb("#A9DE92")];
  return (x, y, z, nx, ny, nz) => {
    // Darker in the folds between its ribs, and lighter where it has its face.
    const c = mixed(base(x, y, z, nx, ny, nz), groove, 0.6 * soft(-ribbed(x, y, z), 0.15, 0.95));
    return mixed(c, face, 0.85 * smooth(x, y, z));
  };
})();

/**
 * Its spines: one soft one on a small cushion at every place, on the ribs and away from its face. They are made for
 * your right and stand all round.
 */
const SPINES: V3[] = (() => {
  const all: V3[] = [];
  for (let rib = 0; rib < RIBS / 2; rib++) {
    const phi = FIRST + (rib * 2 * PI) / RIBS;
    // Every other rib has them a little higher, as they grow.
    for (const y of rib % 2 ? [-37, -25, -11, 3, 13.5] : [-31, -18, -4, 9]) {
      const far = half(y) * 1.1;
      const [x, z] = [sin(phi) * far, cos(phi) * far * 0.93];
      // Onto the surface, from outside: along the way to the middle.
      let [px, pz] = [x, z];
      for (let i = 0; i < 40; i++) { const d = barrel(px, y, pz); if (d < 0.05) break; px -= (sin(phi) * d) * 0.8; pz -= (cos(phi) * d) * 0.8; }
      if (smooth(px, y, pz) < 0.35) all.push([px, y, pz]);
    }
  }
  return all;
})();
const spine = ([x, y, z]: V3): Solid => {
  const n = facing(barrel, x, y, z, 1.5);
  // Out, and a little up.
  const [ox, oy, oz] = [n[0], n[1] - 0.35, n[2]];
  const l = hypot(ox, oy, oz);
  const to = (k: number): V3 => [x + (ox / l) * k, y + (oy / l) * k, z + (oz / l) * k];
  const one = join(0.7, ball(to(-0.5), 1.8), limb(to(-1.5), to(3.8), 1.35, 0.7));
  // Away from it, a ball round it is all anybody needs to know.
  const [mx, my, mz] = to(1.2);
  return (a, b, c) => {
    const dy = b - my;
    if (dy > 6.5 || dy < -6.5) return Math.abs(dy) - 4.4;
    const far = Math.sqrt((a - mx) ** 2 + dy * dy + (c - mz) ** 2) - 4.4;
    return far > 1.5 ? far : one(a, b, c);
  };
};
const allSpines = ((): Solid => {
  const each = SPINES.map(spine);
  return (x, y, z) => {
    // They stand in a thin layer on the barrel: further from that than they are long there is nothing of them.
    const d = round(x, y, z);
    if (d > 8 || d < -5) return Math.abs(d) - 2;
    let near = Infinity;
    for (const one of each) near = min(near, one(x, y, z));
    return near;
  };
})();
const spines: Part = {
  on: "head", both: true, loose: 0,
  form: {
    solid: allSpines, under: barrel, from: [-4, -48, -42], to: [44, 22, 42], fine: 1.15,
    paint: (() => {
      const [tip, bed] = [rgb(C.light), rgb("#C9A566")];
      return (x, y, z) => mixed(bed, tip, soft(barrel(x, y, z), 0.3, 1.7));
    })(),
  },
  stuff: { ...WAX, gloss: 0.1 },
  // Startled, every one of them stands out.
  moves: ({ g }) => ({ size: 1 + 0.085 * min(1.3, g.puff) + 0.025 * g.up, turn: [0, 2 * g.quiver, 0], about: [0, -11, 0] }),
};

// ── The flower ───────────────────────────────────────────────────────────────

/** Where it stands on the crown: a little to one side, as it was drawn. */
const BLOOM_AT: V3 = [7.3, -43.2, 2.5];
/** How far it is open: shut tight when it worries, open when it is glad; a drink opens it all the way (`Stage.own`). */
const bloom = ({ g }: Pose): number => clamp(0.5 + 0.5 * g.happy + 0.16 * g.up - 0.9 * g.down - 0.75 * g.danger - 0.4 * g.asleep - 0.35 * g.puff + g.own, 0, 1);
/** One petal, standing: it is turned down about its foot as the flower opens, and round to its place in the ring. */
const petalSolid: Solid = (() => {
  const leaf = ball([0, -7.8, 0], 4.5, 8.4, 1.5);
  // Hollow towards the middle of the flower, as a spoon is.
  return (x, y, z) => leaf(x, y, z - 3.3 + 0.04 * x * x - 0.01 * (y + 4) * (y + 4));
})();
const petalForm = {
  solid: petalSolid, from: [-8, -19, -4] as V3, to: [8, 3, 8] as V3, fine: 1,
  paint: ((): Paint => {
    const [tip, foot, deep] = [rgb("#FF8CBC"), rgb("#FF4A8C"), rgb("#F23F80")];
    return (_x, y, _z, _nx, _ny, nz) => mixed(mixed(tip, foot, soft(y, -9, 0)), deep, 0.3 * soft(-nz, 0.2, 0.9));
  })(),
};
const petal = (at: number, pair: boolean): Part => ({
  on: "head", both: pair, form: petalForm, stuff: { ...WAX, gloss: 0.12, glows: 0.35 }, loose: 0,
  moves: (p, side): Move => {
    const { g } = p;
    const open = bloom(p);
    // It leans with whatever moves it, and the whole of it is a little larger when it is open.
    const leans = 0.14 + 0.4 * g.lag + 0.5 * g.flick + g.quiver;
    return { at: [side * BLOOM_AT[0], BLOOM_AT[1], BLOOM_AT[2]], turn: [0.3 + 0.75 * open, at, side * leans], size: (1.3 + 0.18 * open) * (1 + 0.22 * g.small), about: [0, 0, 0] };
  },
});
const heart: Part = {
  on: "head", loose: 0,
  form: { solid: ball([BLOOM_AT[0], BLOOM_AT[1] - 1.2, BLOOM_AT[2]], 4.8, 3.2, 4.8), from: [0, -50, -5], to: [15, -39, 10], fine: 1, paint: fading(-46.5, -42, "#FFD35C", "#E89A1E") },
  stuff: WAX,
};

// ── The pot ──────────────────────────────────────────────────────────────────

/** Its soil, its rim, and its wall down to where it stands. */
const POT = blown(profile([9.4, 31.5], [10.4, 35.2], [12.4, 36.7], [16.4, 36.9], [20.2, 36], [22.2, 33.4], [23.8, 31.2], [28, 30.1], [32, 28.8], [40, 26.5], [45, 24.2], [47.6, 21.2]), 9.4, 47.6);
const TEETH = 14;
/** The band that was scratched round it before it was fired: a zigzag, all the way round. */
const zig = (x: number, z: number): number => { const u = ((atan2(x, z) / (2 * PI)) * TEETH + 100.25) % 1; const v = 4 * abs(u - 0.5) - 1; return 33.6 + 2.6 * v * (1.5 - 0.5 * v * v); };
const band: Solid = (x, y, z) => {
  const off = abs(y - zig(x, z));
  if (off > 3) return off - 1;
  const d = POT(x, y, z) - 0.5 - 0.5 * max(0, 1 - (off / 1.5) ** 2);
  const e = 0.6 * (off - 1.5);
  const h = max(1.2 - abs(d - e), 0) / 1.2;
  return max(d, e) + h * h * 0.3;
};
const potPaint: Paint = (() => {
  const wall = fading(20, 48, C.bodyTop, C.bodyBottom);
  const [rim0, rim1, soil] = [rgb("#F2A072"), rgb("#C4633A"), rgb(C.inner)];
  return (x, y, z, nx, ny, nz) => {
    const far = hypot(x, z);
    const c = mixed(wall(x, y, z, nx, ny, nz), mixed(rim0, rim1, soft(y, 9, 23)), soft(-y, -23.4, -22.2));
    return mixed(c, soil, soft(-far, -31.4, -30.2) * soft(-y, -11, -10));
  };
})();

/** Somebody dropped it once, and mended it with gold: the crack over the rim, its branch, and further down. */
const SEAMS = [[[-21.4, 10.6], [-18.4, 14.6], [-21, 18.6], [-18.6, 22.6]], [[-18.4, 14.6], [-13.8, 16.2], [-11.6, 19.6]], [[-18.4, 24.4], [-20.4, 28], [-17.4, 31.4]]] as const;
const seam: Part = {
  on: "body", loose: 0,
  form: {
    solid: join(0.4, ...SEAMS.map((line) => rope(line.map(([x, y]) => [x, y, front(POT, x, y) - 0.1, 0.72] as const), 0.5))),
    from: [-25, 7, 14], to: [-8, 35, 39], fine: 0.8, paint: plain("#FFD773"),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.85 },
};

const potFoot: Part = {
  on: "foot", both: true, loose: 0,
  form: { solid: ball([0, -4.6, 1], 8.6, 4.8, 9), from: [-11, -12, -10], to: [11, 2, 13], fine: 1.8, paint: fading(-8, 0, C.feet, C.crease) },
  stuff: CLAY,
};

// ── Arms ─────────────────────────────────────────────────────────────────────

/** An arm as a cactus grows one: out of its side and up, plump, round at its end. Made for your right. */
const ELBOW: V3 = [12.6, -1.4, 0];
const ARM: readonly (readonly [number, number, number, number])[] = [[-2, 0.4, 0, 4], [5.5, 1, 0, 4.4], [ELBOW[0], ELBOW[1], 0, 5.6], [15.8, -7, 0, 6.1], [16.5, -13.5, 0, 6.2], [16.4, -18.2, 0, 6.1]];
/** The small spines on it. */
const BARBS: V3[] = [[7.5, -2.8, 2.6], [13.8, 3, 2.4], [20.6, -4, 2.6], [12.4, -11, 4.6], [21.4, -14, 2.6], [16.6, -23.4, 2.2], [11.8, -18.4, 3.6]];
const armSolid = rope(ARM, 3.4);
const barbs = join(0, ...BARBS.map(([x, y, z]) => {
  const n = facing(armSolid, x, y, z, 1.2);
  const d = armSolid(x, y, z);
  const at: V3 = [x - n[0] * d, y - n[1] * d, z - n[2] * d];
  return limb([at[0] - n[0], at[1] - n[1], at[2] - n[2]], [at[0] + 2.6 * n[0], at[1] + 2.6 * n[1] - 0.6, at[2] + 2.6 * n[2]], 1.05, 0.45);
}));
const arm: Part = {
  on: "limb", both: true, root: ELBOW, loose: [3.2, 0.4],
  form: {
    solid: join(0.6, armSolid, barbs), from: [-8, -29, -11], to: [29, 9, 12], fine: 1.5,
    paint: (() => {
      const coat = fading(-22, 4, C.wingTip, C.wing);
      const pale = rgb(C.light);
      return (x, y, z, nx, ny, nz) => mixed(coat(x, y, z, nx, ny, nz), pale, soft(armSolid(x, y, z), 0.35, 1.1));
    })(),
    gives: (x, y) => soft(hypot(x - ELBOW[0], y - ELBOW[1]), 2, 17) * (x > 9 || y < -4 ? 1 : 0),
  },
  stuff: WAX,
  // The engine turns an arm up about its shoulder. A cactus does not: raised, its arm leans out a little and straightens.
  // What it holds, it holds with the end of its arm, which the engine brings before its pot.
  bend: ({ arms }, side) => [0, 0, 0.9 * min(1, arms[side < 0 ? 0 : 1].raise) - 0.5 * clamp(arms[side < 0 ? 0 : 1].fore, 0, 1)],
  moves: ({ arms }, side) => {
    const a = arms[side < 0 ? 0 : 1];
    const h = clamp(a.fore, 0, 1);
    // It is a short arm on a wide body: to hold something it grows a little, as a cactus can.
    return { turn: [0, 0, 1.45 * min(1.5, a.raise)], size: 1 + 0.38 * h, about: [0, 0, 0] };
  },
};

export const cactus: Figure = {
  parts: [
    { on: "head", form: { solid: barrel, from: [-42, -49, -40], to: [42, 27, 40], fine: 2.5, paint: skin }, stuff: WAX },
    spines, heart, petal(0, false), petal(0.898, true), petal(1.795, true), petal(2.693, true),
    { on: "body", form: { solid: POT, under: band, from: [-41, 5, -41], to: [41, 52, 41], fine: 2.5, paint: potPaint }, stuff: CLAY },
    { on: "body", loose: 0, form: { solid: band, under: POT, from: [-34, 26, -34], to: [34, 41, 34], fine: 1.3, paint: plain(C.belly) }, stuff: CLAY },
    seam, potFoot, arm,
  ],
  head: barrel,
  eye: eyeOf(C, { x: 14, y: -12, r: 9.4, sunk: 0.26, ahead: 0.45, face: rgb("#A9DE92") }),
  mouth: { y: 2.7, wide: 4.8, tall: 5.6, thick: 0.95, two: 0, curl: 1.8, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 21.5, y: 1.2, r: 5.8, color: rgb(C.blush) },
  // The session's colour lies round its rim.
  collar: { y: 16.2, r: 36.6, thick: 4.2, deep: 1 },
  shoulder: [32, 3, 0],
  hand: [16.4, -18.5, 0],
  foot: [11.5, 0, 13],
  headBall: [0, -11, 0, 36],
  bodyBall: [0, 30, 0, 31],
};
