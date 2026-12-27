// The six signs of what a mascot has in mind (aim.ts): a heart, an eye, a window, a spark, a moon and a note. They
// stand over its head for a moment when it has made up its mind, and in the small cloud it dreams in. Shapes
// only, drawn here: no letter, no emoji, and nothing anybody else drew. Each mascot has them in a colour of its
// own, as light or as dark as shows on the ground it stands before (ground.ts).
//
// Nothing here keeps time: the engine (owl.ts) says where, how large and how faint.

import { roundRect } from "../core/round-rect";
import type { Sign } from "./aim";
import type { Palette } from "./cast";
import type { Ground } from "./ground";

const TAU = Math.PI * 2;

/** What a sign is drawn in: the mascot's own colour, and the ground's for what is cut out of it and for the edge round it. */
export interface Inks {
  tint: string;
  ground: string;
}

function rgbOf(hex: string): [number, number, number] {
  let s = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3,4}$/i.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  if (!/^[0-9a-f]{6}/i.test(s)) return [0, 0, 0];
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A colour as its hue (0 to 1), how much of a colour it is, and how light it is. */
function hslOf(hex: string): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const l = (most + least) / 2;
  const d = most - least;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, Math.min(1, s), l];
}

function hexOf(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const part = (n: number): string => {
    const k = (n + 12 * h) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/**
 * How light a sign is on each ground, as eyes take it (0 black to 1 white), at least and at most: light on a dark
 * island, dark on a light one, and between the two where nobody knows what lies behind: there a yellow is a gold.
 */
const SHOWS: Record<Ground, readonly [number, number]> = { dark: [0.34, 0.72], light: [0.08, 0.26], any: [0.2, 0.38] };
/** So much of a colour a sign is at least, where its mascot has a colour at all. */
const VIVID = 0.62;

/** How light a colour is to the eye. */
function seen(hex: string): number {
  const [r, g, b] = rgbOf(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The colour of that hue and strength which is as light to the eye as `least` to `most`, and as near to `l` as that allows. */
function shown(h: number, s: number, l: number, least: number, most: number): string {
  const is = seen(hexOf(h, s, l));
  if (is >= least && is <= most) return hexOf(h, s, l);
  // Lighter is lighter to the eye, whatever the hue: halving finds the place.
  const to = is < least ? least : most;
  let [low, high] = is < least ? [l, 1] : [0, l];
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (seen(hexOf(h, s, middle)) < to) low = middle;
    else high = middle;
  }
  return hexOf(h, s, is < least ? high : low);
}

/**
 * How much of a colour something has to be to count as one (the difference between its strongest and its weakest
 * part of red, green and blue): its head, what it is made of otherwise, its eyes and its beak, and its cheeks.
 */
const COUNTS = { head: 0.3, body: 0.36, face: 0.34, cheeks: 0.3 } as const;

const chroma = (hex: string): number => {
  const [r, g, b] = rgbOf(hex);
  return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
};
const strongest = (colours: readonly string[], least: number): string | null =>
  colours.reduce<string | null>((best, one) => (chroma(one) >= least && (best === null || chroma(one) > chroma(best)) ? one : best), null);

/**
 * The colour of its own that a mascot's signs are drawn in before `ground`: that of its head if that is a colour,
 * else of its body or its wings, else of its eyes or its beak, else of its cheeks, brought to where it shows there.
 * One that has none of these (black and white all over) has the line it is drawn with.
 */
export function ownTint(C: Palette, ground: Ground): string {
  const own = strongest([C.headTop], COUNTS.head) ?? strongest([C.bodyTop, C.wing], COUNTS.body) ?? strongest([C.iris, C.beak], COUNTS.face) ?? strongest([C.blush], COUNTS.cheeks);
  const [h, s, l] = hslOf(own ?? C.line);
  const [least, most] = SHOWS[ground];
  return shown(h, own === null ? s : Math.max(s, VIVID), l, least, most);
}

/** The path that is there, with the thin edge of the ground's own colour that every sign has, and filled. A faint sign has no edge. */
function solid(ctx: CanvasRenderingContext2D, { tint, ground }: Inks, edge: number): void {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * a * a;
  ctx.lineWidth = 2 * edge;
  ctx.strokeStyle = ground;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.fillStyle = tint;
  ctx.fill();
}

/** The same for a line `wide`. */
function line(ctx: CanvasRenderingContext2D, { tint, ground }: Inks, wide: number, edge: number): void {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * a * a;
  ctx.lineWidth = wide + 2 * edge;
  ctx.strokeStyle = ground;
  ctx.stroke();
  ctx.globalAlpha = a;
  ctx.lineWidth = wide;
  ctx.strokeStyle = tint;
  ctx.stroke();
}

/** A star of four points round cx, cy. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx, cy, cx + r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy + r);
  ctx.quadraticCurveTo(cx, cy, cx - r, cy);
  ctx.quadraticCurveTo(cx, cy, cx, cy - r);
  ctx.closePath();
}

/**
 * One of the signs, `size` across, with its middle at x, y: in `inks`, with an edge so wide round it. The canvas's
 * line ends and joins are round (the engine's), and how faint it is the canvas knows.
 */
export function drawSign(ctx: CanvasRenderingContext2D, what: Sign, x: number, y: number, size: number, inks: Inks, edge: number): void {
  const s = size;
  switch (what) {
    case "heart":
      ctx.beginPath();
      ctx.moveTo(x, y + 0.44 * s);
      ctx.bezierCurveTo(x - 0.7 * s, y + 0.02 * s, x - 0.4 * s, y - 0.56 * s, x, y - 0.2 * s);
      ctx.bezierCurveTo(x + 0.4 * s, y - 0.56 * s, x + 0.7 * s, y + 0.02 * s, x, y + 0.44 * s);
      ctx.closePath();
      solid(ctx, inks, edge);
      break;
    case "eye":
      // Two lids, and what looks out between them.
      ctx.beginPath();
      ctx.moveTo(x - 0.52 * s, y);
      ctx.quadraticCurveTo(x, y - 0.62 * s, x + 0.52 * s, y);
      ctx.quadraticCurveTo(x, y + 0.62 * s, x - 0.52 * s, y);
      ctx.closePath();
      solid(ctx, { tint: inks.ground, ground: inks.ground }, edge);
      line(ctx, inks, 0.12 * s, 0);
      ctx.beginPath();
      ctx.arc(x, y, 0.17 * s, 0, TAU);
      ctx.fillStyle = inks.tint;
      ctx.fill();
      break;
    case "window": {
      // A frame with its bar across the top: what is in it is the ground's.
      const [w, h, r] = [1.04 * s, 0.82 * s, 0.13 * s];
      ctx.beginPath();
      roundRect(ctx, x - w / 2, y - h / 2, w, h, r);
      solid(ctx, inks, edge);
      const [in_, bar] = [0.1 * s, 0.25 * s];
      ctx.beginPath();
      roundRect(ctx, x - w / 2 + in_, y - h / 2 + bar, w - 2 * in_, h - bar - in_, 0.05 * s);
      ctx.fillStyle = inks.ground;
      ctx.fill();
      break;
    }
    case "spark":
      // A star of four points, and a small one beside it.
      star(ctx, x - 0.08 * s, y + 0.07 * s, 0.5 * s);
      solid(ctx, inks, edge);
      star(ctx, x + 0.34 * s, y - 0.3 * s, 0.2 * s);
      solid(ctx, inks, edge);
      break;
    case "moon": {
      // A circle with another taken out of it, whose middle lies up and to the right.
      const [r, cut, far, turn] = [0.48 * s, 0.4 * s, 0.26 * s, -0.5];
      const mine = Math.acos((far * far + r * r - cut * cut) / (2 * far * r));
      const its = Math.acos((far * far + cut * cut - r * r) / (2 * far * cut));
      const cx = x - 0.07 * s;
      ctx.beginPath();
      ctx.arc(cx, y, r, turn + mine, turn - mine + TAU);
      ctx.arc(cx + far * Math.cos(turn), y + far * Math.sin(turn), cut, turn - Math.PI + its, turn + Math.PI - its, true);
      ctx.closePath();
      solid(ctx, inks, edge);
      break;
    }
    default: {
      // A quaver. Both edges first, so that neither cuts the other where the stem meets the head.
      const head = (): void => {
        ctx.beginPath();
        ctx.ellipse(x - 0.15 * s, y + 0.3 * s, 0.25 * s, 0.18 * s, -0.35, 0, TAU);
      };
      const stem = (): void => {
        ctx.beginPath();
        ctx.moveTo(x + 0.07 * s, y + 0.24 * s);
        ctx.lineTo(x + 0.07 * s, y - 0.42 * s);
        ctx.quadraticCurveTo(x + 0.4 * s, y - 0.3 * s, x + 0.37 * s, y - 0.02 * s);
      };
      const wide = 0.13 * s;
      const a = ctx.globalAlpha;
      ctx.strokeStyle = inks.ground;
      ctx.globalAlpha = a * a * a;
      stem();
      ctx.lineWidth = wide + 2 * edge;
      ctx.stroke();
      head();
      ctx.lineWidth = 2 * edge;
      ctx.stroke();
      ctx.globalAlpha = a;
      stem();
      ctx.lineWidth = wide;
      ctx.strokeStyle = inks.tint;
      ctx.stroke();
      head();
      ctx.fillStyle = inks.tint;
      ctx.fill();
    }
  }
}

/** The puffs of a cloud: where each is from its middle in its widths and heights, and how large in its heights. */
const PUFFS: readonly (readonly [number, number, number])[] = [
  [-0.3, 0.1, 0.34], [-0.1, -0.14, 0.4], [0.18, -0.1, 0.37], [0.34, 0.1, 0.3], [0.04, 0.16, 0.38],
];

/**
 * The small cloud a sleeper dreams in, `w` wide and `h` high round x, y: filled with `fill`, with a line of `rim` so
 * wide round all of it. One shape, whatever the canvas makes of how faint it is.
 */
export function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, rim: string, wide: number): void {
  const puffs = (more: number): void => {
    ctx.beginPath();
    for (const [dx, dy, r] of PUFFS) {
      ctx.moveTo(x + dx * w + r * h + more, y + dy * h);
      ctx.arc(x + dx * w, y + dy * h, r * h + more, 0, TAU);
    }
  };
  puffs(wide);
  ctx.fillStyle = rim;
  ctx.fill();
  puffs(0);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** One of the bubbles that lead up to it. */
export function drawBubble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, rim: string, wide: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r + wide, 0, TAU);
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
