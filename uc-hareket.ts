// A strip of pictures for every trick: what it looks like on its way.
import { OwlEngine } from "./src/baykus/owl";
import { standOn } from "./src/baykus/ground";
import type { MascotTheme } from "./src/core/mascot-theme";
const q = new URLSearchParams(location.search);
{ const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : was.call(this, k); }; }
const who = (q.get("who") ?? "owl") as MascotTheme; standOn("dark");
const acts = (q.get("acts") ?? "somersault,pirouette,shoulder,sits,glide,cartwheel,below,shimmy,turns to,hips,bows").split(",");
const N = Number(q.get("n") ?? 10); const S = Number(q.get("s") ?? 120);
const c = document.getElementById("c") as HTMLCanvasElement; c.width = N * S; c.height = acts.length * S * 1.25; const ctx = c.getContext("2d")!;
ctx.fillStyle = "#15171c"; ctx.fillRect(0, 0, c.width, c.height);
const DUR: Record<string, number> = { somersault: 3, pirouette: 4, shoulder: 4.6, sits: 8.4, glide: 4.4, cartwheel: 2.6, below: 2.8, shimmy: 1.9, "turns to": 3.1, hips: 2.9, bows: 2.1 };
acts.forEach((act, j) => {
  const e = new OwlEngine(4); e.setSkin(who); e.reducedMotion = false; e.ambientIdle = false; e.shadow = 1; for (let i = 0; i < 60; i++) e.update(1 / 60);
  const ok = e.act(act); const dur = DUR[act] ?? 3;
  for (let i = 0; i < N; i++) { ctx.save(); ctx.translate(i * S + S * 0.14, j * S * 1.25); e.draw(ctx, S * 0.72, S * 1.25); ctx.restore(); for (let k = 0; k < Math.round((dur * 60) / N); k++) e.update(1 / 60); }
  ctx.fillStyle = ok ? "#9aa" : "#f66"; ctx.font = "11px sans-serif"; ctx.fillText(act, 6, j * S * 1.25 + 14);
});
(window as unknown as { done: unknown }).done = { ok: 1 };
