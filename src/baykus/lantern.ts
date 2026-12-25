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

/**
 * For a picture that is drawn once and then stretched. On a Linux with a GPU to its name WebKit keeps a canvas of this
 * size as a texture of its own, and stretches that in steps to be seen; one that is to be read stays an image like any
 * other, and is stretched smoothly.
 */
const STRETCHED: CanvasRenderingContext2DSettings = { willReadFrequently: true };

/** The island's beam: so many pixels to a side has its picture, and so far it reaches (px on the page, from its middle). */
const CONE = 370;
export const REACH = 740;
/** Behind this (px from the lantern) stand words: no more light than they can still be read in. */
const WORDS = 80;

/** Soft from 0 at `a` to 1 at `b`. */
const rise = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A lantern's glass isn't even: the beam has streaks in it, `aside` degrees off its middle, none of them sharp. */
const streaks = (aside: number) =>
  (Math.sin(aside * 0.61 + 1.1) + Math.sin(aside * 0.37 + 4.2) + 0.7 * Math.sin(aside * 1.13 + 2.6)) / 2.7;

/**
 * How much of the beam is left `aside` degrees off its middle, `far` px from the lantern: all of it in the cone, none
 * beside it, and between them a slope that is short at the lantern and long at the far end, as a shadow's edge is.
 */
const inBeam = (far: number, aside: number) => {
  const soft = rise(60, 520, far);
  return 1 - rise(25 - 9 * soft, 36 + 7 * soft, Math.abs(aside));
};

/**
 * The light at a place, `far` px from the lantern and `aside` degrees off the beam's middle: how strong it is, and how
 * near to the flame's own warm white (both 0 to 1).
 *
 * It is hot beside the lantern, drops to what words can stand in, and thins out from there to the far end of the island,
 * its middle a little brighter than its sides.
 */
function atNight(far: number, aside: number): [much: number, warm: number] {
  const near = Math.exp(-((far / 41) ** 2));
  const reach = 0.262 / (1 + (far / 340) ** 1.9);
  const core = Math.exp(-((aside / 11) ** 2));
  const glass = 1 + 0.16 * rise(WORDS, 240, far) * streaks(aside);
  const ends = 1 - rise(REACH * 0.55, REACH * 0.985, far);
  const much = (0.72 * near + reach * (0.8 + 0.2 * core)) * inBeam(far, aside) * ends * glass;
  return [much, 0.5 * near + 0.22 * core * Math.exp(-far / 260)];
}

/**
 * By day the page is as bright as a page can be, and light on it is seen by what lies round it: its edge is where the
 * colour is, its middle nearly the paper's own white, and beside it the paper is a breath darker than it is.
 */
function byDay(far: number, aside: number): [much: number, shade: number] {
  const near = Math.exp(-((far / 54) ** 2));
  const reach = 0.36 / (1 + (far / 260) ** 1.6);
  const edge = inBeam(far, aside);
  const rim = 4 * edge * (1 - edge);
  const ends = 1 - rise(REACH * 0.55, REACH * 0.985, far);
  const glass = 1 + 0.12 * rise(WORDS, 240, far) * streaks(aside);
  const much = (0.8 * near * edge + reach * (0.64 * edge + 0.44 * rim)) * ends * glass;
  const beside = Math.exp(-(((Math.abs(aside) - 47) / 13) ** 2)) * (1 - edge);
  return [much, 0.02 * beside * ends * rise(40, 130, far)];
}

/** What there is at every pixel of the picture, whatever its colour: the light, and the flame's white or the shade in it. */
interface Lit {
  much: Uint8ClampedArray;
  more: Uint8ClampedArray;
}
const lit = new Map<boolean, Lit>();

/**
 * Up to half a level more or less, never the same beside it. A light so faint goes in steps of
 * one whole level, of its strength and, as a canvas keeps them, of each of its colours: stretched
 * they are stripes, each of another tint.
 */
const grain = (x: number, y: number) => ((52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1) - 0.5;

function light(day: boolean): Lit {
  const out = { much: new Uint8ClampedArray(CONE * CONE), more: new Uint8ClampedArray(CONE * CONE) };
  const mid = (CONE - 1) / 2;
  const px = REACH / (CONE / 2);
  for (let y = 0; y < CONE; y++) {
    for (let x = 0; x < CONE; x++) {
      const far = Math.hypot(x - mid, y - mid) * px;
      if (far >= REACH) continue;
      const aside = (Math.atan2(x - mid, mid - y) * 180) / Math.PI;
      const [much, more] = day ? byDay(far, aside) : atNight(far, aside);
      const i = y * CONE + x;
      if (much > 0.002) out.much[i] = 255 * much + grain(x, y);
      if (more > 0.002) out.more[i] = 255 * more + grain(x + 13, y + 29);
    }
  }
  return out;
}

/** How bright a colour is to the eye (0 to 1): of a green light less is needed than of a red one. */
const brightness = (rgb: readonly number[]) =>
  [0.2126, 0.7152, 0.0722].reduce((sum, part, i) => sum + part * (rgb[i] / 255) ** 2.2, 0);

/** The flame itself, and a shade on paper. */
const FLAME = [255, 240, 214];
const SHADE = [52, 48, 74];

/**
 * The island's beam (`.stage-beam`): a cone from the middle of `canvas` upwards, bright
 * at the mascot and gone at the far side, in `rgb` ("r, g, b"). Painted once for each
 * colour. As a gradient under a mask it was worked out anew, over the whole island,
 * with every pixel the mascot moved.
 */
export function cone(canvas: HTMLCanvasElement, rgb: string, day = false): void {
  if (canvas.width !== CONE) canvas.width = canvas.height = CONE;
  const ctx = canvas.getContext("2d", STRETCHED);
  if (!ctx) return;
  const { much, more } = lit.get(day) ?? light(day);
  if (!lit.has(day)) lit.set(day, { much, more });
  const colour = rgb.split(",").map(Number);
  // At night each level's light is as bright as the others', and the words on it are read as well.
  const even = day ? 1 : Math.max(0.95, Math.min(1.2, (0.5 / brightness(colour)) ** 0.35));
  const picture = ctx.createImageData(CONE, CONE);
  for (let i = 0, k = 0; i < much.length; i++, k += 4) {
    const [a, b] = [Math.min(1, (much[i] / 255) * even), more[i] / 255];
    // At night the second is a part of the light, by day a shade over the paper beside it.
    const all = day ? a + b * (1 - a) : a;
    if (all <= 0) continue;
    const part = day ? (b * (1 - a)) / all : b;
    const other = day ? SHADE : FLAME;
    const [x, y, level] = [i % CONE, Math.floor(i / CONE), 1 / all];
    for (let c = 0; c < 3; c++) picture.data[k + c] = colour[c] * (1 - part) + other[c] * part + level * grain(x + 41 * (c + 1), y + 67 * c);
    picture.data[k + 3] = 255 * all;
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
  const ctx = canvas.getContext("2d", STRETCHED);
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
