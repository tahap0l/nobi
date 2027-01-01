// The paper boat, in the round: the boat every child folds from a page. Flat planes that meet in creases, thin doubled
// walls one can look into, a sail in the middle. Paper does not squash, it folds: its points flap and dip, its sail
// goes up and down, a point gets a dog-ear. Its face is drawn on it; it runs up a flag when it is glad, rows with two
// toothpicks, and lies on a little water of its own.

import { paperboat as flat } from "../../baykus/wares";
import { mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { ball, block, join, limb, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf } from "./common";

const C = flat.colors;
const { sin, cos, min, max, abs, hypot, PI } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const PAPER: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.02 };
const [PLANE, INSIDE, RULE, MARGIN, WET] = ["#F0F3F9", "#A3AFC8", "#6F9AE8", "#E8405C", "#A9BEE2"].map(rgb);
/** Paper in the light is brighter than anything else here: its sides lean away from the lamp, and are white all the same. */
const LIT = [1.3, 1.3, 1.32] as const;
const SHEET = [1.12, 1.14, 1.2] as const;
const TURN = rgb("#C3CDDF");

// ── The hull ─────────────────────────────────────────────────────────────────
// Its measures are the drawn one's: its points at ±50, −10, its rim in the middle at 4, its keel at 47.4 and 27 to either side.

const [KEEL, KEEL_X, RIM_Y, SLOPE] = [47.4, 27, 4, 0.28] as const;
/** How far a side leans out for its height, and how much an end closes towards its point. */
const [LEAN, CLOSE, WALL] = [0.33, 1.15, 2.5] as const;
const unit = (x: number, y: number, z: number) => 1 / hypot(x, y, z);
const [nSide, nEnd, nTop] = [unit(0, LEAN, 1), unit(0.928, 0.372, CLOSE), unit(SLOPE, 1, 0)];
/** How far inside each of its planes a place is (below 0 inside): its side, its end and its rim. Made for one quarter; the others are its mirror images. */
const side = (y: number, z: number) => (LEAN * (y - KEEL) + abs(z)) * nSide;
/** A fold is sharp, and still a hair round: what is folded is paper, and no knife. */
const fold = (v: number, round = 1.1) => Math.sqrt(v * v + round * round) - round;
const end = (x: number, y: number, z: number) => (0.928 * (abs(x) - KEEL_X) + 0.372 * (y - KEEL) + CLOSE * fold(z)) * nEnd;
const both = (a: number, b: number, melt = 1.2) => { const h = max(melt - abs(a - b), 0) / melt; return max(a, b) + (h * h * melt) / 4; };
const rim = (x: number, y: number) => -(y + SLOPE * abs(x) - RIM_Y) * nTop;
/** The room in it. */
const room = (x: number, y: number, z: number) => max(side(y, z), end(x, y, z)) + WALL;
const hull: Solid = (x, y, z) => both(both(max(side(y, z), end(x, y, z)), -room(x, y, z), 0.8), rim(x, y), 0.9);

/** How it rocks on its water with every breath, about its keel; whatever is on it goes along. */
/** A boat goes bow first and shows its side: of a turn of its face it takes the lesser part. */
const afloat = ({ g, yaw }: Pose, at = 1): Move => ({ turn: [0, -0.5 * at * sin(yaw), 0.034 * at * g.breath * (1 - g.asleep)], about: [0, KEEL, 0] });
/** A fright that is on it, and how much it is crumpled by that and by what it has not got over yet. A hand smooths it. */
const fright = ({ g }: Pose): number => clamp(max(g.scare, 2 * (g.surprise - 0.5)), 0, 1);
const crumpled = (p: Pose): number => clamp(max(fright(p), 0.5 * p.g.danger, 0.9 * p.g.ruffled) - 0.8 * p.g.pet, 0, 1);
/** Between two of its shapes it is folded together for a moment (`Stage.own` above nought: boat, hat, dart, boat); and which it is in. */
const folded = ({ g }: Pose): readonly [shape: number, open: number] => { const q = 3 * clamp(g.own, 0, 1); return [Math.round(q) % 3, abs(cos(PI * q))]; };

