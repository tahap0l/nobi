// The Kangal, in the round.

import { kangal as flat } from "../../baykus/beasts";
import { tone } from "../../baykus/parts";
import { sym } from "../../baykus/stage";
import { fading, mixed, plain, rgb, soft, type Paint } from "../cast";
import { about, times, turned, type Figure, type Part, type Pose } from "../figure";
import { field, profile, sheet } from "../relief";
import { ball, blown, both, join, limb, meet, rope, swell, type Solid, type V3 } from "../solids";
import { arm, CLAY, eyeOf, FUR, HORN, mouthOf, paw, PLUSH } from "./common";

const C = flat.colors;
const MARK = rgb(C.mark);
const DARK = rgb(C.light);

// ── Head ─────────────────────────────────────────────────────────────────────

// A broad skull and a big soft muzzle that hangs below it: a bridge from between the eyes, lips, and a chin.
const skull = blown(profile([-43.6, 7.5], [-42, 17.5], [-38, 25], [-31, 29.8], [-21, 32.4], [-10, 31.8], [0, 28], [8, 21.5], [13, 13], [16, 6]), -43.6, 16, 0.86);
const muzzle = join(4,
  limb([0, -13, 25], [0, -3, 38], 6.4, 8.6), ball([0, 4.5, 31.5], 13.4, 11, 12.4),
  both(ball([7.2, 10.5, 32], 8, 8.6, 9.6)), ball([0, 15.6, 26.5], 9, 6.8, 8.6),
);
const head = join(6, skull, muzzle);

// The black mask of the breed: all of the muzzle, soft where it meets the tan between the eyes and on the cheeks.
const MASK = field(sym([0, -13], [6, -12], [10.8, -6], [15.4, 2], [17.4, 10.6], [14.6, 19], [7.4, 25], [0, 26]), 0.9);
const masked = (x: number, y: number, z: number): number =>
  soft(y, -15, 1) * soft(-Math.min(z > 0 ? MASK(x, y) : 9, muzzle(x, y, z) - 2), -2.6, 2.6);
const tan = fading(-44, 14, tone(C.headTop, -0.1), tone(C.headBottom, -0.06));
// Round its mouth it is a shade lighter than the mask, so that the mouth is seen on it.
const coat: Paint = (x, y, z, nx, ny, nz) => mixed(tan(x, y, z, nx, ny, nz), mixed(MARK, DARK, 0.8 * soft(z, 30, 40)), masked(x, y, z));

const nose: Part = {
  on: "head", root: [0, -3.4, 45],
  form: { solid: join(1.8, ball([0, -4.2, 45.6], 6.6, 4.5, 3.8), ball([0, -1.2, 46.2], 3.5, 3.2, 3)), from: [-10, -12, 39], to: [10, 5, 53], fine: 1.2, paint: plain(C.nose) },
  stuff: HORN,
  moves: ({ g }) => ({ at: [0, -0.5 * g.mouth, 0], turn: [0, 0, 0.1 * g.twitch(1)] }),
};

/** Pleased, it lolls its tongue: out of the mouth and over its lip. */
const tongue: Part = {
  on: "head", root: [0, 8.5, 41],
  form: {
    solid: ((lick: Solid): Solid => (x, y, z) => lick(x, y, 42 + (z - 42) / 0.5) * 0.5)(rope([[0, 8, 42, 3.4], [0, 14, 42.6, 4.2], [0, 19.6, 41.6, 3.2]], 2)),
    from: [-8, 2, 36], to: [8, 27, 48], fine: 1.1, paint: fading(8, 22, C.tongue, "#E0606E"), gives: (_x, y) => soft(y, 9, 21),
  },
  stuff: { ...CLAY, gloss: 0.35 },
  moves: ({ g }) => (g.happy > 0.05 && g.mouth <= 0.02 ? { size: [1, 0.3 + 0.7 * g.happy, 1], about: [0, 8, 41] } : null),
  bend: ({ g }) => [0.3 * g.lag, 0, 0.2 * g.wag],
};

