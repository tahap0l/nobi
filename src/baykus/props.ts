// What a mascot holds while the agent works, so that a glance says what it is
// doing: a book and glasses for reading, a laptop for writing code or running a
// command, a magnifying glass for a search, a globe for the web, and as many
// little helpers in the air as there are subagents at work, up to five.
//
// Every prop is drawn by weight `w` (0..1), which the engine springs in and out.

import { roundRect } from "../core/round-rect";
import { shape, sym, type Stage } from "./stage";

export type Activity = "read" | "write" | "run" | "search" | "web" | "agents";
export const ACTIVITIES: readonly Activity[] = ["read", "write", "run", "search", "web", "agents"];

const TAU = Math.PI * 2;

/** Grows a prop in place from `x, y`. */
function grown(s: Stage, w: number, x: number, y: number, draw: () => void): void {
  const { ctx } = s;
  if (w <= 0.02 || s.d1 <= 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.5 + 0.5 * w, 0.5 + 0.5 * w);
  ctx.translate(-x, -y);
  s.fade(Math.min(1, w * 1.6) * s.d1, draw);
  ctx.restore();
}

// ── The laptop ──────────────────────────────────────────────────────────────

/** Its lid's back is towards us: the hands disappear behind it. */
export function laptop(s: Stage, w: number, run: boolean): void {
  const { ctx } = s;
  grown(s, w, 0, 50, () => {
    // The screen lights what is behind it.
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * 0.55;
    ctx.fillStyle = s.grad(run ? "laptop/glow/run" : "laptop/glow", (c) => {
      const g = c.createRadialGradient(0, 24, 2, 0, 24, 27);
      g.addColorStop(0, run ? "#7DFFB4aa" : "#8FD0FFaa");
      g.addColorStop(1, run ? "#7DFFB400" : "#8FD0FF00");
      return g;
    });
    ctx.fillRect(-28, -4, 56, 32);
    ctx.globalAlpha = was;

    ctx.beginPath();
    roundRect(ctx, -18.6, 25.4, 37.2, 23, 3.4);
    ctx.fillStyle = s.down2("laptop/lid", 25, 48, "#E6EBF6", "#8C98B4");
    ctx.fill();
    s.solid("laptop", 0, 36, 21, "#20284A", 0.5, 0.6);
    ctx.beginPath();
    roundRect(ctx, -22, 47.4, 44, 4, 2);
    ctx.fillStyle = "#6B7690";
    ctx.fill();
    const ink = run ? "#0E8F58" : "#4A5CC8";
    s.strokes(ink, 2.1, (c) => {
      if (run) {
        // A prompt with a cursor that blinks.
        c.moveTo(-6, 32.4);
        c.lineTo(-1.6, 36.6);
        c.lineTo(-6, 40.8);
        if (s.still || (s.t * 1.7) % 1 < 0.6) {
          c.moveTo(1.6, 41);
          c.lineTo(7, 41);
        }
      } else {
        for (const k of [-1, 1]) {
          c.moveTo(k * 5, 32.2);
          c.lineTo(k * 9.4, 36.7);
          c.lineTo(k * 5, 41.2);
        }
        c.moveTo(1.7, 31.4);
        c.lineTo(-1.7, 42);
      }
    });
  });
}

// ── The book and the glasses ────────────────────────────────────────────────

const COVER = shape([-20, 25, 1], [0, 28], [20, 25, 1], [20.4, 45, 1], [0, 48.6], [-20.4, 45, 1]);
const PAGE = shape([0, 27.4, 1], [6, 23.6], [17.8, 24.6, 1], [18.4, 42.6, 1], [7, 41.8], [0, 45.4, 1]);

