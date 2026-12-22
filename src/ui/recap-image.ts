// Paints the weekly recap's card (core/recap-card.ts) and hands it over as a
// PNG: the week's numbers under Nobi's night sky, with the user's mascot before
// the moon. Drawn here, on this computer, from numbers the island already shows:
// nothing is fetched and nothing leaves until the user saves the file.

import { linear, moon, moonlit, sky, stars } from "../baykus/night";
import { OwlEngine } from "../baykus/owl";
import type { MascotTheme } from "../core/mascot-theme";
import { CARD_H, CARD_MASCOT, CARD_MOON, CARD_W, recapCard, type CardModel, type CardRect, type CardText, type CardTone } from "../core/recap-card";
import { roundRect } from "../core/round-rect";

/** Light enough to read on the night, its brightest corner included. */
const TONE: Record<Exclude<CardTone, "accent">, string> = {
  text: "#ffffff",
  muted: "rgba(236, 231, 255, 0.78)",
  ok: "#6ff0bd",
  bad: "#ffa0a8",
  bar: "rgba(214, 203, 255, 0.5)",
  panel: "rgba(255, 255, 255, 0.1)",
  track: "rgba(255, 255, 255, 0.07)",
};
const FONT = '"Segoe UI Variable Text", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const STARS = [
  [420, 96, 3, 0.8], [986, 150, 3.6, 0.95], [860, 70, 2, 0.6], [640, 210, 2.2, 0.6], [1032, 420, 2.4, 0.7], [470, 470, 2.4, 0.6], [506, 880, 2.6, 0.7],
  [44, 560, 2.6, 0.6], [58, 900, 2, 0.5], [1040, 900, 2.6, 0.7], [250, 520, 1.8, 0.45], [44, 1300, 2.2, 0.4], [1036, 1420, 2.2, 0.4], [540, 1884, 2, 0.35],
] as const;

/** The card as a canvas, or null where there is no 2D canvas. */
export function paintRecap(model: CardModel, theme: MascotTheme): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  sky(ctx, CARD_W, CARD_H);
  stars(ctx, STARS);
  moon(ctx, CARD_MOON.x, CARD_MOON.y, CARD_MOON.r);
  const mascot = settled(theme);
  moonlit(ctx, CARD_MOON.r, (c) => {
    const { x, y, size } = CARD_MASCOT;
    // The engine draws a body `size` wide about the middle of its box, feet 0.48 of that below it.
    c.translate(x - size / 2, y - 1.3 * size);
    mascot.draw(c, size, 1.64 * size);
  });

  for (const op of recapCard(model)) {
    if (op.kind === "rect") {
      ctx.fillStyle = op.tone === "accent" ? brightest(ctx, op) : TONE[op.tone];
      ctx.beginPath();
      roundRect(ctx, op.x, op.y, op.w, op.h, Math.min(op.r, op.w / 2, op.h / 2));
      ctx.fill();
    } else {
      ctx.fillStyle = op.tone === "accent" ? TONE.text : TONE[op.tone];
      ctx.textAlign = op.align;
      ctx.textBaseline = "alphabetic";
      ctx.fillText(fitted(ctx, op), op.x, op.y);
    }
  }
  return canvas;
}

/** The mascot at rest, whatever the system says about motion: this is a still picture. */
function settled(theme: MascotTheme): OwlEngine {
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin(theme);
  engine.setMood("idle");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  return engine;
}

/** The busiest day's bar: moonlight, from the top down. */
function brightest(ctx: CanvasRenderingContext2D, bar: CardRect): CanvasGradient {
  return linear(ctx, 0, bar.y, 0, bar.y + bar.h, [[0, "#ffffff"], [0.35, "#d9ccff"], [1, "#9a82f5"]]);
}

/**
 * Sets the type for `op` and returns its text: smaller letters where it is wider
 * than its place, and an ellipsis only where they would get too small.
 */
function fitted(ctx: CanvasRenderingContext2D, op: CardText): string {
  const type = (size: number) => (ctx.font = `${op.weight} ${size}px ${FONT}`);
  type(op.size);
  const wide = ctx.measureText(op.text).width;
  if (wide <= op.maxWidth) return op.text;
  type(op.size * Math.max(0.78, (op.maxWidth / wide) * 0.995));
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