// Ears that hang from the corners of its head, dark as its mask: they lift when it listens, and swing with every step.
const EAR_AT: V3 = [24, -37, 5];
const [EC, ES] = [Math.cos(0.3), Math.sin(0.3)];
const flap = rope([[2, 0, 0, 7.6], [7.5, 12.5, 0, 9.8], [8.5, 26, 0, 6.4]], 4);
const ears: Part = {
  on: "head", both: true, root: EAR_AT,
  form: {
    // A flap in a plane turned a little out of the face, and further out the lower it hangs: its broad side is seen from the front and from the side.
    solid: (x, y, z) => {
      const [px, py, pz] = [x - EAR_AT[0], y - EAR_AT[1], z - EAR_AT[2]];
      return flap(px * EC - pz * ES - 0.2 * py, py, (px * ES + pz * EC) / 0.44) * 0.43;
    },
    from: [11, -49, -16], to: [52, 3, 18], fine: 1.6, paint: fading(-40, -6, C.light, C.inner),
    gives: (_x, y) => Math.min(1, Math.max(0, (y + 34) / 28)),
  },
  stuff: PLUSH,
  bend: ({ g }, side) => [0.5 * g.lag, 0, -0.36 * g.up + 0.14 * g.down - 0.5 * g.lag - g.quiver - 0.9 * g.twitch(side)],
};

// ── Body ─────────────────────────────────────────────────────────────────────

const body = blown(profile([-12, 17], [-4, 24], [8, 29.5], [20, 33.2], [31, 34.5], [41, 31], [48, 22], [50.5, 14]), -12, 50.5, 0.86, 2, (y) => 2 * soft(y, 4, 32));
const BIB = field(sym([0, 6], [15, 10], [21, 23], [18, 38], [9, 47], [0, 48]), 0.9);
const bib: Part = {
  on: "body",
  form: { solid: sheet(body, BIB, 1.4), under: body, from: [-25, 1, 8], to: [25, 52, 40], fine: 2, paint: fading(8, 48, C.belly, "#F0DDBC") },
  stuff: PLUSH,
};

// Its tail, curled over: out to the side, up, and round towards its back, as the drawn one goes.
const CURL = ((): (readonly [number, number, number, number])[] => {
  const all: [number, number, number, number][] = [];
  let [a, x, y] = [-0.35, 0, 0];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    if (i % 2 === 0) all.push([24 + 0.88 * x, 35 + y, -21 - 0.48 * x, 6.6 - 2.4 * u ** 0.8]);
    a += (-1.7 - 6.2 * u) / 16;
    [x, y] = [x + (Math.cos(a) * 74) / 16, y + (Math.sin(a) * 74) / 16];
  }
  return all;
})();
const tail: Part = {
  on: "body", root: [24, 35, -21],
  form: {
    solid: rope(CURL, 6), from: [8, -14, -42], to: [52, 46, -10], fine: 2.2,
    paint: fading(-6, 38, C.headBottom, C.wing), gives: (x, y, z) => soft(Math.hypot(x - 24, y - 35, z + 21), 4, 40),
  },
  stuff: FUR, loose: [2.4, 0.18],
  bend: ({ g }) => [0.4 * g.lag, 0.3 * g.wag, 0.75 * g.wag],
  // It is curled to one side. On its way to that side it trails about where it grows; on its way to the other, where
  // its body would hide it, it is carried over to that one, and trails there as its mirror image would.
  moves: ({ faces }) => {
    const k = Math.min(1, Math.abs(faces) / 0.78);
    const far = k * k * (3 - 2 * k);
    return far < 0.01 ? {} : faces < 0 ? { turn: [0, TRAILS * far, 0] } : { turn: [0, OVER.by * far, 0], about: OVER.about };
  },
};
/** So far (rad) it turns as it trails. */
const TRAILS = 1.5;
/** Half a turn about the middle of its back and then trailing the other way is one turn about another place: so far, about this. */
const OVER = ((): { by: number; about: V3 } => {
  const [rx, ry, rz] = tail.root!;
  const m = times(about([-rx, ry, rz], turned([0, -TRAILS, 0])), about([0, ry, rz], turned([0, Math.PI, 0])));
  // What stays where it is under that: (1 − R) q = t, in x and z.
  const [a, b, c, d, tx, tz] = [1 - m[0]!, -m[8]!, -m[2]!, 1 - m[10]!, m[12]!, m[14]!];
  const det = a * d - b * c;
  return { by: Math.PI - TRAILS, about: [(d * tx - b * tz) / det, ry, (a * tz - c * tx) / det] };
})();

