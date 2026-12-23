// What a mascot wears: one thing at a time (src/core/outfit.ts), on any of them.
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
  /** How high it is, at its own size. */
  high: number;
}

/** What suits a character: a place for every hat, and places of their own for single pieces. */
export interface Wears extends Partial<Record<Outfit | "hat", Partial<Seat>>> {
  /** Runs `draw` in the frame of the part it sits on, for a head whose top moves by itself. */
  on?(s: Stage, draw: () => void): void;
  /** What grows on its head (`Character.cap`) comes out over a hat. */
  under?: boolean;
  /** How far from its middle the arms of dark glasses end, where that is not at the edge of its head. */
  arms?: number;
}

/** From this size (px) on something is worn, and under the first nothing is: nobody could tell what it is. */
const SEEN = [20, 24] as const;

/** Half the width of the pieces that are pulled on. */
const WIDE = 22;

// ── What several pieces have ────────────────────────────────────────────────

/** Points round something round: where the `i`th of `n` is once the head has turned; what is behind it is left out. */
function round(s: Stage, n: number, off: number, draw: (sin: number, cos: number, i: number) => void): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + off + s.yaw;
    const cos = Math.cos(a);
    if (cos > 0.02) draw(Math.sin(a), cos, i);
  }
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

const WOOL = [
  { main: "#CB4462", dark: "#6E1838", cuff: "#A42F50", yarn: "#FFE9CC", fluff: "#A8745C" },
  { main: "#E3A02F", dark: "#7A3E10", cuff: "#BF7A1C", yarn: "#FFF3DC", fluff: "#A8845C" },
] as const;

function beanie(s: Stage, { sag, dye }: Seat, sway: number, flat: number): void {
  const { ctx } = s;
  const C = WOOL[dye];
  const W = WIDE;
  const H = 17.4 * (1 - 0.26 * flat);
  // The pompom sits behind the top and comes after every move.
  ctx.save();
  ctx.translate(sway * 6, -H - 2.4 + s.lag * 2.2 + Math.abs(sway) * 2);
  ctx.rotate(sway * 0.7);
  ctx.beginPath();
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const [a, b] = [(i / n) * TAU, ((i - 0.5) / n) * TAU];
    const far = i % 2 ? 7.9 : 7.3;
    if (i === 0) ctx.moveTo(5.8, 0);
    else ctx.quadraticCurveTo(Math.cos(b) * far, Math.sin(b) * far, Math.cos(a) * 5.8, Math.sin(a) * 5.8);
  }
  ctx.fillStyle = C.yarn;
  ctx.fill();
  s.solid("on/pompom", 0, 0, 7, C.fluff, 0.9, 1);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-W, 0);
  ctx.bezierCurveTo(-W * 1.06, -H * 0.72, -W * 0.66, -H, 0, -H);
  ctx.bezierCurveTo(W * 0.66, -H, W * 1.06, -H * 0.72, W, 0);
  ctx.quadraticCurveTo(0, 2 * sag, -W, 0);
  ctx.closePath();
  ctx.fillStyle = C.main;
  ctx.fill();
  s.solid("on/beanie", 0, -6.4, 23, C.dark, 0.85, 0.9);
  s.fade(s.d1, () => {
    // Knitted into it: a zigzag all the way round, with a stitch over every peak.
    const N = 24;
    const step = TAU / N;
    const off = (((s.yaw / step) % 2) + 2) % 2;
    const at = (a: number, h: number): [number, number] => {
      const sin = Math.sin(a);
      return [sin * W * 0.9, -H * h + sag * 0.7 * (1 - sin * sin)];
    };
    s.strokes(C.yarn, 1.6, (c) => {
      for (let i = -9; i <= 9; i++) {
        const a = clamp((i + off) * step, -1.36, 1.36);
        const [x, y] = at(a, 0.54);
        const up = (i % 2 === 0 ? -2 : 2) * Math.cos(a);
        if (i === -9) c.moveTo(x, y + up);
        else c.lineTo(x, y + up);
      }
      for (let i = -8; i <= 8; i += 2) {
        const a = (i + 1 + off) * step;
        if (Math.abs(a) > 1.2) continue;
        const [x, y] = at(a, 0.76);
        c.moveTo(x * 0.92, y - 0.3);
        c.lineTo(x * 0.92, y + 0.3);
      }
    });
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
  ctx.fillStyle = C.cuff;
  ctx.fill();
  s.solid("on/cuff", 0, -3, 24, C.dark, 0.7, 0.8);
  s.fade(s.d1 * 0.5, () =>
    s.strokes(C.dark, 1, (c) =>
      round(s, 26, 0.12, (sin) => {
        const [x, y] = [sin * W, sag * (1 - sin * sin)];
        c.moveTo(x, y - 0.8);
        c.lineTo(x * 1.01, y - h + 1.7);
      }),
    ),
  );
}

// ── The paper cone ──────────────────────────────────────────────────────────

const PAPER = [
  { main: "#4B87F2", band: "#FFDD6B", frill: "#FF6F91", shade: "#1B2A6B" },
  { main: "#F2577E", band: "#FFE58A", frill: "#46C7BD", shade: "#5E1240" },
] as const;

const CONE = { W: 11, H: 21.4 } as const;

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
  // Streamers at its tip: they hang, and swing after every move.
  for (const [a, color] of [[-1.2, C.band], [1.2, C.frill], [-0.45, "#4FD0C7"], [0.5, C.band], [0.05, "#FFFFFF"]] as const) {
    s.strokes(color, 1.9, (c) => {
      const b = a + sway;
      c.moveTo(0, -H + 0.6);
      c.quadraticCurveTo(Math.sin(b) * 3.4, -H - 4.4 * Math.cos(a * 0.6), Math.sin(b) * 6.6, -H - 2.4 * Math.cos(a) + 1.4 + s.lag * 2.4);
    });
  }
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
  conePath(s, sag);
  s.solid("on/cone", 0, -7, 14, C.shade, 0.8, 0.9);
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
  ctx.fillStyle = C.frill;
  ctx.fill();
  s.model("on/frill", 0, 0, 14, C.shade, 0.5, 0.8);
}

