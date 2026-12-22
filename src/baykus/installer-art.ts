// The installers' pictures, drawn with the island's own owl engine: the Windows
// installer's sidebar for the welcome and finish pages, its header strip, and the
// owl's animation frames (a wave on the welcome page, a cheer on the finish page)
// that it plays over the sidebar; and the background of the macOS disk image.
//
// scripts/installer-art.mjs opens `?demo=installer-art` in headless Chrome and
// reads the result from the page: every picture as a 24-bit BMP (the only
// format NSIS shows), base64-encoded, in <pre id="art">. Nothing here runs in
// the app itself.

import { linear, moon, radial, sky, stars } from "./night";
import { OwlEngine, type OwlEmote } from "./owl";

/** Everything is drawn at twice the installer's 96-DPI size, for sharp high-DPI screens. */
const S = 2;
/** MUI2's welcome/finish sidebar and header sizes, in 96-DPI pixels. */
export const SIDEBAR = { w: 164, h: 314 };
export const HEADER = { w: 150, h: 57 };
/** Where the owl tile sits on the sidebar, in 96-DPI pixels (installer-ui.nsh uses the same numbers). */
export const TILE = { x: 22, y: 58, w: 120, h: 150 };
/** The owl's body size inside the tile. */
const OWL = 96;

/** The pages' own background (MUI_BGCOLOR in nsis/hooks.nsh), which the header's picture meets on its left. */
const PAGE = "#120b2e";

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement("canvas");
  c.width = w * S;
  c.height = h * S;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.scale(S, S);
  return ctx;
}

/** The island itself: a black pill at the top edge, as on the screen. */
function island(ctx: CanvasRenderingContext2D, w: number, pw: number, ph: number, corner: number) {
  const x = (w - pw) / 2;
  ctx.beginPath();
  ctx.roundRect(x, -ph, pw, ph * 2, corner);
  ctx.fillStyle = "#050507";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + pw - corner, ph * 0.5, ph * 0.15, 0, Math.PI * 2);
  ctx.fillStyle = "#34d399";
  ctx.fill();
}