// Its collar, against wolves: a strap of leather with spikes of steel. With a session it wears that one's colour instead.
// Right under its jaw, level all round; the session's band is a ring of its own there, without a tag among the spikes.
const COLLAR = { y: 15, thick: 2.3, r: 32.6, deep: 0.86, z: 0.9 };
const strap = meet(1.4, swell(body, 2.7), (_x, y) => Math.abs(y - COLLAR.y) - 1.25 * COLLAR.thick);
/** The collar goes with the head a little, as the one of the session does. */
const worn = (p: Pose) => ({ at: [0, 0.6 * p.headDy, 0] as V3, turn: [0.25 * p.pitch, 0, 0.4 * p.roll] as V3, about: [0, COLLAR.y, 0] as V3 });
const leather: Part = {
  on: "body",
  form: { solid: strap, under: body, from: [-40, 7, -36], to: [40, 23, 40], fine: 1.5, paint: plain("#8A3B2A") },
  stuff: { ...CLAY, gloss: 0.3 },
  moves: (p) => (p.accent ? null : worn(p)),
};
/** Where the body's surface is, so far round from the front and so high. */
const round = (turn: number, y: number): number => {
  let r = 60;
  for (let i = 0; i < 80; i++) {
    const d = body(r * Math.sin(turn), y, r * Math.cos(turn));
    if (d < 0.02) break;
    r -= Math.max(0.05, 0.7 * d);
  }
  return r;
};
const spikes: Part = {
  on: "body",
  form: {
    // They stand out of the strap and down, so that one sees them as spikes from the front too.
    solid: join(0, ...[-3, -2, -1, 0, 1, 2, 3].map((k): Solid => {
      const turn = 0.36 * k;
      const y = COLLAR.y;
      const [r, s, c] = [round(turn, y), Math.sin(turn), Math.cos(turn)];
      return limb([(r + 1.6) * s, y, (r + 1.6) * c], [(r + 5.6) * s, y + 4, (r + 5.6) * c], 2.1, 0.7);
    })),
    from: [-39, 9, 6], to: [39, 24, 44], fine: 0.9, paint: (_x, y) => mixed(rgb("#9AA3B6"), rgb("#F4F6FB"), soft(y, 14, 18)),
  },
  stuff: { ...HORN, gloss: 0.8 },
  moves: worn,
};

export const kangal: Figure = {
  parts: [
    { on: "head", form: { solid: head, from: [-38, -48, -33], to: [38, 27, 52], fine: 2.4, paint: coat }, stuff: PLUSH },
    nose, tongue, ears,
    { on: "body", form: { solid: body, under: bib.form.solid, from: [-39, -16, -34], to: [39, 55, 37], fine: 2.8, paint: fading(-12, 50, tone(C.bodyTop, -0.1), tone(C.bodyBottom, -0.06)) }, stuff: PLUSH },
    bib, tail, leather, spikes, arm(C, { long: 24, thick: 7.8, paw: 7.6, from: 0.72 }), paw(C, { wide: 8.6, long: 9.6 }),
  ],
  head,
  eye: eyeOf(C, { x: 14.8, y: -17.6, r: 8.2, tilt: 0.06, sunk: 0.3, ahead: 0.5 }, C.headTop),
  mouth: mouthOf(C, { y: 7.4, wide: 6, tall: 6, line: rgb("#120B09") }),
  cheeks: { x: 24, y: -5, r: 6, color: rgb(C.blush) },
  collar: COLLAR,
  shoulder: [26.5, 10, 6],
  foot: [12.5, 0, 12],
  headBall: [0, -13, 0, 30],
  bodyBall: [0, 26, 0, 29],
};
