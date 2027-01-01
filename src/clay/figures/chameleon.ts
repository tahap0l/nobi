// The chameleon, in the round: a drop of a head with its casque swept back, two turrets that look where they like, a
// tail rolled up beside it, and a skin that takes on the colour of what is going on.

import { chameleon as flat } from "../../baykus/others";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { field, sheet } from "../relief";
import { ball, blown, front, join, move, ring, rope, turn, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { eyeOf, halves, spine, studs } from "./common";

const C = flat.colors;
const { sin, cos, min, max, abs, hypot } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Small scales, dry: the rows of round tips a bird has in down are a lizard's skin when they are small and flat. */
const SCALES: Stuff = { skin: 1, size: 4.6, depth: 0.18, gloss: 0.1 };
const SMOOTH: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.14 };

// ── Head ─────────────────────────────────────────────────────────────────────

const HEAD = sym([0, -58], [6, -56], [13, -44], [25, -33], [36, -20], [38.6, -4], [32, 9], [18, 15.4], [0, 16.4]);
/** Its point is a casque: narrow from the front as it was drawn, long from the side, and swept back. */
const drop = blown(halves(HEAD), -57.6, 16.3, (y) => 0.87 + 0.34 * soft(-y, 26, 56), 2.1, (y) => -11 * soft(-y, 16, 58));
/** A short snout for its wide mouth to go round. */
const skull = join(6, drop, ball([0, 3.4, 26.5], 17, 8.6, 9.4));

/** What its crown does as ears would: up when it is keen, down when it is low. Whatever lies on its head goes along. */
const crown = ({ g }: Pose): Move => ({ size: [1, 1 + 0.07 * g.up - 0.07 * g.down + 0.05 * g.flick, 1], about: [0, 12, 0] });
/** The casque is horn, and gives only at its point: forward when it is low, back when it is keen. */
const point = (_x: number, y: number) => soft(-y, 30, 58);
const nods = ({ g }: Pose): V3 => [0.16 * g.down - 0.1 * g.up, 0, 2 * g.quiver + 0.12 * g.flick * g.flickSide];
const HORN = [5, 0.5] as const;

/** The band over its casque, from its brow over the point and down to its nape. */
const CASQUE = field(sym([0, -60], [6, -57], [10.6, -44], [12, -31], [7, -23], [0, -21]), 0.8);
const NAPE = field(sym([0, -60], [6, -57], [10.6, -44], [11.5, -28], [9, -10], [5, 4], [0, 7]), 0.8);
const band = join(0, sheet(skull, CASQUE, 1.2), sheet(skull, NAPE, 1.2, true));
const crested = join(0, skull, band);
/** The small pale knobs on it. */
const KNOBS = ([[-5, -28, 1.7], [5, -28, 1.7], [0, -34, 1.9], [-3.6, -40.5, 1.6], [3.6, -40.5, 1.6], [0, -46.5, 1.5]] as const).map(([x, y, r]) => [x, y, front(crested, x, y), r] as const);
const knobs = studs(crested, KNOBS, 0.5);

const casque: Part = {
  on: "head", root: [0, -26, -2], changes: true, loose: HORN, moves: crown, bend: nods,
  form: {
    solid: band, under: skull, from: [-16, -62, -40], to: [16, 12, 36], fine: 1.8, gives: point,
    paint: (() => {
      const [teal, green] = [rgb(C.mark), rgb(C.headBottom)];
      return (_x, y, z) => mixed(teal, green, z > 0 ? soft(y, -50, -20) : soft(y, -46, 6));
    })(),
  },
  stuff: SMOOTH,
};

// ── Eyes ─────────────────────────────────────────────────────────────────────

/** A turret is a ball in the head that turns in it: where its middle is, how far out of the front it looks at rest, and how large it is. */
const [EYE_X, EYE_Y, EYE_R] = [20.6, -14, 7.2] as const;
const [OUT, BALL] = [0.2, 13.4] as const;
const PEAK = front(skull, EYE_X, EYE_Y) + 6.4;
const HUB: V3 = [EYE_X - BALL * sin(OUT), EYE_Y, PEAK - BALL * cos(OUT)];
/** Skin drawn together round the eye, and a fold further out. */
const turret = move(turn(join(1.6, ball([0, 0, 0], BALL), ring([0, 0, 10], 9, 1.8, "z")), [0, OUT, 0]), HUB[0], HUB[1], HUB[2]);

/**
 * Where an eye looks against where it looks at rest: what both are told, what a trick asks of each (`Stage.apart`), and
 * what each does by itself while nothing is the matter: the two seldom agree. Dizzy, they go round, each its own way.
 */
