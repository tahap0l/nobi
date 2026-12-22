// The website's link preview (website/public/social.jpg, 1200 × 630): the owl
// before the rising moon, the island above it with a CRITICAL request, and the
// words. `node scripts/screenshots.mjs social` takes the picture of
// `?demo=social`. Nothing here runs in the app itself.

import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import icon from "../../src-tauri/icons/128x128@2x.png";
import { h } from "../ui/dom";
import { drawMascot } from "./mascot";
import { linear, moon, moonlit, radial, sky, stars } from "./night";
import { OwlEngine } from "./owl";

const W = 1200;
const H = 630;
/** The moon, half risen from the lower edge. */
const MOON = { x: 878, y: 548, r: 236 };

/** The owl, wide awake and with an eye on the island. */
function owl(ctx: CanvasRenderingContext2D): void {
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  engine.pose({ open: 1.2, eye: 1.12, pupil: 1.12, tuft: 0.4, gazeY: 0.8 });
  const size = 312;
  ctx.translate(MOON.x - size / 2, 292);
  engine.draw(ctx, size, size * 1.64);
}

function scene(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = "position:absolute;inset:0";
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  sky(ctx, W, H);
  stars(ctx, [
    [38, 40, 1.4, 0.8], [330, 34, 1.1, 0.6], [470, 92, 1.6, 0.9], [548, 300, 1, 0.5], [500, 430, 1.4, 0.7], [610, 392, 1.2, 0.8], [596, 560, 1, 0.5],
    [1150, 420, 1.6, 0.9], [1172, 540, 1.1, 0.6], [1110, 372, 1, 0.5], [30, 330, 1.1, 0.5], [24, 590, 1.2, 0.5], [420, 604, 1, 0.45], [250, 140, 0.9, 0.4],
  ]);
  moon(ctx, MOON.x, MOON.y, MOON.r);
  moonlit(ctx, MOON.r, owl);
  // Night gathers at its feet, and behind the words.
  ctx.fillStyle = linear(ctx, 0, H - 170, 0, H, [[0, "rgba(16, 8, 41, 0)"], [0.45, "rgba(16, 8, 41, 0.12)"], [1, "rgba(16, 8, 41, 0.62)"]]);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = radial(ctx, 250, 330, 40, 470, [[0, "rgba(16, 8, 41, 0.42)"], [1, "rgba(16, 8, 41, 0)"]]);
  ctx.fillRect(0, 0, W, H);
  return canvas;
}

/** Every mascot's face in a row. */
function faces(): HTMLCanvasElement {
  const themes = Object.keys(MASCOT_THEMES) as MascotTheme[];
  const step = 36;
  const canvas = document.createElement("canvas");
  canvas.width = themes.length * step;
  canvas.height = 44;
  const ctx = canvas.getContext("2d");
  if (ctx) themes.forEach((theme, i) => drawMascot(ctx, theme, (i + 0.5) * step, 22, 31, "idle", 0));
  return canvas;
}

export function renderSocial(): void {
  const chip = (text: string) =>
    h("span", {
      text,
      style:
        "padding:8px 15px;border:1px solid rgba(214,203,255,.32);border-radius:999px;background:rgba(16,8,41,.38);" +
        "color:#f1edff;font-size:17px;font-weight:600;letter-spacing:-.005em",
    });
  const headline = (text: string, style: string) => h("div", { text, style: `font-size:58px;font-weight:750;line-height:1.08;letter-spacing:-.03em;${style}` });
  const words = h(
    "div",
    { style: "position:absolute;left:60px;top:48px;width:500px;color:#fff" },
    h(
      "div",
      { style: "display:flex;align-items:center;gap:18px" },
      h("img", { src: icon, alt: "", width: 78, height: 78 }),
      h(
        "div",
        {},
        h("div", { text: "Nobi", style: "font-size:40px;font-weight:750;line-height:1.05;letter-spacing:-.03em" }),
        h("div", { text: "AI agent guard", style: "margin-top:4px;color:#cfc4ff;font-size:19px" }),
      ),
    ),
    headline("Yapay zekâ", "margin-top:34px"),
    headline("kod yazsın.", ""),
    headline(
      "Son karar sende.",
      "width:max-content;padding-bottom:6px;background:linear-gradient(100deg,#78e5e2,#c9b8ff 55%,#f7c0ff);-webkit-background-clip:text;background-clip:text;color:transparent",
    ),
    h("div", { text: "Let AI write the code. You make the call.", style: "margin-top:10px;color:#e2dcf8;font-size:22px" }),
    h(
      "div",
      { style: "display:flex;flex-wrap:wrap;gap:10px;margin-top:22px" },
      chip("Claude Code · Codex · Cursor"),
      chip("17 languages"),
      chip("Windows · macOS · Linux"),
      chip("MIT"),
    ),
  );
  const row = faces();
  row.style.cssText = "position:absolute;left:58px;bottom:24px";
  const page = h("div", {
    style: `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:9999;overflow:hidden;font-family:"Segoe UI Variable Display","Segoe UI",Inter,system-ui,sans-serif`,
  });
  page.append(
    scene(),
    // The island hangs from the upper edge, as on the screen.
    h("iframe", { src: "/?demo=critical&still=1&bg=none&lang=tr&theme=owl", style: "position:absolute;left:518px;top:0;width:720px;height:460px;border:0" }),
    words,
    row,
  );
  document.body.append(page);
}
