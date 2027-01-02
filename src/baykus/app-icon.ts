// Nobi's icon: the owl, wide awake, before a full moon. Drawn with the app's own
// engine, so the icon is the very mascot that sits on the island.
//
// scripts/gen-icons.mjs opens `?demo=app-icon` in a headless browser and reads
// the pictures from the page: every size as a PNG, base64-encoded, in
// <pre id="art">. Nothing here runs in the app itself.
//
// Each size is drawn on its own. From 64 px up the owl stands before the moon;
// below that it comes closer, until at 16 px there is hardly more than its eyes.

import { make, ROUGH } from "../clay/figure";
import { figureOf, inTheRound, relight } from "../clay/index";
import { linear, moon, moonlit, radial, stars } from "./night";
import { OwlEngine } from "./owl";

const TAU = Math.PI * 2;

/**
 * Apple's grid for macOS 11 and later: on a 1024 canvas the icon's body is an
 * 824 × 824 rounded square, 100 in from each edge, with a soft shadow below it.
 * Windows and Linux have no such grid, so there the body fills the picture.
 */
const MAC_BODY = 824 / 1024;

/** A superellipse |x|ⁿ + |y|ⁿ = 1: with n = 5, very close to Apple's continuous-corner square. */
function body(ctx: CanvasRenderingContext2D, c: number, half: number): void {
  const n = 5;
  ctx.beginPath();
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * TAU;
    const x = Math.cos(t);
    const y = Math.sin(t);
    ctx.lineTo(c + half * Math.sign(x) * Math.abs(x) ** (2 / n), c + half * Math.sign(y) * Math.abs(y) ** (2 / n));
  }
  ctx.closePath();
}

/** The owl with its eyes wide open, `eyes` times their usual size. */
function awake(eyes: number): OwlEngine {
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  engine.setMood("idle");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  engine.pose({ open: 1.2, eye: eyes, pupil: 1.1, tuft: 0.4 });
  return engine;
}

/**
 * Light in the eyes of the figure on `ctx`, as an icon wants them and a desktop doesn't: their highlights white, their
 * pupils as dark as the drawing's, and their amber lighter below, where light falls into an eye. The eyes are found by
 * their colour, one to each side of the middle.
 */
function brighten(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ctx.canvas;
  const picture = ctx.getImageData(0, 0, width, height);
  const d = picture.data;
  const amber = (i: number): boolean => d[i + 3]! > 200 && d[i]! > 150 && d[i + 1]! > 0.55 * d[i]! && d[i + 1]! < 0.9 * d[i]! && d[i]! - d[i + 2]! > 110;
  for (const side of [-1, 1]) {
    const [xs, ys]: [number[], number[]] = [[], []];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      // Not the beak, which is in the middle and as warm.
      if (side * (x - width / 2) < 0.045 * width || !amber(4 * (y * width + x))) continue;
      xs.push(x);
      ys.push(y);
    }
    if (xs.length < 40) continue;
    const span = (all: number[]): [number, number] => { all.sort((a, b) => a - b); return [all[Math.floor(0.02 * all.length)]!, all[Math.floor(0.98 * all.length)]!]; };
    const [[x0, x1], [y0, y1]] = [span(xs), span(ys)];
    const [cx, cy, r] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) / 2];
    const soft = (v: number, a: number, b: number): number => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(height - 1, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(width - 1, cx + r); x++) {
      if (Math.hypot(x - cx, y - cy) > 0.97 * r) continue;
      const i = 4 * (y * width + x);
      const [red, green, blue] = [d[i]!, d[i + 1]!, d[i + 2]!];
      const [most, least] = [Math.max(red, green, blue), Math.min(red, green, blue)];
      const light = (0.3 * red + 0.59 * green + 0.11 * blue) / 255;
      const grey = 1 - (most - least) / Math.max(1, most);
      const to = (c: readonly [number, number, number], k: number): void => { for (let j = 0; j < 3; j++) d[i + j] = Math.round(d[i + j]! + (c[j]! - d[i + j]!) * k); };
      if (grey > 0.72 && light > 0.42) to([255, 255, 255], soft(light, 0.42, 0.62));
      else if (light < 0.34) to([13, 9, 8], 0.9 * (1 - soft(light, 0.2, 0.34)));
      else if (amber(i)) to([255, 226, 122], 0.42 * soft(y, cy - 0.15 * r, cy + 0.95 * r));
    }
  }
  ctx.putImageData(picture, 0, 0);
}

function blank(size: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  return ctx;
}

