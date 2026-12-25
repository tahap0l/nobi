// The installers' pictures, drawn with the island's own owl engine: the Windows
// installer's sidebar for the welcome and finish pages, its header strip, and the
// owl's animation frames (a wave on the welcome page, a cheer on the finish page)
// that it plays over the sidebar; and the background of the macOS disk image.
// They continue the website, where the download came from: the app's own near-black
// by night, and in it nothing but the owl's lantern.
//
// scripts/installer-art.mjs opens `?demo=installer-art` in headless Chrome and
// reads the result from the page: every picture as a 24-bit BMP (the only
// format NSIS shows), base64-encoded, in <pre id="art">. Nothing here runs in
// the app itself.

import { standOn } from "./ground";
import { shine } from "./lantern-light";
import { linear, radial } from "./night";
import { OwlEngine, type OwlEmote } from "./owl";

/** Everything is drawn at twice the installer's 96-DPI size, for sharp high-DPI screens. */
const S = 2;
/** MUI2's welcome/finish sidebar and header sizes, in 96-DPI pixels. */
const SIDEBAR = { w: 164, h: 314 };
const HEADER = { w: 150, h: 57 };
/** Where the owl tile sits on the sidebar, in 96-DPI pixels (installer-ui.nsh uses the same numbers). */
const TILE = { x: 22, y: 58, w: 120, h: 150 };
/** The owl's body size inside the tile. */
const OWL = 96;

/** Night in the app (src/tones.css): the ground, the words, the light. The first is also the pages' own background (MUI_BGCOLOR in nsis/hooks.nsh), which the header's picture meets on its left. */
const PAGE = "#0a0a0a";
const WORDS = "240, 238, 233";
const LIGHT = "255, 180, 84";
/** The light of the sky, cool against the lantern's (website/public/styles.css). */
const SKY = "126, 146, 214";
const DISPLAY = "'Geologica Variable', 'Segoe UI', system-ui, sans-serif";
const SANS = "'Onest Variable', 'Segoe UI', system-ui, sans-serif";

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement("canvas");
  c.width = w * S;
  c.height = h * S;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.scale(S, S);
  return ctx;
}

/** A w × h picture's ground, with a breath of the sky in its upper right corner. */
function ground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = PAGE;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = radial(ctx, w * 0.96, -h * 0.04, 0, Math.max(w, h) * 0.72, [[0, `rgba(${SKY}, 0.2)`], [1, `rgba(${SKY}, 0)`]]);
  ctx.fillRect(0, 0, w, h);
}

