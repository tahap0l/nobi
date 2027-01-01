// What a mascot wears on its head: one thing at a time (src/core/outfit.ts), on any of them. Here are the eight
// there were first; those that came after them are drawn in hats.ts, and what is worn on the body in garb.ts.
//
// Every piece is drawn once, in a frame of its own: the middle of its lower edge
// is 0, 0, and up is −y. Where that lies on a head is worked out from the head's
// own measures; a character with ears, horns or a hood of its own in the way says
// where it would rather have it (`Character.wears`). Drawn in the head's frame, a
// piece turns, tilts, nods and hops with it, and its pattern goes round it.
//
// Original designs: no brand, no club, nobody's crown. What their gradients are kept
// under begins with "on/", so that a hat never takes a character's own.

import { Spring, clamp, lerp, seg } from "../core/anim";
import type { Outfit } from "../core/outfit";
import type { Character } from "./cast";
import { LATER, laterHat } from "./hats";
import { YARNS } from "./pastimes";
import type { Stage } from "./stage";

const TAU = Math.PI * 2;

/** Where a piece sits on a head, in owl units: the middle of its lower edge, how far it is turned, and how big it is against its own size. */
export interface Seat {
  x: number;
  y: number;
  tilt: number;
  size: number;
  /** How far the middle of its lower edge hangs below the ends: it lies on a forehead, not on a table. */
  sag: number;
  /** Which of its two colours sets the character off. */
  dye: 0 | 1;
  /** The side a visor and a beret point to: 1 is the mascot's left, our right. */
  side: 1 | -1;
  /** At the neck and not on the head (a bow). */
  neck: boolean;
  /** What it sits on does not go round when the head turns. */
  stays: boolean;
  /** How far from the middle something at the side of the head goes round. */
  far: number;
  /** How high it is, and half as wide as it is up there. */
  high: number;
  broad: number;
}

/** What suits a character: a place for every hat, and places of their own for single pieces. */
export interface Wears extends Partial<Record<Outfit | "hat", Partial<Seat>>> {
  /** Runs `draw` in the frame of the part it sits on, for a head whose top moves by itself, and how far down (+) or up (−) that part is just now. */
  on?(s: Stage, draw: () => void): void;
  rise?(s: Stage): number;
  /** What grows on its head (`Character.cap`) comes out over what it wears; "shades": only over dark glasses that are down. */
  under?: boolean | "shades";
  /** How far from its middle the arms of dark glasses end, where that is not at the edge of its head. */
  arms?: number;
}

/** From this size (px) on something is worn: 24 is the folded island's. Under the first nothing is, as nobody could tell what it is. */
export const SEEN = [22, 24] as const;

/** Half the width of the pieces that are pulled on. */
const WIDE = 22;

// ── What several pieces have ────────────────────────────────────────────────

/** The colour `k` of the way from one (#rrggbb) to another; below 0 it is as far on the other side of the first. */
function mix(from: string, to: string, k: number): string {
  const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map((i) => clamp(Math.round(lerp(part(from, i), part(to, i), k)), 0, 255).toString(16).padStart(2, "0")).join("");
}

/*
 * Clothes come on top of everything else, and may cost next to nothing. Without a
 * graphics card a gradient of two colours takes half as long to paint as one of
 * three, a stroke with round ends three times as long as a sliver that is filled,
 * and a clip longer than all of them. So here light and shade are worked into the
 * colour of a part, stitches and ribs are filled, and nothing is clipped.
 */

/**
 * Fills the path with something round: lit from the upper left like the parts of the
 * body (`Stage.solid`), and on its lower right as far towards its shade as `depth` says.
 * The light is as far on the other side, so that half way it has its own colour.
 */
function lit(s: Stage, id: string, x: number, y: number, r: number, main: string, shade: string, depth = 0.5): void {
  s.ctx.fillStyle = s.grad(id, (c) => {
    const [cx, cy] = [x - r * 0.32, y - r * 0.5];
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r * 1.45);
    g.addColorStop(0, mix(mix(main, shade, -0.8 * depth), "#FFFFFF", 0.12));
    g.addColorStop(1, mix(main, shade, depth));
    return g;
  });
  s.ctx.fill();
}

/** Adds to the path something thin and straight that is filled, from one point to the other, `w` wide on each side. */
function sliver(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, w: number): void {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const k = w / Math.hypot(dx, dy);
  ctx.moveTo(x0 - dy * k, y0 + dx * k);
  ctx.lineTo(x1 - dy * k, y1 + dx * k);
  ctx.lineTo(x1 + dy * k, y1 - dx * k);
  ctx.lineTo(x0 + dy * k, y0 - dx * k);
  ctx.closePath();
}

/** The light on its right edge, `w` from the middle, in the colour of the mood: a line just inside of it. */
function edge(s: Stage, w: number, draw: (c: CanvasRenderingContext2D) => void): void {
  const { color, a } = s.glow;
  s.fade(s.d1 * a, () => {
    const { ctx } = s;
    ctx.beginPath();
    draw(ctx);
    ctx.strokeStyle = s.grad(`on/edge/${w}${color}`, (c) => {
      const g = c.createLinearGradient(w * 0.2, 0, w, 0);
      g.addColorStop(0, `${color}00`);
      g.addColorStop(1, `${color}ff`);
      return g;
    });
    ctx.lineWidth = Math.max(1.4, 0.9 * s.px);
    ctx.stroke();
  });
}

/** Points round something round: where the `i`th of `n` is once the head has turned; what is behind it is left out. */
function round(s: Stage, n: number, off: number, draw: (sin: number, cos: number, i: number) => void): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + off + s.yaw;
    const cos = Math.cos(a);
    if (cos > 0.02) draw(Math.sin(a), cos, i);
  }
}

