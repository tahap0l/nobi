// The goldfish, in the round: a round bowl of clear glass that stands, water whose surface stays level and swings,
// gravel and a frond, and in it the one who is alive: it swims to where it looks, comes close to the glass, hides
// behind its frond, and its veil of a tail waves after it.

import { fishAt, goldfish as flat } from "../../baykus/wares";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { ball, blown, join, ring, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, halves } from "./common";

const C = flat.colors;
const { sin, min, max, hypot } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Glass is seen by the light on its rim and by one highlight, and by nothing else: it has no shade of its own. */
const GLASS: Stuff = { skin: 0, size: 1, depth: 0, gloss: 1, clear: 0.985, glows: 0.85, thin: true };
const WET: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.55 };
/** The fish shines in its water as if it were lit from inside: the glass and the water before it take light away. */
const SCALY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.6, glows: 0.45 };
/** A fin: thin, and light at its edge. */
const VEIL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.3, clear: 0.22, glows: 0.4 };

// ── The bowl, and what stands in it ──────────────────────────────────────────

/** Its middle, how wide it is inside, how high the water stands in it, where its gravel begins, and its lip. */
const [BOWL_Y, INSIDE, SURFACE, BED_Y, LIP_Y] = [9, 36.4, -9, 40, -29] as const;
const BOWL = sym([0, LIP_Y], [20, LIP_Y], [25.4, -29.6, 1], [23.4, -25.4], [30.6, -17], [37, -3], [38.6, 10], [36, 25], [28.6, 38.6], [17, 46.6], [0, 47.8]);
const bowl = join(1.2, blown(halves(BOWL), LIP_Y + 0.6, 47.8, 1, 2), ring([0, LIP_Y + 1.4, 0], 22.6, 2.5, "y"));

/** The bowl is of glass: it does not hop. Whatever stands in it is put back on the floor that the rest has left. */
/** It does not go head over heels either: that is the fish's to do, above it. (The engine turns it over about a place 17 below the middle.) */
const stands = ({ lift, flip }: Pose): Move => ({ at: [0, lift, 0], turn: [-flip, 0, 0], about: [0, 17 - lift, 0] });
/** How its water lies: level however the bowl leans, behind when the bowl is moved, up when it comes down hard. */
const level = ({ g, lift, lean, flip }: Pose): Move => ({
  at: [0, lift - 2 * g.squash + 0.5 * g.breath * g.live, 0], turn: [-flip, 0, clamp(g.slosh - lean, -0.5, 0.5)], about: [0, Math.abs(flip) > 0.01 ? 17 - lift : BOWL_Y, 0],
});
const room = ball([0, BOWL_Y, 0], INSIDE);
const water: Part = {
  on: "body", loose: 0, moves: level,
  form: {
    solid: (x, y, z) => max(room(x, y, z), SURFACE - y), from: [-40, SURFACE - 4, -40], to: [40, 49, 40], fine: 2.8,
    // Its surface is the lightest of it.
    paint: (x, y, z, nx, ny, nz) => (ny < -0.6 ? rgb("#D4FFF6") : waterPaint(x, y, z, nx, ny, nz)),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.8, clear: 0.9, glows: 0.75 },
};

/**
 * What one sees through the water is water: its far side, the inner face of the very ball the water is, as a shell
 * that always lies behind whatever swims, whichever way the bowl is turned. It ends where the near side's outline is,
 * and has the near side's colours, so that the two meet in one line.
 */
const waterPaint: Paint = (() => {
  const [top, mid, deep] = [rgb("#9FF4E8"), rgb("#3FD4D2"), rgb("#1C9CBC")];
  return (_x, y) => mixed(mixed(top, mid, soft(y, SURFACE, 14)), deep, soft(y, 14, 46));
})();
const shellOf: Solid = (x, y, z) => {
  const wall = Math.abs(room(x, y, z) + 4) - 3.6;
  const off = max(SURFACE + 0.4 - y, z - 1.5);
  const h = max(1.6 - Math.abs(wall - off), 0) / 1.6;
  return max(wall, off) + h * h * 0.4;
};
const depth: Part = {
  on: "body", loose: 0,
  form: { solid: shellOf, from: [-40, SURFACE - 3, -40], to: [40, 49, 5], fine: 2.6, paint: waterPaint },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 0.75 },
  moves: (p) => { const to = level(p); return { ...to, turn: [to.turn![0], -p.faces, to.turn![2]] }; },
};

/** In the session's colour: a ribbon round the neck of its bowl. It stays with the bowl. */
const ribbon: Part = {
  on: "body", loose: 0, moves: stands,
  form: { solid: ring([0, -23.4, 0], 25.2, 1.5, "y", 2.3), from: [-30, -28, -30], to: [30, -19, 30], fine: 1.4, paint: () => [1, 1, 1] },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.5 },
  tint: ({ accent }) => (accent ? [accent[0], accent[1], accent[2], 1] : [0, 0, 0, 0]),
  shows: ({ accent }) => (accent ? 1 : 0),
};

