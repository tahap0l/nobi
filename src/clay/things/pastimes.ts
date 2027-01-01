// What a mascot does with its own hands, in the round (src/baykus/pastimes.ts has it drawn): the hat it knits while
// its user focuses, row upon row on two needles with the ball beside it, and the umbrella it holds while it rains.

import { clamp, lerp, seg } from "../../core/anim";
import { ceiling } from "../../baykus/clothes";
import { dip, YARNS } from "../../baykus/pastimes";
import { fading, mixed, rgb, soft } from "../cast";
import { at, chain, size, turned, type Figure, type Pose } from "../figure";
import { ball, block, cut, join, limb, rope, type Solid, type V3 } from "../solids";
import { handAt } from "./hands";
import { crownOf } from "./seat";
import { MATT, tintOf, VINYL, WOOL, type Bit, type Shown } from "./kit";
import { held, lap, lowered, type Held } from "./props";

const { sin, cos, abs, atan2, hypot, max, PI } = Math;

/** How much of it shows, `w` of it taken up: like clothes, and unlike a laptop, in the folded island as well. */
const seen = (p: Pose, w: number): number => Math.min(1, w * 1.6) * seg(100 / p.g.px, 20, 24);

// ── Knitting ────────────────────────────────────────────────────────────────

/** A row is so high; the work is so wide, and so long when it is done, its cuff and all. */
const ROW = 2.5;
const [WIDE, LONG, CUFF] = [12, 21, 6] as const;
const white = (): [number, number, number] => [1, 1, 1];
const row: Bit = { form: { solid: block([0, ROW / 2, 0], WIDE, ROW / 2 + 0.35, 1.6, 1.3), from: [-WIDE - 3, -3, -4.6], to: [WIDE + 3, ROW + 3, 4.6], fine: 1.3, paint: white }, stuff: WOOL };
const hem: Bit = {
  form: {
    solid: ((): Solid => { const s = block([0, CUFF / 2, 0], WIDE + 1.2, CUFF / 2, 2, 1.6); return (x, y, z) => s(x, y, z) - 0.4 * cos(x * 1.6); })(),
    from: [-WIDE - 4.5, -3, -5.2], to: [WIDE + 4.5, CUFF + 3, 5.2], fine: 1.5, paint: (x) => { const k = 0.8 + 0.2 * cos(x * 1.6); return [k, k, k]; },
  },
  stuff: WOOL,
};
/** A needle from its point at 0 to its bead. */
const NEEDLE = 35;
const needle: Bit = {
  form: { solid: join(0.6, limb([0, 0, 0], [NEEDLE, 0, 0], 0.95, 1.35), ball([NEEDLE + 0.6, 0, 0], 2.4)), from: [-3, -4.5, -4.5], to: [NEEDLE + 5, 4.5, 4.5], fine: 1.05, paint: (x) => mixed(rgb("#F0CE98"), rgb("#5E3A1E"), soft(x, NEEDLE - 2.4, NEEDLE - 1.2)) },
  stuff: { ...VINYL, gloss: 0.4 },
};
const yarnBall: Bit = {
  form: {
    solid: ball([0, 0, 0], 6.8), from: [-10, -10, -10], to: [10, 10, 10], fine: 1.9,
    // Wound this way and that.
    paint: (x, y, z) => { const k = 0.86 + 0.14 * sin(2.2 * (y + 0.5 * x)) * sin(1.9 * (z - 0.6 * y) + 1); return [k, k, k]; },
  },
  stuff: WOOL,
};
/** A length of yarn, from 0 along x: the thread is laid of these. */
const strand: Bit = { form: { solid: limb([0, 0, 0], [6, 0, 0], 0.85), from: [-3, -3, -3], to: [9, 3, 3], fine: 0.7, paint: white }, stuff: WOOL };

