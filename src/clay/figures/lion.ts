// The lion, in the round.

import { lion as flat } from "../../baykus/beasts";
import { tone } from "../../baykus/parts";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, within, type Paint } from "../cast";
import type { Figure, Part } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, cut, front, join, limb, ring, rope, type Solid, type V3 } from "../solids";
import { arm, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const GOLD = rgb(C.headTop);
const RUST = rgb(C.mark);
const RUST_LIGHT = rgb(tone(C.mark, 0.15));
const TIPS = rgb("#D98A3C");

// ── Head ─────────────────────────────────────────────────────────────────────

// A round face with full cheeks and a short, broad muzzle: two pads under a wide nose, and a small beard on its chin.
const skull = blown(profile([-40, 8], [-38.6, 18], [-34.5, 26], [-26, 31.4], [-15, 32.8], [-5, 32.2], [3, 28], [9, 21.5], [13, 13], [15.6, 6]), -40, 15.6, 0.84);
const muzzle = join(3,
  both(ball([6, -1.4, 30.4], 8.2, 6.8, 7.6)), ball([0, 6, 28], 6.6, 5.6, 6.4),
  limb([0, 7, 29], [0, 12.8, 27.6], 4.6, 1.8), limb([0, -13, 26], [0, -5.5, 32.5], 6.4, 5.8),
);
const face = join(5, skull, both(ball([13, 2.5, 15.5], 14, 11.5, 11.5)), muzzle);

const MID = [0, -13.5] as const;
const LOW = 0.84;
/** What the mane grows from: a thick roll of it behind the face, all round; only the ends of the locks stand out of it. */
const roll = ((round: Solid): Solid => (x, y, z) => round(x, MID[1] + (y - MID[1]) / LOW, z) * LOW)(ring([MID[0], MID[1], -8], 32, 10, "z", 12));
const head = join(3, face, roll);

// The pale of its face: from under the eyes down, over the pads and the chin.
const CHEEKS = field(sym([0, -4], [10, -7], [22, -5], [34, -10], [38, 6], [18, 20], [0, 21]), 0.9);
const BRIDGE = field(sym([0, -30], [4.4, -27], [5.4, -14], [8, -6], [0, -2]), 0.9);
const pale: Part = {
  on: "head",
  form: { solid: sheet(face, CHEEKS, 0.8), under: face, from: [-37, -14, -3], to: [37, 23, 44], fine: 2, paint: fading(-8, 16, C.light, "#F6E2BC") },
  stuff: PLUSH,
};
const nose: Part = {
  on: "head", root: [0, -6, 36],
  form: { solid: join(1.6, ball([0, -6.8, 36.8], 5.9, 3.6, 3.2), ball([0, -4.4, 37.5], 2.8, 2.8, 2.5)), from: [-9, -13, 31], to: [9, 1, 43], fine: 1.2, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

// Round ears that stand before the mane.
const EAR = [25, -36.5, 11.5] as const;
const shell = ball(EAR, 9.2, 9, 4.6);
const hollow = ball([EAR[0] - 0.4, EAR[1] + 1, EAR[2] + 5.6], 6.3, 6.1, 4.6);
const ears: Part = {
  on: "head", both: true, root: [22.5, -30, 11],
  form: {
    solid: cut(1.6, shell, hollow), from: [11, -50, 2], to: [39, -22, 21], fine: 1.5,
    paint: (x, y, z, _nx, _ny, nz) => mixed(GOLD, RUST, soft(hollow(x, y, z), 1.3, 0.1) * soft(nz, -0.15, 0.25)),
    gives: (_x, y) => Math.min(1, Math.max(0, (-30 - y) / 14)),
  },
  stuff: PLUSH,
  bend: ({ g }, side) => [0.25 * g.down + 0.4 * g.lag, 0, 0.12 * g.down - 0.1 * g.up + 0.7 * g.twitch(side) + g.quiver * side],
  moves: ({ g }) => ({ at: [0, -1.6 * g.up + 2.4 * g.down, 0] }),
};

// Whiskers, pale against the mane they reach: they lift when it is pleased.
const whiskers: Part = {
  on: "head", both: true, root: [12, -1, 31],
  form: {
    solid: join(0, ...[-1, 0, 1].map((k) => limb([11.5, -1 + 1.7 * k, 31.5], [31.5, -3 + 4.4 * k, 26.4 - Math.abs(k)], 0.8, 0.52))),
    from: [9, -11, 22], to: [34.5, 5, 35], fine: 0.6, paint: plain("#F0DDB6"), gives: (x) => soft(x, 12, 31),
  },
  stuff: { ...HORN, gloss: 0.2 }, loose: [5, 0.3],
  bend: ({ g }) => [0, 0.2 * g.lag, -0.16 * g.happy + 0.18 * g.down + 0.1 * g.quiver],
};

// ── Mane ─────────────────────────────────────────────────────────────────────

type Hair = readonly [root: Joint, middle: Joint, end: Joint];
type Joint = readonly [along: number, across: number, z: number, r: number];

/** A lock as one solid: two limbs that run into each other. As `rope` has it, reckoned without a detour: it is asked a million times. */
function strand([[ax, ay, az, ar], [bx, by, bz, br], [cx, cy, cz, cr]]: Hair, melt = 2.4): Solid {
  const [ux, uy, uz, vx, vy, vz] = [bx - ax, by - ay, bz - az, cx - bx, cy - by, cz - bz];
  const [ul, vl] = [1 / (ux * ux + uy * uy + uz * uz), 1 / (vx * vx + vy * vy + vz * vz)];
  return (x, y, z) => {
    let [px, py, pz] = [x - ax, y - ay, z - az];
    let t = Math.max(0, Math.min(1, (px * ux + py * uy + pz * uz) * ul));
    [px, py, pz] = [px - ux * t, py - uy * t, pz - uz * t];
    const d = Math.sqrt(px * px + py * py + pz * pz) - (ar + (br - ar) * t);
    [px, py, pz] = [x - bx, y - by, z - bz];
    t = Math.max(0, Math.min(1, (px * vx + py * vy + pz * vz) * vl));
    [px, py, pz] = [px - vx * t, py - vy * t, pz - vz * t];
    const e = Math.sqrt(px * px + py * py + pz * pz) - (br + (cr - br) * t);
    const h = melt - Math.abs(d - e);
    return h > 0 ? Math.min(d, e) - (h * h) / (4 * melt) : Math.min(d, e);
  };
}

/**
 * Locks all round a middle, each in its own slice of the circle, as the drawn mane has them: `lock` says how one lies in
 * its slice (out from the middle, across, and towards you). Whatever their number, a place is only held against the
 * lock whose slice it is in and that one's two neighbours. `low`: how much lower the circle is than wide; `first`: where
 * the first of them stands, in slices from straight up.
 */
function locks(n: number, [cx, cy]: readonly [number, number], low: number, first: number, lock: (a: number, i: number) => Hair | null): Solid {
  const step = (2 * Math.PI) / n;
  const all = Array.from({ length: n }, (_, i) => {
    const a = (i + first) * step - Math.PI / 2;
    const hair = lock(a, i);
    return hair && { cos: Math.cos(a), sin: Math.sin(a), hair: strand(hair) };
  });
  const melt = 1.2;
  return (x, y, z) => {
    const px = x - cx;
    const py = (y - cy) / low;
    const mine = Math.round((Math.atan2(py, px) + Math.PI / 2) / step - first);
    let d = 1e3;
    for (let k = -1; k <= 1; k++) {
      const one = all[(((mine + k) % n) + n) % n];
      if (!one) continue;
      const e = one.hair(px * one.cos + py * one.sin, py * one.cos - px * one.sin, z);
      const h = melt - Math.abs(d - e);
      d = h > 0 ? Math.min(d, e) - (h * h) / (4 * melt) : Math.min(d, e);
    }
    return d * low;
  };
}

const trunk = blown(profile([-12, 14.5], [-4, 21], [8, 26], [20, 29.6], [31, 31], [41, 28], [48, 20], [50.5, 13]), -12, 50.5, 0.86, 2, (y) => 2 * soft(y, 4, 32));
/** How far to the front its chest is at a place: what hangs down from the head lies on it. */
const chest = (x: number, y: number): number => front(trunk, x, y, 90, -99);

/** How a lock is made: rooted so far from the middle, so long and so thick, leaning so much as it falls, from z to z. */
interface Lock { from: number; long: number; thick: number; fall: number; z: readonly [number, number] }

/**
 * A lock in its slice: thickest not far from its root and ending in a soft point, and falling as hair does: down,
 * whichever way it grows, and to either side of a parting on top. Where the chest is in its way it lies on that, half
 * sunk into it, `over` the one below.
 */
function lock(mid: readonly [number, number], a: number, { from, long, thick, fall, z }: Lock, over = -99): Hair {
  const [down, side] = [Math.sin(a), Math.cos(a)];
  const under = (along: number, across: number): number =>
    (over < -9 ? -99 : chest(mid[0] + along * side - across * down, mid[1] + LOW * (along * down + across * side)));
  const leans = fall * (side + 0.8 * Math.sign(side) * Math.max(0, -down) * (Math.abs(side) > 0.05 ? 1 : 0));
  const [m, t] = [[from + 0.4 * long, 0.16 * leans * long], [from + long, leans * long]];
  // Out of the head first, and only then back: as hair that is swept back lies.
  const [mz, tz] = [z[0] + 0.2 * (z[1] - z[0]), z[1]];
  // Lying on the chest its end runs out in a point; standing free it is as thick as its mesh needs it.
  const lies = under(t[0], t[1]) + over > tz;
  return [
    [from, 0, z[0], 0.8 * thick],
    [m[0], m[1], Math.max(mz, under(m[0], m[1]) + over - 0.42 * thick), thick],
    [t[0], t[1], lies ? under(t[0], t[1]) + over : tz, (lies ? 0.2 : 0.36) * thick],
  ];
}

/** No two of them alike. */
const rough = (i: number): number => 1 + 0.13 * Math.sin(i * 2.4);
/** Longer on top, where they stand up, and at the sides, where they hang; short and broad under the chin, where they lie on the chest. */
const grown = (a: number): number => 1 + 0.12 * Math.max(0, -Math.sin(a)) + (Math.sin(a) > 0.8 ? -0.16 : 0.2 * Math.max(0, Math.sin(a)));
type Which = (a: number) => boolean;
/** The ring round its face: shorter and lighter, one of its locks on top. */
const inner = (only: Which): Solid =>
  locks(12, MID, LOW, 0, (a, i) => (only(a) ? lock(MID, a, { from: 27, long: 15 * rough(i) * grown(a), thick: 7.6, fall: 0.26, z: [3, -3] }, 2.2) : null));
/** The ring behind that, swept back: what one sees of a lion from afar. */
const outer = (only: Which): Solid =>
  locks(14, MID, LOW, 0.5, (a, i) => (only(a) ? lock(MID, a, { from: 33, long: 16.5 * rough(i + 3) * grown(a), thick: 9, fall: 0.3, z: [-6, -17] }, 0) : null));
/** Behind, its hair grows from a whorl and lies round that like the petals of a flower. */
const WHORL = [0, -16] as const;
const whorl = locks(10, WHORL, LOW, 0, (a, i) => lock(WHORL, a, { from: 7, long: 19 * rough(i) * grown(a), thick: 7.6, fall: 0.5, z: [-24.5, -28.5] }));

/** What of it is out of sight for good: deep in the head or the body. Not all that is in them, as it bristles and swings. */
const hidden: Solid = (x, y, z) => Math.min(head(x, y, z) + 4, trunk(x, y, z) + 6);

/**
 * One piece of the mane, of lighter locks and darker ones behind them: it is as large as the rest of the mane is,
 * bristles with it, and comes after the head by its own weight. Lighter towards the end of each lock.
 */
function mane(light: Solid | null, dark: Solid, from: V3, to: V3, gives: (x: number, y: number, z: number) => number, twice = false): Part {
  const ends = (x: number, y: number, z: number): number => 0.35 * soft(Math.hypot(x - MID[0], (y - MID[1]) / LOW, 0.6 * z), 36, 52);
  return {
    on: "head", both: twice, root: [MID[0], MID[1], 0],
    form: {
      solid: light ? join(1.2, light, dark) : dark, under: hidden, from, to, fine: 2.5, gives,
      paint: (x, y, z) => mixed(light && light(x, y, z) < dark(x, y, z) + 0.4 ? RUST_LIGHT : RUST, TIPS, ends(x, y, z)),
    },
    stuff: { ...FUR, size: 0.5, depth: 0.42 }, loose: [2.2, 0.16],
    bend: ({ g }) => [0.35 * g.lag, 0, 0.5 * g.quiver],
    moves: ({ g }) => ({ at: [0, 1.5 * g.lag, 0], size: 1 + 0.08 * g.puff + 0.03 * g.up - 0.03 * g.down, about: [MID[0], MID[1], 0] }),
  };
}

/** Each lock gives the more the further out it is. */
const out = (x: number, y: number): number => soft(Math.hypot(x - MID[0], (y - MID[1]) / LOW), 36, 50);
// In five pieces, each with its own weight: what is on top, to either side, under the chin, and behind.
const TOP = (a: number): boolean => Math.sin(a) < -0.55;
const SIDE = (a: number): boolean => Math.cos(a) > 0 && Math.sin(a) >= -0.55 && Math.sin(a) <= 0.8;
const UNDER = (a: number): boolean => Math.sin(a) > 0.8;
const round = (x: number, y: number): number => soft(Math.hypot(x - WHORL[0], (y - WHORL[1]) / LOW), 12, 30);

const crown = mane(inner(TOP), outer(TOP), [-46, -66, -26], [46, -18, 16], out);
const sides = mane(inner(SIDE), outer(SIDE), [12, -52, -26], [60, 36, 34], out, true);
const beard = mane(inner(UNDER), outer(UNDER), [-32, 0, -22], [32, 48, 50], out);
const neck = mane(null, whorl, [-38, -50, -42], [38, 22, -12], round);

// ── Body ─────────────────────────────────────────────────────────────────────

const BELLY = field(sym([0, 8], [12, 11], [19, 24], [18, 40], [10, 49], [0, 50]), 0.9);
const belly: Part = {
  on: "body",
  form: { solid: sheet(trunk, BELLY, 1.3), under: trunk, from: [-23, 3, 8], to: [23, 54, 38], fine: 2, paint: fading(8, 50, C.belly, "#F3D9A6") },
  stuff: PLUSH,
};

// A thin tail that goes out to the side and up, with a tuft of the mane's colour at its end.
const TAIL = [[8, 42, -21, 2.7], [22, 47.5, -28, 2.5], [35, 44.5, -30, 2.4], [42, 34, -28, 2.4], [43.6, 24, -26.5, 2.5]] as const;
const tuft = rope([[43.6, 25, -26.5, 3.4], [44.2, 17, -25.6, 6.4], [45, 5.5, -24, 1.7]], 3);
const tail: Part = {
  on: "body", root: [8, 42, -21],
  form: {
    solid: join(2, rope(TAIL, 2), tuft), from: [2, 0, -40], to: [56, 54, -15], fine: 1.7,
    paint: within(plain(C.bodyTop), (x, y) => Math.max(y - 27.5, 36 - x), plain(C.mark), 2.5),
    gives: (x, y, z) => soft(Math.hypot(x - 8, y - 42, z + 21), 5, 62),
  },
  stuff: FUR, loose: [2.2, 0.16],
  bend: ({ g }) => [0.5 * g.lag, 0.35 * g.wag, 1.25 * g.wag],
};

// Gold, paler down the bridge of its nose; and what is mane on it has the mane's colour.
const gold = within(fading(-40, 14, C.headTop, C.headBottom), (x, y, z) => (z > 0 ? BRIDGE(x, y) : 9), () => mixed(rgb(C.headBottom), [1, 1, 1], 0.3), 3);
const coat: Paint = (x, y, z, nx, ny, nz) => mixed(gold(x, y, z, nx, ny, nz), RUST, Math.max(soft(face(x, y, z) - roll(x, y, z), -1, 1.5), soft(-z, 3, 9)));

export const lion: Figure = {
  parts: [
    { on: "head", form: { solid: head, under: pale.form.solid, from: [-47, -54, -32], to: [47, 28, 44], fine: 2.5, paint: coat }, stuff: PLUSH },
    pale, nose, whiskers, ears, crown, sides, beard, neck,
    { on: "body", form: { solid: trunk, under: belly.form.solid, from: [-35, -16, -31], to: [35, 55, 34], fine: 2.8, paint: fading(-12, 50, C.bodyTop, C.bodyBottom) }, stuff: PLUSH },
    belly, tail, arm(C, { long: 23, thick: 6.8, paw: 6.8, from: 0.7 }), paw(C),
  ],
  head: join(0, face, pale.form.solid),
  eye: eyeOf(C, { x: 13.6, y: -15.4, r: 9.1, tilt: 0.08, sunk: 0.3, ahead: 0.5 }, C.headBottom),
  mouth: mouthOf(C, { y: 2.4, wide: 5.4, tall: 5.4 }),
  cheeks: { x: 22, y: -2, r: 6, color: rgb(C.blush) },
  // A band on its body would lie under the mane: a ring of its own, before the hair of its chest.
  collar: { y: 15.5, r: 19, deep: 1, z: 14.5 },
  shoulder: [24, 10, 9],
  foot: [11, 0, 11],
  headBall: [0, -13, 0, 33],
  bodyBall: [0, 26, 0, 26],
};
