// From a solid to a mesh: a grid is laid over it, every cell the surface runs through gets one corner, and the corners
// are pulled onto the surface ("surface nets"). Each corner also learns which way it looks, its colour, how much of the
// sky it sees (the soft dark of every fold), and how far it gives when its part bends.

import { facing, type Solid } from "./solids";

export type Rgb = readonly [number, number, number];
/** The colour at a place on the surface, given which way that looks. */
export type Paint = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Rgb;

export interface Form {
  solid: Solid;
  /** The room it takes: what is outside isn't looked at. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** How fine the grid is, in units. */
  fine?: number;
  paint: Paint;
  /** 0 where it is fixed, 1 at the end that swings. */
  gives?: (x: number, y: number, z: number) => number;
  /** What else stands so near that it takes light away from it, where it always does. */
  beside?: Solid;
  /** What lies over it for good: what is inside that nobody ever sees, and it is left out. */
  under?: Solid;
}

/** Nine numbers a corner: where (3), which way (3), colour (3); then sky and give (2). */
export const STRIDE = 11;

export interface Mesh {
  data: Float32Array;
  index: Uint16Array | Uint32Array;
}

/** `coarse` makes the grid wider, for a computer that draws without a graphics card. */
export function castForm({ solid, from, to, fine: wish = 2.4, paint, gives, beside, under }: Form, coarse = 1): Mesh {
  // What is made on a fine grid is thin: made much coarser it would have holes.
  const fine = wish * (1 + (coarse - 1) * Math.max(0.25, Math.min(1, (wish - 0.8) / 1.6)));
  const [nx, ny, nz] = [0, 1, 2].map((i) => Math.max(2, Math.ceil((to[i] - from[i]) / fine) + 1));
  const d = new Float32Array(nx * ny * nz);
  // Block by block: one that lies far from the surface is not looked into.
  const B = 4;
  const far = 1.25 * fine * B * 0.5 * Math.sqrt(3) + fine;
  for (let k0 = 0; k0 < nz; k0 += B) {
    for (let j0 = 0; j0 < ny; j0 += B) {
      for (let l0 = 0; l0 < nx; l0 += B) {
        const mid = (B - 1) / 2;
        const m = solid(from[0] + (l0 + mid) * fine, from[1] + (j0 + mid) * fine, from[2] + (k0 + mid) * fine);
        const skip = Math.abs(m) > far;
        for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let l = l0; l < Math.min(nx, l0 + B); l++) {
          d[l + j * nx + k * nx * ny] = skip ? m : solid(from[0] + l * fine, from[1] + j * fine, from[2] + k * fine);
        }
      }
    }
  }
  const at = new Int32Array(nx * ny * nz).fill(-1);
  const out: number[] = [];
  const quads: number[] = [];
  const [sx, sy, sz] = [1, nx, nx * ny];
  const all = beside ? (x: number, y: number, z: number) => Math.min(solid(x, y, z), beside(x, y, z)) : solid;
  const buried: boolean[] = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  let count = 0;
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let l = 0; l < nx - 1; l++) {
        const i = l + j * sy + k * sz;
        let signs = 0;
        for (let c = 0; c < 8; c++) if (d[i + corner[c]] < 0) signs |= 1 << c;
        if (signs === 0 || signs === 255) continue;
        let [x, y, z, n] = [0, 0, 0, 0];
        for (let a = 0; a < 8; a++) {
          for (const bit of [1, 2, 4]) {
            if (a & bit) continue;
            const b = a | bit;
            const [da, db] = [d[i + corner[a]], d[i + corner[b]]];
            if (da < 0 === db < 0) continue;
            const u = da / (da - db);
            x += (a & 1) + (bit === 1 ? u : 0);
            y += ((a >> 1) & 1) + (bit === 2 ? u : 0);
            z += ((a >> 2) & 1) + (bit === 4 ? u : 0);
            n++;
          }
        }
        let [px, py, pz] = [from[0] + (l + x / n) * fine, from[1] + (j + y / n) * fine, from[2] + (k + z / n) * fine];
        let N = facing(solid, px, py, pz);
        // Onto the surface itself: the grid is coarse, the shape isn't.
        for (let s = 0; s < 2; s++) {
          const off = solid(px, py, pz);
          const by = Math.max(-0.6 * fine, Math.min(0.6 * fine, off));
          [px, py, pz] = [px - N[0] * by, py - N[1] * by, pz - N[2] * by];
          N = facing(solid, px, py, pz);
        }
        let sky = 0;
        let much = 0;
        for (const [far, w] of [[2.5, 1], [6, 0.8], [12, 0.55]] as const) {
          sky += w * Math.max(0, Math.min(1, all(px + N[0] * far, py + N[1] * far, pz + N[2] * far) / far));
          much += w;
        }
        const c = paint(px, py, pz, N[0], N[1], N[2]);
        at[i] = count++;
        buried.push(under !== undefined && under(px, py, pz) < -0.5);
        out.push(px, py, pz, N[0], N[1], N[2], c[0], c[1], c[2], sky / much, gives ? Math.max(0, gives(px, py, pz)) : 0);
        // A wall for each edge of the grid the surface crosses, between the four cells round it.
        for (const [along, u, v, cu, cv] of [[sx, sy, sz, j, k], [sy, sz, sx, k, l], [sz, sx, sy, l, j]] as const) {
          if (cu === 0 || cv === 0) continue;
          const [da, db] = [d[i], d[i + along]];
          if (da < 0 === db < 0) continue;
          const [a, b, e, f] = [at[i], at[i - u], at[i - u - v], at[i - v]];
          if (buried[a] && buried[b] && buried[e] && buried[f]) continue;
          if (da < 0) quads.push(a, b, e, a, e, f);
          else quads.push(a, e, b, a, f, e);
        }
      }
    }
  }
  // What nobody asks for any more is left behind.
  if (under) {
    const to2 = new Int32Array(count).fill(-1);
    const kept: number[] = [];
    let n = 0;
    for (let q = 0; q < quads.length; q++) {
      const v = quads[q];
      if (to2[v] < 0) { to2[v] = n++; for (let c = 0; c < STRIDE; c++) kept.push(out[v * STRIDE + c]); }
      quads[q] = to2[v];
    }
    return { data: new Float32Array(kept), index: n > 65_535 ? new Uint32Array(quads) : new Uint16Array(quads) };
  }
  return { data: new Float32Array(out), index: count > 65_535 ? new Uint32Array(quads) : new Uint16Array(quads) };
}

// ── Colour ───────────────────────────────────────────────────────────────────

/** "#rrggbb" as the numbers light is reckoned with. */
export function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const one = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return [one((n >> 16) & 255), one((n >> 8) & 255), one(n & 255)];
}

export const mixed = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const soft = (v: number, a: number, b: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One colour all over. */
export const plain = (hex: string): Paint => { const c = rgb(hex); return () => c; };
/** From one at the top to another at the bottom. */
export function fading(y0: number, y1: number, top: string, bottom: string): Paint {
  const [a, b] = [rgb(top), rgb(bottom)];
  return (_x, y) => mixed(a, b, soft(y, y0, y1));
}
/** What lies inside `where` has another colour, with an edge `blur` wide. */
export function within(base: Paint, where: Solid, paint: Paint, blur = 1): Paint {
  return (x, y, z, nx, ny, nz) => {
    const k = soft(-where(x, y, z), -blur / 2, blur / 2);
    const under = k < 1 ? base(x, y, z, nx, ny, nz) : null;
    return under ? (k > 0 ? mixed(under, paint(x, y, z, nx, ny, nz), k) : under) : paint(x, y, z, nx, ny, nz);
  };
}
