// The lantern's light on a canvas: the beam the island and the settings have in
// their style sheets, for what is drawn instead (the greeting, the weekly recap's
// picture). It takes the page's own values, so it is the mascot's light, by day
// and by night.

import { linear, radial } from "./night";

export interface Lantern {
  /** The light, as "r, g, b". */
  rgb: string;
  /** How much of it is seen: less by day. */
  beam: number;
}

/** A value of the page's (tones.css). */
export const pageValue = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const pageLantern = (): Lantern => ({ rgb: pageValue("--accent-rgb"), beam: Number(pageValue("--beam")) || 1 });

interface Beam {
  long: number;
  /** How wide it is where it begins, and where it ends. */
  near: number;
  far: number;
  /** What is left of it at its end. */
  left?: number;
}

/**
 * A beam on a canvas of its own, out of the middle of the left edge and soft at its
 * sides. Every pixel is painted once: faint layers over one another would each be
 * rounded, and show as bands of colour.
 */
export function beam({ rgb, beam: seen }: Lantern, { long, near, far, left = 0 }: Beam): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(long);
  canvas.height = Math.ceil(far);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  for (let x = 0; x < canvas.width; x++) {
    const at = x / canvas.width;
    const half = (near + (far - near) * at) / 2;
    const bright = left + (1 - left) * (1 - at) ** 1.5;
    const glow = (of: number) => `rgba(${rgb}, ${(0.68 * seen * bright * of).toFixed(4)})`;
    const [none, some, most, all] = [glow(0), glow(0.22), glow(0.7), glow(1)];
    ctx.fillStyle = linear(ctx, 0, far / 2 - half, 0, far / 2 + half, [
      [0, none], [0.1, some], [0.22, most], [0.38, all], [0.62, all], [0.78, most], [0.9, some], [1, none],
    ]);
    ctx.fillRect(x, far / 2 - half, 1, 2 * half);
  }
  return canvas;
}

/** How much light there is so far from the lantern (0 to 1 of its reach), and so many degrees off the beam's middle. */
const FAR: readonly (readonly [number, number])[] = [[0, 0.8], [0.07, 0.56], [0.13, 0.28], [0.28, 0.2], [0.52, 0.12], [0.76, 0.04], [0.95, 0], [2, 0]];
const ASIDE: readonly (readonly [number, number])[] = [[0, 1], [27, 1], [40, 0], [181, 0]];

function between(stops: readonly (readonly [number, number])[], at: number): number {
  const i = Math.max(1, stops.findIndex(([x]) => x >= at));
  const [[x0, y0], [x1, y1]] = [stops[i - 1], stops[i]];
  return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
}

/** So many pixels to a side has the island's beam: there is nothing sharp in it, and the page stretches it fourfold. */
const CONE = 310;
/** How bright every pixel of it is, whatever its colour. */
let lit: Uint8ClampedArray | null = null;

/**
 * Up to half a level more or less, never the same beside it. A light so faint goes in steps of
 * one whole level, of its strength and, as a canvas keeps them, of each of its colours: stretched
 * they are stripes, each of another tint.
 */
const grain = (x: number, y: number) => ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) - 0.5;

function light(): Uint8ClampedArray {
  const out = new Uint8ClampedArray(CONE * CONE);
  const mid = (CONE - 1) / 2;
  for (let y = 0; y < CONE; y++) {
    for (let x = 0; x < CONE; x++) {
      const aside = Math.abs((Math.atan2(x - mid, mid - y) * 180) / Math.PI);
      const seen = aside < 40 ? between(FAR, Math.hypot(x - mid, y - mid) / (CONE / 2)) * between(ASIDE, aside) : 0;
      if (seen > 0) out[y * CONE + x] = 255 * seen + grain(x, y);
    }
  }
  return out;
}

/**
 * The island's beam (`.stage-beam`): a cone from the middle of `canvas` upwards, bright
 * at the mascot and gone at the far side, in `rgb` ("r, g, b"). Painted once for each
 * colour. As a gradient under a mask it was worked out anew, over the whole island,
 * with every pixel the mascot moved.
 */
export function cone(canvas: HTMLCanvasElement, rgb: string): void {
  if (canvas.width !== CONE) canvas.width = canvas.height = CONE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  lit ??= light();
  const [r, g, b] = rgb.split(",").map(Number);
  const picture = ctx.createImageData(CONE, CONE);
  for (let i = 0, k = 0; i < lit.length; i++, k += 4) {
    if (lit[i] === 0) continue;
    const [x, y, level] = [i % CONE, Math.floor(i / CONE), 255 / lit[i]];
    picture.data[k] = r + level * grain(x + 41, y);
    picture.data[k + 1] = g + level * grain(x, y + 67);
    picture.data[k + 2] = b + level * grain(x + 23, y + 97);
    picture.data[k + 3] = lit[i];
  }
  ctx.putImageData(picture, 0, 0);
}

/** Where the light falls on the floor, `r` to either side of x. */
export function pool(ctx: CanvasRenderingContext2D, light: Lantern, x: number, y: number, r: number, strength = 1): void {
  const glow = (alpha: number) => `rgba(${light.rgb}, ${(alpha * light.beam * strength).toFixed(4)})`;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.17);
  ctx.fillStyle = radial(ctx, 0, 0, 0, r, [[0, glow(0.62)], [0.6, glow(0.3)], [1, glow(0)]]);
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}

/**
 * The veil's picture (`hood`): how far its hole reaches, where the middle of that lies, and how large the picture is.
 * An island lies mostly to the right of its mascot, and below it.
 */
export const HOOD = { r: 32, left: 64, top: 64, width: 384, height: 256 } as const;

/**
 * What the light hasn't reached: `colour` with a hole that ends softly, over half as far again as it is wide. Drawn once
 * and stretched (island/light.ts), so that an edge that has come far is wide, as a light's is.
 */
export function hood(canvas: HTMLCanvasElement, colour: string): void {
  const { r, left, top, width, height } = HOOD;
  if (canvas.width !== width) [canvas.width, canvas.height] = [width, height];
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // The browser reads the colour, whatever way the page writes it.
  ctx.fillStyle = colour;
  const whole = String(ctx.fillStyle);
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(whole.slice(at, at + 2), 16));
  const dark = (much: number) => `rgba(${red}, ${green}, ${blue}, ${much.toFixed(3)})`;
  const soft = Array.from({ length: 9 }, (_, i) => i / 8).map((t) => [(1 + t / 2) / 1.5, dark(t * t * (3 - 2 * t))] as const);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = radial(ctx, left, top, 0, r * 1.5, [[0, dark(0)], ...soft]);
  ctx.fillRect(0, 0, width, height);
}
