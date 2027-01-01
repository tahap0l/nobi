// What more than one figure has: stuffs, arms and paws, ears, a mouth under a nose. Make them your own by what you give them.

import type { Palette } from "../../baykus/cast";
import type { Shape } from "../../baykus/stage";
import { fading, mixed, rgb, soft, within, type Paint, type Rgb } from "../cast";
import type { EyeKind, MouthKind, Part, Pose } from "../figure";
import type { Field } from "../relief";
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

// ── Feathers ─────────────────────────────────────────────────────────────────

const unit = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
/** A wing's feathers, a tail's: smooth, with a little light on them. */
export const QUILL: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.1 };

/**
 * One feather as a plate of clay that lies flat, its broad side to z: from `a` to `b`, so `wide` to either side of its
 * quill where it is widest, fuller along its middle and round at its edge. `tip` and `stem` are its ends against that.
 */
export function plume(a: readonly [number, number], b: readonly [number, number], wide: number, z = 0, thick = 3.4, tip = 0.7, stem = 0.45): Solid {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len2 = dx * dx + dy * dy || 1e-6;
  const round = Math.min(0.31 * thick, 1.3);
  // Far from it there is nothing to reckon: a wing has a dozen of these, and each is asked some ten thousand times.
  const [cx, cy, reach] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.sqrt(len2) / 2 + wide + 4];
  return (x, y, at) => {
    const [ox, oy] = [x - cx, y - cy];
    const away = ox * ox + oy * oy;
    if (away > reach * reach) return Math.sqrt(away) - reach + 4;
    const [px, py] = [x - a[0], y - a[1]];
    const u = unit((px * dx + py * dy) / len2);
    // Widest three fifths of the way along it.
    const r = wide * (u < 0.6 ? stem + ((1 - stem) * u) / 0.6 : 1 + ((tip - 1) * (u - 0.6)) / 0.4);
    const [qx, qy] = [px - dx * u, py - dy * u];
    const flat = Math.sqrt(qx * qx + qy * qy) - r;
    const half = (thick / 2) * (0.62 + 0.38 * Math.sqrt(unit(-flat / wide)));
    const [e, f] = [flat + round, Math.abs(at - z) - half + round];
    const [g, h] = [Math.max(e, 0), Math.max(f, 0)];
    return Math.sqrt(g * g + h * h) + Math.min(Math.max(e, f), 0) - round;
  };
}

/** Where on a wing a place is, for whoever paints it. */
export interface OnWing {
  /** 0 on its long feathers, 1 on the short ones over their roots and on its front edge, 2 on its shoulder. */
  row: number;
  /** Which feather of that row, from the first at its front edge (0) to the last (1), and how far along it, 0 to 1. */
  which: number;
  along: number;
  /** How far across that feather, from the edge that goes first (−1) to the one that comes after (1). */
  across: number;
  /** 0 on its upper side, 1 on the one it shows when it is raised. */
  under: number;
}

/** How far down its shoulder the fan of a wing is hinged, and how much of a long feather a short one covers. */
const HUB = 3;
const COVER = 0.55;

/**
 * A wing of feathers, hanging from its shoulder at 0,0,0. It is cast spread: `feathers` long ones in a fan that opens
 * `fan` wide (rad), each a step behind the last, short ones over their roots, a round shoulder over those. At rest the fan
 * is shut (as far as `shuts` says, 1: one feather on the other), and the wing lies along the body with its upper side
 * out (turned `lies` about itself). Held out it shows that upper side; raised over its shoulder it turns its under side
 * to you, is wide open and `grows` longer, as a bird's is. Made for your right.
 */
