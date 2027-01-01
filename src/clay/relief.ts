// What lies on a figure and in it: a flat shape, as the drawn mascots have them (stage.ts), laid onto a solid as a thin
// sheet of clay, pressed into it, or raised along its edge.

import type { Shape } from "../baykus/stage";
import type { Solid } from "./solids";

/** How far a place of the picture plane is from the edge of a flat shape: below 0 inside it. */
export type Field = (x: number, y: number) => number;

/** The field of a closed curve through control points, reckoned once on a fine grid. */
export function field(s: Shape, fine = 1): Field {
  const n = s.length / 2;
  const P: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [h, j] = [(i + n - 1) % n, (i + 1) % n];
    const [x, y] = [s[2 * i], s[2 * i + 1]];
    const [ax, ay, bx, by] = [(s[2 * h] + x) / 2, (s[2 * h + 1] + y) / 2, (x + s[2 * j]) / 2, (y + s[2 * j + 1]) / 2];
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const u = 1 - t;
      P.push([u * u * ax + 2 * u * t * x + t * t * bx, u * u * ay + 2 * u * t * y + t * t * by]);
    }
  }
  const pad = 8;
  const [x0, y0] = [Math.min(...P.map((p) => p[0])) - pad, Math.min(...P.map((p) => p[1])) - pad];
  const w = Math.ceil((Math.max(...P.map((p) => p[0])) + pad - x0) / fine) + 1;
  const hgt = Math.ceil((Math.max(...P.map((p) => p[1])) + pad - y0) / fine) + 1;
  const d = new Float32Array(w * hgt);
  for (let j = 0, i = 0; j < hgt; j++) for (let l = 0; l < w; l++, i++) d[i] = far(P, x0 + l * fine, y0 + j * fine);
  return (x, y) => {
    const [u, v] = [(x - x0) / fine, (y - y0) / fine];
    const [cu, cv] = [Math.max(0, Math.min(w - 1.001, u)), Math.max(0, Math.min(hgt - 1.001, v))];
    const [l, j] = [Math.floor(cu), Math.floor(cv)];
    const [a, b] = [cu - l, cv - j];
    const i = l + j * w;
    const inside = (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + w] * (1 - a) + d[i + w + 1] * a) * b;
    return inside + Math.hypot(u - cu, v - cv) * fine;
  };
}

function far(P: readonly (readonly [number, number])[], x: number, y: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, ay] = P[j];
    const [bx, by] = P[i];
    const [ex, ey] = [bx - ax, by - ay];
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9)));
    best = Math.min(best, Math.hypot(x - ax - ex * u, y - ay - ey * u));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -best : best;
}

/** A sheet of clay of that shape, standing `thick` out of the front of `of` (and reaching into it, so that it is never too thin for its mesh); its edge is as round as it is thick. */
export function sheet(of: Solid, f: Field, thick = 1.2, back = false, sunk = 5): Solid {
  return (x, y, z) => {
    if (back ? z > 2 : z < -2) return 6 + Math.abs(z);
    const d = of(x, y, z);
    const e = f(x, y);
    // Rounded: as far from its edge as it is high.
    const [u, v] = [Math.max(e + thick, 0), Math.max(Math.abs(d - (thick - sunk) / 2) - (thick + sunk) / 2 + thick, 0)];
    return Math.hypot(u, v) + Math.min(Math.max(e + thick, Math.abs(d - (thick - sunk) / 2) - (thick + sunk) / 2 + thick), 0) - thick;
  };
}

/** `of`, lower inside the shape by `deep` and raised along its edge by `rim`, over `wide`. */
export function pressed(of: Solid, f: Field, deep: number, rim = 0, wide = 4): Solid {
  return (x, y, z) => {
    const d = of(x, y, z);
    if (z < 0 || d > 12) return d;
    const e = f(x, y);
    const t = Math.max(0, Math.min(1, -e / wide));
    return d + deep * t * t * (3 - 2 * t) - rim * Math.exp(-((e / (0.5 * wide)) ** 2));
  };
}

/** Half a width for every height, through the points given, without a corner. */
export function profile(...points: readonly (readonly [y: number, half: number])[]): (y: number) => number {
  const n = points.length;
  return (y) => {
    if (y <= points[0][0]) return points[0][1];
    if (y >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (points[i + 1][0] < y) i++;
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n - 1, i + 2)]];
    const h = p2[0] - p1[0];
    const t = (y - p1[0]) / h;
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0] || 1)) * h;
    const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0] || 1)) * h;
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}
