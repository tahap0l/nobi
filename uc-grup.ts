// A picture of several of them together, each busy with something.
import { OwlEngine } from "./src/baykus/owl";
import { standOn } from "./src/baykus/ground";
import { make } from "./src/clay/figure";
import { figureOf } from "./src/clay/index";
import type { MascotTheme } from "./src/core/mascot-theme";
const q = new URLSearchParams(location.search);
if (!q.has("bare")) { const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : was.call(this, k); }; }
const day = q.has("day"); standOn(day ? "light" : "dark");
const who = (q.get("who") ?? "owl,fox").split(",").map((w) => w.split(":")) as [MascotTheme, string | undefined][];
const cols = Number(q.get("cols") ?? 4), S = Number(q.get("s") ?? 260), D = 2, rows = Math.ceil(who.length / cols), CW = S * 1.42, CH = S * 1.5;
const c = document.getElementById("c") as HTMLCanvasElement; c.width = cols * CW * D; c.height = rows * CH * D; c.style.width = `${cols * CW}px`; const ctx = c.getContext("2d")!; ctx.scale(D, D);
const g = ctx.createLinearGradient(0, 0, cols * CW, rows * CH); g.addColorStop(0, day ? "#e6ecf8" : "#232b48"); g.addColorStop(1, day ? "#f7ecdf" : "#101219"); ctx.fillStyle = g; ctx.fillRect(0, 0, cols * CW, rows * CH);
const off = document.createElement("canvas").getContext("2d")!;
who.forEach(([w, does], i) => {
  make(figureOf(w)!, q.has("bare") ? 1.9 : 1);
  const e = new OwlEngine(11 + i); e.setSkin(w); e.shadow = 1; e.reducedMotion = false; e.ambientIdle = false; if (q.get("on")) e.setOutfit(q.get("on") as never);
  const run = (s: number) => { for (let k = 0; k < s * 60; k++) { e.update(1 / 60); if (k % 3 === 0 && s < 6) e.draw(off, 60, 90); } };
  const [what, at] = (does ?? "").split("@");
  run(1);
  if (what === "wave") e.wave(); else if (what === "fly") e.flight = 1; else if (what === "walk") e.walk = 1; else if (["happy", "love", "approve"].includes(what)) e.triggerEmote(what as never); else if (["danger", "sleeping", "listening", "thinking"].includes(what)) e.setMood(what as never); else if (what) e.act(what) || console.log("no", what);
  run(Number(at ?? 1));
  ctx.save(); ctx.translate((i % cols) * CW + (CW - S) / 2, Math.floor(i / cols) * CH + S * 0.02); e.draw(ctx, S, S * 1.55); ctx.restore();
});
(window as unknown as { done: unknown }).done = { ok: 1 };
