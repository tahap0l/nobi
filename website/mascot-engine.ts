// The desktop app's mascots for the website: drawn, moved, coloured and voiced
// by the same code as the island's. Built to /mascot-engine.js (see
// vite.config.ts); without it the pages keep the still pictures they came with.

import { mountMascot } from "../src/baykus/embed";
import { standOn } from "../src/baykus/ground";
import { drawMascot } from "../src/baykus/mascot";
import { MASCOT_THEMES, mascotPalette, type MascotTheme } from "../src/core/mascot-theme";
import { Sound, type SoundName } from "../src/core/sound";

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

/** Says one of the island's cues in a mascot's own voice. Only ever after a click. */
function say(theme: MascotTheme, cue: SoundName): void {
  Sound.setVoice(theme);
  Sound.preview(cue);
}

/** The colours of the page in a mascot's light, by night or by day; the mascots' own signs follow. */
function dress(theme: MascotTheme, tone: "day" | "night"): Record<string, string> {
  standOn(tone === "day" ? "light" : "dark");
  return mascotPalette(theme, tone);
}

const engine = { mount: mountMascot, head, themes, dress, say };
(window as unknown as { NobiEngine: typeof engine }).NobiEngine = engine;