function looks({ g }: Pose, side: number): Move {
  const own = g.still ? 0 : g.live * (1 - g.approval) * (1 - g.danger) * (1 - g.asleep);
  const roll = g.still ? side * 0.8 : g.t * 9 * side;
  const gx = clamp(g.gazeX + side * g.apart + own * 0.9 * sin(g.t * 0.7 + side * 1.9), -1, 1) * (1 - g.dizzy) + cos(roll) * g.dizzy;
  const gy = clamp(g.gazeY + side * 0.8 * g.apart + own * 0.7 * sin(g.t * 0.9 + side * 2.6), -1, 1) * (1 - g.dizzy) + sin(roll) * g.dizzy;
  // Made for the right one: the other is its mirror image, and looks to your right by turning the other way.
  return { turn: [-0.28 * gy, 0.3 * gx * side, 0], about: HUB };
}

const turrets: Part = {
  on: "head", both: true, changes: true, moves: looks,
  form: {
    solid: turret, under: (x, y, z) => skull(x, y, z) + 2.5, from: [2, -32, 8], to: [40, 4, 42], fine: 1.5,
    paint: (() => {
      const [pale, green, fold] = [rgb(C.light), rgb(C.headBottom), rgb(C.crease)];
      return (x, y, z) => {
        // How far from the middle of what it looks out of.
        const [dx, dy, dz] = [x - HUB[0], y - HUB[1], z - HUB[2]];
        const along = dx * sin(OUT) + dz * cos(OUT);
        const far = Math.sqrt(max(0, dx * dx + dy * dy + dz * dz - along * along));
        const c = mixed(pale, green, soft(y, EYE_Y - 12, EYE_Y + 13));
        return mixed(c, fold, 0.5 * soft(far, 10.6, 11.3) * soft(-far, -12.8, -11.9));
      };
    })(),
  },
  stuff: SMOOTH,
};

const nostril: Part = {
  on: "head", both: true, moves: crown,
  form: { solid: ball([2.8, -5.6, front(skull, 2.8, -5.6) - 0.5], 1.5, 1.2, 1.1), from: [0, -9, 28], to: [6, -2, 40], fine: 0.8, paint: plain(C.nose) },
  stuff: SMOOTH,
};

/** Its tongue: it darts out whenever its mouth opens and it is not for a word. */
const MOUTH: V3 = [0, 3.6, front(skull, 0, 3.6) - 2];
const tongue: Part = {
  on: "head",
  form: {
    solid: join(1.2, rope([[MOUTH[0], MOUTH[1], MOUTH[2], 1.7], [4.5, 9.5, MOUTH[2] + 8, 1.5], [10, 12, MOUTH[2] + 15, 1.5]], 1.2), ball([12.6, 12, MOUTH[2] + 18], 3.3, 3, 3.3)),
    from: [-4, 0, MOUTH[2] - 4], to: [19, 18, MOUTH[2] + 25], fine: 1.1, paint: plain(C.tongue),
  },
  stuff: { ...SMOOTH, gloss: 0.5 },
  moves: ({ g }) => { const far = g.mouth * (1 - g.speaks); return far > 0.03 ? { size: far, about: MOUTH } : null; },
};

// ── Body ─────────────────────────────────────────────────────────────────────

const BODY = sym([0, -14], [13, -12], [23, 2], [30, 20], [30, 38], [21, 49.6], [9, 51], [0, 51]);
const body = blown(halves(BODY), -13.6, 50.8, 0.86, 2.05, (y) => 2 * soft(y, 4, 32));
const BELLY = field(sym([0, 4], [10, 7], [16.4, 20], [16, 38], [8, 48], [0, 49]), 0.9);
const belly: Part = {
  on: "body",
  form: { solid: sheet(body, BELLY, 1.5), under: body, from: [-20, 0, 6], to: [20, 53, 34], fine: 1.8, paint: fading(4, 50, C.belly, C.bellyMark) },
  stuff: SMOOTH,
};
/**
 * Three stripes on each flank, lower behind than in front, that run out towards its back; its belly lies over where they
 * begin. Each is highest along its middle and nothing at its edge, as colour that was laid on thickly.
 */
const striped: Solid = (x, y, z) => {
  const wide = 3.3 * soft(z, -19, 3);
  const off = min(abs(y - 10 + 0.26 * z), abs(y - 22 + 0.26 * z), abs(y - 34 + 0.26 * z));
  if (off > wide + 2) return off - wide;
  const d = body(x, y, z) - (0.42 + 0.45 * max(0, 1 - (off / max(wide, 0.5)) ** 2)) * min(1, wide / 2.4);
  const e = off - wide;
  const h = max(0.8 - abs(d - e), 0) / 0.8;
  return max(d, e) + h * h * 0.2;
};
const stripes: Part = {
  on: "body",
  form: { solid: striped, under: body, from: [-34, -4, -30], to: [34, 50, 32], fine: 1.8, paint: plain(C.mark) },
  stuff: SMOOTH,
};

