// The stork, in the round.

import { stork as flat } from "../../baykus/wild";
import { fading, mixed, plain, rgb, soft, type Rgb } from "../cast";
import type { Figure, Move, Part, Pose } from "../figure";
import { profile } from "../relief";
import { ball, blown, front, join, limb, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";
import { CLAY, DOWN, eyeOf, HORN, wing } from "./common";

const C = flat.colors;
const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number): number => { const t = unit(v); return t * t * (3 - 2 * t); };
const WHITE: Stuff = { ...DOWN, size: 10, depth: 0.08 };
const LEG: Stuff = { ...CLAY, gloss: 0.3 };

// ── Neck and head ────────────────────────────────────────────────────────────
// A small head far up on a long neck. All of it hangs on the neck's foot, where a head turns: thrown back for a
// clatter the head lies on its shoulders, bent down it is at its feet, asleep it sinks, and a fright stretches it.

const FOOT: V3 = [0, 8, 2];
const NECK_TOP = -30;
/** How far its neck is bent to the front (rad) just now, how far round to its left with that, and how long it is for its own length. */
function carries({ g }: Pose): [bent: number, round: number, long: number] {
  const [back, down, sleeps] = [unit(g.own), unit(-g.own), ease(g.asleep)];
  let thrust = 0;
  if (Math.abs(g.pace) > 0.004) {
    // Two steps to a stride: its head stays where it is in the air while its body walks on under it, and then comes after in one go.
    const u = (((g.stride * 2) % 1) + 1) % 1;
    thrust = 0.16 * Math.abs(g.pace) * (u < 0.76 ? u / 0.76 - 0.5 : 0.5 - ease((u - 0.76) / 0.24));
  }
  // Down to the ground it goes beside itself, not at whoever looks on.
  return [-0.95 * back + 1.7 * ease(down) + 0.5 * sleeps - thrust, 0.95 * ease(down), 1 + 0.14 * g.scare + 0.1 * g.pet - 0.7 * g.stretch - 0.22 * sleeps];
}
/** What is on top of the neck goes where the neck takes it. */
const carried = (p: Pose): Move => { const [bent, round, long] = carries(p); return { turn: [bent, round, 0], size: [1, long, 1], about: FOOT }; };

const neck: Part = {
  on: "head", root: FOOT, loose: 0,
  form: {
    // An S, as it carries it at rest.
    solid: rope([[0, 11, 0, 8.6], [0, 3, 5, 6.8], [0, -7, 8.4, 5.5], [0, -17, 7, 4.9], [0, -26, 3.6, 4.6], [0, -34, 2.6, 4.8]], 6), from: [-12, -42, -10], to: [12, 23, 17], fine: 1.6,
    paint: fading(-30, 8, C.headBottom, C.bodyBottom), gives: (_x, y) => unit((FOOT[1] - y) / (FOOT[1] - NECK_TOP)),
  },
  stuff: WHITE,
  bend: (p) => { const [bent, round] = carries(p); return [bent, round, 0]; },
  moves: (p) => ({ size: [1, carries(p)[2], 1], about: FOOT }),
};

const skull = blown(profile([-59.8, 5], [-58.6, 10.5], [-55, 15], [-50, 17.4], [-45, 18.1], [-40, 17.2], [-35, 14.6], [-31, 10.5], [-28.4, 5]), -59.8, -28.4, 1.02, 2, () => 3);
const head: Part = {
  on: "head",
  form: {
    solid: skull, from: [-22, -64, -19], to: [22, -24, 26], fine: 1.8,
    // A little grey over its eyes, as if it had drawn its brows together long ago.
    paint: (() => { const [white, grey] = [rgb(C.headTop), rgb("#C3CCDC")]; return (_x, y, z, _nx, ny): Rgb => mixed(white, grey, 0.5 * soft(ny, 0.2, 0.9) + 0.35 * soft(z, 6, 16) * soft(Math.abs(y + 53), 3.4, 1.2)); })(),
  },
  stuff: WHITE,
  moves: carried,
};

// A long red bill, straight as a spear, that points down to the front.
const BILL: V3 = [0, -38.6, front(skull, 0, -38.6) - 3];
const [DOWNWARD, LONG] = [0.96, 30];
const along = (far: number, drop = 0): V3 => [0, BILL[1] + Math.sin(DOWNWARD) * far + drop, BILL[2] + Math.cos(DOWNWARD) * far];
const half = (drop: number, thick: number, paint: Part["form"]["paint"], gape: number): Part => ({
  on: "head", root: BILL, loose: 0,
  form: {
    solid: ((s: Solid): Solid => (x, y, z) => s(x * 0.86, y, z))(limb(along(0, drop), along(LONG, 0.3 * drop), thick, 0.9)),
    from: [-7, BILL[1] - 7, BILL[2] - 7], to: [7, BILL[1] + LONG, BILL[2] + LONG * 0.7 + 4], fine: 1, paint, gives: () => 1,
  },
  stuff: HORN,
  // It clatters: both halves apart, ten times a second.
  bend: ({ g }) => [gape * g.mouth, 0, 0],
  moves: carried,
});
const billTop = half(-1.3, 3.5, fading(BILL[1], BILL[1] + 24, C.beak, "#C9321F"), -0.2);
const billLow = half(1.5, 2.8, fading(BILL[1], BILL[1] + 24, "#DA3C26", C.beakDark), 0.32);
/** What it has in its bill: a twig, held by the middle. */
const twig: Part = {
  on: "head",
  form: { solid: join(1, limb([-11, along(LONG - 2)[1], along(LONG - 2)[2] + 0.5], [11, along(LONG - 2)[1] - 0.6, along(LONG - 2)[2]], 1.5, 1.2), limb([5.4, along(LONG - 2)[1] - 0.4, along(LONG - 2)[2]], [8.6, along(LONG - 2)[1] - 3.6, along(LONG - 2)[2] + 0.6], 1.1, 0.8)), from: [-15, along(LONG)[1] - 9, along(LONG)[2] - 6], to: [15, along(LONG)[1] + 4, along(LONG)[2] + 5], fine: 0.9, paint: plain("#8A6238") },
  stuff: CLAY,
  moves: (p) => (p.g.other < -0.02 ? carried(p) : null),
  shows: ({ g }) => unit(-g.other),
};