const hullPaint: Paint = (x, y, z, _nx, ny) => {
  // Seen from inside it is in its own shade; outside it is the page it was: ruled, with a margin, its hem the brightest of it.
  if (room(x, y, z) < 0.5 * WALL && ny < 0.5) return INSIDE;
  const below = y + SLOPE * abs(x) - RIM_Y;
  let c = mixed(LIT, SHEET, soft(below, 3.4, 5));
  const line = abs(((y - 15.2 + 80) % 8.4) - 4.2);
  c = mixed(c, RULE, 0.85 * soft(line, 3.1, 3.8) * soft(below, 8, 10) * (y < KEEL - 7 ? 1 : 0));
  // The red margin of the exercise book, and the fold down its middle, which catches the light.
  c = mixed(c, [1.75, 1.75, 1.78], 0.55 * soft(-abs(x), -1.3, -0.3) * (z > 0 && y < 24 ? 1 : 0));
  // Its ends are turned away.
  c = mixed(c, TURN, 0.45 * soft(end(x, y, z) - side(y, z), -1.5, 0.5));
  return mixed(c, WET, 0.6 * soft(y, KEEL - 7, KEEL - 5));
};

const HINGE: V3 = [KEEL_X + 3, 22, 0];
const hullPart: Part = {
  on: "head", both: true, root: HINGE, loose: [6.5, 0.5],
  form: {
    solid: (x, y, z) => max(hull(x, y, z), -x), from: [-2, -14, -19], to: [54, 51, 19], fine: 1.4, paint: hullPaint,
    // Its points are what gives: a fold from the rim down to the keel's end.
    gives: (x, y) => soft(x - 0.16 * (KEEL - y), 26, 37),
  },
  stuff: PAPER,
  bend: (p, at) => {
    const { g } = p;
    const give = clamp(g.squash, -1.5, 1.5);
    // They go down and out when it lands and up when it stretches; they flap after whatever moved it; crumpled, they come in.
    const down = 0.09 * give - 0.5 * g.stretch + 0.5 * g.lag + 0.1 * g.down - 0.08 * g.up;
    // A dog-ear (`Stage.other`): its right point folds right over.
    const ear = at > 0 ? 2.7 * clamp(g.other, 0, 1) : 0;
    // At rest they are a little bent, as paper is that has been folded by hand: one forward, one back.
    return [0, 0.07 * at + 0.5 * crumpled(p) + 0.3 * g.twitch(at) - ear, -0.04 + down + g.quiver];
  },
  moves: (p, at) => {
    const [shape, open] = folded(p);
    const k = 0.4 + 0.6 * open;
    // Folded together it is low and narrow; as a hat it is a brim, as a dart long and thin.
    const size: V3 = shape === 1 ? [0.94, max(0.42, 0.8 * k), 1.1] : shape === 2 ? [1.12, max(0.42, 0.8 * k), 0.45] : [1, k, 0.3 + 0.7 * open];
    return { ...afloat(p, at), size };
  },
};

// ── The sail ─────────────────────────────────────────────────────────────────

const [SAIL_Y, SAIL_X, SAIL_Z] = [-40, 22, 9.5] as const;
const nSail = unit(45 / SAIL_X, -1, 45 / SAIL_Z);
/** It stands in the hull, and is no wider down there than that has room. */
const sail: Solid = (x, y, z) => max(((45 / SAIL_X) * abs(x) + (45 / SAIL_Z) * fold(z, 1) - (y - SAIL_Y)) * nSail, y - 41, room(x, y, z) - 0.6);
/** How much higher its top is than it was folded: it goes up when it stretches, down when it lands, and lies down to sleep. */
const hoist = (p: Pose): number => {
  const { g } = p;
  const [shape, open] = folded(p);
  const high = 1 + (46 * g.stretch - 2.6 * clamp(g.squash, -1.5, 1.5)) / 45 - 0.12 * crumpled(p) + 0.05 * g.up - 0.1 * g.down;
  return high * (1 - 0.72 * soft(g.asleep, 0.1, 0.9)) * (shape === 1 ? 1.28 : shape === 2 ? 0.5 : 1) * (0.35 + 0.65 * open);
};
const sailPart: Part = {
  on: "head", loose: 0,
  form: {
    solid: sail, from: [-30, -45, -15], to: [30, 45, 15], fine: 1.4,
    paint: (_x, y) => mixed(LIT, SHEET, soft(y, -30, 8)),
  },
  stuff: PAPER,
  // Lower, it is narrower too: as much as the hull is, so that it stays inside.
  moves: (p) => ({ ...afloat(p), size: [folded(p)[0] === 1 ? 1.25 : 1, hoist(p), min(0.8, hoist(p)) * (folded(p)[0] === 2 ? 0.5 : 1)] }),
};

// ── Its flag, its oars and its water ─────────────────────────────────────────