// ── The crown ───────────────────────────────────────────────────────────────

const GOLD = { W: 13.5, band: 4.8, tall: 9.4, points: 5 } as const;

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
    if (tip) tips.push([x, y]);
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
  s.fade(s.d1, () => tips.forEach(([x, y]) => s.dot(x, y - 0.4, 1.8, 1.8, "#D79A33")));
}

function crown(s: Stage, { sag }: Seat): void {
  const { ctx } = s;
  const { W, band, points } = GOLD;
  const tips = crownHalf(s, sag, false);
  ctx.fillStyle = s.down2("on/crown", -14, 4, "#FFE384", "#EFA62B");
  ctx.fill();
  s.solid("on/crown", 0, -4, 16, "#8A4A10", 0.75, 1);
  for (const [x, y] of tips) s.dot(x, y - 0.4, 2, 2, "#FFF3C4");
  s.fade(s.d1, () => {
    s.strokes("#FFF6D2", 0.9, (c) => {
      c.moveTo(-W, -band);
      c.quadraticCurveTo(0, 2 * sag - band, W, -band);
    });
    // A stone under every point.
    round(s, points, 0, (sin, cos, i) => {
      const [x, y] = [sin * W * 0.97, sag * cos * cos - band * 0.48];
      s.dot(x, y, 2.1 * (0.36 + 0.64 * cos), 1.8, i === 0 ? "#E5395B" : i % 2 ? "#3C8CE8" : "#2FA98A");
      s.dot(x - 0.6 * cos, y - 0.6, 0.55, 0.55, "#FFFFFFdd");
    });
  });
}

// ── The cap ─────────────────────────────────────────────────────────────────

const CLOTH = [
  { main: "#1F8E8C", dark: "#0A3A4A", visor: "#F6A73C", visorDark: "#8A3C10" },
  { main: "#F4E7D3", dark: "#7A5648", visor: "#EE6A50", visorDark: "#7A1E28" },
] as const;

/** It is worn a little to one side, or from the front nobody would see that it has a visor. */
const ASIDE = 0.8;

function visor(s: Stage, { sag, dye, side }: Seat, rear: boolean): void {
  const { ctx } = s;
  const a = side * ASIDE + s.yaw;
  if (Math.cos(a) < -0.05 !== rear) return;
  const C = CLOTH[dye];
  const W = WIDE;
  // A tongue of a disc round the head, seen a little from above.
  const at = (b: number, r: number): [number, number] => [Math.sin(b) * r, sag * Math.cos(b) * (r / W) + (r - W) * 0.2 - 0.8];
  const wide = 0.92;
  const N = 12;
  ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const [x, y] = at(a - wide + (2 * wide * i) / N, W * 0.95);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = N; i >= 0; i--) {
    const u = (2 * i) / N - 1;
    const [x, y] = at(a + wide * u * 0.94, W + 12.5 * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6)));
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = C.visor;
  ctx.fill();
  s.solid("on/visor", 4, 2, 22, C.visorDark, 0.8, 0.7);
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
  ctx.fillStyle = C.main;
  ctx.fill();
  s.solid("on/cap", 0, -6, 23, C.dark, 0.85, 1);
  s.fade(s.d1 * 0.5, () =>
    s.strokes(C.dark, 1, (c) =>
      round(s, 6, side * ASIDE + 0.52, (sin, cos) => {
        c.moveTo(0, -H + 0.6);
        c.bezierCurveTo(sin * W * 0.62, -H + 0.4, sin * W * 1.02, -H * 0.8, sin * W, sag * cos * cos);
      }),
    ),
  );
  s.dot(0, -H, 2.5, 1.6, C.visor);
  visor(s, seat, false);
}