/** The name, and a thin line of light under it. */
function name(ctx: CanvasRenderingContext2D, x: number, y: number, px: number, font: string) {
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 ${px}px ${font}`;
  ctx.fillText("Nobi", x, y);
  const half = px * 1.62;
  ctx.fillStyle = linear(ctx, x - half, 0, x + half, 0, [[0, "rgba(110, 224, 220, 0)"], [0.5, "rgba(176, 156, 255, 0.95)"], [1, "rgba(176, 156, 255, 0)"]]);
  ctx.fillRect(x - half, y + px * 0.48, half * 2, 1.5);
}

/** The sidebar without the owl: the night, the moon it stands before, a small island, the name. */
function sidebarBackground(ctx: CanvasRenderingContext2D) {
  const { w, h } = SIDEBAR;
  sky(ctx, w, h);
  stars(ctx, [
    [16, 34, 0.9, 0.8], [146, 40, 1.1, 0.9], [26, 218, 0.7, 0.5], [142, 214, 0.9, 0.6], [120, 28, 0.6, 0.5], [44, 24, 0.6, 0.55],
    [150, 274, 0.6, 0.45], [14, 280, 0.8, 0.5], [60, 296, 0.5, 0.4],
  ]);
  moon(ctx, TILE.x + TILE.w / 2, TILE.y + 56, 61);
  island(ctx, w, 74, 17, 10);
  name(ctx, w / 2, 246, 21, "'Segoe UI', system-ui, sans-serif");
}

/** The owl into a tile-sized box at (x, y). */
function drawOwl(ctx: CanvasRenderingContext2D, engine: OwlEngine, x: number, y: number) {
  ctx.save();
  ctx.translate(x + (TILE.w - OWL) / 2, y + (TILE.h - OWL * 1.3) / 2 + 6);
  engine.draw(ctx, OWL, OWL * 1.3);
  ctx.restore();
}

/** The disk image window, in points, and where Finder puts the two icons' centres. */
export const DMG = { w: 660, h: 400, app: { x: 180, y: 196 }, folder: { x: 480, y: 196 } };

/**
 * The background of the macOS disk image window: the same night as the
 * installer, the island at the top, a soft arrow from the app to Applications,
 * and the instruction in both languages (Finder cannot switch a picture).
 */
function dmgBackground(ctx: CanvasRenderingContext2D) {
  const { w, h, app, folder } = DMG;
  sky(ctx, w, h);
  const glow = (x: number, y: number, r: number, rgb: string, alpha: number) => {
    ctx.fillStyle = radial(ctx, x, y, 4, r, [[0, `rgba(${rgb}, ${alpha})`], [1, `rgba(${rgb}, 0)`]]);
    ctx.fillRect(0, 0, w, h);
  };
  glow(app.x, app.y, 160, "201, 184, 255", 0.34);
  glow(folder.x, folder.y, 150, "110, 224, 220", 0.2);
  stars(ctx, [
    [40, 40, 0.9, 0.8], [120, 92, 0.6, 0.5], [598, 58, 1.1, 0.9], [520, 30, 0.6, 0.5], [628, 140, 0.7, 0.6], [56, 300, 0.6, 0.5],
    [610, 320, 0.8, 0.6], [330, 120, 0.6, 0.5], [232, 40, 0.7, 0.55], [440, 78, 0.5, 0.4], [300, 372, 0.6, 0.4],
  ]);
  island(ctx, w, 120, 21, 13);
  name(ctx, w / 2, 68, 24, "-apple-system, 'SF Pro Display', 'Segoe UI', system-ui, sans-serif");

  // The arrow from the app to Applications: dashed, gently arched.
  const x0 = app.x + 84;
  const x1 = folder.x - 84;
  const y = app.y - 4;
  const grad = ctx.createLinearGradient(x0, 0, x1, 0);
  grad.addColorStop(0, "rgba(110, 224, 220, 0.45)");
  grad.addColorStop(1, "rgba(214, 203, 255, 0.98)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.setLineDash([2, 9]);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.quadraticCurveTo((x0 + x1) / 2, y - 34, x1 - 6, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(214, 203, 255, 0.98)";
  ctx.beginPath();
  ctx.moveTo(x1 + 6, y + 1);
  ctx.lineTo(x1 - 8, y - 9);
  ctx.lineTo(x1 - 5, y + 7);
  ctx.closePath();
  ctx.fill();

  // Plates under Finder's icon labels: Finder writes them black in Light Mode
  // and white in Dark Mode, and this violet gives both at least 4.5:1.
  for (const x of [app.x, folder.x]) {
    ctx.beginPath();
    ctx.roundRect(x - 62, app.y + 71, 124, 22, 11);
    ctx.fillStyle = "#7570a6";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The instruction, in both languages. (The window's title bar takes about
  // 28 points off the bottom, so this sits above that.)
  ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
  ctx.font = "600 14px -apple-system, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("Kurmak için Nobi'yi Applications klasörüne sürükle", w / 2, 322);
  ctx.fillStyle = "rgba(233, 227, 255, 0.75)";
  ctx.font = "400 12.5px -apple-system, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("Drag Nobi to Applications to install", w / 2, 342);
}

/** One tile: the sidebar's own background under that rectangle, then the owl. */
function tile(engine: OwlEngine): CanvasRenderingContext2D {
  const ctx = canvas(TILE.w, TILE.h);
  ctx.save();
  ctx.translate(-TILE.x, -TILE.y);
  sidebarBackground(ctx);
  ctx.restore();
  drawOwl(ctx, engine, 0, 0);
  return ctx;
}

/** An owl for still pictures: the whole animation, and no life of its own. */
function stillOwl(): OwlEngine {
  const engine = new OwlEngine(7);
  // The installer shows the full reaction whatever the build machine's motion
  // setting is, and nothing moves on its own (no breathing, random blinks or
  // idle glances): every sequence starts and ends on the very same resting pose.
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  engine.setMood("idle");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  return engine;
}

/**
 * Frames of one animation: the owl rests, then `act` starts it, and frames are
 * taken every `every` steps (60 steps a second) until it is calm again. The
 * installer holds the last frame for a few seconds before it starts over, so
 * that frame is the resting pose the first one shows.
 */
function frames(act: (e: OwlEngine) => void, every: number, max: number): CanvasRenderingContext2D[] {
  const engine = stillOwl();
  const out = [tile(engine)];
  act(engine);
  for (let f = 1; f < max; f++) {
    for (let i = 0; i < every; i++) engine.update(1 / 60);
    out.push(tile(engine));
    if (engine.calm) break;
  }
  return out;
}

/** 24-bit bottom-up BMP, the format NSIS loads. */
function bmp(ctx: CanvasRenderingContext2D): string {
  const { width: w, height: h } = ctx.canvas;
  const px = ctx.getImageData(0, 0, w, h).data;
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const buf = new Uint8Array(size);
  const dv = new DataView(buf.buffer);
  buf[0] = 0x42;
  buf[1] = 0x4d;
  dv.setUint32(2, size, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true);
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, row * h, true);
  dv.setInt32(38, 3780, true);
  dv.setInt32(42, 3780, true);
  for (let y = 0; y < h; y++) {
    const src = (h - 1 - y) * w * 4;
    const dst = 54 + y * row;
    for (let x = 0; x < w; x++) {
      buf[dst + x * 3] = px[src + x * 4 + 2];
      buf[dst + x * 3 + 1] = px[src + x * 4 + 1];
      buf[dst + x * 3 + 2] = px[src + x * 4];
    }
  }
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Renders every picture and puts them, as JSON of name → base64 BMP, in <pre id="art">. */
export async function renderInstallerArt(): Promise<void> {
  await document.fonts.ready;
  const art: Record<string, string> = {};

  const side = canvas(SIDEBAR.w, SIDEBAR.h);
  sidebarBackground(side);
  // The still sidebar carries a resting owl too, for the moment before the frames start.
  const still = stillOwl();
  drawOwl(side, still, TILE.x, TILE.y);
  art["sidebar.bmp"] = bmp(side);

  const head = canvas(HEADER.w, HEADER.h);
  head.fillStyle = PAGE;
  head.fillRect(0, 0, HEADER.w, HEADER.h);
  // The night comes up out of the page towards the right, where the owl sits.
  head.save();
  head.beginPath();
  head.rect(HEADER.w - 96, 0, 96, HEADER.h);
  head.clip();
  moon(head, HEADER.w - 31, 27, 22);
  head.restore();
  head.save();
  head.translate(HEADER.w - 54, 3);
  still.draw(head, 46, 46 * 1.12);
  head.restore();
  art["header.bmp"] = bmp(head);

  const sequences: [string, OwlEmote | "wave"][] = [
    ["wave", "wave"],
    ["cheer", "approve"],
  ];
  for (const [name, act] of sequences) {
    const list = frames((e) => (act === "wave" ? e.wave() : e.triggerEmote(act)), 5, 48);
    list.forEach((f, i) => (art[`${name}-${String(i).padStart(2, "0")}.bmp`] = bmp(f)));
  }

  // The macOS disk image window, at 1x and 2x (a Retina TIFF is made from both on a Mac).
  for (const scale of [1, 2]) {
    const c = document.createElement("canvas");
    c.width = DMG.w * scale;
    c.height = DMG.h * scale;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.scale(scale, scale);
    dmgBackground(ctx);
    art[scale === 1 ? "dmg.png" : "dmg@2x.png"] = c.toDataURL("image/png").split(",")[1];
  }

  const pre = document.createElement("pre");
  pre.id = "art";
  pre.textContent = JSON.stringify(art);
  document.body.append(pre);
}