/** Glad, it runs up a flag: a toothpick for a mast, and a pennant. */
const glad = ({ g }: Pose): number => clamp(max(g.joy, g.finished, 1.3 * g.happy - 0.3, g.love), 0, 1) * (1 - g.asleep) * (1 - g.hat);
const onTop = (p: Pose): Move | null => {
  const up = glad(p);
  if (up < 0.03 || folded(p)[0] !== 0) return null;
  // It stands on the top of the sail, wherever that is just now.
  return { at: [0, (KEEL - SAIL_Y) * (1 - hoist(p)), 0], turn: [0, 0, -0.12 + 0.2 * p.g.lag], size: [1, up, 1], about: [0, SAIL_Y + 2, 0] };
};
const mast: Part = {
  on: "head", loose: 0, moves: onTop,
  form: { solid: limb([0, SAIL_Y + 3, 0], [0, SAIL_Y - 21.5, 0], 1.15, 0.85), from: [-4, SAIL_Y - 26, -4], to: [4, SAIL_Y + 7, 4], fine: 0.85, paint: plain("#C39A5C") },
  stuff: PAPER,
};
const FLAG: V3 = [0.6, SAIL_Y - 16.4, 0];
const pennant: Part = {
  on: "head", root: FLAG, loose: [4, 0.12], moves: onTop,
  form: {
    // A long triangle: as high as the mast has room at its foot, a point at its end.
    solid: (x, y, z) => max((abs(y - FLAG[1]) + 0.37 * (x - 13.6)) * 0.94, -x + 0.4, abs(z) - 1.05),
    from: [-3, SAIL_Y - 25, -4], to: [18, SAIL_Y - 8, 4], fine: 0.95,
    paint: (_x, y) => mixed(rgb("#FF8A8E"), rgb("#E5484D"), soft(y, FLAG[1] - 2.5, FLAG[1] + 1)), gives: (x) => clamp(x / 13, 0, 1),
  },
  stuff: PAPER,
  bend: ({ g }) => [0, 0.5 * sin(g.t * 5.2) * g.live * (g.still ? 0 : 1) + 0.6 * g.wag, 0.07 * g.breath],
};

/** A toothpick with a slip of paper round its end: out only while there is something to do with it. */
const oar: Part = {
  on: "limb", both: true, loose: 0,
  form: {
    solid: join(0.5, limb([0, -6, 0], [0.8, 37, 1], 1.1, 1), block([0.9, 33, 1.2], 4.6, 6.8, 1.15, 0.5)), from: [-7, -10, -4], to: [9, 43, 6], fine: 0.9,
    paint: (_x, y, _z, _nx, _ny, nz) => (y > 25.6 ? mixed(LIT, SHEET, soft(-nz, -0.2, 0.6)) : rgb("#C39A5C")),
  },
  stuff: PAPER,
  shows: ({ g, arms }, at) => (folded({ g } as Pose)[0] !== 0 ? 0 : clamp(max(2.6 * arms[at < 0 ? 0 : 1].raise, g.holding, g.pointing, 2.4 * abs(g.pace), 2 * arms[at < 0 ? 0 : 1].fore) * 1.9 - 0.7, 0, 1) * (1 - g.asleep)),
};

/** The water it lies on: a thin sheet of it, with the rings that go out from the boat. It stays on the floor when the boat is lifted. */
const RINGS = 3;
const water: Part = {
  on: "body", loose: 0,
  form: {
    solid: ((): Solid => {
      const sheet = ball([0, 49.3, 0], 45, 2.3, 30);
      return (x, y, z) => { const d = sheet(x, y, z); return d > 2 || y > 49.3 ? d : d - 0.32 * cos(RINGS * 2 * PI * hypot(x / 45, z / 30)) * soft(hypot(x / 45, z / 30), 0.3, 0.6); };
    })(),
    from: [-49, 45, -34], to: [49, 53.4, 34], fine: 2,
    paint: (x, _y, z) => mixed(rgb("#9CCBFA"), rgb("#4F8EDC"), soft(hypot(x / 45, z / 30), 0.2, 1)),
  },
  stuff: { skin: 0, size: 1, depth: 0, gloss: 0.9, clear: 0.42 },
  moves: ({ g, lift, lean }) => {
    // Stirred, its rings go further out (`Stage.own` below nought, and whenever the boat has just come down).
    const stir = clamp(abs(g.squash) + max(0, -g.own), 0, 1);
    const wide = 1 + 0.02 * g.breath + 0.07 * stir;
    return { at: [0, lift, 0], turn: [0, 0, -lean], size: [wide, 1, wide], about: [0, 51, 0] };
  },
  // Head over heels it has left its water, which nobody could turn with it.
  shows: ({ g, flip, spin }) => (1 - g.aloft) * (1 - 0.5 * soft(g.asleep, 0, 1)) * (abs(sin(flip / 2)) + abs(sin(spin / 2)) > 0.03 ? 0 : 1),
};