// ── The beret ───────────────────────────────────────────────────────────────

const FELT = [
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
  ctx.fillStyle = C.main;
  ctx.fill();
  s.solid("on/beret", 0, -6, 27, C.dark, 0.9, 1);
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

const PETALS = [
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
  ctx.fillStyle = C.petal;
  ctx.fill();
  s.model("on/petals", 0, 0, 11, C.shade, 0.5, 0);
  s.fade(s.d1, () => s.strokes(C.fold, 0.8, () => each((c, d) => (ctx.moveTo(c * 4.4, d * 4.4), ctx.lineTo(c * 7.4, d * 7.4)))));
  s.dot(0, 0, 3.7, 3.7, "#FFC83D");
  s.model("on/heart", 0, 0, 4, "#B4600E", 0.8, 1);
}

// ── The bow ─────────────────────────────────────────────────────────────────

interface Silk {
  loop: string;
  end: string;
  knot: string;
  shade: string;
  /** What its gradients are kept under. */
  id: string;
}

const SILK: readonly Silk[] = [
  { loop: "#FF5C8D", end: "#D8386E", knot: "#FF7FA8", shade: "#8A1244", id: "on/bow" },
  { loop: "#3FBFC4", end: "#2494A0", knot: "#6FD8D8", shade: "#0E4A5E", id: "on/bow" },
];

function bow(s: Stage, C: Silk, sway: number): void {
  const { ctx } = s;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.save();
    ctx.rotate(-sway * 0.6 * side + s.lag * 0.4);
    ctx.beginPath();
    ctx.moveTo(0.6, 0);
    ctx.quadraticCurveTo(5, 4, 7.4, 10.6);
    ctx.lineTo(4.4, 9.6);
    ctx.lineTo(2.2, 12.2);
    ctx.quadraticCurveTo(0.6, 6, -0.8, 1.4);
    ctx.closePath();
    ctx.fillStyle = C.end;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(0, -1.4);
    ctx.bezierCurveTo(4, -7.4, 11, -9.6, 14, -7.4);
    ctx.bezierCurveTo(16.4, -3, 16, 4, 13.4, 6.8);
    ctx.bezierCurveTo(9.6, 8, 4, 5, 0, 1.6);
    ctx.closePath();
    ctx.fillStyle = C.loop;
    ctx.fill();
    s.solid(C.id, 8, -1, 11, C.shade, 0.8, 0.9);
    s.fade(s.d1 * 0.7, () =>
      s.strokes(C.end, 1, (c) => {
        c.moveTo(3.4, -1.6);
        c.quadraticCurveTo(6.4, -3.4, 9, -3.2);
        c.moveTo(3.4, 1);
        c.quadraticCurveTo(6, 2.4, 8, 2.4);
      }),
    );
    ctx.restore();
  }
  s.dot(0, 0, 3.3, 3.9, C.knot);
  s.model(`${C.id}/knot`, 0, 0, 4.4, C.shade, 0.8, 1);
}

// ── The dark glasses ────────────────────────────────────────────────────────

const RIM = "#17131F";
/** How much of their width they have when they are pushed up. */
const PUSHED = 0.9;

