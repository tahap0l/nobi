// The clay the figures are made of: solids as distance functions, melted into each other, cut out of each other, and
// turned into a mesh once (`cast`). Nothing is loaded and nobody else's model is in here.
//
// Lengths are the mascot engine's own units (owl.ts): x to the right, y DOWN, its feet at 51, and z towards whoever
// looks at it. A distance only has to be right at the surface and grow away from it; the mesh is pulled onto it.

/** How far a point is from a solid: below 0 inside it. */
export type Solid = (x: number, y: number, z: number) => number;
export type V3 = readonly [number, number, number];

const { sqrt, abs, min, max, hypot, cos, sin } = Math;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

// ── Shapes ───────────────────────────────────────────────────────────────────

/** A ball, or an egg: its middle and its three half axes. */
export function ball([cx, cy, cz]: V3, rx: number, ry = rx, rz = rx): Solid {
  const [ax, ay, az] = [1 / rx, 1 / ry, 1 / rz];
  const least = min(rx, ry, rz);
  return (x, y, z) => {
    const [px, py, pz] = [(x - cx) * ax, (y - cy) * ay, (z - cz) * az];
    const k0 = sqrt(px * px + py * py + pz * pz);
    if (k0 < 1e-4) return -least;
    const [qx, qy, qz] = [px * ax, py * ay, pz * az];
    return (k0 * (k0 - 1)) / sqrt(qx * qx + qy * qy + qz * qz);
  };
}

/** From one ball to another, in one piece: a limb, a horn, a toe. */
export function limb([ax, ay, az]: V3, [bx, by, bz]: V3, ra: number, rb = ra): Solid {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const len2 = dx * dx + dy * dy + dz * dz || 1e-6;
  return (x, y, z) => {
    const [px, py, pz] = [x - ax, y - ay, z - az];
    const u = clamp((px * dx + py * dy + pz * dz) / len2, 0, 1);
    return hypot(px - dx * u, py - dy * u, pz - dz * u) - (ra + (rb - ra) * u);
  };
}

/** The same through several points, each with its own thickness. */
export function rope(points: readonly (readonly [x: number, y: number, z: number, r: number])[], melt = 1): Solid {
  const all = points.slice(1).map((b, i) => limb([points[i][0], points[i][1], points[i][2]], [b[0], b[1], b[2]], points[i][3], b[3]));
  return all.length === 1 ? all[0] : join(melt, ...all);
}

/** A box with round edges: its middle and its half sides. */
export function block([cx, cy, cz]: V3, hx: number, hy: number, hz: number, round = 1): Solid {
  return (x, y, z) => {
    const [qx, qy, qz] = [abs(x - cx) - hx + round, abs(y - cy) - hy + round, abs(z - cz) - hz + round];
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - round;
  };
}

/** A ring that lies flat (its axis is y), or stands facing you ("z"), or to the side ("x"). */
export function ring([cx, cy, cz]: V3, r: number, thick: number, axis: "x" | "y" | "z" = "y", tall = thick): Solid {
  const k = thick / tall;
  return (x, y, z) => {
    const [px, py, pz] = [x - cx, y - cy, z - cz];
    const [u, v, w] = axis === "y" ? [px, pz, py] : axis === "z" ? [px, py, pz] : [py, pz, px];
    return hypot(hypot(u, v) - r, w * k) - thick;
  };
}

