// What more than one figure has: stuffs, arms and paws, ears, a mouth under a nose. Make them your own by what you give them.

import type { Palette } from "../../baykus/cast";
import type { Shape } from "../../baykus/stage";
import { fading, mixed, rgb, soft, within, type Paint, type Rgb } from "../cast";
import type { EyeKind, MouthKind, Part, Pose } from "../figure";
import type { Field } from "../relief";
import { ball, cut, join, limb, rope, type Solid, type V3 } from "../solids";
import type { Stuff } from "../studio";

/** Smooth, as clay that was rubbed with a wet thumb. */
export const CLAY: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.06 };
/** A beak, a claw, a horn, a nose. */
export const HORN: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.62 };
export const DOWN: Stuff = { skin: 1, size: 8.5, depth: 0.55, gloss: 0 };
export const FUR: Stuff = { skin: 2, size: 0.62, depth: 0.34, gloss: 0 };
/** Short, dense fur: muzzles, paws, the inside of an ear. */
export const PLUSH: Stuff = { skin: 2, size: 1.1, depth: 0.16, gloss: 0 };

/** Its eye, in the colours of its palette; `face` is what closes over it from below when it is glad: the colour round the eye. */
export const eyeOf = (C: Palette, at: Pick<EyeKind, "x" | "y" | "r"> & Partial<EyeKind>, face = C.light): EyeKind => ({
  iris: rgb(C.iris), rim: rgb(C.irisRim), pupil: rgb(C.pupil), lid: rgb(C.lid), line: rgb(C.lash ?? C.line), face: rgb(face), ...at,
});

/** A mouth under a nose: two small bows that open to one. */
export const mouthOf = (C: Palette, at: Pick<MouthKind, "y" | "wide"> & Partial<MouthKind>): MouthKind => ({
  two: 1, line: rgb(C.line), inside: rgb(C.mouth), tongue: rgb(C.tongue), ...at,
});

/** An arm that hangs from its shoulder at 0,0,0, and its paw. Made for your right. */
export function arm(C: Palette, { long = 24, thick = 7.2, paw = 7, sock = C.feet, from = 0.62 }: { long?: number; thick?: number; paw?: number; sock?: string; from?: number } = {}): Part {
  const solid = join(3, rope([[0, 0, 0, thick], [2.4, long * 0.5, 1.5, thick * 0.9], [1.6, long * 0.86, 3, thick * 0.84]], 3), ball([1.4, long * 0.96, 4, ], paw, paw * 0.94, paw * 1.02));
  const coat = fading(-6, long, C.wing, C.wingTip);
  const end: Paint = () => rgb(sock);
  return {
    on: "limb", both: true, root: [0, 2, 0],
    form: { solid, from: [-10, -10, -10], to: [13, long + paw + 2, 14], fine: 1.7, paint: within(coat, (_x, y) => long * from - y, end, 2.4), gives: (_x, y) => Math.max(0, y / long) ** 1.3 },
    stuff: PLUSH,
    bend: ({ g, arms }, side) => { const a = arms[side < 0 ? 0 : 1]; return [0.24 * g.lag - 0.3 * a.fore, 0, 0.18 * Math.min(1, a.raise) + 0.3 * a.wave]; },
  };
}

/** A paw to stand on: round, with three toes. */
export function paw(C: Palette, { wide = 7.6, long = 9, high = 5.4, color = C.feet }: { wide?: number; long?: number; high?: number; color?: string } = {}): Part {
  const solid = join(1.2, ball([0, -high * 0.72, 0], wide, high, long), ...[-1, 0, 1].map((k) => ball([k * wide * 0.52, -high * 0.56, long * 0.74 - Math.abs(k) * 1.2], wide * 0.38, high * 0.66, long * 0.36)));
  return { on: "foot", both: true, form: { solid, from: [-wide - 2, -high * 2 - 1, -long - 2], to: [wide + 2, 2, long + 4], fine: 1.5, paint: fading(-high * 1.6, 0, color, C.crease) }, stuff: PLUSH };
}