/** Dots in one colour, all in one go. */
function dots(s: Stage, color: string, at: readonly (readonly [x: number, y: number])[], rx: number, ry = rx): void {
  const { ctx } = s;
  ctx.beginPath();
  for (const [x, y] of at) {
    ctx.moveTo(x + rx, y);
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/** The shadow a piece throws on what it sits on, just under its edge. */
function under(s: Stage, W: number, sag: number, tone: string): void {
  s.fade(s.d1 * 0.34, () =>
    s.strokes(tone, 3.4, (c) => {
      c.moveTo(-W * 0.86, sag * 0.26 + 1);
      c.quadraticCurveTo(0, 2 * sag + 1.6, W * 0.86, sag * 0.26 + 1);
    }),
  );
}

// ── The beanie ──────────────────────────────────────────────────────────────

export const WOOL = [
  { main: "#CB4462", dark: "#6E1838", cuff: "#A42F50", yarn: "#FFE9CC", fluff: "#A8745C" },
  { main: "#E3A02F", dark: "#7A3E10", cuff: "#BF7A1C", yarn: "#FFF3DC", fluff: "#A8845C" },
] as const;

/** `yarn`: it knitted this one itself, of that (pastimes.ts); null for the one it has anyway. */
function beanie(s: Stage, { sag, dye }: Seat, sway: number, flat: number, yarn: number | null): void {
  const { ctx } = s;
  const C = yarn === null ? WOOL[dye] : YARNS[yarn % YARNS.length];
  const of = yarn ?? "";
  const W = WIDE;
  const H = 17.4 * (1 - 0.26 * flat);
  // The pompom sits behind the top and comes after every move.
  ctx.save();
  ctx.translate(sway * 6, -H - 2.4 + s.lag * 2.2 + Math.abs(sway) * 2);
  ctx.rotate(sway * 0.7);
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const [a, b] = [(i / n) * TAU, ((i - 0.5) / n) * TAU];
    const far = i % 2 ? 8.3 : 7.7;
    if (i === 0) ctx.moveTo(5.8, 0);
    else ctx.quadraticCurveTo(Math.cos(b) * far, Math.sin(b) * far, Math.cos(a) * 5.8, Math.sin(a) * 5.8);
  }
  lit(s, `on/pompom${of}`, 0, 0, 7, C.yarn, C.fluff, 0.36);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-W, 0);
  ctx.bezierCurveTo(-W * 1.06, -H * 0.72, -W * 0.66, -H, 0, -H);
  ctx.bezierCurveTo(W * 0.66, -H, W * 1.06, -H * 0.72, W, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -W, 0);
  ctx.closePath();
  lit(s, `on/beanie${of}`, 0, -6.4, 23, C.main, C.dark);
  s.fade(s.d1, () => {
    // Knitted into it: a zigzag all the way round, with a stitch over every peak.
    const N = 24;
    const step = TAU / N;
    const off = (((s.yaw / step) % 2) + 2) % 2;
    const at = (a: number, h: number): [number, number] => {
      const sin = Math.sin(a);
      return [sin * W * 0.9, -H * h + sag * 0.7 * (1 - sin * sin)];
    };
    const thick = Math.max(1, 0.34 * s.px);
    ctx.beginPath();
    // There along its upper side, and back along the lower one.
    for (const side of [1, -1]) {
      for (let i = -7 * side; Math.abs(i) <= 7; i += side) {
        const a = clamp((i + off) * step, -1.36, 1.36);
        const [x, y] = at(a, 0.54);
        const up = (i % 2 === 0 ? -2 : 2) * Math.cos(a) - side * thick;
        if (i === -7 && side === 1) ctx.moveTo(x, y + up);
        else ctx.lineTo(x, y + up);
      }
    }
    ctx.closePath();
    for (let i = -6; i <= 6; i += 2) {
      const a = (i + 1 + off) * step;
      if (Math.abs(a) > 1.2) continue;
      const [x, y] = at(a, 0.76);
      const [mx, w] = [x * 0.92, 1.2 * Math.cos(a) + 0.1];
      ctx.moveTo(mx, y - 1.5);
      ctx.lineTo(mx + w, y);
      ctx.lineTo(mx, y + 1.5);
      ctx.lineTo(mx - w, y);
      ctx.closePath();
    }
    ctx.fillStyle = C.yarn;
    ctx.fill();
  });
  // The cuff, turned up, in ribs.
  const h = 6.4;
  ctx.beginPath();
  ctx.moveTo(-W - 1.2, 0.6);
  ctx.quadraticCurveTo(-W - 2.6, -h * 0.5, -W - 0.6, -h);
  ctx.quadraticCurveTo(0, 2 * sag - h, W + 0.6, -h);
  ctx.quadraticCurveTo(W + 2.6, -h * 0.5, W + 1.2, 0.6);
  ctx.quadraticCurveTo(0, 2 * sag + 1.2, -W - 1.2, 0.6);
  ctx.closePath();
  lit(s, `on/cuff${of}`, 0, -3, 24, C.cuff, C.dark, 0.42);
  s.fade(s.d1 * 0.5, () => {
    ctx.beginPath();
    round(s, 18, 0.12, (sin, cos) => {
      const [x, y] = [sin * W, sag * (1 - sin * sin)];
      sliver(ctx, x, y - 0.6, x * 1.01, y - h + 1.5, 0.3 + 0.3 * cos);
    });
    ctx.fillStyle = C.dark;
    ctx.fill();
  });
  edge(s, W, (c) => {
    c.moveTo(W * 0.4, -H * 0.93);
    c.bezierCurveTo(W * 0.78, -H * 0.84, W * 0.95, -H * 0.62, W * 0.98, -h);
    c.moveTo(W, -h + 0.7);
    c.quadraticCurveTo(W + 2, -h * 0.5, W + 0.7, 0);
    c.lineTo(W * 0.84, sag * 0.4);
  });
}

// ── The paper cone ──────────────────────────────────────────────────────────

export const PAPER = [
  { main: "#4B87F2", band: "#FFDD6B", frill: "#FF6F91", shade: "#1B2A6B" },
  { main: "#F2577E", band: "#FFE58A", frill: "#46C7BD", shade: "#5E1240" },
] as const;

export const CONE = { W: 11, H: 21.4 } as const;
/** The streamers at its tip, by colour: how far to the side each of them hangs. */
const STREAMERS = [[-1.2, 0.5], [1.2], [-0.45]] as const;

function conePath({ ctx }: Stage, sag: number): void {
  const { W, H } = CONE;
  ctx.beginPath();
  ctx.moveTo(-W, 0);
  ctx.lineTo(-1, -H);
  ctx.quadraticCurveTo(0, -H - 1.2, 1, -H);
  ctx.lineTo(W, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -W, 0);
  ctx.closePath();
}