/** Gravel, and a few pebbles on it. */
const PEBBLES = [[-14, 41.6, 6, 3.2, "#F4E6C2"], [-5, 42.4, 12, 3.6, "#C9B48A"], [5, 42.2, 9, 3, "#A9C2D6"], [13, 41.8, 3, 3.6, "#F4E6C2"], [4, 41.6, -8, 3.4, "#C9B48A"], [-8, 41.4, -6, 3, "#A9C2D6"], [12, 42, -9, 2.8, "#F4E6C2"]] as const;
const bed: Solid = (x, y, z) => max(room(x, y, z) + 0.8, BED_Y + 1.2 - y + 0.004 * (x * x + z * z));
const gravel: Part = {
  on: "body", loose: 0, moves: stands,
  form: {
    solid: join(1, bed, ...PEBBLES.map(([x, y, z, r]) => ball([x, y, z], r, r * 0.72, r))), from: [-24, 36, -24], to: [24, 49, 24], fine: 1.7,
    paint: (x, y, z) => {
      let [c, near] = [mixed(rgb("#E9D8AE"), rgb("#BFA778"), soft(y, BED_Y, 47)), 0.9];
      for (const [px, py, pz, r, color] of PEBBLES) { const d = hypot(x - px, (y - py) / 0.72, z - pz) - r; if (d < near) [c, near] = [rgb(color), d]; }
      return c;
    },
  },
  stuff: WET,
};

/** Its frond: three leaves from the gravel, which go with the water. It stands before whoever hides behind it. */
const leafOf = (x: number, z: number, long: number, lean: number, wide: number): Solid =>
  rope([0, 0.25, 0.5, 0.75, 1].map((u) => [x + lean * long * u * (0.6 + 0.6 * u), BED_Y + 2 - long * u, z + 2 * sin(3 * u + x), wide * (1 - 0.72 * u) + 0.5] as const), 1.5);
const FRONDS = [[-16, 9, 25, -0.42, 3.1, "#2F8F58"], [-9, 13, 33, -0.16, 3.5, "#3FAE68"], [-12.5, 16, 29, -0.3, 3.2, "#57C47C"]] as const;
const frond = ([x, z, long, lean, wide, color]: (typeof FRONDS)[number], i: number): Part => ({
  on: "body", root: [x, BED_Y + 2, z], loose: [1.1, 0.5],
  form: {
    solid: ((leaf): Solid => (a, b, c) => leaf(a, b, z + (c - z) * 2.2) )(leafOf(x, z, long, lean, wide)),
    from: [x - 18, BED_Y - long - 4, z - 6], to: [x + 8, BED_Y + 9, z + 7], fine: 1.15,
    paint: (() => { const [green, vein] = [rgb(color), rgb("#C9F2D0")]; return (_a, _b, c) => mixed(green, vein, 0.5 * soft(c - z, 0.5, 1.3)); })(),
    gives: (_a, b) => clamp((BED_Y + 2 - b) / long, 0, 1) ** 1.2,
  },
  stuff: WET,
  moves: stands,
  // It goes with the water, and by itself as weed does.
  bend: ({ g, lean }) => [0, 0, (g.still ? 0 : 0.09 * sin(g.t * 0.9 + i)) + 0.8 * clamp(g.slosh - lean, -0.5, 0.5) + 0.25 * g.lag],
});

// ── The fish ─────────────────────────────────────────────────────────────────

const FISH = sym([0, -13], [7.6, -12.4], [13.6, -6.4], [14.8, 1.4], [12, 9], [6, 12.8], [0, 13.2]);
const fish = blown(halves(FISH), -13, 13.2, 0.84, 2.1, () => 0);

/**
 * Where it is in its bowl and how large (wares.ts `fishAt`: it goes where it looks, after a hand, to the bottom tired,
 * behind its frond in a fright, out of the water with every hop), and how near the glass in front that makes it.
 */
function swims(p: Pose, at = 1): Move {
  const [x, y, near] = fishAt(p.g);
  const z = min(6 + 40 * (near - 1.14), 31 - 11 * near);
  // The bowl stays on the floor; what a hop lifts is the fish alone, and that is reckoned in where it is.
  return { at: [at * x, y + (p.g.alone ? 0 : p.lift), p.g.alone ? 0 : z], size: near, about: [0, 0, 0] };
}

