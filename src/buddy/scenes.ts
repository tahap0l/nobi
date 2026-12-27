// How the desktop mascot comes and goes, as numbers over time: `main.ts` draws
// them. In the open it ducks out of sight below its own window's edge, and when
// it is called back it peeks over it first, looks both ways and hops up. At a
// side of the screen it slips behind that instead. Left alone it does the first
// for no reason at all now and then: down, and up again with a look about.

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

/** For a look about from under the edge it is down this soon: no wave first. */
const HIDES = 0.4;
/** Called from under there it is up this soon: it doesn't stop to look. */
export const HURRIES = COMES - (PEEKS[1] - PEEKS[0]);

/** How long a peek takes that keeps it out of sight for `away` seconds. */
export const peeks = (away: number): number => HIDES + away + COMES;

/** How far down it is `t` seconds into a peek: down it goes, it is away, and it comes as it always comes. */
export function peeking(t: number, away: number): number {
  if (t < HIDES) return ducking(lerp(DUCKS_AT, GOES, clamp(t / HIDES, 0, 1)));
  return t < HIDES + away ? 1 : rising(t - HIDES - away);
}

/** Where its eyes go meanwhile. */
export const peering = (t: number, away: number): number => glancing(t - HIDES - away);

/** How far down it is `t` seconds into coming up in a hurry: as it comes, without the look about. */
export function hurrying(t: number): number {
  return rising(t < PEEKS[0] ? t : t + PEEKS[1] - PEEKS[0]);
}

/** The moment of `way` (which only goes one way between `from` and `to`) at which it is `down`. */
function when(way: (t: number) => number, down: number, from: number, to: number): number {
  const rises = way(to) < way(from);
  for (let i = 0; i < 32; i++) {
    const middle = (from + to) / 2;
    if (way(middle) > down === rises) from = middle;
    else to = middle;
  }
  return to;
}

/** Something calls it while it is `down`: the moment of `hurrying` to go on from, so that it comes up from where it is. */
export function hurriesFrom(down: number): number {
  const hop = PEEKS[0] + 1.1 - PEEKS[1];
  return down > PEEK ? when(hurrying, down, 0, PEEKS[0]) : when(hurrying, Math.max(down, -0.08), PEEKS[0], hop);
}

/** It is to go while it is `down`: the moment of `ducking` to go on from. */
export function ducksFrom(down: number): number {
  return when(ducking, clamp(down, -0.05, 1), DUCKS_AT + 0.13, GOES);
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

/** Thrown, or fallen off something (`fling.rs`): how long that takes (ms), what it hits when and how hard (0..1), how often it turns over on the way to the first of them, to the left if less than none, whether it is dizzy then, and whether a hand has sent it onto a window, where it sits from then on. */
export interface Flight {
  ms: number;
  hits: [number, number][];
  turns: number;
  dizzy: boolean;
  seat?: boolean;
}

/** How far round it has turned after `ms` in the air (rad): quickly at first, and it is the right way up when it comes down. */
export function tumbling({ turns, hits, ms: whole }: Flight, ms: number): number {
  const left = 1 - clamp(ms / (hits[0]?.[0] ?? whole), 0, 1);
  return left > 0 ? 2 * Math.PI * turns * (1 - left ** 1.7) : 0;
}

/** How hard it lands on what it hit after more than `from` and up to `to` ms: none, once or more often. */
export function landings({ hits }: Flight, from: number, to: number): number[] {
  return hits.filter(([at]) => at > from && at <= to).map(([, hard]) => 0.35 + 1.1 * hard);
}