function party(s: Stage, { sag, dye }: Seat, sway: number): void {
  const { ctx } = s;
  const { W, H } = CONE;
  const C = PAPER[dye];
  // They hang, and swing after every move.
  STREAMERS.forEach((all, i) =>
    s.strokes([C.band, C.frill, "#4FD0C7"][i], 1.9, (c) => {
      for (const a of all) {
        const b = a + sway;
        c.moveTo(0, -H + 0.6);
        c.quadraticCurveTo(Math.sin(b) * 3.4, -H - 4.4 * Math.cos(a * 0.6), Math.sin(b) * 6.6, -H - 2.4 * Math.cos(a) + 1.4 + s.lag * 2.4);
      }
    }),
  );
  conePath(s, sag);
  ctx.fillStyle = C.main;
  ctx.fill();
  s.fade(s.d1, () => {
    // Two ribbons that run up round it: a spiral that turns only seems to climb.
    const pitch = 0.36;
    const turn = s.yaw / TAU;
    const up = (turn - Math.floor(turn)) * pitch;
    ctx.beginPath();
    for (let k = -1; k < 3; k++) {
      const [a, b, c, d] = [0, 0.5, 0.95, 0.45].map((v) => clamp((k + v) * pitch + up, 0, 0.96));
      if (b <= 0) continue;
      const line = (h0: number, side: number, h1: number) => {
        const mid = (h0 + h1) / 2;
        ctx.quadraticCurveTo((side * W * (h1 - h0)) / 2, -H * mid + sag * 1.6 * (1 - mid), side * W * (1 - h1), -H * h1);
      };
      ctx.moveTo(-W * (1 - a), -H * a);
      line(a, 1, b);
      ctx.lineTo(W * (1 - c), -H * c);
      line(c, -1, d);
      ctx.closePath();
    }
    ctx.fillStyle = C.band;
    ctx.fill();
  });
  // Light and shade over both.
  conePath(s, sag);
  ctx.fillStyle = s.grad("on/cone", (c) => {
    const g = c.createLinearGradient(-W, 0, W, 4);
    for (const [at, color] of [[0, `${C.shade}22`], [0.24, "#FFFFFF4a"], [0.5, "#FFFFFF00"], [0.51, `${C.shade}00`], [1, `${C.shade}96`]] as const) g.addColorStop(at, color);
    return g;
  });
  ctx.fill();
  // Crêpe paper round the edge.
  const at = (u: number): [number, number] => [(2 * u - 1) * (W + 0.8), 4 * sag * u * (1 - u)];
  ctx.beginPath();
  ctx.moveTo(-W - 0.8, -1.8);
  for (let i = 0; i < 7; i++) {
    const [mx, my] = at((i + 0.5) / 7);
    const [x, y] = at((i + 1) / 7);
    ctx.quadraticCurveTo(mx, my + 3.6, x, y - 0.2);
  }
  ctx.lineTo(W + 0.8, -1.8);
  ctx.quadraticCurveTo(0, 2 * sag - 3.8, -W - 0.8, -1.8);
  ctx.closePath();
  lit(s, "on/frill", 0, 0, 14, C.frill, C.shade, 0.16);
  edge(s, W, (c) => {
    c.moveTo(1.2, -H + 1);
    c.lineTo(W - 0.8, -0.8);
  });
}

// ── The crown ───────────────────────────────────────────────────────────────

export const GOLD = { W: 13.5, band: 4.8, tall: 9.4, points: 5 } as const;
/** The stones, one under every point. */
export const STONES = ["#E5395B", "#3C8CE8", "#2FA98A", "#3C8CE8", "#2FA98A"] as const;

/** Half a crown, the one towards us or the `rear` one, as the turn has it; where its tips are. */
function crownHalf(s: Stage, sag: number, rear: boolean): [x: number, y: number][] {
  const { ctx } = s;
  const { W, band, tall, points } = GOLD;
  const step = Math.PI / points;
  const turn = s.yaw + (rear ? Math.PI : 0);
  // The far side of a ring lies higher than the near one.
  const hang = rear ? -sag * 0.5 : sag;
  const tips: [number, number][] = [];
  ctx.beginPath();
  ctx.moveTo(-W, 0);
  ctx.lineTo(-W * 1.06, -band - 0.6);
  let [px, py] = [-W * 1.06, -band - 0.6];
  for (let i = Math.ceil((-Math.PI / 2 - turn) / step); i * step + turn < Math.PI / 2; i++) {
    const [sin, cos] = [Math.sin(i * step + turn), Math.cos(i * step + turn)];
    const tip = i % 2 === 0;
    const x = sin * W * (tip ? 1.18 : 1.06);
    const y = tip ? -band - tall + hang * 0.3 * cos * cos : hang * cos * cos - band - 0.6;
    // The sides of a point are hollow.
    if (tip) ctx.quadraticCurveTo(lerp(px, x, 0.62), lerp(py, y, 0.3), x, y);
    else ctx.quadraticCurveTo(lerp(px, x, 0.38), lerp(py, y, 0.7), x, y);
    if (tip) tips.push([x, y - 0.4]);
    [px, py] = [x, y];
  }
  ctx.lineTo(W * 1.06, -band - 0.6);
  ctx.lineTo(W, 0);
  ctx.quadraticCurveTo(0, 2 * hang, -W, 0);
  ctx.closePath();
  return tips;
}

function crownBack(s: Stage, { sag }: Seat): void {
  const tips = crownHalf(s, sag, true);
  s.ctx.fillStyle = "#A96D1A";
  s.ctx.fill();
  s.fade(s.d1, () => dots(s, "#D79A33", tips, 1.8));
}

function crown(s: Stage, { sag }: Seat): void {
  const { ctx } = s;
  const { W, band, points } = GOLD;
  const tips = crownHalf(s, sag, false);
  ctx.fillStyle = s.grad("on/crown", (c) => {
    const g = c.createLinearGradient(-10, -13, 9, 8);
    g.addColorStop(0, "#FFF2AE");
    g.addColorStop(1, "#E5941A");
    return g;
  });
  ctx.fill();
  dots(s, "#FFF3C4", tips, 2);
  edge(s, W, (c) => {
    c.moveTo(W * 1.06, -band - 1);
    c.lineTo(W - 0.4, -0.4);
    c.quadraticCurveTo(W * 0.5, sag * 0.84, W * 0.2, sag * 0.9);
  });
  s.fade(s.d1, () => {
    s.strokes("#FFF6D2", 0.9, (c) => {
      c.moveTo(-W, -band);
      c.quadraticCurveTo(0, 2 * sag - band, W, -band);
    });
    const shine: [number, number][] = [];
    round(s, points, 0, (sin, cos, i) => {
      const [x, y] = [sin * W * 0.97, sag * cos * cos - band * 0.48];
      s.dot(x, y, 2.1 * (0.36 + 0.64 * cos), 1.8, STONES[i]);
      shine.push([x - 0.6 * cos, y - 0.6]);
    });
    dots(s, "#FFFFFFdd", shine, 0.55);
  });
}

// ── The cap ─────────────────────────────────────────────────────────────────

export const CLOTH = [
  { main: "#1F8E8C", dark: "#0A3A4A", depth: 0.5, visor: "#F6A73C", visorDark: "#8A3C10", brim: "#A9591C" },
  { main: "#F6E6CB", dark: "#8A5A3C", depth: 0.3, visor: "#EE6A50", visorDark: "#7A1E28", brim: "#9A2F38" },
] as const;

/** It is worn a little to one side, or from the front nobody would see that it has a visor. */
export const ASIDE = 0.8;