/** A hat in the making: the cuff first, then row upon row. `done`: 0 to 1. Both hands have a needle. */
export function knitting(shown: Shown, f: Figure, p: Pose, w: number, done: number, yarn: number): void {
  const { g } = p;
  const fade = seen(p, w);
  if (fade < 0.01) return;
  const C = YARNS[yarn % YARNS.length];
  // Where the needles cross: between its hands, a little before them, and under its chin.
  const { o, size: small } = knitAt(f);
  const k = (0.5 + 0.5 * clamp(w, 0, 1)) * (1 + 0.2 * g.small) * small;
  const bone = chain(shown.bones.body, at(o[0], o[1], o[2]), size(k, k, k));
  const beat = g.still ? 0 : dip(g.t);
  shown.bones.shade("limb");
  // The work hangs from the needles: what has just been knitted is up there, the cuff at its lower edge.
  const long = lerp(3, LONG, clamp(done, 0, 1));
  const cuff = Math.min(CUFF, long);
  const rows = Math.floor((long - cuff) / ROW);
  const hung = chain(bone, at(0, 1.5, 0.6), turned([-0.16, 0, 0]));
  for (let i = 0; i < rows; i++) {
    // Counted from the cuff: the third and fourth are of the other yarn, as the hat has its zigzag there.
    const from = rows - 1 - i;
    shown.bit(row, chain(hung, at(0, i * ROW, 0)), fade, tintOf(from === 2 || from === 3 ? C.yarn : from % 2 ? C.light : C.main));
  }
  shown.bit(hem, chain(hung, at(0, rows * ROW, 0), size(1, cuff / CUFF, 1)), fade, tintOf(C.cuff));
  // The needles cross where the work is, a bead at the end of each; they dip in turn.
  for (const side of [-1, 1]) {
    const [x0, y0, x1, y1] = [-15 * side, 1.6 + side * beat * 1.6, 18 * side, -10 - side * beat * 1.6];
    shown.bit(needle, chain(bone, at(x0, y0, side * 1.1), turned([0, side < 0 ? PI : 0, 0]), turned([0, 0, (side < 0 ? -1 : 1) * atan2(y1 - y0, abs(x1 - x0))]), size(hypot(x1 - x0, y1 - y0) / NEEDLE, 1, 1)), fade);
  }
  // What is left of the ball lies beside it, and the thread that comes of it goes up to the needles.
  const r = lerp(6.8, 3.6, done);
  const lies: V3 = [26, 51 - r * k, max(8, o[2] - 8)];
  shown.bones.shade("foot");
  shown.bit(yarnBall, chain(shown.bones.body, at(lies[0], lies[1], lies[2]), size((r * k) / 6.8, (r * k) / 6.8, (r * k) / 6.8)), fade, tintOf(C.main));
  const [a, b]: [V3, V3] = [[lies[0] - 0.4 * r, lies[1] - 0.9 * r * k, lies[2]], [o[0] + 12 * k, o[1] - 1, o[2]]];
  const mid: V3 = [lies[0] - 3, lerp(a[1], b[1], 0.35) + 1.4 * abs(beat), lerp(a[2], b[2], 0.5)];
  const on = (u: number): V3 => [0, 1, 2].map((i) => (1 - u) * (1 - u) * a[i] + 2 * u * (1 - u) * mid[i] + u * u * b[i]) as unknown as V3;
  const N = 6;
  for (let i = 0; i < N; i++) {
    const [s0, s1] = [on(i / N), on((i + 1) / N)];
    const [dx, dy, dz] = [s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]];
    shown.bit(strand, chain(shown.bones.body, at(s0[0], s0[1], s0[2]), turned([0, atan2(-dz, dx), 0]), turned([0, 0, atan2(dy, hypot(dx, dz))]), size(hypot(dx, dy, dz) / 6, 1, 1)), fade, tintOf(C.main));
  }
}

// ── The umbrella ────────────────────────────────────────────────────────────

/** Where its knitting is held: the needles' ends stand up from there, and the face stays free of them. */
function knitAt(f: Figure): Held {
  const here = lap(f);
  return held(f, "knit", [0, here.at[1] - 1, max(here.at[2] + 2.5, here.belly + 3)], lerp(1, here.size, 0.5), { rise: 9, back: -3 });
}
/** Its arms while it knits: with the needles, wherever those had to go. */
export function knitArms(f: Figure, p: Pose): Pose["arms"] {
  const place = knitAt(f);
  if (place.down < 0.5 && place.out < 0.5) return p.arms;
  const arms = lowered(f, p, "knit", place);
  const part = (i: 0 | 1) => { const k = clamp(p.arms[i].fore, 0, 1); return { raise: lerp(p.arms[i].raise, arms[i].raise, k), wave: p.arms[i].wave, fore: lerp(p.arms[i].fore, arms[i].fore, k) }; };
  return [part(0), part(1)];
}

