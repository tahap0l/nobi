// The simit, in the round: two strands of dough twisted into a ring, thick with sesame. It stands on its rim. The dough
// is one part and turns under its face as it rolls; spun like a coin, all of it comes down and lies flat.

import { CRUST, RING, TWISTS, chance, doughOf, faceOf, simit as flat, spinOf, steamOf } from "../../baykus/treats";
import { mixed, plain, rgb, soft, type Paint } from "../cast";
import { signColors } from "../../baykus/ground";
import type { Stage } from "../../baykus/stage";
import type { Figure, Flat, Move, Part, Pose } from "../figure";
import { ball, cut, join, ring, rope, swell, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf } from "./common";

const C = flat.colors;
const { mid: R, thick: T, y: Y } = RING;
const MID: V3 = [0, Y, 0];
const TAU = Math.PI * 2;
/** A crust with a glaze of molasses on it. */
const BAKED: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.3 };

/** Where a place is on the ring: how far round from its top (rad, clockwise), how far out of its middle line, and to the front. */
const onRing = (x: number, y: number): readonly [round: number, out: number] => [Math.atan2(x, Y - y), Math.hypot(x, y - Y) - R];
/** Two strands that go round each other, in one piece. */
const strands: Solid = (x, y, z) => {
  const [a, out] = onRing(x, y);
  const [cx, cz] = [2.5 * Math.cos(TWISTS * a), 2.5 * Math.sin(TWISTS * a)];
  const [d1, d2] = [Math.hypot(out - cx, z - cz) - 7.5, Math.hypot(out + cx, z + cz) - 7.5];
  const h = Math.max(0, 1 - Math.abs(d1 - d2) / 2.4);
  return (Math.min(d1, d2) - 0.6 * h * h) * 0.8;
};

const [ROUND, ACROSS] = [50, 16];
/** How much of a sesame seed is at a place, 0..1: one to a patch of crust, each lying its own way, and a few patches bare. */
const seed = (x: number, y: number, z: number): number => {
  const [a, out] = onRing(x, y);
  const w = Math.atan2(z, out);
  const [i, j] = [Math.floor(((a / TAU + 1) % 1) * ROUND), Math.floor((w / TAU + 0.5) * ACROSS)];
  const n = i * 31 + j * 7;
  if (chance(n) > 0.7) return 0;
  const u = ((((a / TAU + 1) % 1) * ROUND - i - 0.5) - 0.24 * (chance(n + 1) - 0.5)) * ((TAU * (R + out)) / ROUND);
  const v = (((w / TAU + 0.5) * ACROSS - j - 0.5) - 0.24 * (chance(n + 2) - 0.5)) * ((TAU * 8.6) / ACROSS);
  const lies = chance(n + 3) * Math.PI;
  const [p, q] = [u * Math.cos(lies) + v * Math.sin(lies), v * Math.cos(lies) - u * Math.sin(lies)];
  return soft(1 - Math.hypot(p / 1.55, q / 0.95), 0, 0.4);
};
const dough: Solid = (x, y, z) => { const d = strands(x, y, z); return d > 1.2 ? d : d - 0.42 * seed(x, y, z); };

const baked: Paint = (() => {
  const [pale, mid, dark, burnt, sesame, edge] = [rgb(CRUST.pale), rgb(CRUST.mid), rgb(CRUST.dark), rgb(CRUST.burnt), rgb(CRUST.seed), rgb(CRUST.seedEdge)];
  return (x, y, z) => {
    const [a, out] = onRing(x, y);
    // Pale where the strands lie against each other, brown where they stand out, and darker where the oven was hotter.
    const proud = Math.hypot(out, z);
    let c = mixed(pale, mid, soft(proud, 6.4, 9.2));
    c = mixed(c, dark, 0.5 * soft(out, 2, 9));
    c = mixed(c, burnt, 0.5 * soft(Math.sin(2 * a + 1) + 0.6 * Math.sin(5 * a + 2) + 0.14 * proud, 1.5, 2.5));
    const s = seed(x, y, z);
    return mixed(mixed(c, edge, soft(s, 0, 0.3)), sesame, soft(s, 0.25, 0.7));
  };
})();

/** What does not go round with its face, turned back so far. */
const upright = ({ g }: Pose): Move => ({ turn: [0, 0, -faceOf(g)], about: MID });

const body: Part = {
  on: "head",
  form: { solid: dough, from: [-R - T - 2.5, Y - R - T - 2.5, -T - 2.5], to: [R + T + 2.5, Y + R + T + 2.5, T + 2.5], fine: 1.15, paint: baked },
  stuff: BAKED,
  // It rolls on the floor without slipping, whatever its face does.
  moves: ({ g }) => ({ turn: [0, 0, doughOf(g) - faceOf(g)], about: MID }),
};

