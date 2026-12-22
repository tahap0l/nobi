/**
 * Adds a rounded rectangle to the path. The canvas has its own `roundRect` only
 * since Safari 16, and the app also runs on the WebKit macOS 11 came with; there
 * a call it does not know would end the frame loop, and the island with it.
 */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, top = r): void {
  ctx.moveTo(x + top, y);
  ctx.arcTo(x + w, y, x + w, y + h, top);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, top);
  ctx.closePath();
}