/** `whole`: up to the corners, for a home screen that rounds them itself. */
function drawAppIcon(ctx: CanvasRenderingContext2D, size: number, mac: boolean, whole = false, round = false): void {
  const c = size / 2;
  // Even, so that the straight edges fall on whole pixels.
  const half = mac ? Math.ceil((size * MAC_BODY) / 2) : c;
  const at = (v: number) => c + v * half;
  const near = 2 * half < 60;

  if (mac) {
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = size * 0.018;
    ctx.shadowOffsetY = size * 0.01;
    body(ctx, c, half);
    ctx.fillStyle = "#2a1c74";
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  if (!whole) {
    body(ctx, c, half);
    ctx.clip();
  }

  // The night.
  ctx.fillStyle = near
    ? linear(ctx, at(-0.5), at(-1), at(0.5), at(1), [[0, "#e4dbff"], [0.4, "#a48df8"], [1, "#4a34b8"]])
    : linear(ctx, at(-0.7), at(-1), at(0.5), at(1), [[0, "#5c47e0"], [0.5, "#35248f"], [1, "#150c38"]]);
  ctx.fillRect(0, 0, size, size);

  if (!near) {
    ctx.fillStyle = radial(ctx, at(-0.95), at(-0.95), 0, 1.35 * half, [[0, "rgba(74, 206, 224, 0.45)"], [1, "rgba(74, 206, 224, 0)"]]);
    ctx.fillRect(0, 0, size, size);
    if (half >= 60) {
      const sky = [[-0.74, -0.64, 1.5, 0.85], [0.7, -0.76, 1.8, 0.95], [0.86, -0.36, 1.1, 0.6], [-0.88, -0.14, 1.1, 0.55], [-0.44, -0.87, 1.1, 0.6], [0.4, -0.9, 0.9, 0.5]] as const;
      stars(ctx, sky.map(([x, y, r, alpha]) => [at(x), at(y), r * 0.011 * half, alpha] as const));
    }
    moon(ctx, at(0), at(-0.07), 0.82 * half);
  }

  const eyes = 2 * half <= 24 ? 1.32 : 2 * half <= 40 ? 1.24 : 1.14;
  // So small, it is the drawing: a few clear shapes, where the figure in the round would be a blur of its shading.
  inTheRound(round && !near);
  const engine = awake(eyes);
  if (near) {
    // A canvas of its own, so that the owl casts one shade and not one per feather.
    const owl = blank(size);
    engine.drawBust(owl, c, at(0.03), 2 * half * 0.92);
    ctx.save();
    ctx.shadowColor = "rgba(34, 16, 96, 0.55)";
    ctx.shadowBlur = half * 0.12;
    ctx.shadowOffsetY = half * 0.02;
    ctx.drawImage(owl.canvas, 0, 0);
    ctx.restore();
  } else {
    const w = 2 * half * 0.93;
    // A canvas of its own, for the light in its eyes.
    const owl = blank(size);
    owl.translate(c - w / 2, c - w / 2 + 0.25 * half);
    engine.draw(owl, w, w * 1.3);
    if (round) brighten(owl);
    moonlit(ctx, 0.82 * half, (o) => {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.drawImage(owl.canvas, 0, 0);
    });
    // Night gathers at its feet.
    ctx.fillStyle = linear(ctx, 0, at(0.8), 0, at(1), [[0, "rgba(21, 12, 56, 0)"], [1, "rgba(21, 12, 56, 0.45)"]]);
    ctx.fillRect(0, 0, size, size);
  }
  ctx.restore();
  if (whole) return;

  // The edge catches the light from above.
  const lw = Math.max(0.7, half * 0.014);
  body(ctx, c, half - lw / 2);
  ctx.strokeStyle = linear(ctx, 0, at(-1), 0, at(1), [[0, "rgba(255, 255, 255, 0.55)"], [0.4, "rgba(255, 255, 255, 0.1)"], [1, "rgba(255, 255, 255, 0.06)"]]);
  ctx.lineWidth = lw;
  ctx.stroke();
}

/**
 * The owl's face in one colour, for the macOS menu bar (which tints it) and
 * other small places: 32 units square. The face is cut out, the eyes stand in it.
 */
const GLYPH = {
  head: "M16 8.1C18.2 8 20.6 7.7 23 8L27 1.3L28.1 4.6L29.3 3.5C29.6 6.2 29.7 9 29.8 11.6C30.6 14.4 31 17.6 30.4 20.8C29.6 25.8 24 29.2 16 29.2C8 29.2 2.4 25.8 1.6 20.8C1 17.6 1.4 14.4 2.2 11.6C2.3 9 2.4 6.2 2.7 3.5L3.9 4.6L5 1.3L9 8C11.4 7.7 13.8 8 16 8.1Z",
  face: "M16 13.9C17.6 10.8 20.4 9.8 23.2 10C27 10.4 28.9 13.4 28.8 17.4C28.7 21.6 25.6 24.4 20.4 25.2C18.4 25.5 17 26.4 16 28.2C15 26.4 13.6 25.5 11.6 25.2C6.4 24.4 3.3 21.6 3.2 17.4C3.1 13.4 5 10.4 8.8 10C11.6 9.8 14.4 10.8 16 13.9Z",
  eyes: [[10.3, 17.6, 4.7], [21.7, 17.6, 4.7]],
  beak: "M14.3 20.2C15.2 19.6 16.8 19.6 17.7 20.2C17.6 22 16.9 23.5 16 24.7C15.1 23.5 14.4 22 14.3 20.2Z",
} as const;

function drawGlyph(ctx: CanvasRenderingContext2D, size: number): void {
  const k = size / 32;
  ctx.save();
  ctx.scale(k, k);
  ctx.fillStyle = "#000";
  ctx.fill(new Path2D(GLYPH.head));
  ctx.globalCompositeOperation = "destination-out";
  ctx.fill(new Path2D(GLYPH.face));
  ctx.globalCompositeOperation = "source-over";
  for (const [x, y, r] of GLYPH.eyes) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  ctx.fill(new Path2D(GLYPH.beak));
  ctx.globalCompositeOperation = "destination-out";
  for (const [x, y] of GLYPH.eyes) {
    ctx.beginPath();
    ctx.arc(x - 1.5, y - 1.6, 1.45, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

const base64 = (ctx: CanvasRenderingContext2D) => ctx.canvas.toDataURL("image/png").split(",")[1];

/**
 * The owl as the website shows it until its engine runs, or where no script does (`.keeper-mascot` in
 * website/index.html): calm, its eyes on what lies in the light. As `mountMascot` (embed.ts) draws it in that place.
 */
function keeper(): string {
  const [w, h, fine] = [278, 315, 1.8];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(w * fine), Math.round(h * fine)];
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  [engine.lookX, engine.lookY] = [0.86, -0.08];
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  // Cast here and now: nobody waits for this page.
  make(figureOf("owl")!, 1);
  const size = Math.min(w / 1.2, h / 1.36);
  ctx.scale(fine, fine);
  ctx.translate((w - size) / 2, h - 1.36 * size);
  engine.draw(ctx, size, 1.64 * size);
  return canvas.toDataURL("image/webp", 0.86).split(",")[1];
}

/** A canvas's pixels, four bytes each (red, green, blue, alpha), row by row from the top. */
function pixels(ctx: CanvasRenderingContext2D): string {
  const { data } = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  let text = "";
  for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(text);
}

/**
 * Draws every size and puts the pictures, as JSON of name → base64, in
 * <pre id="art">: `win-32` fills its square, `mac-32` follows Apple's grid and
 * `glyph-36` is the one-colour owl for the menu bar, each a PNG. `win-32-raw`
 * and `mac-32-raw` are the bare pixels of the small ones. `whole-180` and `keeper`
 * are the website's.
 */
export function renderAppIcons(): void {
  // As on a computer with a graphics card, which the one that runs this may not have.
  const real = WebGLRenderingContext.prototype.getParameter;
  WebGLRenderingContext.prototype.getParameter = function (what: number) {
    return what === 0x9246 ? "a card" : what === this.ALIASED_LINE_WIDTH_RANGE ? new Float32Array([1, 1]) : real.call(this, what);
  };
  // The icon is the owl as it sits on the island, in the round; `&flat` has the drawing it was before, to hold beside it.
  const round = !new URLSearchParams(location.search).has("flat");
  inTheRound(round);
  // The page has opened its studio before it came here, and took this computer for one without a card.
  relight();
  // Cast here and now, as fine as a large picture and a small one take it: nobody waits for this page.
  if (round) for (const grain of [1, ROUGH]) make(figureOf("owl")!, grain);
  const art: Record<string, string> = {};
  /** The icon at one size. In the round it is drawn twice as large and made smaller, where it is no drawing: the edge of a figure of clay is all small steps. */
  const icon = (ctx: CanvasRenderingContext2D, size: number, mac: boolean, whole = false) => {
    if (!round || (mac ? size * MAC_BODY : size) < 60) return drawAppIcon(ctx, size, mac, whole, round);
    const large = blank(2 * size);
    drawAppIcon(large, 2 * size, mac, whole, round);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(large.canvas, 0, 0, size, size);
  };
  const draw = (name: string, size: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
    const ctx = blank(size);
    paint(ctx);
    art[`${name}-${size}`] = base64(ctx);
    if (size < 256) art[`${name}-${size}-raw`] = pixels(ctx);
  };
  for (const size of [16, 20, 24, 32, 40, 48, 64, 128, 192, 256, 512]) draw("win", size, (ctx) => icon(ctx, size, false));
  for (const size of [16, 32, 64, 128, 256, 512, 1024]) draw("mac", size, (ctx) => icon(ctx, size, true));
  draw("glyph", 36, (ctx) => drawGlyph(ctx, 36));
  draw("whole", 180, (ctx) => icon(ctx, 180, false, true));
  inTheRound(true);
  art.keeper = keeper();
  const pre = document.createElement("pre");
  pre.id = "art";
  pre.textContent = JSON.stringify(art);
  document.body.replaceChildren(pre);
}