export function book(s: Stage, w: number): void {
  const { ctx } = s;
  grown(s, w, 0, 44, () => {
    s.fill(COVER, "#C8434F");
    s.solid("book", 0, 36, 22, "#3A0A24", 0.6, 0.4);
    // Now and then a page turns.
    const q = s.still ? 1 : (s.t / 3.4) % 1;
    const turn = q > 0.86 ? (q - 0.86) / 0.14 : 0;
    for (const k of [-1, 1]) {
      ctx.save();
      ctx.scale(k, 1);
      s.fill(PAGE, "#FFF9EA");
      s.strokes("#C9BFA6", 1, (c) => {
        for (let i = 0; i < 4; i++) {
          c.moveTo(4, 29.6 + i * 3.5);
          c.quadraticCurveTo(9, 27.6 + i * 3.5, 15.4, 28.2 + i * 3.5);
        }
      });
      ctx.restore();
    }
    if (turn > 0) {
      ctx.save();
      ctx.scale(Math.cos(turn * Math.PI), 1);
      s.fill(PAGE, "#F3EAD2");
      ctx.restore();
    }
  });
}

/** Round reading glasses, on whatever eyes the character has; drawn in the head's frame. `frame` is light on a dark face. */
export function glasses(s: Stage, w: number, x: number, y: number, r: number, frame = "#2B2F42"): void {
  const { ctx } = s;
  if (w <= 0.02 || s.d1 <= 0.01) return;
  s.fade(Math.min(1, w * 1.6) * s.d1, () => {
    const drop = (1 - w) * -8;
    const rim = r + 2.8;
    const [l, q] = [s.at(-x), s.at(x)];
    const [fl, fq] = [s.facing(-x), s.facing(x)];
    ctx.beginPath();
    ctx.ellipse(l, y + drop, rim * fl, rim, 0, 0, TAU);
    ctx.moveTo(q + rim * fq, y + drop);
    ctx.ellipse(q, y + drop, rim * fq, rim, 0, 0, TAU);
    ctx.fillStyle = "#E4F2FF17";
    ctx.fill();
    ctx.moveTo(l + rim * fl, y + drop - 1);
    ctx.quadraticCurveTo((l + q) / 2, y + drop - 4, q - rim * fq, y + drop - 1);
    ctx.strokeStyle = frame;
    ctx.lineWidth = Math.max(2, 0.9 * s.px);
    ctx.stroke();
    s.strokes("#FFFFFFcc", 1.2, (c) => {
      for (const [cx, f] of [[l, fl], [q, fq]] as const) {
        c.moveTo(cx - rim * 0.62 * f, y + drop - rim * 0.34);
        c.quadraticCurveTo(cx - rim * 0.46 * f, y + drop - rim * 0.62, cx - rim * 0.16 * f, y + drop - rim * 0.7);
      }
    });
  });
}

/** For one great eye: a single glass with a golden rim, on the chain it would hang by. */
export function monocle(s: Stage, w: number, y: number, r: number): void {
  const { ctx } = s;
  if (w <= 0.02 || s.d1 <= 0.01) return;
  const [x, f] = [s.at(0), s.facing(0)];
  const top = y + (1 - w) * -8;
  const rim = r + 2.4;
  s.fade(Math.min(1, w * 1.6) * s.d1, () => {
    s.strokes("#E0AE4C", 1.4, (c) => {
      c.moveTo(x + rim * 0.86 * f, top + rim * 0.5);
      c.bezierCurveTo(x + rim * 1.5, top + rim * 0.9, x + rim * 1.02, top + rim * 1.2, x + rim * 1.12, top + rim * 1.62);
    });
    ctx.beginPath();
    ctx.ellipse(x, top, rim * f, rim, 0, 0, TAU);
    ctx.fillStyle = "#E4F2FF1f";
    ctx.fill();
    ctx.strokeStyle = s.grad("monocle", (c) => {
      const g = c.createLinearGradient(-24, -44, 24, 8);
      g.addColorStop(0, "#FFE9B0");
      g.addColorStop(1, "#B97A2A");
      return g;
    });
    ctx.lineWidth = Math.max(3, 1.1 * s.px);
    ctx.stroke();
    s.strokes("#FFFFFFcc", 1.8, (c) => {
      c.moveTo(x - rim * 0.74 * f, top - rim * 0.26);
      c.quadraticCurveTo(x - rim * 0.58 * f, top - rim * 0.62, x - rim * 0.24 * f, top - rim * 0.76);
    });
  });
}