const fishPaint: Paint = (() => {
  const coat = fading(-13, 16, "#FFB82E", "#FF7A14");
  const [belly, scale] = [rgb(C.belly), rgb(C.light)];
  return (x, y, z, nx, ny, nz) => {
    let c = mixed(coat(x, y, z, nx, ny, nz), rgb("#FFF6E0"), 0.92 * soft(y, 2.5, 9) * soft(z, -4, 6) * soft(-Math.abs(x), -11, -6));
    void belly;
    // Scales: a few small arcs on each cheek.
    for (const [sx, sy] of [[9.4, 3.6], [11, -1], [8.4, -6.6]] as const) c = mixed(c, scale, 0.45 * soft(-Math.abs(hypot(Math.abs(x) - sx + 1.6, y - sy) - 2), -0.55, -0.1) * (Math.abs(x) > sx - 1.2 ? 1 : 0) * (z > 0 ? 1 : 0));
    return c;
  };
})();

/** A fin: a thin leaf of it that lies in a plane, round `mid`, so long, so high; it gives from where it grows. */
const fin = (mid: V3, along: V3, up: V3, long: number, high: number, thick = 0.9): Solid => {
  const l = 1 / hypot(...along);
  const a: V3 = [along[0] * l, along[1] * l, along[2] * l];
  const h = 1 / hypot(...up);
  const u: V3 = [up[0] * h, up[1] * h, up[2] * h];
  const n: V3 = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  const leaf = ball([0, 0, 0], long, high, thick);
  return (x, y, z) => { const [dx, dy, dz] = [x - mid[0], y - mid[1], z - mid[2]]; return leaf(dx * a[0] + dy * a[1] + dz * a[2], dx * u[0] + dy * u[1] + dz * u[2], dx * n[0] + dy * n[1] + dz * n[2]); };
};
const veilPaint = (root: V3, far: number): Paint => {
  const [deep, gold, pale] = [rgb("#FF7A1A"), rgb("#FFB43A"), rgb("#FFE9B4")];
  return (x, y, z) => {
    const u = hypot(x - root[0], y - root[1], z - root[2]) / far;
    const c = mixed(mixed(deep, gold, soft(u, 0.1, 0.6)), pale, 0.7 * soft(u, 0.7, 1.05));
    // Rays: they run out from where it grows.
    const ray = Math.cos(9 * Math.atan2(y - root[1], hypot(x - root[0], z - root[2])) * 2);
    return mixed(c, rgb("#FFE9B4"), 0.45 * soft(ray, 0.6, 0.95) * soft(u, 0.3, 0.55));
  };
};
const away = (root: V3, far: number) => (x: number, y: number, z: number) => soft(hypot(x - root[0], y - root[1], z - root[2]) / far, 0.12, 1);
const waves = (phase: number) => ({ g }: Pose, at: number): V3 => {
  const fan = g.still ? 0 : g.live * (1 - g.asleep) * sin(g.t * 2.3 + phase);
  return [0, at * (0.28 * fan + 0.5 * g.wag) + 0.3 * g.lag, 0.12 * fan];
};

/** Its tail: two veils that stream out behind it, one to either side. */
const TAIL_AT: V3 = [2, 2, -8];
const tail: Part = {
  on: "head", both: true, root: TAIL_AT, loose: [1.8, 0.15], moves: swims,
  form: {
    solid: join(0.8, fin([11.5, -3.5, -16], [0.72, -0.2, -0.66], [0.2, 1, 0], 14.5, 8, 1.3), fin([9.5, 8, -14.5], [0.6, 0.5, -0.62], [-0.5, 0.8, 0.2], 11.5, 6, 1.3)),
    from: [-4, -24, -30], to: [30, 22, -2], fine: 1.05, paint: veilPaint(TAIL_AT, 26), gives: away(TAIL_AT, 26),
  },
  stuff: VEIL,
  bend: waves(0),
};
const BACK_AT: V3 = [0, -11, -2];
const backFin: Part = {
  on: "head", root: BACK_AT, loose: [2.4, 0.2], moves: swims,
  form: { solid: fin([0, -16, -4], [0, -0.75, -0.66], [0, 0.66, -0.75], 7.4, 6, 1.3), from: [-4, -26, -14], to: [4, -8, 6], fine: 1, paint: veilPaint(BACK_AT, 11), gives: away(BACK_AT, 11) },
  stuff: VEIL,
  bend: ({ g }) => [0.3 * g.lag, 0.4 * g.wag, 0],
};
const SIDE_AT: V3 = [11.6, 4.5, 1];
const sideFin: Part = {
  on: "head", both: true, root: SIDE_AT, loose: [2.6, 0.2], moves: swims,
  form: { solid: fin([15.4, 8.4, -1], [0.62, 0.7, -0.35], [-0.7, 0.62, 0], 6.8, 4.6, 1.3), from: [8, 0, -9], to: [24, 18, 6], fine: 1, paint: veilPaint(SIDE_AT, 11), gives: away(SIDE_AT, 11) },
  stuff: VEIL,
  // It fans; and goes up when the fish has something to say with it.
  bend: ({ g, arms }, at) => [0, 0, -(g.still ? 0 : 0.14 * sin(g.t * 2.3) * g.live * (1 - g.asleep)) - 0.7 * min(1, arms[at < 0 ? 0 : 1].raise) - 0.4 * arms[at < 0 ? 0 : 1].wave],
};

