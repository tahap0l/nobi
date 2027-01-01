// The lokum, in the round: a cube of jelly under sugar. It is all of a piece, and everything on it gives with it.

import { CUBE, CUBE_MID, diceOf, hopOf, lokum as flat, sugarLeft, wobbleOf } from "../../baykus/treats";
import { mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { ball, block, cut, join, meet, rope, swell, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf } from "./common";

const C = flat.colors;
const { half: H, floor: FLOOR, top: TOP } = CUBE;
const DEEP = 33.5;
/** Jelly: wet where the sugar has not stuck, and light gets into it, so that it has no dark side. */
const JELLY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.72, glows: 0.26 };
const SUGAR: Stuff = { skin: 2, size: 2.4, depth: 0.1, gloss: 0 };

// A cube with soft edges, a little wider where it rests on the floor.
const square = block([0, CUBE_MID, 0], H, (FLOOR - TOP) / 2, DEEP, 9.5);
const cube: Solid = (x, y, z) => { const k = 1 + 0.045 * soft(y, 14, FLOOR); return square(x / k, y, z / k) * 0.96; };

/** How far down the sugar reaches at a place: it has run over the edges, further here than there. */
const hem = (x: number, z: number): number => TOP + 7.4 + 3 * Math.sin(0.34 * x + 0.6) * Math.cos(0.21 * z + 0.4) + 2.4 * Math.sin(0.27 * z - 1.2) + 1.6 * Math.cos(0.53 * x - 0.3);
const drift = meet(2.2, swell(cube, 2.3), (x, y, z) => (y - hem(x, z)) * 0.8);
const sugar = join(2.6, drift, ball([-13, TOP - 2.2, -5], 15, 3.4, 13), ball([15, TOP - 2, 7], 13, 3.2, 12), ball([2, TOP - 2.8, -14], 11, 3, 9));

/** How much of the wobble a place takes: nothing at the floor, all of it at the top. */
const gives = (y: number): number => Math.max(0, Math.min(1.1, (FLOOR - y) / (FLOOR - TOP)));
const FOOT: V3 = [0, FLOOR, 0];
/** What rides on the jelly at a height goes with it: turned about its foot as far as the jelly there is. */
const rides = (y: number, nods = 0) => (p: Pose): Move => {
  const [side, fore, twist] = wobbleOf(p.g);
  const k = gives(y);
  return { at: [0, nods * p.headDy, 0], turn: [k * fore, k * twist, k * side], about: FOOT };
};
const bends = ({ g }: Pose): V3 => { const [side, fore, twist] = wobbleOf(g); return [fore, twist, side]; };

const NUTS: readonly (readonly [V3, V3])[] = [
  [[-21, 37, DEEP - 1], [6.4, 4, 5]], [[22, 5, DEEP - 1], [5, 3.4, 5]], [[13, 41, DEEP - 1.5], [4.4, 2.8, 5]], [[-25, -4, DEEP - 1], [4, 2.8, 5]],
  [[H - 1, 20, -8], [5, 4, 6.4]], [[-H + 1, 31, 10], [5, 3.4, 5.4]], [[8, 14, -DEEP + 1], [6.4, 4.4, 5]], [[-17, 34, -DEEP + 1], [5, 3.4, 5]],
];
const nuts = NUTS.map(([at, r]) => ball(at, r[0], r[1], r[2]));