// ── The magnifying glass ────────────────────────────────────────────────────

/** Over the right eye, which it shows bigger (`eye` draws it again at that size). */
export function magnifier(s: Stage, w: number, x: number, y: number, r: number, eye: () => void): void {
  const { ctx } = s;
  if (w <= 0.02 || s.d1 <= 0.01) return;
  const cx = s.at(x) + (s.still ? 0 : Math.sin(s.t * 1.3) * 1.2) + (1 - w) * 18;
  const cy = y + (s.still ? 0 : Math.cos(s.t * 1.7) * 0.9) + (1 - w) * 14;
  const R = r * 1.62;
  s.fade(Math.min(1, w * 1.6) * s.d1, () => {
    s.strokes("#5A3A28", 5, (c) => {
      c.moveTo(cx + R * 0.86, cy + R * 0.62);
      c.lineTo(cx + R * 0.86 + 15, cy + R * 0.62 + 10.4);
    });
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();
    ctx.fillStyle = "#EAF5FF";
    ctx.fill();
    ctx.translate(cx, cy);
    ctx.scale(1.36, 1.36);
    eye();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = s.grad("lens", (c) => {
      const g = c.createLinearGradient(-16, -32, 30, 6);
      g.addColorStop(0, "#FFE9B0");
      g.addColorStop(1, "#B97A2A");
      return g;
    });
    ctx.lineWidth = Math.max(3, 1.2 * s.px);
    ctx.stroke();
    s.strokes("#FFFFFFd9", 1.7, (c) => {
      c.moveTo(cx - R * 0.66, cy - R * 0.24);
      c.quadraticCurveTo(cx - R * 0.5, cy - R * 0.62, cx - R * 0.08, cy - R * 0.72);
    });
  });
}

// ── The globe ───────────────────────────────────────────────────────────────

const LANDS = [
  [0.2, -0.42, 0.5, 0.26], [0.9, 0.12, 0.34, 0.4], [2.2, -0.3, 0.6, 0.3], [3, 0.36, 0.36, 0.24], [4.1, -0.1, 0.5, 0.42], [5.3, 0.3, 0.42, 0.28],
] as const;

export function globe(s: Stage, w: number): void {
  const { ctx } = s;
  const R = 13.4;
  const y = 32 + (s.still ? 0 : Math.sin(s.t * 2) * 0.8);
  grown(s, w, 0, 36, () => {
    ctx.save();
    ctx.translate(0, y);
    s.dot(0, 0, R, R, s.down2("globe/sea", -R, R, "#7FD4FF", "#2B7FE0"));
    ctx.clip();
    const spin = s.still ? 0.6 : s.t * 0.9;
    for (const [lon, lat, dx, dy] of LANDS) {
      const phi = lon + spin;
      const face = Math.cos(phi);
      if (face > 0.02) s.dot(Math.sin(phi) * R, lat * R, dx * R * face, dy * R, "#6BD38A", 0.2);
    }
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    s.solid("globe", 0, 0, R, "#0A2A66", 0.8, 1);
    ctx.restore();
    // The ring a request travels along.
    ctx.save();
    ctx.translate(0, y);
    ctx.rotate(-0.36);
    s.strokes("#BDE6FFcc", 1.3, (c) => c.ellipse(0, 0, R + 6, 4.6, 0, 0.06 * Math.PI, 0.94 * Math.PI));
    const a = s.still ? 1.2 : (s.t * 3) % TAU;
    if (Math.sin(a) > 0) s.dot(Math.cos(a) * (R + 6), Math.sin(a) * 4.6, 2.2, 2.2, "#FFFFFF");
    ctx.restore();
  });
}