/** An ear on a head: an outer shell and what is in it, leaning with how it feels. `tip` is where its point is, `at` where it grows from. */
export function ear(C: Palette, { at, tip, wide, deep = 0.62, inner = C.inner, outer = [C.mark, C.headTop] as const, round = 2.2, up = 0.3, down = 1.1, swing = 0.5 }: {
  at: V3; tip: V3; wide: number; deep?: number; inner?: string; outer?: readonly [string, string]; round?: number; up?: number; down?: number; swing?: number;
}): Part {
  // A flat cone with a soft edge, hollowed from the front: as deep as is left of it to either side of the hollow.
  const far = Math.hypot(tip[0] - at[0], tip[1] - at[1], tip[2] - at[2]);
  const cone = limb(at, tip, wide, round);
  const flat: Solid = (x, y, z) => cone(x, y, at[2] + (z - at[2]) / deep) * Math.min(1, deep * 1.25);
  const on = (k: number, z: number): V3 => [at[0] + (tip[0] - at[0]) * k, at[1] + (tip[1] - at[1]) * k, at[2] + (tip[2] - at[2]) * k + z];
  const dish = limb(on(0, wide * (deep * 0.62 + 0.42)), on(0.78, round * 0.5 + 1.9), wide * 0.68, 0.9);
  const solid = cut(1.5, flat, dish);
  const [a, b] = [fading(tip[1], at[1], outer[0], outer[1]), rgb(inner)];
  const pad = wide + 3;
  return {
    on: "head", both: true, root: at,
    form: {
      solid, from: [Math.min(at[0], tip[0]) - pad, Math.min(at[1], tip[1]) - 4, at[2] - pad], to: [Math.max(at[0], tip[0]) + pad, at[1] + pad * 0.7, at[2] + pad], fine: 1.5,
      paint: (x, y, z, nx, ny, nz) => mixed(a(x, y, z, nx, ny, nz), b, soft(dish(x, y, z), 1.3, 0.1) * soft(nz, -0.15, 0.25)),
      gives: (x, y, z) => Math.min(1, Math.max(0, ((x - at[0]) * (tip[0] - at[0]) + (y - at[1]) * (tip[1] - at[1]) + (z - at[2]) * (tip[2] - at[2])) / (far * far))),
    },
    stuff: PLUSH,
    bend: ({ g }, side) => [0.3 * g.down + swing * g.lag, 0, -up * 0.4 * g.up + down * 0.4 * g.down + g.twitch(side) * 0.7 + g.quiver * side],
    moves: ({ g }, side) => ({ turn: [0, 0, -up * 0.6 * g.up + down * 0.6 * g.down + 0.5 * g.twitch(side)] }),
  };
}

/** What its two hands do together, 0 to 1. */
export const hands = (p: Pose): number => Math.min(1, Math.max(0, (p.arms[0].fore + p.arms[1].fore) / 2));
export const both2 = (a: Rgb, b: Rgb): Rgb => mixed(a, b, 0.5);

// ── Solids and shapes more than one thing is made of ─────────────────────────

/** A drum that lies on its side (its axis is x): `half` is half its thickness; with `teeth` it has a rim to take hold of. */
export function drum(cx: number, cy: number, half: number, r: number, round = 1.6, teeth = 0): Solid {
  return (x, y, z) => {
    const grip = teeth ? 0.45 * Math.cos(teeth * Math.atan2(y - cy, z)) : 0;
    const [a, b] = [Math.hypot(y - cy, z) - r - grip + round, Math.abs(x - cx) - half + round];
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
  };
}

/** A flat box with round corners, for `sheet`: a plate, and what is cut out of one. */
export const slab = (cx: number, cy: number, hx: number, hy: number, round: number): Field => (x, y) => {
  const [qx, qy] = [Math.abs(x - cx) - hx + round, Math.abs(y - cy) - hy + round];
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round;
};

/** One thing at the front and another at the back, each looked at only where it is: cheaper than `join` for what lies so far apart. */
export const either = (fore: Solid, aft: Solid): Solid => (x, y, z) => (z > 0 ? fore(x, y, z) : aft(x, y, z));

/** A flat shape as a solid that is only there at the front: what `cut` takes out of a head to make a window in it. */
export const fore = (f: Field): Solid => (x, y, z) => (z < 0 ? 40 : f(x, y));

/** The places the curve of a flat shape runs through, `per` of them for each of its control points. */
export function curveOf(s: Shape, per = 6): [number, number][] {
  const n = s.length / 2;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [h, j] = [(i + n - 1) % n, (i + 1) % n];
    const [x, y] = [s[2 * i], s[2 * i + 1]];
    const [ax, ay, bx, by] = [(s[2 * h] + x) / 2, (s[2 * h + 1] + y) / 2, (x + s[2 * j]) / 2, (y + s[2 * j + 1]) / 2];
    for (let k = 0; k < per; k++) {
      const [t, u] = [k / per, 1 - k / per];
      out.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
    }
  }
  return out;
}

/** A closed tube through those places, `r` thick: a ring that is no circle, a cord that comes back to where it began. */
export function hoop(points: readonly V3[], r: number): Solid {
  const n = points.length;
  // Each stretch: where it begins, where it goes, and one over its length squared.
  const S = new Float64Array(7 * n);
  points.forEach(([ax, ay, az], i) => {
    const [bx, by, bz] = points[(i + 1) % n];
    S.set([ax, ay, az, bx - ax, by - ay, bz - az, 1 / ((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2 || 1e-9)], 7 * i);
  });
  return (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < 7 * n; i += 7) {
      const [px, py, pz] = [x - S[i], y - S[i + 1], z - S[i + 2]];
      const u = Math.max(0, Math.min(1, (px * S[i + 3] + py * S[i + 4] + pz * S[i + 5]) * S[i + 6]));
      const d = (px - S[i + 3] * u) ** 2 + (py - S[i + 4] * u) ** 2 + (pz - S[i + 5] * u) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best) - r;
  };
}
