// The night Nobi keeps watch in: a violet sky, stars and a full moon. Its
// pictures share it: the app's icon (app-icon.ts), the installers'
// (installer-art.ts), the website's link preview (social.ts) and the weekly
// recap people save (ui/recap-image.ts).

const TAU = Math.PI * 2;

export type Stops = readonly (readonly [at: number, color: string])[];

export function linear(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: Stops): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

export function radial(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, r1: number, stops: Stops): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

const NIGHT: Stops = [[0, "#4b39c4"], [0.5, "#2a1d78"], [1, "#100829"]];

/** The sky of a w × h picture: violet above, deep blue below, a breath of teal in the first corner. */
export function sky(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = linear(ctx, w * 0.15, 0, w * 0.75, h, NIGHT);
  ctx.fillRect(0, 0, w, h);
  const reach = Math.min(w, h) * 0.95;
  ctx.fillStyle = radial(ctx, w * 0.02, h * 0.02, 0, reach, [[0, "rgba(74, 206, 224, 0.4)"], [1, "rgba(74, 206, 224, 0)"]]);
  ctx.fillRect(0, 0, w, h);
}

export function stars(ctx: CanvasRenderingContext2D, list: readonly (readonly [x: number, y: number, r: number, alpha: number])[]): void {
  for (const [x, y, r, alpha] of list) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fill();
  }
}

const SEAS = [[-0.46, -0.62, 0.15], [0.16, -0.78, 0.09], [0.5, -0.56, 0.17], [-0.76, -0.18, 0.1], [0.8, -0.14, 0.09]] as const;

/** A full moon with its light around it. */
export function moon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.fillStyle = radial(ctx, x, y, r * 0.94, r * 1.5, [[0, "rgba(201, 184, 255, 0.5)"], [1, "rgba(201, 184, 255, 0)"]]);
  ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = linear(ctx, x - r * 0.5, y - r, x + r * 0.5, y + r, [[0, "#ffffff"], [0.42, "#e2d8ff"], [1, "#9d86f6"]]);
  ctx.fill();
  ctx.clip();
  for (const [u, v, size] of SEAS) {
    ctx.beginPath();
    ctx.arc(x + u * r, y + v * r, size * r, 0, TAU);
    ctx.fillStyle = "rgba(140, 116, 236, 0.2)";
    ctx.fill();
  }
  ctx.restore();
}

/**
 * A figure before the moon: its shade on the moon's face, the moon's light along
 * its upper edges, then the figure itself. `paint` draws it, on a canvas laid out
 * like `ctx`; `r` is the moon's radius.
 */
export function moonlit(ctx: CanvasRenderingContext2D, r: number, paint: (ctx: CanvasRenderingContext2D) => void): void {
  const at = ctx.getTransform();
  const layer = (light: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    const c = canvas.getContext("2d");
    if (!c) return canvas;
    c.setTransform(at);
    paint(c);
    if (light) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = "source-in";
      c.fillStyle = "#f4efff";
      c.fillRect(0, 0, canvas.width, canvas.height);
    }
    return canvas;
  };
  const figure = layer(false);
  const px = r * at.a;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.shadowColor = "rgba(52, 28, 130, 0.5)";
  ctx.shadowBlur = px * 0.12;
  ctx.shadowOffsetY = px * 0.024;
  ctx.drawImage(figure, 0, 0);
  ctx.shadowColor = "transparent";
  ctx.drawImage(layer(true), 0, px * -0.0146);
  ctx.drawImage(figure, 0, 0);
  ctx.restore();
}