// ── The helpers ─────────────────────────────────────────────────────────────

const HELPERS = ["#8FB4FF", "#FFB35C", "#7BE3A4", "#F29BC1", "#B9A2FF"] as const;
/** More than that two hands don't keep in the air. */
export const MOST_HELPERS = HELPERS.length;
const HELPER = sym([0, -6.6], [4.6, -6], [6.4, 0.4], [4.4, 5.6], [0, 6]);

/** Round little ones, juggled from hand to hand: `many` of them, and a part of one while another comes or goes. */
export function helpers(s: Stage, w: number, many: number): void {
  const { ctx } = s;
  if (w <= 0.02 || s.d1 <= 0.01) return;
  for (let i = 0; i < Math.min(many, MOST_HELPERS); i++) {
    const here = Math.min(1, many - i);
    if (here <= 0.02) break;
    // A cascade: each goes over high and comes back low, and they share the way there and back.
    const apart = (i * 2) / Math.max(1, many);
    const p = s.still ? apart + 0.2 : (s.t / 0.95 + apart) % 2;
    const there = p < 1 ? 1 : -1;
    const u = p % 1;
    const x = there * (u - 0.5) * 82;
    const y = 2 - 4 * (there > 0 ? 66 : 45) * u * (1 - u) * w;
    s.fade(Math.min(1, w * 1.4) * here * s.d1, () => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.still ? 0 : there * (u - 0.5) * 1.6);
      const k = (0.6 + 0.4 * w) * (0.4 + 0.6 * here);
      ctx.scale(k, k);
      s.fill(HELPER, HELPERS[i]);
      s.model(`helper${i}`, 0, 0, 7, "#1A1440", 0.6, 0.9);
      for (const side of [-1, 1]) {
        s.dot(side * 2.2, -0.6, 1.1, 1.5, "#1A1630");
        s.dot(side * 2.2 - 0.3, -1.1, 0.4, 0.5, "#FFFFFF");
      }
      ctx.restore();
    });
  }
}

// ── The headphones ──────────────────────────────────────────────────────────

/**
 * On the head while music plays; `top` and `a` are the head's own measures, and
 * `corner` how round the band goes over it: a half circle, unless the head is a box.
 */
export function headphones(s: Stage, w: number, a: number, top: number, y: number, corner?: number): void {
  if (w <= 0.02 || s.d1 <= 0.01) return;
  const { ctx } = s;
  const k = Math.max(0.55, s.c0);
  s.fade(Math.min(1, w * 1.6) * s.d1, () => {
    const lift = (1 - w) * -12;
    ctx.beginPath();
    if (corner === undefined) {
      ctx.ellipse(0, y + lift, (a + 1.6) * k, y - top + 3.4, 0, Math.PI, TAU);
    } else {
      const [wide, up] = [(a + 1.6) * k, top - 2.6 + lift];
      ctx.moveTo(-wide, y + lift);
      ctx.bezierCurveTo(-wide, up + corner * 0.4, -wide + corner * 0.4, up, -wide + corner, up);
      ctx.lineTo(wide - corner, up);
      ctx.bezierCurveTo(wide - corner * 0.4, up, wide, up + corner * 0.4, wide, y + lift);
    }
    ctx.strokeStyle = "#2A2F45";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#7C8AFF";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (const side of [-1, 1]) {
      const x = side * (a + 0.6) * k;
      ctx.beginPath();
      roundRect(ctx, x - 5.4, y + lift - 9, 10.8, 19, 5);
      ctx.fillStyle = s.grad("cups", (c) => {
        const g = c.createLinearGradient(0, y - 9, 0, y + 10);
        g.addColorStop(0, "#96A2FF");
        g.addColorStop(1, "#5560D8");
        return g;
      });
      ctx.fill();
      s.solid("cup", x, y, 11, "#1A1A50", 0.6, 0.6);
    }
  });
}
