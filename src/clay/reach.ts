// Where a figure's hands are, and where they come to lie when it brings them to the front: before its belly, a hand's
// width apart, whatever shape it has. A limb is one piece that hangs in its shoulder, so its hand goes round the
// shoulder on a ball; the place is where that ball comes out of the body's front. Worked out once for each figure,
// from its shoulder, the ball its body is, and the solids of its body and its limbs.

import type { Bone, Figure } from "./figure";
import { both, front, join, turning, type Solid, type V3 } from "./solids";

const { hypot, sqrt, max, min, acos, sin, cos } = Math;

/** A limb hangs so far outwards (rad), and turns up by so much more when it is raised by 1. */
export const LIMB_REST = 0.12;
export const LIMB_TURN = 2.05;

export interface Reach {
  /** Where its hand is on its limb, in the limb's own frame, and half as wide as it is; null: it has no limbs. */
  hand: V3 | null;
  half: number;
  /** Where its right hand lies when both are brought to the front, against its body: what it holds sits between the two. */
  at: V3;
  /** What takes its right limb there from where it hangs: a turn about this, so far (rad). */
  axis: V3;
  angle: number;
}

const solids = new WeakMap<Figure, Map<Bone, Solid | null>>();

/** Everything a bone carries, as one solid and as it is at rest; null: nothing. What has to know where a figure ends asks this. */
export function solidOf(f: Figure, on: Bone): Solid | null {
  let known = solids.get(f);
  if (!known) solids.set(f, (known = new Map()));
  let all = known.get(on);
  if (all === undefined) {
    const parts = f.parts.filter((p) => p.on === on && !p.stuff.clear).map((p) => (p.both ? both(p.form.solid) : p.form.solid));
    known.set(on, (all = parts.length === 0 ? null : parts.length === 1 ? parts[0] : join(0, ...parts)));
  }
  return all;
}

/** The lower end of a limb: the middle of its lowest fifth, and half as wide as that is. */
function handOf(f: Figure): { hand: V3; half: number } | null {
  const parts = f.parts.filter((p) => p.on === "limb" && !p.stuff.clear);
  if (parts.length === 0) return null;
  const from = [0, 1, 2].map((i) => min(...parts.map((p) => p.form.from[i])));
  const to = [0, 1, 2].map((i) => max(...parts.map((p) => p.form.to[i])));
  const inside = (x: number, y: number, z: number) => parts.some((p) => p.form.solid(x, y, z) < 0);
  const step = 1.2;
  const in_: V3[] = [];
  for (let y = from[1]; y <= to[1]; y += step) for (let x = from[0]; x <= to[0]; x += step) for (let z = from[2]; z <= to[2]; z += step) if (inside(x, y, z)) in_.push([x, y, z]);
  if (in_.length === 0) return null;
  const low = max(...in_.map((p) => p[1]));
  const end = in_.filter((p) => p[1] > low - 0.22 * max(low, 8));
  const mid = [0, 1, 2].map((i) => end.reduce((sum, p) => sum + p[i], 0) / end.length);
  const wide = max(...end.map((p) => p[0])) - min(...end.map((p) => p[0]));
  return { hand: f.hand ?? [mid[0], mid[1], mid[2]], half: max(2.5, wide / 2) };
}

const reaches = new WeakMap<Figure, Reach>();

export function reachOf(f: Figure): Reach {
  let reach = reaches.get(f);
  if (!reach) reaches.set(f, (reach = reckon(f)));
  return reach;
}

function reckon(f: Figure): Reach {
  const [sx, sy, sz] = f.shoulder;
  const [, by, , br] = f.bodyBall;
  // One that is all of a piece has its head for a body.
  const body = solidOf(f, "body") ?? f.head;
  const before = (x: number, y: number): number => front(body, x, y, 90, Number.NaN);
  const limb = handOf(f);
  if (!limb) {
    // No hands: what it holds is before its belly all the same, where hands would have it.
    const x = min(0.3 * br, max(4, 0.6 * sx));
    const z = before(x, by);
    return { hand: null, half: 0.15 * br, at: [x, by, (Number.isNaN(z) ? f.bodyBall[2] + br : z) + 2], axis: [1, 0, 0], angle: 0 };
  }
  const { hand, half } = limb;
  const long = hypot(hand[0], hand[1], hand[2]);
  // Where it hangs: out of its shoulder by the rest of a limb, and folded as a wing is.
  const fold = turning(0, f.folds ?? 0, 0);
  const folded: V3 = [fold[0] * hand[0] + fold[3] * hand[1] + fold[6] * hand[2], fold[1] * hand[0] + fold[4] * hand[1] + fold[7] * hand[2], fold[2] * hand[0] + fold[5] * hand[1] + fold[8] * hand[2]];
  const [c, s] = [cos(LIMB_REST), sin(LIMB_REST)];
  const hangs: V3 = [folded[0] * c + folded[1] * s, folded[1] * c - folded[0] * s, folded[2]];
  // A hand's width between the two of them, and half a hand of it in the fur at most. Where the body is too deep for
  // that so near its middle, they lie further apart.
  const pad = 0.2 * half;
  const lowest = by + 0.35 * br;
  let best: V3 | null = null;
  for (let x = min(2 * half, 0.8 * sx); best === null && x < sx + 1; x += 2) {
    for (let y = sy - 0.3 * long; y <= min(lowest, sy + long); y += 0.5) {
      const left = long * long - (x - sx) ** 2 - (y - sy) ** 2;
      if (left <= 0) continue;
      const z = sz + sqrt(left);
      const skin = before(x, y);
      // Down the front of it for as long as the hand is before the body: the last of these is before the belly.
      if (Number.isNaN(skin) || z >= skin + pad) best = [x, y, z];
      else if (best !== null) break;
    }
  }
  // An arm that comes nowhere before its body is held straight out.
  const at: V3 = best ?? [sx, sy, sz + long];
  const to: V3 = [at[0] - sx, at[1] - sy, at[2] - sz];
  const far = hypot(to[0], to[1], to[2]) || 1;
  const hung = hypot(hangs[0], hangs[1], hangs[2]) || 1;
  const cross: V3 = [hangs[1] * to[2] - hangs[2] * to[1], hangs[2] * to[0] - hangs[0] * to[2], hangs[0] * to[1] - hangs[1] * to[0]];
  const n = hypot(cross[0], cross[1], cross[2]);
  const dot = (hangs[0] * to[0] + hangs[1] * to[1] + hangs[2] * to[2]) / (hung * far);
  return { hand, half, at, axis: n < 1e-6 ? [1, 0, 0] : [cross[0] / n, cross[1] / n, cross[2] / n], angle: acos(max(-1, min(1, dot))) };
}