/** A short arm of the same dough with a round hand: it hangs from 0, 0, 0. */
const arm: Part = {
  on: "limb", both: true, root: [0, 1, 0],
  form: {
    solid: join(2, rope([[-1, 0, 0, 4], [0.8, 5, 0.8, 3.4], [1.2, 8.6, 1.4, 3.1]], 2), ball([1.2, 11.4, 1.8], 4.3, 4.1, 4.3)),
    from: [-7, -6, -7], to: [8, 18, 9], fine: 1.4,
    paint: (() => { const [a, b, tip] = [rgb(CRUST.mid), rgb(CRUST.dark), rgb(CRUST.pale)]; return (_x, y) => mixed(mixed(a, b, soft(y, 0, 7)), tip, soft(y, 7, 10.5)); })(),
    gives: (_x, y) => Math.max(0, y / 12) ** 1.2,
  },
  stuff: BAKED,
  bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.3 * g.lag - 0.3 * a.fore, 0, 0.2 * Math.min(1, a.raise) + 0.3 * a.wave]; },
};

const tube = ring(MID, R, T, "z");
/** The paper it is handed over in, in the session's colour: under it, and it stays there. */
const paper: Part = {
  on: "head",
  form: {
    solid: (() => { const shell = cut(1.2, swell(tube, 3), swell(tube, 1.1)); return (x, y, z) => Math.max(shell(x, y, z), 45.4 - y + 0.8 * Math.cos(1.1 * x)); })(),
    from: [-26, 42, -14], to: [26, 56, 14], fine: 1.5, paint: plain("#FFFFFF"),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.1 },
  shows: (p) => (p.accent ? 1 : 0),
  tint: (p) => (p.accent ? [p.accent[0], p.accent[1], p.accent[2], 0.92] : null),
  moves: upright,
};

/**
 * Fresh from the oven in the morning: three wisps of steam, drawn flat over the picture as the tea glass has them
 * (threads of clay read as grey squiggles). They rise from its upper rim, sway, and are gone before they are high.
 */
function steam(s: Stage, { aside, lift, headDy, upright }: Flat): void {
  const much = steamOf(s) * soft(upright, 0.6, 0.95);
  if (much <= 0.02 || s.d1 <= 0.01) return;
  const { ctx } = s;
  const color = signColors().huff;
  ctx.save();
  ctx.translate(aside, headDy - lift);
  for (let i = 0; i < 3; i++) {
    const u = (s.t * 0.1 + i / 3 + 0.05 * Math.sin(s.t * 0.4 + i)) % 1;
    const a = much * Math.sin(Math.PI * u) * (0.75 - 0.2 * i);
    if (a < 0.02) continue;
    const x = (i - 1) * 11 + 3.4 * Math.sin(u * 3.6 + i * 2.1);
    const y = Y - R - T - 5 - 20 * u;
    const curl = 4.8 * Math.sin(u * 4 + i);
    const path = (c: CanvasRenderingContext2D) => {
      c.moveTo(x, y + 7);
      c.quadraticCurveTo(x + curl, y + 3, x - 0.4 * curl, y - 1);
      c.quadraticCurveTo(x - curl, y - 4.4, x + 0.3 * curl, y - 8);
    };
    // A soft breath, and a brighter thread in it.
    ctx.globalAlpha = 0.17 * a * s.d1;
    s.strokes(color, 7.4 - 2.2 * u, path);
    ctx.globalAlpha = 0.46 * a * s.d1;
    s.strokes(color, 2.6 - 1.2 * u, path);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export const simit: Figure = {
  over: steam,
  parts: [body, arm, paper],
  head: swell(tube, 0.9),
  eye: eyeOf(C, { x: flat.eye.x, y: flat.eye.y, r: 7.7, sunk: 0.12, ahead: 0.85 }, "#E6A655"),
  mouth: { y: Y + R, wide: 6.4, tall: 5.6, two: 0, curl: 2.1, thick: 1, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 25.6, y: 6.6, r: 4.6, color: rgb(C.blush) },
  shoulder: [34.6, flat.shoulder.y, 2],
  foot: [0, 0, 0],
  headBall: [0, Y, 0, 36],
  bodyBall: [0, Y + 14, 0, 22],
  whole: "stands",
  turns: 0,
  // Spun like a coin it leans back as it goes round, lower and lower, until it lies on its back; teetering, all of it rolls.
  rolls: ({ g }) => {
    const [low, round] = spinOf(g);
    return { at: [0, R * (1 - Math.cos(low)), 0], turn: [-low, round, faceOf(g)], about: MID };
  },
  wears: { hat: { at: [0, Y - R - T - 1, 0] }, flower: { at: [31, 2, 6] }, bow: { at: [-31, 2, 6] }, shades: { at: [0, flat.eye.y, T + 3] } },
};