/** The part of the visor that is on our side of the head, or the `rear` one. */
function visor(s: Stage, { sag, dye, side }: Seat, rear: boolean): void {
  const { ctx } = s;
  const C = CLOTH[dye];
  const W = WIDE;
  const wide = 0.92;
  const half = Math.PI / 2;
  const turned = side * ASIDE + s.yaw;
  const a = turned - TAU * Math.round(turned / TAU);
  const [from, to] = [a - wide, a + wide];
  // Ours goes on a little behind the other's end, so that no line shows between them.
  const parts = rear ? [[from, Math.min(to, -half)], [Math.max(from, half), to]] : [[Math.max(from, -half - 0.12), Math.min(to, half + 0.12)]];
  for (const [b0, b1] of parts) {
    if (b1 - b0 < 0.16) continue;
    // A tongue of a disc round the head, seen a little from above, and `low` below it the edge that shows how thick it is.
    const at = (b: number, r: number, low: number): [number, number] => [Math.sin(b) * r, sag * Math.cos(b) * (r / W) + (r - W) * 0.2 - 0.8 + low];
    const tongue = (low: number) => {
      ctx.beginPath();
      for (let i = 0; i <= 5; i++) {
        const [x, y] = at(lerp(b0, b1, i / 5), W * 0.95, low);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      // Its rim in curves from the middle of one stretch to the middle of the next, shorter ones towards the corners.
      const N = 11;
      const rim = (i: number) => {
        const b = clamp(a + wide * 0.96 * Math.sin((i / N - 0.5) * Math.PI), b0, b1);
        return at(b, W + 13 * Math.sqrt(Math.max(0, 1 - Math.abs((b - a) / (wide * 0.96)) ** 2.6)), low);
      };
      let [px, py] = rim(N);
      ctx.lineTo(px, py);
      for (let i = N - 1; i >= 0; i--) {
        const [x, y] = rim(i);
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        [px, py] = [x, y];
      }
      ctx.lineTo(px, py);
      ctx.closePath();
    };
    tongue(1.5);
    ctx.fillStyle = C.brim;
    ctx.fill();
    tongue(0);
    lit(s, "on/visor", 4, 10, 30, C.visor, C.visorDark, 0.28);
  }
}

function cap(s: Stage, seat: Seat): void {
  const { ctx } = s;
  const { sag, dye, side } = seat;
  const C = CLOTH[dye];
  const W = WIDE;
  const H = 17.5;
  visor(s, seat, true);
  ctx.beginPath();
  ctx.moveTo(-W, 0.4);
  ctx.bezierCurveTo(-W * 1.03, -H * 0.86, -W * 0.6, -H, 0, -H);
  ctx.bezierCurveTo(W * 0.6, -H, W * 1.03, -H * 0.86, W, 0.4);
  ctx.quadraticCurveTo(0, 2 * sag + 0.4, -W, 0.4);
  ctx.closePath();
  lit(s, "on/cap", 0, -6, 23, C.main, C.dark, C.depth);
  s.fade(s.d1 * 0.5, () =>
    s.strokes(C.dark, 1, (c) =>
      round(s, 6, side * ASIDE + 0.52, (sin, cos) => {
        c.moveTo(0, -H + 0.6);
        c.bezierCurveTo(sin * W * 0.62, -H + 0.4, sin * W * 1.02, -H * 0.8, sin * W, sag * cos * cos);
      }),
    ),
  );
  s.dot(0, -H, 2.5, 1.6, C.visor);
  edge(s, W, (c) => {
    c.moveTo(W * 0.4, -H * 0.94);
    c.bezierCurveTo(W * 0.8, -H * 0.86, W * 0.96, -H * 0.56, W - 0.7, 0.2);
  });
  visor(s, seat, false);
}

// ── The beret ───────────────────────────────────────────────────────────────

export const FELT = [
  { main: "#96304E", dark: "#3E0A26", band: "#4A1530" },
  { main: "#35648F", dark: "#0E2440", band: "#1B3856" },
] as const;

function beret(s: Stage, { sag, dye, side }: Seat): void {
  const { ctx } = s;
  const C = FELT[dye];
  const W = 19;
  // Which way it is pulled: from behind it is the other one.
  const k = (Math.sin(side * 1.15 + s.yaw) + 1) / 2;
  const [l, r] = [1 - k, k];
  ctx.beginPath();
  ctx.moveTo(-W, 0.6);
  ctx.bezierCurveTo(-22 - 17 * l, 0.6 + 6 * l, -27 - 9 * l, -13, -12 - 4 * l, -15.4);
  ctx.bezierCurveTo(-6, -17.4, 6, -17.4, 12 + 4 * r, -15.4);
  ctx.bezierCurveTo(27 + 9 * r, -13, 22 + 17 * r, 0.6 + 6 * r, W, 0.6);
  ctx.quadraticCurveTo(0, 2 * sag, -W, 0.6);
  ctx.closePath();
  lit(s, "on/beret", 0, -6, 27, C.main, C.dark, 0.52);
  edge(s, 28, (c) => {
    c.moveTo(12 + 4 * r, -14.8);
    c.bezierCurveTo(26.4 + 8.8 * r, -12.6, 21.4 + 16.8 * r, 6 * r - 0.1, W, -0.1);
  });
  const lean = 2 * k - 1;
  s.strokes(C.main, 2.6, (c) => {
    c.moveTo(lean * 2, -15.4);
    c.quadraticCurveTo(lean * 2, -18.4, lean * 3.4, -19.8);
  });
  s.strokes(C.band, 2.6, (c) => {
    c.moveTo(-W + 0.4, 0.4);
    c.quadraticCurveTo(0, 2 * sag + 0.2, W - 0.4, 0.4);
  });
}

// ── The blossom ─────────────────────────────────────────────────────────────

export const PETALS = [
  { petal: "#FFFFFF", fold: "#B9B4DC", shade: "#6A5AA0" },
  { petal: "#FF7C93", fold: "#D8456A", shade: "#8A1244" },
] as const;

function flower(s: Stage, { dye }: Seat): void {
  const { ctx } = s;
  const C = PETALS[dye];
  ctx.beginPath();
  for (const a of [2.55, 0.62]) {
    const [c, d] = [Math.cos(a), Math.sin(a)];
    ctx.moveTo(c * 4, d * 4);
    ctx.quadraticCurveTo(c * 9 - d * 5, d * 9 + c * 5, c * 13.4, d * 13.4);
    ctx.quadraticCurveTo(c * 9 + d * 5, d * 9 - c * 5, c * 4, d * 4);
  }
  ctx.fillStyle = "#4FA85A";
  ctx.fill();
  const n = 8;
  const each = (draw: (c: number, d: number) => void) => {
    for (let i = 0; i < n; i++) draw(Math.cos((i / n) * TAU - 0.3), Math.sin((i / n) * TAU - 0.3));
  };
  ctx.beginPath();
  each((c, d) => {
    ctx.moveTo(c * 2, d * 2);
    ctx.bezierCurveTo(c * 6 - d * 3.4, d * 6 + c * 3.4, c * 11.4 - d * 4, d * 11.4 + c * 4, c * 10.4, d * 10.4);
    ctx.bezierCurveTo(c * 11.4 + d * 4, d * 11.4 - c * 4, c * 6 + d * 3.4, d * 6 - c * 3.4, c * 2, d * 2);
  });
  lit(s, "on/petals", 0, 0, 11, C.petal, C.shade, 0.19);
  s.fade(s.d1, () => {
    ctx.beginPath();
    each((c, d) => sliver(ctx, c * 4.2, d * 4.2, c * 7.6, d * 7.6, 0.4));
    ctx.fillStyle = C.fold;
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(0, 0, 3.7, 0, TAU);
  lit(s, "on/heart", 0, 0, 4, "#FFC83D", "#B4600E", 0.4);
}

// ── The bow ─────────────────────────────────────────────────────────────────

export interface Silk {
  loop: string;
  end: string;
  knot: string;
  shade: string;
}

export const SILK: readonly Silk[] = [
  { loop: "#FF5C8D", end: "#D8386E", knot: "#FF7FA8", shade: "#8A1244" },
  { loop: "#3FBFC4", end: "#2494A0", knot: "#6FD8D8", shade: "#0E4A5E" },
];

function bow(s: Stage, C: Silk, sway: number): void {
  const { ctx } = s;
  // Its two ends, each swinging by itself.
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const a = -sway * 0.6 * side + s.lag * 0.4;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const at = (x: number, y: number): [number, number] => [side * (x * c - y * d), x * d + y * c];
    ctx.moveTo(...at(0.6, 0));
    ctx.quadraticCurveTo(...at(5, 4), ...at(7.4, 10.6));
    ctx.lineTo(...at(4.4, 9.6));
    ctx.lineTo(...at(2.2, 12.2));
    ctx.quadraticCurveTo(...at(0.6, 6), ...at(-0.8, 1.4));
    ctx.closePath();
  }
  ctx.fillStyle = C.end;
  ctx.fill();
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(0, -1.4);
    ctx.bezierCurveTo(side * 4, -7.4, side * 11, -9.6, side * 14, -7.4);
    ctx.bezierCurveTo(side * 16.4, -3, side * 16, 4, side * 13.4, 6.8);
    ctx.bezierCurveTo(side * 9.6, 8, side * 4, 5, 0, 1.6);
    ctx.closePath();
  }
  lit(s, `on/bow${C.loop}`, 0, -1, 16, C.loop, C.shade, 0.3);
  s.fade(s.d1 * 0.7, () =>
    s.strokes(C.end, 1, (c) => {
      for (const side of [-1, 1]) {
        c.moveTo(side * 3.4, -1.6);
        c.quadraticCurveTo(side * 6.4, -3.4, side * 9, -3.2);
        c.moveTo(side * 3.4, 1);
        c.quadraticCurveTo(side * 6, 2.4, side * 8, 2.4);
      }
    }),
  );
  edge(s, 14, (c) => {
    c.moveTo(9.4, -7.7);
    c.quadraticCurveTo(12.4, -8, 13.6, -6.9);
    c.bezierCurveTo(15.8, -2.9, 15.4, 3.7, 13.1, 6.2);
    c.quadraticCurveTo(10, 7, 6, 4.8);
  });
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.3, 3.9, 0, 0, TAU);
  lit(s, `on/knot${C.knot}`, 0, 0, 4.4, C.knot, C.shade, 0.36);
}