/** What the lantern lights around itself. */
function halo(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, much: number) {
  ctx.fillStyle = radial(ctx, x, y, 0, r, [[0, `rgba(${LIGHT}, ${much})`], [0.42, `rgba(${LIGHT}, ${much * 0.32})`], [1, `rgba(${LIGHT}, 0)`]]);
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/** The name as the website has it at its top. */
function name(ctx: CanvasRenderingContext2D, x: number, y: number, px: number) {
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `640 ${px}px ${DISPLAY}`;
  ctx.letterSpacing = `${-0.045 * px}px`;
  ctx.fillText("Nobi", x, y);
  ctx.letterSpacing = "0px";
}

/** Where the owl holds the lantern on the sidebar, and the ledge it stands on. */
const LANTERN = { x: SIDEBAR.w / 2, y: TILE.y + 82 };
const LEDGE = { y: TILE.y + 130, w: 116, h: 76 };

/** The sidebar without the owl: its light falls on a ledge, and through it on the name. */
function sidebarBackground(ctx: CanvasRenderingContext2D) {
  const { w, h } = SIDEBAR;
  ground(ctx, w, h);
  halo(ctx, LANTERN.x, LANTERN.y, 132, 0.4);
  shine(ctx, LANTERN.x, LANTERN.y, 90, 330, LIGHT, 1);
  // A slab of the island's own surface, its upper edge in the light.
  const x = (w - LEDGE.w) / 2;
  ctx.beginPath();
  ctx.roundRect(x, LEDGE.y, LEDGE.w, LEDGE.h, 15);
  ctx.fillStyle = linear(ctx, 0, LEDGE.y, 0, LEDGE.y + LEDGE.h, [[0, `rgba(${WORDS}, 0.13)`], [1, `rgba(${WORDS}, 0.045)`]]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  halo(ctx, LANTERN.x, LEDGE.y, 62, 0.5);
  ctx.restore();
  ctx.strokeStyle = linear(ctx, 0, LEDGE.y, 0, LEDGE.y + LEDGE.h, [[0, "rgba(255, 226, 178, 0.6)"], [0.3, `rgba(${WORDS}, 0.12)`], [1, `rgba(${WORDS}, 0.05)`]]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, LEDGE.y + 0.5, LEDGE.w - 1, LEDGE.h - 1, 14.5);
  ctx.stroke();
  name(ctx, w / 2, LEDGE.y + 48, 29);
}

/** The owl into a tile-sized box at (x, y). */
function drawOwl(ctx: CanvasRenderingContext2D, engine: OwlEngine, x: number, y: number) {
  ctx.save();
  ctx.translate(x + (TILE.w - OWL) / 2, y + (TILE.h - OWL * 1.3) / 2 + 6);
  engine.draw(ctx, OWL, OWL * 1.3);
  ctx.restore();
}

/** The disk image window, in points, and where Finder puts the two icons' centres. */
const DMG = { w: 660, h: 400, app: { x: 180, y: 196 }, folder: { x: 480, y: 196 } };

/**
 * The background of the macOS disk image window: the light falls out of the app's
 * icon, an owl itself, on the Applications folder, which is the way it is to go;
 * and the instruction in both languages (Finder cannot switch a picture).
 */
function dmgBackground(ctx: CanvasRenderingContext2D) {
  const { w, h, app, folder } = DMG;
  ground(ctx, w, h);
  halo(ctx, app.x, app.y, 190, 0.42);
  shine(ctx, app.x, app.y, 0, 620, LIGHT, 1);
  halo(ctx, folder.x, folder.y, 120, 0.2);
  name(ctx, w / 2, 62, 31);

  // The head of an arrow in the middle of the light.
  const [x, y] = [(app.x + folder.x) / 2, app.y];
  ctx.strokeStyle = "rgba(255, 238, 208, 0.95)";
  ctx.lineWidth = 3.5;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 11);
  ctx.lineTo(x + 6, y);
  ctx.lineTo(x - 5, y + 11);
  ctx.stroke();

  // Plates under Finder's icon labels: Finder writes them black in Light Mode
  // and white in Dark Mode, and this brown gives both at least 4.5:1.
  for (const { x, y } of [app, folder]) {
    ctx.beginPath();
    ctx.roundRect(x - 62, y + 71, 124, 22, 11);
    ctx.fillStyle = "#8b7254";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // The instruction, in both languages. (The window's title bar takes about
  // 28 points off the bottom, so this sits above that.)
  ctx.fillStyle = `rgb(${WORDS})`;
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText("Kurmak için Nobi'yi Applications klasörüne sürükle", w / 2, 324);
  ctx.fillStyle = `rgba(${WORDS}, 0.72)`;
  ctx.font = `400 13.5px ${SANS}`;
  ctx.fillText("Drag Nobi to Applications to install", w / 2, 345);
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
  // The signs of the night, whatever the system of whoever draws this is set to.
  standOn("dark");
  // A canvas asks for no font by itself.
  await Promise.all([`640 29px ${DISPLAY}`, `600 15px ${SANS}`, `400 13px ${SANS}`].map((font) => document.fonts.load(font, "Nobi'yi klasörüne sürükle")));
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
  // The light falls over the page's own words, and is gone before this picture ends.
  halo(head, HEADER.w - 32, 32, 58, 0.42);
  shine(head, HEADER.w - 32, 34, 180, 122, LIGHT, 1);
  head.save();
  head.translate(HEADER.w - 55, 3);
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
