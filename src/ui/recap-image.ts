// Paints the weekly recap's card (core/recap-card.ts) and hands it over as a
// PNG: the week's numbers beside the user's mascot, which stands in the light of
// its lantern, by day or by night as Nobi is. Drawn here, on this computer, from
// numbers the island already shows: nothing is fetched and nothing leaves until
// the user saves the file.

import { beam, pageLantern, pageValue, pool } from "../baykus/lantern";
import { OwlEngine } from "../baykus/owl";
import type { MascotTheme } from "../core/mascot-theme";
import type { Garment, Outfit } from "../core/outfit";
import { CARD_H, CARD_MASCOT, CARD_W, recapCard, type CardModel, type CardOp, type CardText, type CardTone } from "../core/recap-card";
import { roundRect } from "../core/round-rect";

/** What the card is painted with: the page's own values (tones.css), the mascot's light among them. */
const colours = (): Record<CardTone, string> => ({
  text: pageValue("--strong"),
  muted: pageValue("--muted"),
  ok: pageValue("--green-ink"),
  bad: pageValue("--red-ink"),
  accent: `rgb(${pageValue("--accent-rgb")})`,
  bar: `rgba(${pageValue("--ink")}, 0.24)`,
  panel: pageValue("--sheet"),
  track: pageValue("--sunk"),
});

const face = (op: CardText, size: number) =>
  `${op.weight} ${size}px ${op.display ? '"Geologica Variable", ' : ""}"Onest Variable", "Segoe UI", -apple-system, system-ui, sans-serif`;

/** The card as a canvas, or null where there is no 2D canvas. */
export async function paintRecap(model: CardModel, theme: MascotTheme, outfit: Outfit | null, garment: Garment | null = null): Promise<HTMLCanvasElement | null> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const ops = recapCard(model);
  // A canvas draws with the letters that are there, and asks for none.
  await Promise.all(ops.map((op) => op.kind === "text" && document.fonts.load(face(op, op.size), op.text))).catch(() => {});

  ctx.fillStyle = pageValue("--page");
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // The mascot stands in the light that falls from above.
  const { x, y, size } = CARD_MASCOT;
  const [lantern, floor] = [pageLantern(), y - 6];
  ctx.save();
  ctx.translate(x, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(beam(lantern, { long: floor, near: 230, far: 1.8 * size, left: 0.2 }), 0, -0.9 * size);
  ctx.restore();
  pool(ctx, lantern, x, floor, 0.8 * size);
  ctx.save();
  // The engine draws a body `size` wide about the middle of its box, feet 0.48 of that below it.
  ctx.translate(x - size / 2, y - 1.3 * size);
  settled(theme, outfit, garment).draw(ctx, size, 1.64 * size);
  ctx.restore();
  const tones = colours();
  for (const op of ops) {
    ctx.fillStyle = tones[op.tone];
    draw(ctx, op);
  }
  return canvas;
}

function draw(ctx: CanvasRenderingContext2D, op: CardOp) {
  if (op.kind === "rect") {
    ctx.beginPath();
    roundRect(ctx, op.x, op.y, op.w, op.h, Math.min(op.r, op.w / 2, op.h / 2));
    ctx.fill();
    return;
  }
  ctx.textAlign = op.align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(fitted(ctx, op), op.x, op.y);
}

/** The mascot at rest, whatever the system says about motion: this is a still picture. */
function settled(theme: MascotTheme, outfit: Outfit | null, garment: Garment | null): OwlEngine {
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin(theme);
  engine.setOutfit(outfit);
  engine.setGarment(garment);
  engine.setMood("idle");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  return engine;
}

/**
 * Sets the type for `op` and returns its text: smaller letters where it is wider
 * than its place, and an ellipsis only where they would get too small.
 */
function fitted(ctx: CanvasRenderingContext2D, op: CardText): string {
  const type = (size: number) => (ctx.font = face(op, size));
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