const jelly: Paint = (() => {
  const [top, low, deep, glow, warm, white, nut, heart, skin] = [rgb("#FFB6D2"), rgb("#EE6C9E"), rgb("#D8497F"), rgb("#FFD9E4"), rgb("#FF9C86"), rgb("#FFFAFC"), rgb("#7FA63C"), rgb("#CFE08C"), rgb("#8C5A4A")];
  return (x, y, z, nx, ny, nz) => {
    let c = mixed(top, low, soft(y, TOP, FLOOR));
    // Deeper where one looks into the thick of it, bright along its edges, where it is thin.
    const edge = soft(Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz)), 0.97, 0.72);
    c = mixed(c, deep, 0.3 * (1 - edge) * soft(Math.hypot(x, y - CUBE_MID, z) - DEEP, 16, 0));
    c = mixed(c, glow, 0.55 * edge);
    // The light that has come through it leaves on the far side, warmer.
    c = mixed(c, warm, 0.3 * soft(0.48 * nx + 0.66 * ny - 0.58 * nz, 0.1, 1));
    // Pistachios near the face of it: a green kernel, paler at its heart, with a thin dark skin round it.
    for (const one of nuts) {
      const d = -one(x, y, z);
      if (d < -1.4) continue;
      c = mixed(c, skin, 0.5 * soft(d, -1.4, -0.5) * soft(d, 0.9, 0.1));
      c = mixed(c, mixed(nut, heart, 0.6 * soft(d, 0.8, 2.6)), 0.88 * soft(d, -0.25, 0.45));
    }
    return mixed(c, white, 0.5 * soft(y, 8, TOP) * (1 - Math.abs(ny)));
  };
})();

const body: Part = {
  on: "head", root: FOOT, loose: 0,
  form: { solid: cube, under: sugar, from: [-H - 6, TOP - 5, -DEEP - 6], to: [H + 6, FLOOR + 3, DEEP + 6], fine: 2.9, paint: jelly, gives: (_x, y) => gives(y) },
  stuff: JELLY,
  bend: bends,
};
const cap: Part = {
  on: "head", root: FOOT, loose: 0,
  form: {
    solid: sugar, under: cube, from: [-H - 6, TOP - 10, -DEEP - 6], to: [H + 6, TOP + 18, DEEP + 6], fine: 2.3,
    paint: (() => { const [a, b] = [rgb("#FFFCFD"), rgb("#F6DCE7")]; return (_x, y, _z, _nx, ny) => mixed(a, b, 0.7 * soft(y, TOP - 2, TOP + 12) + 0.3 * soft(ny, -0.3, 0.7)); })(),
    gives: (_x, y) => gives(y),
  },
  stuff: SUGAR,
  bend: bends,
};

/** The pistachio that comes up to be looked at (`Moves.other`): dim and large while it is deep, and itself once it is there. */
const surfaced: Part = {
  on: "head",
  form: { solid: join(1.2, ball([0, 40, DEEP + 0.6], 7, 4.2, 2.6), ball([-1.6, 39, DEEP + 2], 3, 1.4, 1.2)), from: [-11, 33, DEEP - 4], to: [11, 47, DEEP + 6], fine: 1.1, paint: (_x, y) => mixed(rgb("#C3DC84"), rgb("#86A64A"), soft(y, 37, 44)) },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.3, glows: 0.2 },
  shows: ({ g }) => Math.max(0, Math.min(1, g.other * 1.3)) ** 1.5,
  moves: (p) => {
    const up = Math.max(0, Math.min(1, p.g.other));
    const move = rides(40)(p);
    return up < 0.02 ? null : { ...move, at: [0, 7 * (1 - up) ** 2, -3 * (1 - up)], size: 1.5 - 0.5 * up };
  },
};

/** A stub of the same jelly with a round hand: it hangs from 0, 0, 0. */
const arm: Part = {
  on: "limb", both: true, root: [0, 1, 0],
  form: {
    solid: join(2.4, rope([[-1, 0, 0, 5.4], [1.6, 9, 1, 4.4], [1.8, 16, 2, 3.9]], 2.4), ball([1.8, 19.6, 2.6], 5.6, 5.4, 5.6)),
    from: [-9, -8, -8], to: [10, 28, 11], fine: 1.5,
    paint: (() => { const [a, b, tip] = [rgb("#F98DB6"), rgb("#EE6C9E"), rgb("#FFC4DA")]; return (_x, y) => mixed(mixed(a, b, soft(y, 0, 14)), tip, soft(y, 13, 18)); })(),
    gives: (_x, y) => Math.max(0, y / 20) ** 1.2,
  },
  stuff: JELLY,
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag - 0.3 * a.fore, 0, 0.2 * Math.min(1, a.raise) + 0.3 * a.wave]; },
  // Its shoulder is in the jelly, and goes where that goes.
  moves: (p, side) => {
    const a = p.arms[side < 0 ? 0 : 1];
    const by = gives(flat.shoulder.y) * wobbleOf(p.g)[0];
    const [dx, dy] = [side * 26 * by, side * 34 * by];
    const turn = 0.12 + 2.05 * Math.max(0, Math.min(1.5, a.raise)) + a.wave;
    return { at: [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn), 0] };
  },
};

