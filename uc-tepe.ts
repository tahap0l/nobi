// How high everybody reaches with each hat, in units over the middle, calm: the desktop's window ends at 81.
import { OwlEngine } from "./src/baykus/owl";
import { make } from "./src/clay/figure";
import { figureOf, inTheRound } from "./src/clay/index";
import { MASCOT_THEMES } from "./src/core/mascot-theme";
import { OUTFITS } from "./src/core/outfit";
const q = new URLSearchParams(location.search);
inTheRound(!q.has("flat"));
const B = 96, H = 260, M = H / 2;
const c = document.createElement("canvas"); c.width = 200; c.height = H; const ctx = c.getContext("2d", { willReadFrequently: true })!;
const out: Record<string, number[]> = {};
const names = (q.get("who")?.split(",") ?? Object.keys(MASCOT_THEMES)) as readonly (keyof typeof MASCOT_THEMES)[];
for (const w of names) {
  if (!q.has("flat")) make(figureOf(w)!, 1.9);
  out[w] = [null, ...OUTFITS].map((o) => {
    const e = new OwlEngine(5); e.setSkin(w); e.setOutfit(o); e.ambientIdle = false; e.reducedMotion = false;
    let top = 999;
    for (let k = 0; k < 150; k++) {
      e.update(1 / 30);
      if (k < 30 || k % 12) continue;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 200, H); ctx.translate((200 - B) / 2, 0); e.draw(ctx, B, H);
      const d = ctx.getImageData(0, 0, 200, H).data; let y = 0;
      for (; y < H; y++) { let n = 0; for (let x = 0; x < 200; x++) if (d[4 * (y * 200 + x) + 3] > 100) n++; if (n > 0) break; }
      top = Math.min(top, y);
    }
    return Math.round(((M - top) * 100) / B);
  });
}
(window as unknown as { done: unknown }).done = { cols: ["none", ...OUTFITS], out };