// ── The dark glasses ────────────────────────────────────────────────────────

export const RIM = "#17131F";
/** How much of their width they have when they are pushed up. */
export const PUSHED = 0.9;

/** The glass itself, for lenses whose middle is at height `y`. */
function tinted(s: Stage, y: number): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(0, y);
  ctx.fillStyle = s.grad("on/lenses", (c) => {
    const g = c.createLinearGradient(0, -9, 0, 12);
    g.addColorStop(0, "#15101FF5");
    g.addColorStop(1, "#4A3D78d0");
    return g;
  });
  ctx.fill();
  ctx.restore();
}

/** The light in them stays where the light is: it runs over the glass when the head turns. */
function glint(s: Stage, cx: number, y: number, w: number, h: number): void {
  const run = clamp(-0.9 * Math.sin(s.yaw), -0.24, 0.5);
  s.strokes("#FFFFFFb8", 1.8, (c) => {
    for (const [from, long] of [[-0.6, 1], [-0.24, 0.72]] as const) {
      const x = cx + w * (from + run);
      c.moveTo(x, y + h * 0.16 * long);
      c.lineTo(x + w * 0.5 * long, y - h * 0.62 * long);
    }
  });
}

/** Half as wide as a glass is, for the eye behind it. */
export const lensOf = (eye: Character["eye"]): number => (eye.r * (eye.socket ? 1.16 : 1) + 2.6) * 1.12;

/** One eye, one glass, and a strap that goes round. */
function shade(s: Stage, who: Character, seat: Seat, up: number, size: number): void {
  const { ctx } = s;
  const { eye, head } = who;
  const f = s.facing(0);
  if (f < 0.05) return;
  const rim = who.frames ?? RIM;
  const [x, r] = [lerp(s.a, seat.far, up) * Math.sin(s.yaw), eye.r * lerp(0.98, 0.86, up) * size];
  const flat = lerp(1, 0.54, up);
  const y = lerp(eye.y + s.py, seat.y, up);
  s.fade(1 - 2 * up, () =>
    s.strokes(rim, 2.6, (c) => {
      for (const side of [-1, 1]) {
        c.moveTo(x + side * r * f, y - 1);
        c.quadraticCurveTo(x + side * (r + 5) * f, y - 2, s.at(side * (who.wears?.arms ?? 0.98 * head.a)), y - 5);
      }
    }),
  );
  ctx.beginPath();
  ctx.ellipse(x, y, r * f, r * flat, 0, 0, TAU);
  tinted(s, y);
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(3, 1.1 * s.px);
  ctx.stroke();
  if (f > 0.25) glint(s, x, y, r * f, r * flat);
}

