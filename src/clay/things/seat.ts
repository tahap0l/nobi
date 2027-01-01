// Where a head has room for what is put on it. Nobody says where a hat sits on a fox and where on a tea glass: the
// head's own solid is asked how high it is, how wide and deep a little below, and whether it leans. A figure whose
// head is special says where it would rather have a piece (`Figure.wears`).
//
// Everything here is in the head's own frame and as the head is at rest; it is worked out once for each figure.

import { at, chain, size, turned, type Figure } from "../figure";
import { both, facing, front, join, type Solid, type V3 } from "../solids";
import type { M4 } from "../studio";

const { abs, cos, sin, max, min, hypot, atan2 } = Math;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** How high the surface of `of` lies at x, z for whoever comes down on it from above; NaN: there is nothing below. */
export function under(of: Solid, x: number, z: number, from = -120, to = 70): number {
  let y = from;
  for (let i = 0; i < 120 && y < to; i++) {
    const d = of(x, y, z);
    if (d < 0.02) return y;
    y += max(0.05, d * 0.7);
  }
  return Number.NaN;
}

/** How far to the side it reaches at that height: coming in from far out; 0: it is not there. */
export function wide(of: Solid, y: number, z: number, from = 100): number {
  let x = from;
  for (let i = 0; i < 120 && x > 0; i++) {
    const d = of(x, y, z);
    if (d < 0.02) return x;
    x -= max(0.05, d * 0.7);
  }
  return 0;
}

/** How far to the back it reaches at x, y: coming in from behind; NaN: it is not there. */
export function rear(of: Solid, x: number, y: number, from = 90): number {
  let z = -from;
  for (let i = 0; i < 120 && z < from; i++) {
    const d = of(x, y, z);
    if (d < 0.02) return z;
    z += max(0.05, d * 0.7);
  }
  return Number.NaN;
}

/** The place where a ray from `from` towards `to` meets it, a little before which it stops; null: it doesn't. */
export function meets(of: Solid, from: V3, to: V3): V3 | null {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const far = hypot(dx, dy, dz) || 1;
  let t = 0;
  for (let i = 0; i < 140 && t < far; i++) {
    const p: V3 = [from[0] + (dx * t) / far, from[1] + (dy * t) / far, from[2] + (dz * t) / far];
    const d = of(p[0], p[1], p[2]);
    if (d < 0.02) return p;
    t += max(0.05, d * 0.7);
  }
  return null;
}

/** What a head is like up there. */
export interface Crown {
  /** Its highest point: how high it is, and how far to the front. */
  top: number;
  fore: number;
  /** Where its middle is at a height, from front to back, and half its depth there. */
  middle(y: number): number;
  deep(y: number): number;
  /** Half its width at a height. */
  half(y: number): number;
  /** The widest it is, and how high that is. */
  widest: number;
  widestAt: number;
  /** Its lowest point. */
  bottom: number;
}

const crowns = new WeakMap<Solid, Crown>();

/** The measures of a head. */
export function crownOf(head: Solid): Crown {
  const known = crowns.get(head);
  if (known) return known;
  let [top, fore] = [Infinity, 0];
  for (let z = -44; z <= 44; z += 2) {
    const y = under(head, 0, z);
    if (y < top) [top, fore] = [y, z];
  }
  for (let z = fore - 2; z <= fore + 2; z += 0.5) {
    const y = under(head, 0, z);
    if (y < top) [top, fore] = [y, z];
  }
  const ends = (y: number): [number, number] => {
    const [f, b] = [front(head, 0, y, 90, Number.NaN), rear(head, 0, y)];
    return Number.isNaN(f) || Number.isNaN(b) ? [fore, fore] : [f, b];
  };
  const middle = (y: number): number => { const [f, b] = ends(y); return (f + b) / 2; };
  const deep = (y: number): number => { const [f, b] = ends(y); return (f - b) / 2; };
  const half = (y: number): number => wide(head, y, middle(y));
  let [widest, widestAt, bottom] = [0, top, top];
  for (let y = top + 1; y < top + 110; y += 2) {
    const w = half(y);
    if (w <= 0 && y > top + 6) break;
    bottom = y;
    if (w > widest) [widest, widestAt] = [w, y];
  }
  const crown = { top, fore, middle, deep, half, widest, widestAt, bottom };
  crowns.set(head, crown);
  return crown;
}

const wholes = new WeakMap<Figure, Solid>();

/** A head with everything that stands on it and out of it, as it is at rest: what is put beside an ear has to know of the ear. */
export function wholeHead(f: Figure): Solid {
  let whole = wholes.get(f);
  if (!whole) {
    const others = f.parts.filter((p) => p.on === "head" && !p.stuff.clear && p.form.solid !== f.head).map((p) => (p.both ? both(p.form.solid) : p.form.solid));
    wholes.set(f, (whole = others.length ? join(0, f.head, ...others) : f.head));
  }
  return whole;
}

/** A ring that lies on a head: its middle, and how it is turned and sized so that it lies there. */
export interface Ring {
  at: V3;
  /** Its size for its own, and how deep it is for its width: a head is seldom as deep as it is wide. */
  size: number;
  deep: number;
  /** How far it is tipped to the front and to the side to lie as the head does there (rad). */
  tip: number;
  roll: number;
}

