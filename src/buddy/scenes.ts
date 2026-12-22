// How the desktop mascot comes and goes, as numbers over time: `main.ts` draws
// them. In the open it ducks out of sight below its own window's edge, and when
// it is called back it peeks over it first, looks both ways and hops up. At a
// side of the screen it slips behind that instead.

import { Ease, clamp, lerp, seg } from "../core/anim";

/** Seconds the two of them take. */
export const COMES = 1.32;
export const GOES = 1.28;
/** It waves before it goes; from then on it ducks. */
const DUCKS_AT = 0.86;
/** Until here its eyes are over the edge and look about. */
const PEEKS = [0.3, 0.84] as const;
/** How far down it still is while it peeks. */
const PEEK = 0.5;

/** How far down it is, `t` seconds into coming: 1 out of sight, 0 here, less than 0 in the air. */
export function rising(t: number): number {
  if (t < PEEKS[0]) return lerp(1, PEEK, Ease.out(clamp(t / PEEKS[0], 0, 1)));
  if (t < PEEKS[1]) return PEEK;
  if (t < 1.1) return lerp(PEEK, -0.08, Ease.out(seg(t, PEEKS[1], 1.1)));
  const down = seg(t, 1.1, COMES);
  return -0.08 * (1 - down * down);
}

/** Where its eyes go while it peeks, -1 left to 1 right. */
export function glancing(t: number): number {
  const k = seg(t, PEEKS[0], PEEKS[1]);
  return k <= 0 || k >= 1 ? 0 : -Math.sin(k * 2 * Math.PI);
}

/** How far down it is, `t` seconds into going. */
export function ducking(t: number): number {
  const up = seg(t, DUCKS_AT, DUCKS_AT + 0.13);
  const down = seg(t, DUCKS_AT + 0.13, GOES);
  return down > 0 ? lerp(-0.05, 1, down * down) : -0.05 * Math.sin((up * Math.PI) / 2);
}

/** How far out it is moved while its face peeks. */
const OUT = 0.78;

/**
 * Behind a side of the screen: 0 in the open, 1 only its face peeks out, 2 all
 * of it out of sight. Answers with how far the drawing is moved outwards, in
 * widths of the mascot, and how far it leans back in (radians).
 */
export function behind(tuck: number): { out: number; lean: number } {
  const t = clamp(tuck, -0.2, 2);
  return t <= 1
    ? { out: OUT * t, lean: 0.34 * clamp(t, 0, 1) }
    : { out: lerp(OUT, 1.6, t - 1), lean: lerp(0.34, 0.1, t - 1) };
}

/** The `tuck` at which the drawing is this far out, for one let go of past the edge. */
export function tuckFor(out: number): number {
  return clamp(out / OUT, 0, 1.4);
}