function shades(s: Stage, who: Character, seat: Seat, up: number, size: number): void {
  if (who.single) return shade(s, who, seat, up, size);
  const { ctx } = s;
  const { eye, head } = who;
  const rim = who.frames ?? RIM;
  // Pushed up they lie on the top of the head: it is narrower there, and we see them from the edge.
  const y = lerp(eye.y + s.py, seat.y, up);
  const [flat, close] = [lerp(1, 0.58, up), lerp(1, PUSHED, up)];
  const ring = lerp(s.a, Math.max(seat.far, eye.x * close), up);
  const place = (x: number): [x: number, facing: number] => {
    const a = Math.asin(clamp((x * close) / ring, -1, 1));
    return [seat.x * up + ring * Math.sin(a + s.yaw), clamp(Math.cos(a + s.yaw) / Math.max(0.2, Math.cos(a)), 0, 1)];
  };
  const [[l, fl], [q, fq]] = [place(-eye.x), place(eye.x)];
  if (fl < 0.05 && fq < 0.05) return;
  const w = lensOf(eye) * size * close;
  const h = w * 0.84 * flat;
  const lens = (cx: number, f: number, side: number) => {
    const [a, b] = [cx - side * w * f, cx + side * w * f];
    const m = side * w * f;
    ctx.moveTo(a, y - h * 0.74);
    ctx.bezierCurveTo(cx - m * 0.5, y - h * 0.98, cx + m * 0.6, y - h * 1.08, b + m * 0.05, y - h * 0.84);
    ctx.bezierCurveTo(b + m * 0.08, y + h * 0.5, cx + m * 0.7, y + h, cx + m * 0.06, y + h);
    ctx.bezierCurveTo(cx - m * 0.62, y + h, a - m * 0.02, y + h * 0.46, a, y - h * 0.74);
    ctx.closePath();
  };
  // The arms, back to where ears would be; on the top of the head they lie behind it.
  s.fade(1 - 2 * up, () =>
    s.strokes(rim, 2, (c) => {
      for (const [cx, f, side] of [[l, fl, -1], [q, fq, 1]] as const) {
        if (f < 0.05) continue;
        c.moveTo(cx + side * w * f, y - h * 0.7);
        c.lineTo(s.at(side * (who.wears?.arms ?? 0.93 * head.a)), y - h * 0.84);
      }
    }),
  );
  ctx.beginPath();
  if (fl > 0.05) lens(l, fl, -1);
  if (fq > 0.05) lens(q, fq, 1);
  tinted(s, y);
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(2.1, 0.9 * s.px);
  ctx.stroke();
  s.strokes(rim, 2.4, (c) => {
    c.moveTo(l + w * 0.94 * fl, y - h * 0.6);
    c.quadraticCurveTo((l + q) / 2, y - h * 0.96, q - w * 0.94 * fq, y - h * 0.6);
  });
  if (fl > 0.25) glint(s, l, y, w * fl, h);
  if (fq > 0.25) glint(s, q, y, w * fq, h);
}

// ── Putting it on ───────────────────────────────────────────────────────────

/** Half as wide as each hat is at its lower edge, how high it is, and half as wide as it is up there. */
export const HALF: Partial<Record<Outfit, number>> = {
  beanie: WIDE, party: CONE.W, crown: GOLD.W, cap: WIDE, beret: 19,
  ...Object.fromEntries(Object.entries(LATER).map(([piece, [half]]) => [piece, half])),
};
export const HIGH: Partial<Record<Outfit, readonly [high: number, broad: number]>> = {
  beanie: [27.6, 5], party: [26, 3], crown: [17, 15], cap: [19.4, 9], beret: [21, 9],
  ...Object.fromEntries(Object.entries(LATER).map(([piece, [, high, broad]]) => [piece, [high, broad] as const])),
};
/** What lies on the top of a head: what grows there lies down under it. */
export const COVERS: ReadonlySet<Outfit> = new Set<Outfit>(["beanie", "cap", "beret", "fes", "kalpak", "yazma", "toque", "mortar", "nightcap", "helmet", "rainhat"]);
/** So long (s) reading glasses take to slide down a nose, and a wing to push them up again; so long a drop to fall from a rain hat and the next to gather. */
const [SLIDES, PUSHES, DRIPS] = [7, 0.7, 1] as const;
/**
 * Where the room for a mascot ends, in owl units: above the desktop's, and to its
 * sides (`ROOM` in buddy/main.ts); above the `small` one of the folded island the
 * screen ends earlier.
 */
export const ceiling = (small: number): number => lerp(-80, -73.6, clamp(2 * small, 0, 1));
const SIDE = 63;
/** How much bigger than itself a piece is on a small one. */
export const bigger = (small: number): number => 1 + 0.14 * small;
/** What the head turns on, what the body is stretched from, and what it goes head over heels round (`OwlEngine.draw`). */
const NECK = 8;
const GROUND = 48;
const MIDDLE = 3;

/**
 * How much of its height something keeps that stands on the head at `x`, `y`:
 * where the window ends it gives, rather than lose its top.
 */
export function give(s: Stage, seat: Seat, x: number, y: number, tilt: number): number {
  if (seat.high === 0) return 1;
  const [high, broad] = [seat.high * bigger(s.small), seat.broad * bigger(s.small)];
  const [c, d] = [Math.cos(s.roll), Math.sin(s.roll)];
  const bx = x * c - (y - NECK) * d;
  const by = GROUND + (NECK + s.headDy + x * d + (y - NECK) * c - GROUND) * s.tall - MIDDLE;
  const [e, f] = [Math.cos(s.spin), Math.sin(s.spin)];
  const [px, py] = [bx * e - by * f + s.aside, bx * f + by * e + MIDDLE - s.lift];
  // Which way up it is now, and how far that way the window goes.
  const a = s.spin + s.roll + tilt;
  const [up, over] = [Math.cos(a), Math.sin(a)];
  const wide = Math.abs(over);
  const room = Math.min(up > 0.3 ? (py - ceiling(s.small) - broad * wide) / up : 99, wide > 0.4 ? (SIDE - Math.sign(over) * px) / wide : 99);
  return clamp(room / high, 0.55, 1);
}

/** Half as wide as a head is at the height `y`. */
function halfAt(head: Character["head"], y: number): number {
  let x = head.a;
  while (x > 0 && head.topAt(x) > y) x--;
  return x;
}

/** Where a piece sits: what the character says, and for the rest what its head's own measures make of it. */
export function seatOf({ head, eye, single, wears }: Character, piece: Outfit): Seat {
  const half = HALF[piece];
  const own = { ...(half ? wears?.hat : null), ...wears?.[piece] };
  const size = own.size ?? 1;
  const x = own.x ?? (piece === "flower" ? 0.82 * head.a : piece === "bow" ? 0.48 * head.a : piece === "crown" ? 4 : piece === "fes" ? 2 : 0);
  // It hangs as low over the forehead as leaves the eyes free when they open wide.
  const free = eye.y - eye.r * 1.15 - 2.5;
  const usual = (): number => {
    // A visor comes farther down than any other edge.
    if (half) return Math.max(head.topAt(x - half * size), head.topAt(x + half * size)) + (piece === "cap" ? -0.8 : 0.8);
    if (piece !== "shades" && piece !== "specs") return head.topAt(x) + (piece === "bow" ? 1.4 : -1.4);
    // Pushed up they lie where the head is about as wide as they are.
    if (single) return head.top + 0.6;
    const lens = lensOf(eye) * size * PUSHED;
    return Math.min(free - 0.5 * lens, Math.max(head.top + 6.4, head.topAt(0.8 * (eye.x * PUSHED + lens))));
  };
  const y = own.y ?? usual();
  const tilt = own.tilt ?? (piece === "crown" ? 0.14 : piece === "bow" ? 0.3 : piece === "fes" ? 0.1 : 0);
  const [high, broad] = HIGH[piece] ?? [0, 0];
  return {
    x, y, size, tilt,
    sag: own.sag ?? clamp((free - y) / size, 2, 6),
    dye: own.dye ?? 0,
    side: own.side ?? 1,
    neck: own.neck ?? false,
    stays: own.stays ?? false,
    far: own.far ?? Math.max(Math.abs(x) / 0.82, halfAt(head, y + (piece === "shades" || piece === "specs" ? 0 : 8))),
    high: size * high,
    broad: size * broad,
  };
}