/** In the session's colour: a line drawn along its hem. */
const hem: Part = {
  on: "head", loose: 0, moves: hullPart.moves,
  form: {
    solid: (x, y, z) => max(max(side(y, z), end(x, y, z)) - 0.5, -(max(side(y, z), end(x, y, z)) + 1.7), abs(y + SLOPE * abs(x) - RIM_Y - 7.6) * 0.96 - 1.4),
    from: [-53, -8, -19], to: [53, 18, 19], fine: 1.3, paint: () => [1, 1, 1],
  },
  stuff: PAPER,
  tint: ({ accent }) => (accent ? [accent[0], accent[1], accent[2], 1] : [0, 0, 0, 0]),
  shows: ({ accent }) => (accent ? 1 : 0),
};

const PENCIL = rgb(C.line);
/** Its face is drawn on its near side, and stays there whatever the boat does: a mouth in pencil, and a blush in crayon. */
const onSide = (z: number, y: number) => z - LEAN * (KEEL - y);
const drawn = (p: Pose): Move => hullPart.moves!(p, 1)!;
const smile: Part = {
  on: "head", loose: 0, form: { solid: (x, y, z) => max(hypot(hypot(x, y - 24.6) - 6.2, onSide(z, y) - 0.25) - 0.72, 28.6 - y), from: [-8, 27, 3], to: [8, 33.5, 10], fine: 0.6, paint: () => PENCIL },
  stuff: PAPER,
  moves: (p) => (p.g.mouth > 0.12 ? null : drawn(p)),
};
const gape: Part = {
  on: "head", loose: 0, form: { solid: (x, y, z) => ball([0, 30.6, 0], 2.9, 3.1, 0.75)(x, y, onSide(z, y) - 0.1), from: [-5, 26, 3], to: [5, 35, 9], fine: 0.7, paint: plain(C.mouth) },
  stuff: PAPER,
  moves: (p) => {
    if (p.g.mouth <= 0.12) return null;
    const to = drawn(p);
    const size = to.size as V3;
    // Wider and higher as it opens; its foot stays on the paper.
    return { ...to, size: [size[0] * (0.75 + 0.35 * p.g.mouth), size[1], size[2]] };
  },
};
/** The red margin of the exercise book: one line, down its near side on your left. */
const margin: Part = {
  on: "head", loose: 0, moves: drawn,
  form: { solid: (x, y, z) => max(abs(x + 24) - 0.55, abs(onSide(z, y)) - 0.45, rim(x, y) + 0.4, y - KEEL + 6), from: [-27, 6, 0], to: [-21, 44, 16], fine: 0.75, paint: () => MARGIN },
  stuff: PAPER,
};
const blush: Part = {
  on: "head", both: true, loose: 0, form: { solid: (x, y, z) => ball([21, 26.4, 0], 4.4, 2.9, 0.6)(x, y, onSide(z, y) - 0.05), from: [15, 22, 4], to: [27, 31, 10], fine: 0.8, paint: plain(C.blush) },
  stuff: { ...PAPER, glows: 0.4 },
  moves: (p, at) => hullPart.moves!(p, at)!,
  shows: ({ g }) => 0.75 * min(1, g.blush),
};
export const paperboat: Figure = {
  parts: [hullPart, sailPart, margin, smile, gape, blush, mast, pennant, hem, oar, water],
  head: hull,
  // Drawn in pencil: a dot pressed hard, taller than wide, with a small light in it.
  eye: { ...eyeOf(C, { x: 12.8, y: 17, r: 5, tall: 1.3, sunk: 0.16, ahead: 0, reach: 0.55, rides: (p, at) => hullPart.moves!(p, at)!, face: PLANE, lid: PLANE }), iris: PENCIL, rim: PENCIL, pupil: PENCIL },
  shoulder: [25, -3, 16.5],
  hand: [0.9, 35, 1.2],
  foot: [0, 0, 0],
  headBall: [0, 26, 0, 0],
  bodyBall: [0, 30, 0, 0],
  // What is worn round a neck goes round its sail, where that comes out of the hull.
  throat: { y: RIM_Y - 5, r: 20.5, deep: 0.46 },
  // A hat sits on the top of its sail, and goes up and down with that: no lower than its rim, where it lies when the sail is down.
  wears: { hat: { at: [0, SAIL_Y + 7.5, 0], size: 0.62, turn: [0, 0, 0] } },
  crown: (p) => ({ at: [0, min((KEEL - SAIL_Y) * (1 - hoist(p)), RIM_Y - SAIL_Y - 12), 0] }),
};