/** What a profile makes that is turned on a wheel: [half width, y] from the top down. `deep` is how deep it is for its width. */
export function turned(profile: readonly (readonly [r: number, y: number])[], deep = 1, [cx, cz]: readonly [number, number] = [0, 0]): Solid {
  const n = profile.length;
  const P = [...profile, [0, profile[n - 1][1]] as const, [0, profile[0][1]] as const];
  const m = P.length;
  return (x, y, z) => {
    const r = hypot(x - cx, (z - cz) / deep);
    let best = Infinity;
    let inside = false;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const [ax, ay] = P[j];
      const [bx, by] = P[i];
      // The axis is no wall.
      if (!(ax === 0 && bx === 0)) {
        const [ex, ey] = [bx - ax, by - ay];
        const u = clamp(((r - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9), 0, 1);
        best = min(best, hypot(r - ax - ex * u, y - ay - ey * u));
      }
      if (ay > y !== by > y && r < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -best : best;
  };
}

/**
 * Half a width for every height, as a silhouette gives it, blown up to a body: `deep` is how deep it is for its width,
 * `square` how full (2 is round), `forward` how far its middle stands to the front at each height.
 */
export function blown(wide: (y: number) => number, top: number, bottom: number, deep: number | ((y: number) => number) = 1, square = 2, forward: (y: number) => number = () => 0): Solid {
  const d = typeof deep === "number" ? () => deep : deep;
  // Looked up, not reckoned: this is asked some hundred thousand times.
  const fine = 0.5;
  const n = Math.ceil((bottom - top) / fine) + 1;
  const [W, K, F, S] = [0, 1, 2, 3].map(() => new Float32Array(n + 1));
  for (let i = 0; i <= n; i++) {
    const y = min(bottom, top + i * fine);
    [W[i], K[i], F[i]] = [max(wide(y), 0.4), d(y), forward(y)];
  }
  // Where the wall is not upright the way to it is shorter than straight across.
  for (let i = 0; i <= n; i++) S[i] = 1 / hypot(1, (W[min(n, i + 1)] - W[max(0, i - 1)]) / (2 * fine));
  return (x, y, z) => {
    const u = (clamp(y, top, bottom) - top) / fine;
    const i = min(n - 1, u | 0);
    const f = u - i;
    const k = K[i] + (K[i + 1] - K[i]) * f;
    const zz = (z - F[i] - (F[i + 1] - F[i]) * f) / k;
    const r = square === 2 ? sqrt(x * x + zz * zz) : (abs(x) ** square + abs(zz) ** square) ** (1 / square);
    const out = (r - W[i] - (W[i + 1] - W[i]) * f) * min(1, k) * (S[i] + (S[i + 1] - S[i]) * f);
    const over = max(top - y, y - bottom);
    return over > 0 ? hypot(max(out, 0), over) : max(out, over);
  };
}

// ── What is done with them ───────────────────────────────────────────────────

/** Both in one piece; over `melt` units they flow into each other. */
export function join(melt: number, ...all: Solid[]): Solid {
  if (melt <= 0) return (x, y, z) => { let d = Infinity; for (const s of all) d = min(d, s(x, y, z)); return d; };
  return (x, y, z) => {
    let d = all[0](x, y, z);
    for (let i = 1; i < all.length; i++) {
      const e = all[i](x, y, z);
      const h = max(melt - abs(d - e), 0) / melt;
      d = min(d, e) - (h * h * melt) / 4;
    }
    return d;
  };
}

/** `of` without what the others take out of it, with an edge `melt` soft. */
export function cut(melt: number, of: Solid, ...off: Solid[]): Solid {
  return (x, y, z) => {
    let d = of(x, y, z);
    for (const s of off) {
      const e = -s(x, y, z);
      const h = melt > 0 ? max(melt - abs(d - e), 0) / melt : 0;
      d = max(d, e) + (h * h * melt) / 4;
    }
    return d;
  };
}

/** Only where both are. */
export const meet = (melt: number, a: Solid, b: Solid): Solid => cut(melt, a, (x, y, z) => -b(x, y, z));

/** As if it were cast hollow, `thick` strong. */
export const hollow = (of: Solid, thick: number): Solid => (x, y, z) => abs(of(x, y, z) + thick / 2) - thick / 2;
export const swell = (of: Solid, by: number | Solid): Solid => (typeof by === "number" ? (x, y, z) => of(x, y, z) - by : (x, y, z) => of(x, y, z) - by(x, y, z));

export const move = (of: Solid, dx: number, dy: number, dz = 0): Solid => (x, y, z) => of(x - dx, y - dy, z - dz);

/** Turned about `at`: the angles are about x (nods: + is forward and down), y (+ turns to its left, your right) and z (+ is clockwise), in that order. */
export function turn(of: Solid, [ax, ay, az]: V3, [cx, cy, cz]: V3 = [0, 0, 0]): Solid {
  const m = turning(ax, ay, az);
  return (x, y, z) => {
    const [px, py, pz] = [x - cx, y - cy, z - cz];
    return of(cx + m[0] * px + m[1] * py + m[2] * pz, cy + m[3] * px + m[4] * py + m[5] * pz, cz + m[6] * px + m[7] * py + m[8] * pz);
  };
}

/** The matrix of those three angles, in columns (x, then y, then z). Its transpose takes back. */
export function turning(ax: number, ay: number, az: number): readonly number[] {
  const [cx, sx, cy, sy, cz, sz] = [cos(ax), sin(ax), cos(ay), sin(ay), cos(az), sin(az)];
  // y is down and z comes forward: a nod takes the top of the head towards you, a turn its nose to your right.
  const X = [1, 0, 0, 0, cx, -sx, 0, sx, cx];
  const Y = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
  const Z = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
  return times(Z, times(Y, X));
}

/** a·b, both in columns. */
function times(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(9);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) out[3 * c + r] = a[r] * b[3 * c] + a[3 + r] * b[3 * c + 1] + a[6 + r] * b[3 * c + 2];
  return out;
}

export const scaled = (of: Solid, k: number): Solid => (x, y, z) => of(x / k, y / k, z / k) * k;
/** One half and its mirror image. Only worth it for what stands clear of the middle. */
export const both = (of: Solid): Solid => (x, y, z) => of(abs(x), y, z);

/** How far forward the surface is at x, y, looked at from the front; `miss` where there is none. */
export function front(of: Solid, x: number, y: number, from = 90, miss = 0): number {
  let z = from;
  for (let i = 0; i < 90; i++) {
    const d = of(x, y, z);
    if (d < 0.02) return z;
    z -= max(0.05, d * 0.7);
    if (z < -from) break;
  }
  return miss;
}

/** Which way the surface looks there. */
export function facing(of: Solid, x: number, y: number, z: number, e = 0.35): [number, number, number] {
  const gx = of(x + e, y, z) - of(x - e, y, z);
  const gy = of(x, y + e, z) - of(x, y - e, z);
  const gz = of(x, y, z + e) - of(x, y, z - e);
  const l = hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}