/** No lips: a small smile, which opens to a round mouth; and a blush to either side of it. They go with the fish. */
const MOUTH_AT: V3 = [0, 7.2, 9.6];
const lips: Part = {
  on: "head", loose: 0,
  form: {
    // A bow whose ends are up: a ring's lower part.
    solid: (x, y, z) => max(ring([0, 4.4, 9.9], 3.3, 0.62, "z")(x, y, z), 6.1 - y), from: [-5, 4.5, 7.5], to: [5, 10, 12.5], fine: 0.55, paint: plain(C.line),
  },
  stuff: WET,
  moves: (p) => (p.g.mouth > 0.12 ? null : swims(p)),
};
const gape: Part = {
  on: "head", loose: 0,
  form: { solid: ball(MOUTH_AT, 2, 2.4, 1.5), from: [-4, 3.5, 7], to: [4, 11, 13], fine: 0.7, paint: plain(C.mouth) },
  stuff: WET,
  moves: (p) => {
    const o = p.g.mouth;
    if (o <= 0.12) return null;
    const to = swims(p);
    const k = to.size as number;
    const [sx, sy] = [0.7 + 0.4 * o, 0.3 + 0.8 * o];
    return { at: [to.at![0], to.at![1] + MOUTH_AT[1] * k * (1 - sy), to.at![2]], size: [k * sx, k * sy, k], about: [0, 0, 0] };
  },
};
const blush: Part = {
  on: "head", both: true, loose: 0, moves: swims,
  form: { solid: ball([10.6, 4.6, 6.1], 2.9, 1.8, 1.6), from: [6, 1.5, 3], to: [15, 8, 9.5], fine: 0.8, paint: plain("#FF6F7E") },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0, glows: 0.5 },
  shows: ({ g }) => min(1, 0.45 + g.blush),
};

/** Bubbles: what it thinks, and what it says. They go up from its mouth to the surface, one after the other. */
const bubbleForm = { solid: ball([0, 0, 0], 1.7), from: [-3, -3, -3] as V3, to: [3, 3, 3] as V3, fine: 0.8, paint: plain("#F2FFFD") };
const bubble = (i: number): Part => ({
  on: "body", loose: 0, form: bubbleForm, stuff: { skin: 0, size: 1, depth: 0, gloss: 1, clear: 0.6 },
  moves: (p) => {
    const { g } = p;
    const much = max(g.thinking, g.speaks, clamp(-g.own, 0, 1));
    if (much < 0.03) return null;
    const [fx, fy, near] = fishAt(g);
    const u = g.still ? 0.2 + 0.2 * i : (g.t * 0.42 + i * 0.25) % 1;
    const y = lerp(fy + 6 * near, SURFACE + 1, u);
    return { at: [fx + 2.4 * sin(u * 7 + i * 2), y + p.lift, swims(p).at![2] + 9 * near], size: (0.8 + 0.3 * (i % 2)) * (0.7 + 0.6 * u) * min(1, 6 * (1 - u)) * much, about: [0, 0, 0] };
  },
});

export const goldfish: Figure = {
  parts: [
    { on: "head", form: { solid: fish, from: [-18, -17, -15], to: [18, 17, 15], fine: 1.35, paint: fishPaint }, stuff: SCALY, moves: swims },
    lips, gape, blush, tail, backFin, sideFin,
    depth, gravel, ...FRONDS.map(frond),
    bubble(0), bubble(1), bubble(2), bubble(3),
    ribbon,
    // The glass before the water: the far side of either is drawn as if it were looked at from inside, and the water is what is in the bowl.
    { on: "body", loose: 0, moves: stands, form: { solid: bowl, from: [-43, LIP_Y - 6, -43], to: [43, 52, 43], fine: 2.6, paint: fading(LIP_Y, 48, "#E6F0FC", "#C4D8F0") }, stuff: GLASS },
    water,
  ],
  head: fish,
  eye: eyeOf(C, { x: 6.6, y: -1.8, r: 4.9, tall: 1.06, sunk: 0.22, ahead: 0.3, rides: swims, face: rgb(C.headTop) }),
  shoulder: [12.4, 5, 0],
  foot: [0, 0, 0],
  headBall: [0, 15, 0, 0],
  bodyBall: [0, 9, 0, 0],
  // What it wears on its head or before its eyes swims with it.
  crown: swims,
  face: swims,
  // What is worn round a neck is worn round the bowl's, under its lip.
  throat: { y: LIP_Y + 4.6, r: 25.6, deep: 1 },
};