/** What one engine has on: it puts a piece away before it takes the next, and lets it move a little by itself. */
export class Clothes {
  private piece: Outfit | null = null;
  private wanted: Outfit | null = null;
  /** The yarn of a hat it knitted itself: of what is on, and of what is wanted. */
  private yarn: number | null = null;
  private wantedYarn: number | null = null;
  /** How far on it is: it hops into place. */
  private readonly on = new Spring(0, 0.4, 0.52);
  /** What hangs or stands on it swings after the head. */
  private readonly sway = new Spring(0, 0.46, 0.2);
  /** Dark glasses, pushed up on the head while the eyes have something to say. */
  private readonly brow = new Spring(0, 0.34, 0.8);
  /** Reading glasses: how far down its nose they have slid, 0 to 1, and seconds into the push that puts them right; −1: none. */
  private slid = 0;
  private push = -1;
  /** A drop that fell off a rain hat: so far through its fall and the next one's gathering, 0 to 1; −1: none. And seconds since the last. */
  private drip = -1;
  private dry = 0;
  /** The place of what is on, and what that was worked out for. */
  private seat!: Seat;
  private seated: [who: Character, piece: Outfit] | null = null;

  /** Wears `outfit` from now on; `there`: it has had it on all along. `yarn`: a beanie it knitted itself. */
  put(outfit: Outfit | null, there: boolean, yarn: number | null = null): void {
    this.wanted = outfit;
    this.wantedYarn = yarn;
    if (!there) return;
    this.piece = outfit;
    this.yarn = yarn;
    this.on.set(outfit ? 1 : 0);
  }

  /**
   * What is on just now, for whoever shows it in the round (src/clay/things): the piece and its yarn, how far on it is
   * (it hops into place, and gives as it lands), how far it swings after the head, and how far dark glasses are pushed up.
   */
  get worn(): { piece: Outfit; yarn: number | null; on: number; sway: number; brow: number; slid: number; drip: number } | null {
    const { piece } = this;
    return piece === null ? null : { piece, yarn: this.yarn, on: this.on.value, sway: this.sway.value, brow: clamp(this.brow.value, 0, 1), slid: this.slid, drip: this.drip };
  }

  /** Reading glasses it has on: how far on they are, and how far down its nose; null: it has none on. */
  get specs(): { on: number; slid: number } | null {
    return this.piece === "specs" ? { on: clamp(this.on.value, 0, 1.1), slid: this.slid } : null;
  }

  /** How far its wing is up to push its glasses back, 0 to 1. */
  get pushes(): number {
    const u = this.push / PUSHES;
    return this.push < 0 ? 0 : 0.8 * clamp(Math.min(u / 0.35, (1 - u) / 0.35), 0, 1);
  }

  /** What is on isn't what is wanted. */
  private get changes(): boolean {
    return this.piece !== this.wanted || this.yarn !== this.wantedYarn;
  }

  /** Something is being put on or taken off. */
  get hops(): boolean {
    return this.changes || !this.on.settled;
  }

  /** Nothing of it moves. */
  get calm(): boolean {
    return !this.hops && (this.piece === null || (this.sway.settled && this.brow.settled && this.push < 0 && this.drip < 0 && (this.slid === 0 || this.slid === this.slides)));
  }
  /** How far down its glasses are to be: they slide as long as it reads. */
  private slides = 0;

  /** How fast its quickest part goes now, in hundredths of the mascot's width a second (`OwlEngine.pause`). */
  get speed(): number {
    if (this.piece === null) return 0;
    return Math.max(15 * Math.abs(this.on.velocity), 8 * Math.abs(this.sway.velocity), 24 * Math.abs(this.brow.velocity), this.push >= 0 ? 12 : 0, this.drip >= 0 && this.drip < 0.7 ? 60 : 0);
  }

  /**
   * `turn`: how fast the head turns and rolls; `eyes`: whether they have something to say; `reads`: it is bent over
   * something, and its glasses slide; `jolt`: how hard it was shaken just now, 0 to 1. Holding `still`, nothing
   * slides and nothing falls. True when a piece has just landed on the head.
   */
  step(dt: number, turn: number, eyes: boolean, reads = false, jolt = 0, still = false): boolean {
    if (this.changes && this.on.value < 0.04) {
      this.piece = this.wanted;
      this.yarn = this.wantedYarn;
      this.brow.set(eyes ? 1 : 0);
      this.sway.set(0);
      [this.slid, this.push, this.drip, this.dry] = [0, -1, -1, 0];
    }
    if (this.piece === "specs") this.slide(dt, reads, still);
    else if (this.piece === "rainhat") this.drop(dt, jolt, still);
    this.on.target = this.piece !== null && !this.changes ? 1 : 0;
    if (this.piece === null && this.on.settled) return false;
    const was = this.on.value;
    this.on.step(dt);
    this.sway.target = clamp(-turn * 0.16, -0.7, 0.7);
    this.sway.step(dt);
    this.brow.target = eyes ? 1 : 0;
    this.brow.step(dt);
    return was < 1 && this.on.value >= 1 && this.on.velocity > 1;
  }

  /** Reading glasses slide down its nose while it reads; at the end of it, and whenever it looks up, a wing pushes them back. */
  private slide(dt: number, reads: boolean, still: boolean): void {
    this.slides = reads ? 1 : 0;
    if (still) {
      // Held still they are where they would come to lie: down for a reader, not so far that it looks over them for ever.
      [this.slid, this.push, this.slides] = [reads ? 0.6 : 0, -1, reads ? 0.6 : 0];
      return;
    }
    if (this.push >= 0) {
      this.push += dt;
      if (this.push > 0.3 * PUSHES) this.slid = Math.max(0, this.slid - dt / (0.3 * PUSHES));
      if (this.push >= PUSHES) this.push = -1;
    } else if (reads && this.slid < 1) this.slid = Math.min(1, this.slid + dt / SLIDES);
    else if (this.slid > 0) this.push = 0;
  }

  /** A drop lets go of a rain hat when it is shaken, and another gathers in its place. */
  private drop(dt: number, jolt: number, still: boolean): void {
    this.dry += dt;
    if (still) this.drip = -1;
    else if (this.drip >= 0) {
      this.drip += dt / DRIPS;
      if (this.drip >= 1) [this.drip, this.dry] = [-1, 0];
    } else if (this.dry > 1.2 && (jolt > 0.22 || Math.abs(this.sway.value) > 0.3)) this.drip = 0;
  }

