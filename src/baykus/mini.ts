// Mascot heads in a mood-tinted ring, for session rows, the pill and the
// settings gallery. `t` (seconds) only drives small pulses, which hold still
// with the system's "reduce motion" setting.

import { prefersReducedMotion } from "../core/motion";
import { State } from "../core/state";
import { drawMascot } from "./mascot";
import type { OwlMood } from "./owl";

const TAU = Math.PI * 2;

const RING: Record<OwlMood, string> = {
  idle: "#6E7280",
  sleeping: "#5A5E6A",
  working: "#3B9EFF",
  thinking: "#A78BFA",
  approval: "#F5A524",
  danger: "#F4505E",
  question: "#F5A524",
  error: "#F4505E",
  finished: "#34D399",
  dizzy: "#A78BFA",
  listening: "#4FD6CC",
};

/** Ring pulse rate (rad/s) for moods that ask for attention; 0 = steady. */
const PULSE: Record<OwlMood, number> = {
  idle: 0,
  sleeping: 0,
  working: 3.2,
  thinking: 2.4,
  approval: 4.2,
  danger: 7.5,
  question: 4.2,
  error: 0,
  finished: 0,
  dizzy: 0,
  listening: 3.2,
};

export function drawOwlMini(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  mood: OwlMood,
  accent: string | null,
  t: number,
  theme = State.settings.mascotTheme,
): void {
  if (prefersReducedMotion()) t = 0;
  const R = size / 2;
  const lw = Math.max(1, size * 0.075);
  const rr = R - lw / 2;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Mood ring, with the session accent as a short base arc. It pulses for the
  // moods that ask for attention (steady with reduced motion: t is held at 0).
  const rate = t === 0 ? 0 : PULSE[mood] ?? 0;
  ctx.globalAlpha = rate > 0 ? 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * rate)) : 0.9;
  ctx.strokeStyle = RING[mood] ?? RING.idle;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(cx, cy, rr, 0, TAU);
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (accent !== null) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = lw * 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, Math.PI * 0.3, Math.PI * 0.7);
    ctx.stroke();
  }

  drawMascot(ctx, theme, cx, cy + size * 0.01, size * 0.8, mood, t);
  ctx.restore();
}
