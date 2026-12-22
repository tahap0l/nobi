// Paints the weekly recap's card (core/recap-card.ts) and hands it over as a
// PNG. Drawn here, on this computer, from numbers the island already shows:
// nothing is fetched and nothing leaves until the user saves the file.

import { drawMascot } from "../baykus/mascot";
import type { MascotTheme } from "../core/mascot-theme";
import { CARD_H, CARD_MASCOT, CARD_W, recapCard, type CardModel, type CardText, type CardTone } from "../core/recap-card";
import { roundRect } from "../core/round-rect";

// The island's own colours (style.css).
const TONE: Record<CardTone, string> = {
  text: "#f2f2f4",
  muted: "rgba(242, 242, 244, 0.56)",
  ok: "#34d399",
  bad: "#f4505e",
  accent: "#a78bfa",
  panel: "rgba(255, 255, 255, 0.06)",
  track: "rgba(255, 255, 255, 0.05)",
};
const FONT = '"Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

/** The card as a canvas, or null where there is no 2D canvas. */
export function paintRecap(model: CardModel, theme: MascotTheme): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, "#16131f");
  bg.addColorStop(1, "#08080b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  ctx.save();
  drawMascot(ctx, theme, CARD_MASCOT.cx, CARD_MASCOT.cy, CARD_MASCOT.size, "idle", 0);
  ctx.restore();

  for (const op of recapCard(model)) {
    ctx.fillStyle = TONE[op.tone];
    if (op.kind === "rect") {
      ctx.beginPath();
      roundRect(ctx, op.x, op.y, op.w, op.h, Math.min(op.r, op.w / 2, op.h / 2));
      ctx.fill();
    } else {
      ctx.font = `${op.weight} ${op.size}px ${FONT}`;
      ctx.textAlign = op.align;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(fitted(ctx, op), op.x, op.y);
    }
  }
  return canvas;
}

/** The text, cut with an ellipsis when it is wider than its place. */
function fitted(ctx: CanvasRenderingContext2D, op: CardText): string {
  if (ctx.measureText(op.text).width <= op.maxWidth) return op.text;
  const chars = Array.from(op.text);
  while (chars.length > 1 && ctx.measureText(`${chars.join("")}…`).width > op.maxWidth) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** The canvas as base64 PNG (no `data:` prefix), or null when the webview refuses. */
export function pngBase64(canvas: HTMLCanvasElement): string | null {
  const url = canvas.toDataURL("image/png");
  const prefix = "data:image/png;base64,";
  return url.startsWith(prefix) ? url.slice(prefix.length) : null;
}
