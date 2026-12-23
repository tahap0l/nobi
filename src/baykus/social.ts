// The website's link preview (website/public/social.jpg, 1200 × 630): the owl
// holds the lantern, and its light falls on the words, as at the top of the
// website. `node scripts/screenshots.mjs social` takes the picture of
// `?demo=social&tone=night`. Nothing here runs in the app itself.

import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import icon from "../../src-tauri/icons/128x128@2x.png";
import { h } from "../ui/dom";
import { drawMascot } from "./mascot";
import { OwlEngine } from "./owl";

const W = 1200;
const H = 630;
/** Where the light comes from. */
const EYES = { x: 236, y: 308 };

/** The owl, wide awake and looking at the words. */
function owl(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  canvas.style.cssText = "position:absolute;inset:0";
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  const engine = new OwlEngine(7);
  engine.reducedMotion = false;
  engine.ambient = false;
  engine.setSkin("owl");
  for (let i = 0; i < 240; i++) engine.update(1 / 60);
  engine.pose({ open: 1.15, eye: 1.08, pupil: 1.1, tuft: 0.3, gazeX: 0.8 });
  const size = 330;
  ctx.translate(EYES.x - size / 2, 116);
  engine.draw(ctx, size, size * 1.64);
  return canvas;
}

/** Every mascot's face, in two rows as wide as the words above them. */
function faces(): HTMLCanvasElement {
  const themes = Object.keys(MASCOT_THEMES) as MascotTheme[];
  const across = Math.ceil(themes.length / 2);
  const step = Math.min(56, Math.floor(630 / across));
  const canvas = document.createElement("canvas");
  canvas.width = across * step;
  canvas.height = 2 * step + 8;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    themes.forEach((theme, i) => {
      drawMascot(ctx, theme, ((i % across) + 0.5) * step, (Math.floor(i / across) + 0.5) * step + 6, step * 0.84, "idle", 0);
    });
  }
  return canvas;
}

export function renderSocial(): void {
  const light = (much: number) => `rgba(var(--accent-rgb), ${much})`;
  const cone = "conic-gradient(from -34deg, transparent 0, #000 14deg, #000 54deg, transparent 68deg)";
  const beam = h("div", {
    style:
      `position:absolute;left:${EYES.x - 1150}px;top:${EYES.y - 1150}px;width:2300px;height:2300px;transform:rotate(90deg);` +
      `background:radial-gradient(closest-side, ${light(0.72)}, ${light(0.52)} 6%, ${light(0.3)} 13%, ${light(0.22)} 28%, ${light(0.13)} 52%, ${light(0.04)} 78%, transparent 96%);` +
      `-webkit-mask-image:${cone};mask-image:${cone}`,
  });
  const halo = h("div", {
    style: `position:absolute;left:${EYES.x - 330}px;top:${EYES.y - 330}px;width:660px;height:660px;background:radial-gradient(closest-side, ${light(0.34)}, ${light(0.1)} 50%, transparent)`,
  });
  const words = h(
    "div",
    { style: "position:absolute;left:470px;top:150px" },
    h("div", {
      style: "white-space:pre;font:500 81px/1.04 var(--display);letter-spacing:-.04em",
      text: "Yapay zekâ\nkod yazsın.\nSon karar sende.",
    }),
    h("div", { text: "Let AI write the code. You make the call.", style: "margin-top:26px;color:var(--text-2);font:400 29px/1.3 var(--sans)" }),
  );
  const row = faces();
  row.style.cssText = "position:absolute;left:464px;bottom:22px";
  const brand = h(
    "div",
    { style: "position:absolute;left:470px;top:50px;display:flex;align-items:center;gap:16px;font:600 38px/1 var(--display);letter-spacing:-.03em" },
    h("img", { src: icon, alt: "", width: 58, height: 58 }),
    h("span", { text: "Nobi" }),
  );
  document.body.append(
    h("div", { style: `position:fixed;left:0;top:0;width:${W}px;height:${H}px;z-index:9999;overflow:hidden;background:var(--bg);color:var(--text)` }, halo, beam, owl(), brand, words, row),
  );
}