/** Rolled up, as it was drawn; its end comes a little towards you, so that it lies beside itself and not in itself. */
const TAIL = spine(20, 39, 92, 0.5, 13, 3, (u) => -(3.2 + 10.9 * u), 22).map(([x, y, r], i, all): [number, number, number, number] => [x, y, -15 + 9 * (i / (all.length - 1)) ** 1.4, r]);
const ROOT: V3 = [13, 39.5, -12];
const tail: Part = {
  on: "body", root: ROOT, trails: 1.4, changes: true, loose: [2.2, 0.25],
  form: {
    solid: rope([[ROOT[0], ROOT[1], ROOT[2], 6.6], ...TAIL], 1.2), from: [4, 6, -26], to: [56, 52, 2], fine: 1.65,
    paint: fading(0, 50, C.headBottom, C.bodyTop),
    gives: (x, y, z) => soft(hypot(x - ROOT[0], y - ROOT[1], z - ROOT[2]), 6, 40),
  },
  stuff: SCALES,
  // It wags; and startled, it comes a little undone.
  bend: ({ g }) => [0, 0.2 * g.wag, 0.6 * g.wag + 0.22 * g.puff],
};

/** An arm, and a hand of two lobes that can hold a twig. Made for your right. */
const arm: Part = {
  on: "limb", both: true, root: [0, 2, 0], changes: true,
  form: {
    solid: join(2.2, rope([[0, 0, 0, 5.4], [1.8, 9.5, 1.5, 5], [1.4, 17.5, 3.4, 4.5]], 2.5), ball([-1.9, 22, 4.6], 3.3, 3.5, 3.3), ball([3.6, 22.2, 4.4], 3.3, 3.5, 3.3)),
    from: [-9, -8, -8], to: [11, 29, 12], fine: 1.6,
    paint: (() => {
      const coat = fading(-4, 26, C.wing, C.wingTip);
      const mitt = rgb(C.feet);
      return (x, y, z, nx, ny, nz) => mixed(coat(x, y, z, nx, ny, nz), mitt, soft(y, 16.5, 19));
    })(),
    gives: (_x, y) => max(0, y / 24) ** 1.3,
  },
  stuff: SMOOTH,
  bend: ({ arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [-0.3 * a.fore, 0, 0.18 * min(1, a.raise) + 0.3 * a.wave]; },
};

/** A foot of two toes. */
const foot: Part = {
  on: "foot", both: true, changes: true,
  form: {
    solid: join(1.5, ball([0, -4, -1], 6.4, 4.1, 5.4), ball([-4.1, -3.4, 5.2], 4.4, 3.5, 5.8), ball([4.3, -3.4, 5.2], 4.4, 3.5, 5.8)),
    from: [-11, -11, -9], to: [11, 2, 14], fine: 1.5, paint: fading(-8, 0, C.feet, C.crease),
  },
  stuff: SMOOTH,
};

// The lamp makes it lighter than it was drawn: its colours go further down it than its own height.
const headPaint: Paint = (() => {
  const base = fading(-56, 84, C.headTop, C.headBottom);
  const teal = rgb(C.mark);
  // Its very point is of the casque's colour through and through.
  return (x, y, z, nx, ny, nz) => mixed(base(x, y, z, nx, ny, nz), teal, soft(-y, 47, 52));
})();

export const chameleon: Figure = {
  parts: [
    { on: "head", form: { solid: skull, under: band, from: [-42, -62, -42], to: [42, 20, 40], fine: 2.5, paint: headPaint, gives: point }, stuff: SCALES, root: [0, -26, -2], changes: true, loose: HORN, moves: crown, bend: nods },
    casque,
    { on: "head", form: { solid: knobs, under: crested, from: [-9, -52, -6], to: [9, -24, 34], fine: 0.9, paint: plain(C.light), gives: point }, stuff: SMOOTH, root: [0, -26, -2], loose: HORN, moves: crown, bend: nods },
    turrets, nostril, tongue,
    { on: "body", form: { solid: body, under: belly.form.solid, from: [-34, -18, -30], to: [34, 55, 32], fine: 2.6, paint: fading(-14, 110, C.bodyTop, C.bodyBottom) }, stuff: SCALES, changes: true },
    belly, stripes, tail, arm, foot,
  ],
  head: join(0, skull, turret, (x, y, z) => turret(-x, y, z)),
  eye: eyeOf(C, { x: EYE_X, y: EYE_Y, r: EYE_R, sunk: 0.3, ahead: 0, reach: 0.5, rides: looks, changes: true, lid: rgb(C.light), face: rgb(C.light) }),
  mouth: { y: 2.2, wide: 13, tall: 5, thick: 0.85, two: 0, curl: 2.3, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue) },
  cheeks: { x: 27, y: -1.5, r: 5.4, color: rgb(C.blush) },
  collar: { y: 17.5 },
  shoulder: [21.5, 12, 17],
  foot: [11.6, 0, 15],
  headBall: [0, -10, 0, 34],
  bodyBall: [0, 26, 0, 27],
};
