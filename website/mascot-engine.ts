// The desktop app's mascot engine for the website: the home page's companion and
// its mascot tile draw the same characters, with the same movements, as the
// island. Built to /mascot-engine.js (see vite.config.ts); without it the pages
// keep the owl drawn in index.html and the mascot tile keeps its picture.

import { mountMascot } from "../src/baykus/embed";
import { drawMascot } from "../src/baykus/mascot";
import { MASCOT_THEMES, type MascotTheme } from "../src/core/mascot-theme";

const themes = (Object.keys(MASCOT_THEMES) as MascotTheme[]).map((id) => ({ id, tr: MASCOT_THEMES[id].tr, en: MASCOT_THEMES[id].en }));

/** A still picture of a mascot's head, `size` CSS pixels across. */
function head(theme: MascotTheme, size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  // Twice the size whatever the screen: a phone's zoom keeps it sharp.
  canvas.width = canvas.height = size * 2;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(2, 2);
    drawMascot(ctx, theme, size / 2, size / 2, size * 0.94, "idle", 0);
  }
  return canvas;
}

const engine = { mount: mountMascot, head, themes };
(window as unknown as { NobiEngine: typeof engine }).NobiEngine = engine;