/** The paper it is served in, in the session's colour: a pleated cuff round its foot. */
const cuff: Part = {
  on: "head",
  form: {
    solid: (() => {
      const wall = cut(1.2, swell(cube, 2.6), swell(cube, 0.3));
      return (x, y, z) => Math.max(wall(x, y, z) - 0.5 * Math.cos(1.25 * (Math.abs(x) > Math.abs(z) ? z : x)), 40.5 - y + 1.1 * Math.cos(1.25 * (x + z)), y - FLOOR - 0.5);
    })(),
    from: [-H - 7, 36, -DEEP - 7], to: [H + 7, FLOOR + 3, DEEP + 7], fine: 1.7, paint: plain("#FFFFFF"),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.12 },
  shows: (p) => (p.accent ? 1 : 0),
  tint: (p) => (p.accent ? [p.accent[0], p.accent[1], p.accent[2], 0.92] : null),
};

/** What it leaves where it came down: a little sugar on the floor, for a while. */
const left: Part = {
  on: "floor",
  form: {
    solid: join(1.4, ...([[-44, 6, 7, 5], [-36, 17, 5, 4], [42, 10, 8, 5], [47, -2, 4, 3.4], [33, 21, 6, 4.4], [-49, -4, 4, 3], [10, 30, 9, 4.4], [-14, 32, 7, 4]] as const)
      .map(([x, z, rx, rz]) => ball([x, FLOOR - 0.3, z], rx, 1.5, rz))),
    from: [-58, FLOOR - 4, -12], to: [58, FLOOR + 3, 40], fine: 1.3, paint: plain("#FFF8FB"),
  },
  stuff: SUGAR,
  shows: ({ g }) => Math.min(1, 1.5 * sugarLeft(g)[0]),
  moves: ({ g }) => (sugarLeft(g)[0] > 0.02 ? { at: [sugarLeft(g)[1] - g.aside, 0, 0] } : null),
};

const head = join(0, cube, sugar);

export const lokum: Figure = {
  parts: [body, cap, surfaced, arm, cuff, left],
  head,
  eye: { ...eyeOf(C, { x: flat.eye.x, y: flat.eye.y, r: 9.8, sunk: 0.2, ahead: 0.9 }, "#F79ABD"), rides: rides(flat.eye.y, 0.45) },
  mouth: { y: 27.4, wide: 5.2, tall: 6, two: 0, curl: 1.9, thick: 0.7, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue), rides: rides(27.4, 0.45) },
  cheeks: { x: 25, y: 23, r: 6.6, color: rgb(C.blush), rides: rides(23, 0.45) },
  shoulder: [33.5, flat.shoulder.y, 3],
  foot: [0, 0, 0],
  headBall: [0, CUBE_MID, 0, 40],
  bodyBall: [0, CUBE_MID + 6, 0, 34],
  // What is worn round a neck goes round all of it, below its mouth.
  throat: { y: 36.5 },
  whole: "stands",
  // It tips over the edge it stands on, and the floor holds it while it is on it.
  rolls: ({ g }) => ({ at: [hopOf(g)[1], 0, 0], turn: [0, 0, diceOf(g)], about: [0, CUBE_MID, 0] }),
  // On the sugar of its top.
  wears: { hat: { at: [0, TOP - 3.6, 0] }, flower: { at: [26, TOP - 3, 12] }, bow: { at: [-20, TOP - 3.4, 10] }, shades: { at: [0, flat.eye.y, DEEP + 2] } },
};