// ── Body ─────────────────────────────────────────────────────────────────────

// Small and long, high up on its legs.
const trunk = blown(
  profile([-4, 7], [-2, 12], [2, 16.6], [7, 20.3], [13, 22.3], [19, 22.2], [25, 19.8], [30, 14.5], [33, 8.5], [34, 6]),
  -4, 34, (y) => 1.12 + 0.1 * soft(y, 6, 26), 2.05, (y) => -1 - 3 * soft(y, 6, 30),
);
const body: Part = {
  on: "body",
  form: { solid: trunk, from: [-27, -8, -34], to: [27, 38, 30], fine: 2.3, paint: fading(-4, 34, C.bodyTop, C.bodyBottom) },
  stuff: WHITE,
};
// Its tail: short, white, under where the black of its wings ends.
const tail: Part = {
  on: "body", root: [0, 22, -24],
  form: {
    solid: ((s: Solid): Solid => (x, y, z) => s(x * 0.55, y, z))(limb([0, 21, -22], [0, 29, -36], 6, 2.2)), from: [-15, 11, -42], to: [15, 36, -12], fine: 1.7,
    paint: fading(20, 32, C.bodyTop, C.bellyMark), gives: (_x, _y, z) => soft(-z, 24, 37),
  },
  stuff: WHITE,
  bend: ({ g }) => [0.2 * g.lag, 0.9 * g.wag, 0],
};

// White wings with black flight feathers, which lie like roof tiles.
const wings = wing((() => {
  const [white, pale, black, gloss] = [rgb(C.wing), rgb(C.wingTip), rgb(C.mark), rgb(C.inner)];
  return ({ row, along: far, across, under }): Rgb => {
    const flight = mixed(black, gloss, 0.5 * soft(Math.abs(across), 0.6, 0.1));
    const above = row === 0 ? mixed(white, flight, soft(far, 0.3, 0.44)) : mixed(white, pale, 0.6 * far);
    return mixed(above, row === 0 ? mixed(pale, black, soft(far, 0.4, 0.56)) : pale, under);
  };
})(), { long: 30, wide: 5.2, feathers: 6, shuts: 0.8, grows: 0.3, fine: 1.4 });

// ── Legs ─────────────────────────────────────────────────────────────────────
// Two long red legs, of which it stands on one. A foot stands at 0,0,0; its leg goes up into the body.

const HIP: V3 = [-1, -20, -4];
const leg: Part = {
  on: "foot", both: true,
  form: {
    solid: join(1.2,
      limb([0, -1.6, -1], [0.6, -10.5, -0.6], 1.7, 1.8), limb([0.6, -10.5, -0.6], [HIP[0], HIP[1] - 4, HIP[2]], 1.8, 2.3), ball([0.6, -10.5, -0.6], 2.5),
      ...[-1, 0, 1].map((k) => limb([0, -1.5, 0], [k * 5.6, -1.2, 8.6 - Math.abs(k) * 1.6], 1.5, 1.1)), limb([0, -1.5, 0], [0, -1.2, -4.6], 1.4, 1),
    ),
    from: [-10, -29, -10], to: [10, 3, 13], fine: 0.95, paint: fading(-22, 0, C.crease, C.feet),
  },
  stuff: LEG,
  moves: ({ g }, side) => {
    // It stands on its right one unless its weight is all on the left; on its way, and in the air, both are down.
    const stands = (1 - Math.min(1, 2.5 * Math.abs(g.pace))) * (1 - unit(g.aloft * 3));
    const up = (side < 0 ? ease((g.stance + 0.45) / 0.3) : ease((-g.stance - 0.55) / 0.3)) * stands;
    if (up < 0.01) return {};
    // Drawn up under its belly; or held out to the side, for its balance.
    const out = up * unit(g.other);
    return { turn: [-0.5 * up * (1 - out), 0, -1.1 * out], size: [1, 1 - 0.46 * up * (1 - out), 1], about: HIP };
  },
};

export const stork: Figure = {
  parts: [body, tail, wings, leg, neck, head, billLow, billTop, twig],
  head: skull,
  eye: { ...eyeOf(C, { x: 8.7, y: -46, r: 6.5, tall: 1.04, sunk: 0.2, ahead: 0.6 }), face: rgb(C.lid),
    // Its left eye is the right one's mirror image, and a turn to one side is the other way round in a mirror.
    rides: (p, side) => { const m = carried(p); return side < 0 ? { ...m, turn: [m.turn![0], -m.turn![1], 0] } : m; },
  },
  // What it wears on its head or before its eyes goes where its neck takes that.
  crown: carried,
  face: carried,
  // A ring round the foot of its neck: it has been counted.
  collar: { y: -5, r: 6.6, z: 8, deep: 1, thick: 1.5 },
  shoulder: [19.5, 5, -2],
  foot: [7.5, 0, 0],
  floor: true,
  headBall: [0, -44, 3, 17],
  bodyBall: [0, 15, -2, 21],
};