/**
 * Where a ring of half the width `half` comes to lie that is put on a head about `x` to the side. It lies as the head
 * does under it, and as far to the front as has its front edge `sag` lower than its middle: it is worn on a forehead,
 * not on a table. Its front edge stays above `above` (what must stay free: the eyes). A head that is too narrow or too
 * low for it gets it smaller, no smaller than `least`.
 */
export function ringOn(head: Solid, half: number, { x = 0, above = Infinity, size: wish = 1, least = 0.5, sag = 6 }: { x?: number; above?: number; size?: number; least?: number; sag?: number } = {}): Ring {
  const crown = crownOf(head);
  /** The plane the head makes under a ring about cx, cz: its height there, and how it falls to the front and to the side. Null: the ring leaves the head. */
  const lies = (r: number, deep: number, cz: number): { y: number; fore: number; side: number } | null => {
    let [sum, fore, side, zz, xx] = [0, 0, 0, 0, 0];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      const [lx, lz] = [r * cos(a), r * deep * sin(a)];
      const y = under(head, x + lx, cz + lz);
      if (Number.isNaN(y)) return null;
      sum += y;
      fore += y * lz;
      side += y * lx;
      zz += lz * lz;
      xx += lx * lx;
    }
    return { y: sum / n, fore: fore / zz, side: side / xx };
  };
  for (let k = wish; ; k *= 0.9) {
    const r = half * k;
    let best: { y: number; fore: number; side: number; cz: number; deep: number } | null = null;
    // Further and further to the front, until it hangs as far over the forehead as it may.
    for (let out = 0; out <= 0.46 * r; out += 0.06 * r) {
      let [deep, cz] = [1, crown.fore + out];
      let fit = lies(r, deep, cz);
      if (fit) {
        // How deep the head is for its width where the ring comes to lie is known only once it lies there.
        const [w, d] = [crown.half(fit.y + 1), crown.deep(fit.y + 1)];
        deep = w > 1 ? clamp(d / w, 0.8, 1.1) : 1;
        fit = lies(r, deep, cz) ?? fit;
      }
      if (!fit) break;
      const front = fit.y + fit.fore * r * deep;
      if (front > above || fit.fore * r * deep > sag) break;
      best = { ...fit, cz, deep };
    }
    if (best || k * 0.9 < least) {
      const fit = best ?? { y: min(above, crown.top + 4), fore: 0, side: 0, cz: crown.fore, deep: 1 };
      return { at: [x, fit.y, fit.cz], size: k, deep: fit.deep, tip: clamp(atan2(fit.fore, 1), -0.2, 0.42), roll: clamp(atan2(fit.side, 1), -0.35, 0.35) };
    }
  }
}

/** A place on the outside of a head, and which way the head looks there. */
export interface Spot {
  at: V3;
  out: V3;
}

/**
 * The place on a head (and on whatever stands on it) that is `x` to the side and `z` to the front of its middle, seen
 * from above: for what is stuck on it there.
 */
export function spotOn(f: Figure, x: number, z: number): Spot | null {
  const whole = wholeHead(f);
  const y = under(whole, x, z);
  if (Number.isNaN(y)) return null;
  return { at: [x, y, z], out: facing(whole, x, y, z, 1.2) };
}

/** The place where somebody who comes from `from` towards the middle of the head first meets it. */
export function spotFrom(f: Figure, from: V3, to: V3): Spot | null {
  const whole = wholeHead(f);
  const p = meets(whole, from, to);
  return p && { at: p, out: facing(whole, p[0], p[1], p[2], 1.2) };
}

/** Standing at a place and looking along `out`, with `up` as near to up as that allows: the matrix of something stuck on there. */
export function looking(p: V3, out: V3, roll = 0, by = 1): M4 {
  // z is what it looks along; x lies level, to the right of whoever looks at it from the front.
  const zl = hypot(out[0], out[1], out[2]) || 1;
  const z: V3 = [out[0] / zl, out[1] / zl, out[2] / zl];
  // Level: across "down" and z.
  let xx: V3 = [z[2], 0, -z[0]];
  const xl = hypot(xx[0], xx[1], xx[2]);
  xx = xl < 1e-4 ? [1, 0, 0] : [xx[0] / xl, xx[1] / xl, xx[2] / xl];
  const y: V3 = [z[1] * xx[2] - z[2] * xx[1], z[2] * xx[0] - z[0] * xx[2], z[0] * xx[1] - z[1] * xx[0]];
  const m = new Float32Array(16);
  m.set([xx[0], xx[1], xx[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]);
  return chain(m, turned([0, 0, roll]), size(by, by, by));
}

/** The matrix of a ring's seat: what is made with its lower edge at 0 and up as −y sits there, tilted by `tilt` more. */
export const seated = (r: Ring, tilt = 0): M4 => chain(at(r.at[0], r.at[1], r.at[2]), turned([r.tip, 0, r.roll + tilt]), size(r.size, r.size, r.size * r.deep));

/** How far to the front a head reaches at x, y, and how far before that an eye of that figure stands: for what is worn before the eyes. */
export function eyeFront(f: Figure): number {
  const { x, y, r, sunk = 0.24 } = f.eye;
  return front(f.head, x, y) + (0.42 - sunk) * r;
}

export const away = (a: V3, b: V3): number => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const absolute = abs;
