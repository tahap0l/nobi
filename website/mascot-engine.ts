// The desktop app's mascots for the website: drawn, moved and coloured by the same code as the island's, and what
// they do on the first page: one holds the lantern (lantern.ts), one sleeps on what was deleted (hoard.ts) and one is
// loose (playground.ts). Built to /mascot-engine.js (see vite.config.ts); without it the pages keep the still
// pictures they came with. mascots.js puts all of it on the page.

import { mountMascot } from "../src/baykus/embed";
import { standOn } from "../src/baykus/ground";
import { drawMascot } from "../src/baykus/mascot";
import { recast } from "../src/baykus/still";
import { MASCOT_THEMES, mascotPalette, type MascotTheme } from "../src/core/mascot-theme";
import { hoard } from "./hoard";
import { lantern } from "./lantern";
import { playground } from "./playground";

const themes = (Object.keys(MASCOT_THEMES) as MascotTheme[]).map((id) => ({ id, tr: MASCOT_THEMES[id].tr, en: MASCOT_THEMES[id].en }));

/** A still picture of a mascot's head, `size` CSS pixels across. */
function head(theme: MascotTheme, size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  // Twice the size whatever the screen: a phone's zoom keeps it sharp.
  canvas.width = canvas.height = size * 2;
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const paint = () => {
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, size, size);
      drawMascot(ctx, theme, size / 2, size / 2, size * 0.94, "idle", 0);
    };
    paint();
    recast(canvas, paint);
  }
  return canvas;
}

/** The colours of the page in a mascot's light, by night or by day; the mascots' own signs follow. */
function dress(theme: MascotTheme, tone: "day" | "night"): Record<string, string> {
  standOn(tone === "day" ? "light" : "dark");
  return mascotPalette(theme, tone);
}

const engine = { mount: mountMascot, head, themes, dress, palette: mascotPalette, lantern, hoard, playground };
(window as unknown as { NobiEngine: typeof engine }).NobiEngine = engine;
