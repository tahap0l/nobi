// Where a figure's hands are this frame, and how an arm gets its hand to a place: what it holds is held, and what it
// touches is touched. A limb is one piece in its shoulder: it can be raised and brought to the front, no more, so a
// hand goes where those two take it, as near to the place as that is.

import { limbOf, through, times, type Arm, type Bones, type Figure, type Part, type Pose } from "../figure";
import { reachOf } from "../reach";
import type { V3 } from "../solids";

const { sin, cos, hypot } = Math;

/** What the studio does with a part that bends (`swung` in its shader): turned about x, then y, then z. */
function swung(p: V3, a: V3): V3 {
  let [x, y, z] = p;
  [y, z] = [y * cos(a[0]) + z * sin(a[0]), z * cos(a[0]) - y * sin(a[0])];
  [x, z] = [x * cos(a[1]) + z * sin(a[1]), z * cos(a[1]) - x * sin(a[1])];
  [x, y] = [x * cos(a[2]) - y * sin(a[2]), y * cos(a[2]) + x * sin(a[2])];
  return [x, y, z];
}

const limbs = new WeakMap<Figure, Part | null>();
/** The part its hand is on. */
function limbPart(f: Figure): Part | null {
  let part = limbs.get(f);
  if (part === undefined) {
    const { hand } = reachOf(f);
    const all = f.parts.filter((p) => p.on === "limb" && !p.stuff.clear);
    limbs.set(f, (part = (hand && all.find((p) => p.form.solid(hand[0], hand[1], hand[2]) < 0.5)) ?? all[0] ?? null));
  }
  return part;
}

/** Where a hand is on its limb once that has bent as it does this frame: in the limb's own frame. Null: no hands. */
export function handOn(f: Figure, p: Pose, side: number): V3 | null {
  const { hand } = reachOf(f);
  if (!hand) return null;
  const part = limbPart(f);
  if (!part?.bend || !part.form.gives) return hand;
  const gives = Math.max(0, part.form.gives(hand[0], hand[1], hand[2]));
  const by = part.bend(p, side);
  const root = part.root ?? [0, 0, 0];
  const bent = swung([hand[0] - root[0], hand[1] - root[1], hand[2] - root[2]], [by[0] * gives, by[1] * gives, by[2] * gives]);
  return [root[0] + bent[0], root[1] + bent[1], root[2] + bent[2]];
}

/** Where a hand is against the body (−1 its left, 1 its right), with the arm as `arm` has it. */
export function handAt(f: Figure, p: Pose, side: number, arm: Arm = p.arms[side < 0 ? 0 : 1]): V3 | null {
  const i = side < 0 ? 0 : 1;
  const posed: Pose = arm === p.arms[i] ? p : { ...p, arms: i === 0 ? [arm, p.arms[1]] : [p.arms[0], arm] };
  const on = handOn(f, posed, side);
  return on && through(limbOf(f, arm, side), on);
}

/** Where a hand is in the picture: on the bones as they are this frame. */
export function handIn(bones: Bones, f: Figure, p: Pose, side: number): V3 | null {
  const on = handOn(f, p, side);
  return on && bones.limbs && through(times(bones.body, limbOf(f, p.arms[side < 0 ? 0 : 1], side)), on);
}

/**
 * The arm that has its hand as near to `to` (a place against the body) as an arm of that length comes: how far raised
 * and how far to the front. `from` is where to begin looking; what it waves by stays as it is.
 */
export function reaching(f: Figure, p: Pose, side: number, to: V3, from: Arm = { raise: 0.2, wave: 0, fore: 0.9 }): Arm {
  let [raise, fore] = [from.raise, from.fore];
  const miss = (r: number, fo: number): V3 => {
    const h = handAt(f, p, side, { raise: r, wave: from.wave, fore: fo });
    return h ? [h[0] - to[0], h[1] - to[1], h[2] - to[2]] : [0, 0, 0];
  };
  const e = 0.01;
  for (let i = 0; i < 7; i++) {
    const m = miss(raise, fore);
    if (hypot(m[0], m[1], m[2]) < 0.15) break;
    const [a, b] = [miss(raise + e, fore), miss(raise, fore + e)];
    // How the hand goes with each of the two, and the step that takes it nearest: least squares, held back a little.
    const ja: V3 = [(a[0] - m[0]) / e, (a[1] - m[1]) / e, (a[2] - m[2]) / e];
    const jb: V3 = [(b[0] - m[0]) / e, (b[1] - m[1]) / e, (b[2] - m[2]) / e];
    const [aa, ab, bb] = [ja[0] * ja[0] + ja[1] * ja[1] + ja[2] * ja[2] + 4, ja[0] * jb[0] + ja[1] * jb[1] + ja[2] * jb[2], jb[0] * jb[0] + jb[1] * jb[1] + jb[2] * jb[2] + 4];
    const [ra, rb] = [ja[0] * m[0] + ja[1] * m[1] + ja[2] * m[2], jb[0] * m[0] + jb[1] * m[1] + jb[2] * m[2]];
    const det = aa * bb - ab * ab || 1;
    const [da, db] = [(bb * ra - ab * rb) / det, (aa * rb - ab * ra) / det];
    const most = 0.45 / Math.max(0.45, Math.abs(da), Math.abs(db));
    raise = Math.max(0, Math.min(1.45, raise - da * most));
    fore = Math.max(-0.4, Math.min(2.6, fore - db * most));
  }
  return { raise, wave: from.wave, fore };
}

/** Part of the way from one arm to another. */
export const between = (a: Arm, b: Arm, k: number): Arm => ({ raise: a.raise + (b.raise - a.raise) * k, wave: a.wave + (b.wave - a.wave) * k, fore: a.fore + (b.fore - a.fore) * k });