/** The glass itself, for lenses whose middle is at height `y`. */
function tinted(s: Stage, y: number): void {
  const { ctx } = s;
  ctx.save();
  ctx.translate(0, y);
  ctx.fillStyle = s.grad("on/lenses", (c) => {
    const g = c.createLinearGradient(0, -11, 0, 11);
    g.addColorStop(0, "#15101FF5");
    g.addColorStop(0.55, "#241C3Ce6");
    g.addColorStop(1, "#4A3D78cc");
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
const lensOf = (eye: Character["eye"]): number => (eye.r * (eye.socket ? 1.16 : 1) + 2.6) * 1.12;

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

/** Half as wide as each hat is at its lower edge, and how high it is. */
const HALF: Partial<Record<Outfit, number>> = { beanie: WIDE, party: CONE.W, crown: GOLD.W, cap: WIDE, beret: 19 };
const HIGH: Partial<Record<Outfit, number>> = { beanie: 27.6, party: 26, crown: 17, cap: 19.4, beret: 21 };
/** Where the desktop mascot's window ends, in owl units: above it, and to its sides (`ROOM` in buddy/main.ts). */
const CEILING = -80;
const SIDE = 62;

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
  const x = own.x ?? (piece === "flower" ? 0.82 * head.a : piece === "bow" ? 0.48 * head.a : piece === "crown" ? 4 : 0);
  // It hangs as low over the forehead as leaves the eyes free when they open wide.
  const free = eye.y - eye.r * 1.15 - 2.5;
  const usual = (): number => {
    if (half) return Math.max(head.topAt(x - half * size), head.topAt(x + half * size)) + 0.8;
    if (piece !== "shades") return head.topAt(x) + (piece === "bow" ? 1.4 : -1.4);
    // Pushed up they lie where the head is about as wide as they are.
    if (single) return head.top + 0.6;
    const lens = lensOf(eye) * size * PUSHED;
    return Math.min(free - 0.5 * lens, Math.max(head.top + 6.4, head.topAt(0.8 * (eye.x * PUSHED + lens))));
  };
  const y = own.y ?? usual();
  return {
    x, y, size,
    tilt: own.tilt ?? (piece === "crown" ? 0.14 : piece === "bow" ? 0.3 : 0),
    sag: own.sag ?? clamp((free - y) / size, 2, 6),
    dye: own.dye ?? 0,
    side: own.side ?? 1,
    neck: own.neck ?? false,
    stays: own.stays ?? false,
    far: own.far ?? Math.max(Math.abs(x) / 0.82, halfAt(head, y + (piece === "shades" ? 0 : 8))),
    high: size * (HIGH[piece] ?? 0),
  };
}

/** What one engine has on: it puts a piece away before it takes the next, and lets it move a little by itself. */
export class Clothes {
  private piece: Outfit | null = null;
  private wanted: Outfit | null = null;
  /** How far on it is: it hops into place. */
  private readonly on = new Spring(0, 0.4, 0.52);
  /** What hangs or stands on it swings after the head. */
  private readonly sway = new Spring(0, 0.46, 0.2);
  /** Dark glasses, pushed up on the head while the eyes have something to say. */
  private readonly brow = new Spring(0, 0.34, 0.8);
  /** The place of what is on, and what that was worked out for. */
  private seat!: Seat;
  private seated: [who: Character, piece: Outfit] | null = null;

  /** Wears `outfit` from now on; `there`: it has had it on all along. */
  put(outfit: Outfit | null, there: boolean): void {
    this.wanted = outfit;
    if (!there) return;
    this.piece = outfit;
    this.on.set(outfit ? 1 : 0);
  }

  get calm(): boolean {
    return this.piece === this.wanted && this.on.settled && (this.piece === null || (this.sway.settled && this.brow.settled));
  }

  /** How fast its quickest part goes now, in hundredths of the mascot's width a second (`OwlEngine.pause`). */
  get speed(): number {
    if (this.piece === null) return 0;
    return Math.max(15 * Math.abs(this.on.velocity), 8 * Math.abs(this.sway.velocity), 24 * Math.abs(this.brow.velocity));
  }

  /** `turn`: how fast the head turns and rolls; `eyes`: whether they have something to say. True when a piece has just landed on the head. */
  step(dt: number, turn: number, eyes: boolean): boolean {
    if (this.piece !== this.wanted && this.on.value < 0.04) {
      this.piece = this.wanted;
      this.brow.set(eyes ? 1 : 0);
      this.sway.set(0);
    }
    this.on.target = this.piece !== null && this.piece === this.wanted ? 1 : 0;
    if (this.piece === null && this.on.settled) return false;
    const was = this.on.value;
    this.on.step(dt);
    this.sway.target = clamp(-turn * 0.16, -0.7, 0.7);
    this.sway.step(dt);
    this.brow.target = eyes ? 1 : 0;
    this.brow.step(dt);
    return was < 1 && this.on.value >= 1 && this.on.velocity > 1;
  }

  /**
   * How far off the ground it goes, of the `lift` it would have without: with something tall on its head
   * it leaps as high as the window has room for both. Head over heels (`spin`) the hat is not in the way.
   */
  under(who: Character, lift: number, spin: number): number {
    const { piece } = this;
    if (piece === null || lift < 4 || !HIGH[piece]) return lift;
    const seat = this.at(who, piece);
    const knee = Math.max(2, seat.y - 0.9 * seat.high - CEILING - 6);
    if (lift <= knee) return lift;
    return lerp(lift, knee + 6 * (1 - Math.exp((knee - lift) / 6)), clamp(this.on.value, 0, 1) * seg(Math.cos(spin), 0, 0.9));
  }

  /** How far a hat covers the top of the head: what grows there lies down under it (`Stage.hat`). */
  over(s: Stage): number {
    const { piece } = this;
    return piece === "beanie" || piece === "cap" || piece === "beret" ? this.seen(s) : 0;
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
    if (piece === null || !(who.wears?.under ?? false) !== grown) return;
    if (piece === "shades") return this.glasses(s, who);
    if (piece === "flower" || piece === "bow") return this.beside(s, who, piece, false);
    this.placed(s, who, piece, (seat) => {
      const sway = this.sway.value;
      under(s, HALF[piece] ?? WIDE, seat.sag, who.colors.shadow);
      if (piece === "beanie") beanie(s, seat, sway, clamp(music, 0, 1));
      else if (piece === "party") party(s, seat, sway);
      else if (piece === "crown") crown(s, seat);
      else if (piece === "cap") cap(s, seat);
      else beret(s, seat);
    });
  }

  /** A bow at the neck, its knot at `y`. With a session's colour to wear it is that ribbon, so that it hides none of it. */
  neck(s: Stage, who: Character, y: number, accent: string | null, dark: string): void {
    if (this.piece !== "bow" || !who.wears?.bow?.neck) return;
    const seat = this.at(who, "bow");
    const silk = accent === null ? SILK[seat.dye] : { loop: accent, end: dark, knot: accent, shade: "#1A1020", id: "on/bow/session" };
    this.shown(s, seat, 0, y, 0, 1, () => bow(s, silk, this.sway.value));
  }

  private at(who: Character, piece: Outfit): Seat {
    if (this.seated?.[0] !== who || this.seated[1] !== piece) {
      this.seated = [who, piece];
      this.seat = seatOf(who, piece);
    }
    return this.seat;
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
    this.lying(s, who, () => this.shown(s, seat, seat.far * sin, seat.y, tilt, clamp(0.72 + 0.4 * cos, 0.5, 1), it));
  }

  /** Something on top of the head: one that is off its middle changes sides when the head turns right round. */
  private placed(s: Stage, who: Character, piece: Outfit, draw: (seat: Seat) => void): void {
    const seat = this.at(who, piece);
    const c = seat.stays ? 1 : s.c0;
    this.lying(s, who, () => this.shown(s, seat, seat.x * c, seat.y, seat.tilt * c, 1, draw));
  }

  /** In the frame of what it lies on. */
  private lying(s: Stage, who: Character, draw: () => void): void {
    const { ctx } = s;
    if (who.wears?.on) return who.wears.on(s, draw);
    const crown = who.crown?.(s) ?? 1;
    if (crown === 1) return draw();
    const mid = (who.head.top + who.head.bottom) / 2;
    ctx.save();
    ctx.translate(0, (who.head.top - mid) * (crown - 1));
    draw();
    ctx.restore();
  }

  private shown(s: Stage, seat: Seat, x: number, y: number, tilt: number, wide: number, draw: (seat: Seat) => void): void {
    const { ctx } = s;
    s.fade(this.seen(s), () => {
      // It comes from above, lands and gives a little.
      const on = s.still ? 1 : this.on.value;
      const press = clamp(on - 1, -0.2, 0.2);
      const size = seat.size * (1 + 0.14 * s.small);
      // Where the window ends it gives, rather than lose its top.
      const [up, over] = [Math.cos(s.spin), Math.abs(Math.sin(s.spin))];
      const room = Math.min(up > 0.4 ? (y + s.headDy - s.lift - CEILING) / up : 99, over > 0.4 ? SIDE / over + y : 99);
      const give = room < seat.high ? Math.max(0.6, room / seat.high) : 1;
      ctx.save();
      ctx.translate(x, y + 0.4 * s.py - (1 - on) * 15 - 2 * s.surprise);
      ctx.rotate(tilt);
      ctx.scale(size * wide * (1 + 0.5 * press) * lerp(1, give, 0.5), size * (1 - press) * give);
      draw(seat);
      ctx.restore();
    });
  }
}
