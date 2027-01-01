// What more than one figure has: stuffs, arms and paws, ears, a mouth under a nose. Make them your own by what you give them.

import type { Palette } from "../../baykus/cast";
import type { Shape } from "../../baykus/stage";
import { fading, mixed, rgb, soft, within, type Paint, type Rgb } from "../cast";
import type { EyeKind, MouthKind, Part, Pose } from "../figure";
import { ball, cut, facing, join, limb, rope, type Solid, type V3 } from "../solids";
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

// ── What the flat ones were drawn with, for those made after them ────────────

/** Half the width of a flat shape (stage.ts `sym`) at every height: blown up, it keeps the silhouette it was drawn with. */
export function halves(s: Shape): (y: number) => number {
  const n = s.length / 2;
  const P: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [h, j] = [(i + n - 1) % n, (i + 1) % n];
    const [x, y] = [s[2 * i], s[2 * i + 1]];
    const [ax, ay, bx, by] = [(s[2 * h] + x) / 2, (s[2 * h + 1] + y) / 2, (x + s[2 * j]) / 2, (y + s[2 * j + 1]) / 2];
    for (let k = 0; k < 12; k++) {
      const t = k / 12;
      const u = 1 - t;
      P.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
    }
  }
  return (y) => {
    let far = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [ax, ay] = P[j];
      const [bx, by] = P[i];
      if (ay > y !== by > y) far = Math.max(far, ax + ((bx - ax) * (y - ay)) / (by - ay));
    }
    return far;
  };
}

/**
 * The middle line of what the flat ones draw with `Stage.taper`, a tentacle or a tail, and half its width there: it
 * leaves x, y heading `angle` (0 is right, a quarter turn down) and bends by `bend(u)` a unit along its length.
 */
export function spine(x: number, y: number, length: number, angle: number, wide: number, tip: number, bend: (u: number) => number, n = 16): [x: number, y: number, r: number][] {
  const out: [number, number, number][] = [];
  let a = angle;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    out.push([x, y, (wide + (tip - wide) * u ** 0.8) / 2]);
    a += bend(u) / n;
    x += (Math.cos(a) * length) / n;
    y += (Math.sin(a) * length) / n;
  }
  return out;
}

/**
 * Round spots of clay on a solid, wherever on it they are: each its middle, on the surface, and its radius. Every one
 * is the cap of a ball that lies in the solid, `high` for its radius in its middle and thin at its edge, as a drop that
 * was pressed on.
 */
export function studs(of: Solid, at: readonly (readonly [x: number, y: number, z: number, r: number])[], high = 0.25): Solid {
  const balls = at.map(([x, y, z, r]) => {
    const n = facing(of, x, y, z, 1.2);
    const h = Math.max(0.5, high * r);
    const R = (r * r + h * h) / (2 * h);
    return [x - n[0] * (R - h), y - n[1] * (R - h), z - n[2] * (R - h), R] as const;
  });
  const far = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
  return (x, y, z) => {
    let d = Infinity;
    for (let i = 0; i < at.length; i++) {
      // No more of each ball than lies about its spot: the rest of it is deep in the solid, and nobody asks for it.
      const round = far(x - at[i][0], y - at[i][1], z - at[i][2]) - at[i][3] - 1.5;
      d = Math.min(d, round > 1 ? round : Math.max(round, far(x - balls[i][0], y - balls[i][1], z - balls[i][2]) - balls[i][3]));
    }
    return d;
  };
}