  /**
   * How far off the ground it goes, of the `lift` it would have without: with something tall on its head
   * it leaps as high as the window has room for both. Head over heels (`spin`) the hat is not in the way.
   */
  under(s: Stage, who: Character, lift: number, spin: number): number {
    const { piece } = this;
    if (piece === null || lift < 2 || !HIGH[piece]) return lift;
    const seat = this.at(who, piece);
    const knee = Math.max(2, seat.y - 0.9 * seat.high * bigger(s.small) * Math.cos(seat.tilt) - ceiling(s.small) - 6);
    if (lift <= knee) return lift;
    return lerp(lift, knee + 6 * (1 - Math.exp((knee - lift) / 6)), this.seen(s) * seg(Math.cos(spin), 0, 0.9));
  }

  /** How far a hat covers the top of the head: what grows there lies down under it (`Stage.hat`). */
  over(s: Stage): number {
    const { piece } = this;
    return piece !== null && COVERS.has(piece) ? this.seen(s) : 0;
  }

  /** What of it is behind the head. */
  back(s: Stage, who: Character): void {
    const { piece } = this;
    if (piece === "crown") this.placed(s, who, piece, (seat) => crownBack(s, seat));
    else if (piece === "flower" || piece === "bow") this.beside(s, who, piece, true);
  }

  /** The rest of it, on the head; `grown` once what grows there (`Character.cap`) is drawn. */
  draw(s: Stage, who: Character, music: number, grown: boolean): void {
    const { piece } = this;
    const { under: below = false } = who.wears ?? {};
    if (piece === null || (below === "shades" ? piece === "shades" && this.brow.value < 0.5 : below) === grown) return;
    if (piece === "shades") return this.glasses(s, who);
    // Reading glasses are the ones it reads with anyway: whoever draws those draws these (`specs`).
    if (piece === "specs") return;
    if (piece === "flower" || piece === "bow") return this.beside(s, who, piece, false);
    this.placed(s, who, piece, (seat) => {
      const sway = this.sway.value;
      under(s, HALF[piece] ?? WIDE, seat.sag, who.colors.shadow);
      if (piece === "beanie") beanie(s, seat, sway, clamp(music, 0, 1), this.yarn);
      else if (piece === "party") party(s, seat, sway);
      else if (piece === "crown") crown(s, seat);
      else if (piece === "cap") cap(s, seat);
      else if (piece === "beret") beret(s, seat);
      else laterHat(s, piece, seat.sag, s.still ? 0 : sway, this.drip);
    });
  }

  /** A bow at the neck, its knot at `y`. With a session's colour to wear it is that ribbon, so that it hides none of it. */
  neck(s: Stage, who: Character, y: number, accent: string | null, dark: string): void {
    if (this.piece !== "bow" || !who.wears?.bow?.neck) return;
    const seat = this.at(who, "bow");
    const silk = accent === null ? SILK[seat.dye] : { loop: accent, end: dark, knot: accent, shade: "#1A1020" };
    this.shown(s, seat, 0, y, 0, 1, 0, () => bow(s, silk, this.sway.value));
  }

  private at(who: Character, piece: Outfit): Seat {
    if (this.seated?.[0] !== who || this.seated[1] !== piece) {
      this.seated = [who, piece];
      this.seat = seatOf(who, piece);
    }
    return this.seat;
  }

  /** How much of what it has on shows on a mascot of this size, for whoever draws it elsewhere. */
  shows(s: Stage): number {
    return this.seen(s);
  }

  /** How much of it shows on a mascot of this size: none on a head by itself. */
  private seen(s: Stage): number {
    return s.alone ? 0 : seg(100 / s.px, ...SEEN) * clamp(this.on.value * 1.6, 0, 1);
  }

  private glasses(s: Stage, who: Character): void {
    const { ctx } = s;
    const seat = this.at(who, "shades");
    const size = seat.size * (1 + 0.1 * s.small);
    const up = clamp(this.brow.value, 0, 1);
    const a = this.seen(s);
    const worn = (high: number) => shades(s, who, seat, high, size);
    // Holding still, they are in one place or the other, and nowhere in between.
    if (s.still) {
      s.fade(a * (1 - up), () => worn(0));
      s.fade(a * up, () => worn(1));
      return;
    }
    s.fade(a, () => {
      // They come from above, and give a little on the nose.
      ctx.save();
      ctx.translate(0, 12 * (this.on.value - 1));
      worn(up);
      ctx.restore();
    });
  }

  /** Something at the side of the head: it goes round with it, and behind it; in the very middle of its top it only stays there. */
  private beside(s: Stage, who: Character, piece: "flower" | "bow", behind: boolean): void {
    const seat = this.at(who, piece);
    if (seat.neck) return;
    const it = () => (piece === "flower" ? flower(s, seat) : bow(s, SILK[seat.dye], this.sway.value));
    if (seat.x === 0 || seat.stays) {
      if (!behind) this.placed(s, who, piece, it);
      return;
    }
    const a = Math.asin(seat.x / seat.far) + s.yaw;
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    if (cos < -0.12 !== behind) return;
    const tilt = Math.sign(sin) === Math.sign(seat.x) ? seat.tilt : -seat.tilt;
    this.lying(s, who, (rise) => this.shown(s, seat, seat.far * sin, seat.y, tilt, clamp(0.72 + 0.4 * cos, 0.5, 1), rise, it));
  }

  /** Something on top of the head: one that is off its middle changes sides when the head turns right round. */
  private placed(s: Stage, who: Character, piece: Outfit, draw: (seat: Seat) => void): void {
    const seat = this.at(who, piece);
    const c = seat.stays ? 1 : s.c0;
    this.lying(s, who, (rise) => this.shown(s, seat, seat.x * c, seat.y, seat.tilt * c, 1, rise, draw));
  }

  /** In the frame of what it lies on; `rise` is how far down (+) or up (−) that has gone. */
  private lying(s: Stage, who: Character, draw: (rise: number) => void): void {
    const { ctx } = s;
    if (who.wears?.on) return who.wears.on(s, () => draw(who.wears?.rise?.(s) ?? 0));
    const crown = who.crown?.(s) ?? 1;
    if (crown === 1) return draw(0);
    const rise = ((who.head.top - who.head.bottom) / 2) * (crown - 1);
    ctx.save();
    ctx.translate(0, rise);
    draw(rise);
    ctx.restore();
  }

  private shown(s: Stage, seat: Seat, x: number, y: number, tilt: number, wide: number, rise: number, draw: (seat: Seat) => void): void {
    const { ctx } = s;
    s.fade(this.seen(s), () => {
      // It comes from above, lands and gives a little.
      const on = s.still ? 1 : this.on.value;
      const press = clamp(on - 1, -0.2, 0.2);
      const size = seat.size * bigger(s.small);
      const at = y + 0.4 * s.py - 2 * s.surprise;
      const left = give(s, seat, x, at + rise, tilt);
      ctx.save();
      ctx.translate(x, at - (1 - on) * 15);
      ctx.rotate(tilt);
      ctx.scale(size * wide * (1 + 0.5 * press) * lerp(1, left, 0.5), size * (1 - press) * left);
      draw(seat);
      ctx.restore();
    });
  }
}