/** Half its width, how high it arches, how thick it is (a toy's), and its panels. */
const [SPAN, ARCH, THICK, PANELS] = [50, 29, 7.8, 8] as const;
const LEAN = 0.34;
/** Where its cloth hangs lowest between two ribs, round it. */
const scallop = (x: number, z: number): number => 0.6 + 2.2 * abs(sin((PANELS / 2) * atan2(x, z)));
const canopy: Solid = ((): Solid => {
  const outer = ball([0, 0, 0], SPAN, ARCH, SPAN);
  const inner = ball([0, 1.5, 0], SPAN - THICK * 0.8, ARCH - THICK, SPAN - THICK * 0.8);
  const shell = cut(1.5, outer, inner);
  return (x, y, z) => max(shell(x, y, z), (y + scallop(x, z)) * 0.8);
})();
const umbrellaTop: Bit = {
  form: {
    solid: join(1, canopy, limb([0, -ARCH + 1, 0], [0, -ARCH - 3.4, 0], 1.8, 1.3)), from: [-SPAN - 5, -ARCH - 8, -SPAN - 5], to: [SPAN + 5, 5, SPAN + 5], fine: 4.75,
    paint: (() => {
      const light = fading(-ARCH, 0, "#FFCF5C", "#F0A32E");
      const [shade, under] = [rgb("#E08A2C"), rgb("#B96A1E")];
      // Every other panel is in the shade; and its inside is.
      return (x, y, z, nx, ny, nz) => (ny > 0.25 ? under : mixed(light(x, y, z, nx, ny, nz), shade, 0.5 * (Math.floor(((atan2(x, z) / (2 * PI)) * PANELS + PANELS) % 2) ? 1 : 0)));
    })(),
  },
  stuff: { ...VINYL, gloss: 0.3 },
};
/** Its stick, from 0 up, made 40 long and stretched to what it takes; and the crook it is held by. */
const STICK = 40;
const stick: Bit = { form: { solid: limb([0, 0, 0], [0, -STICK, 0], 1.5), from: [-4.5, -STICK - 4.5, -4.5], to: [4.5, 4.5, 4.5], fine: 1.6, paint: () => rgb("#8A5A2B") }, stuff: MATT };
const crook: Bit = { form: { solid: rope([[0, -2, 0, 1.6], [0, 9, 0, 1.6], [-1.2, 13.4, 0, 1.6], [-5, 14.6, 0, 1.6], [-7.6, 11, 0, 1.6]], 1), from: [-12, -6, -4.5], to: [5, 19, 4.5], fine: 1.45, paint: () => rgb("#8A5A2B") }, stuff: { ...VINYL, gloss: 0.35 } };

/** Held in the right hand, over its head: as high as the window has room for, leaning over whoever holds it. */
export function umbrella(shown: Shown, f: Figure, p: Pose, w: number): void {
  const { g } = p;
  const fade = seen(p, w);
  if (fade < 0.01) return;
  const k = clamp(w, 0, 1);
  const hand = handAt(f, p, 1) ?? [Math.min(f.shoulder[0] + 13, 47), f.shoulder[1] + 19, f.shoulder[2]];
  // The middle of its rim, as high as the arch, leaning, has room for under the window's upper edge.
  const up = hypot(SPAN * sin(LEAN), ARCH * cos(LEAN));
  // And over its eyes and its head, whatever the window says: it is held to keep the rain off, not worn.
  const brow = f.eye.y - f.eye.r * (f.eye.tall ?? 1) - 7;
  const rim = Math.min(ceiling(g.small) + p.lift + up + 2, brow, crownOf(f.head).top - 13);
  const long = Math.max(12, (hand[1] - rim) / cos(LEAN));
  const bone = chain(shown.bones.body, at(hand[0], hand[1], hand[2]), turned([0.06, 0, -LEAN - (1 - k) * 0.5]));
  shown.bones.shade("limb");
  shown.bit(crook, bone, fade);
  shown.bit(stick, chain(bone, size(1, (long * k) / STICK, 1)), fade);
  shown.bones.shade("head");
  // It opens as it is taken up.
  const open = 0.3 + 0.7 * k;
  shown.bit(umbrellaTop, chain(bone, at(0, -long * k, 0), size(open, 1, open)), fade);
}

/** The pieces of both, for whoever counts their corners. */
export const pastimeThings = (): Record<string, Bit[]> => ({ knitting: [row, hem, needle, yarnBall, strand], umbrella: [umbrellaTop, stick, crook] });