export function wing(paint: (at: OnWing) => Rgb, { long, wide = 5.6, feathers: n = 7, fan = 1.62, taper = 0.34, lies = -2.3, shuts = 0.86, grows = 0.15, fine = 1.5, stuff = QUILL, loose = [5, 0.5] }: {
  long: number; wide?: number; feathers?: number; fan?: number; taper?: number; lies?: number; shuts?: number; grows?: number; fine?: number; stuff?: Stuff; loose?: Part["loose"];
}): Part {
  const step = 1.1;
  const far = (u: number): number => long * (1 - taper * u ** 1.4);
  const way = (u: number): number => 0.05 + fan * u;
  const out = (u: number, r: number): [number, number] => [-Math.sin(way(u)) * r, HUB + Math.cos(way(u)) * r];
  // The first ones end in fingers, the last ones round; all as wide, so that the first hides the rest when they are shut.
  const longs = Array.from({ length: n }, (_, k): Solid => {
    const u = k / (n - 1);
    const tip = 0.46 + 0.34 * u;
    return plume(out(u, 2), out(u, far(u) - wide * tip), wide, -k * step, 3.4, tip);
  });
  // Its front edge is the first of the short ones: the arm that is in it.
  const shorts = [plume(out(0, 0), out(0, 0.6 * long), wide * 0.8, -0.4, 7.2, 0.55, 1.05), ...Array.from({ length: n - 1 }, (_, j): Solid => {
    const u = (j + 0.5) / (n - 1);
    return plume(out(u, 1), out(u, COVER * far(u) - wide * 0.84), wide * 1.05, -(j + 0.5) * step, 6, 0.8);
  })];
  // Round about the hub: it can be turned about that without anybody seeing it.
  const shoulder = ball([0, HUB, -2.6], 6.6, 6.6, 5.2);
  /** All of a row in one: away from the hub only those that are near a place are asked, and there are a dozen. */
  const fanned = (all: readonly Solid[], ways: readonly number[]): Solid => (x, y, z) => {
    const r = Math.hypot(x, y - HUB);
    const near = r < 3 * wide ? 9 : (wide + 6) / r;
    const turn = Math.atan2(-x, y - HUB);
    let [d, least, nearest] = [Infinity, Infinity, 0];
    for (let i = 0; i < all.length; i++) {
      const off = Math.abs(ways[i] - turn);
      if (off < least) [least, nearest] = [off, i];
      if (off > near) continue;
      const e = all[i](x, y, z);
      const h = Math.max(0.45 - Math.abs(d - e), 0) / 0.45;
      d = Math.min(d, e) - (h * h * 0.45) / 4;
    }
    return d === Infinity ? all[nearest](x, y, z) : d;
  };
  const rows = [fanned(longs, longs.map((_, k) => way(k / (n - 1)))), fanned(shorts, shorts.map((_, j) => (j === 0 ? way(0) : way((j - 0.5) / (n - 1))))), shoulder];
  /** Which feather a place is on: its row, and which of that row. */
  const on = (x: number, y: number, z: number): [row: number, which: number] => {
    let [row, which, best] = [2, 0, shoulder(x, y, z)];
    longs.forEach((one, k) => { const d = one(x, y, z); if (d < best) [row, which, best] = [0, k / (n - 1), d]; });
    shorts.forEach((one, j) => { const d = one(x, y, z); if (d < best) [row, which, best] = [1, j === 0 ? 0 : (j - 0.5) / (n - 1), d]; });
    return [row, which];
  };
  // Brought to the front it is a hand, and stays shut however high it is.
  const raised = (p: Pose, side: number): number => { const a = p.arms[side < 0 ? 0 : 1]; return Math.max(0, Math.min(1.5, a.raise)) * (1 - unit(a.fore)); };
  return {
    on: "limb", both: true, root: [0, HUB, 0], loose,
    form: {
      solid: join(0.7, ...rows), from: [-long - 4, -8, -(n - 1) * step - 6], to: [12, HUB + long + 4, 7], fine,
      paint: (x, y, z, _nx, _ny, nz) => {
        const [row, which] = on(x, y, z);
        const [turn, r] = [Math.atan2(-x, y - HUB), Math.hypot(x, y - HUB)];
        const reach = row === 0 ? far(which) : row === 1 ? (which === 0 ? 0.6 * long : COVER * far(which)) : long;
        return paint({ row, which: row === 2 ? unit((turn - 0.05) / fan) : which, along: Math.min(1, r / reach), across: row === 2 ? 0 : Math.max(-1, Math.min(1, (r * Math.sin(turn - way(which))) / wide)), under: soft(nz, -0.2, 0.2) });
      },
      // The fan shuts about its hub: each feather in one piece, by as much as it stands away from the first; the shoulder
      // is combed along with them, and less and less round its far side.
      gives: (x, y, z) => {
        const [row, which] = on(x, y, z);
        if (row < 2) return way(which) / way(1);
        const turn = Math.atan2(-x, y - HUB);
        return unit(turn / way(1)) * (1 - soft(turn, way(1) + 0.2, 3));
      },
    },
    stuff,
    // Nearly shut at rest, open from a third of the way up.
    bend: (p, side) => [0.25 * p.g.lag, 0, -shuts * way(1) * (1 - soft(raised(p, side), 0.05, 0.42))],
    moves: (p, side) => {
      const r = raised(p, side);
      return {
        // Its upper side comes round to you as it is held out, and it turns over as it goes up past that. At the top of a
        // beat it stays out to the side: straight up it would be behind the head.
        turn: [0, (lies + (0.32 - Math.PI - lies) * soft(r, 0.03, 0.3)) * (1 - soft(r, 0.45, 0.53)), 0.5 * soft(r, 1, 1.4)],
        size: 1 + grows * soft(r, 0.1, 0.55),
      };
    },
  };
}

/**
 * A bird's foot to stand on: three toes to the front and one to the back, a short leg up into its feathers, and a claw
 * on each toe where it has them.
 */
export function talons(C: Palette, { long = 9.5, thick = 3, spread = 6.2, leg = 6, claws = true }: { long?: number; thick?: number; spread?: number; leg?: number; claws?: boolean } = {}): Part {
  const toes = [-1, 0, 1].map((k): [V3, V3] => [[k * 1.8, -thick - 0.8, -2.6], [k * spread, -thick * 0.86, long - Math.abs(k) * 2.2]]);
  const foot = join(1.5,
    ...toes.map(([from, to]) => limb(from, to, thick * 1.06, thick * 0.94)),
    limb([0, -thick - 0.4, -2.6], [0, -thick * 0.8, -long * 0.78], thick * 0.86, thick * 0.66),
    limb([0, -thick - 1, -2.4], [0, -thick - 1 - leg, -3.4], thick, thick * 1.1),
  );
  const nails = join(0, ...toes.map(([, to], i) => limb([to[0], to[1] + 0.2, to[2] + thick * 0.4], [to[0] + (i - 1) * 0.5, -0.9, to[2] + thick * 0.9 + 3], thick * 0.66, 0.6)));
  const skin = fading(-thick * 2.4, 0, C.feet, C.crease);
  return {
    on: "foot", both: true,
    form: {
      solid: claws ? join(0.8, foot, nails) : foot, from: [-spread - thick - 3, -2 * thick - leg - 5, -long - 3], to: [spread + thick + 3, 2, long + thick + (claws ? 7 : 3)], fine: claws ? 1.3 : 1.5,
      // A claw is where it is nearer than the toe it grows from.
      paint: claws ? within(skin, (x, y, z) => nails(x, y, z) - foot(x, y, z), () => rgb(C.claw), 0.8) : skin,
    },
    stuff: { ...CLAY, gloss: 0.34 },
  };
}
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
