// Several of them on one floor, each with a list of what it does when.
import { OwlEngine } from "./src/baykus/owl";
import { standOn } from "./src/baykus/ground";
import type { MascotTheme } from "./src/core/mascot-theme";
const q = new URLSearchParams(location.search);
{ const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : was.call(this, k); }; }
standOn("dark");
const [W, H] = [1280, 720]; const c = document.getElementById("c") as HTMLCanvasElement; c.width = W; c.height = H; const ctx = c.getContext("2d")!;
const S = Number(q.get("s") ?? 380), CH = S * 1.75, floor = H - 60, GO = 91 * (S / 100) * 0.72;
type Act = [at: number, what: string | ((a: Actor) => void)];
interface Actor { e: OwlEngine; x: number; vx: number; to: number | null; run: boolean; acts: Act[]; done: number; look: number | null }
const who = (q.get("who") ?? "fox,owl").split(",") as MascotTheme[];
const go = (to: number, run = false) => (a: Actor) => { a.to = to; a.run = run; };
const em = (n: string) => (a: Actor) => a.e.triggerEmote(n as never);
const SCRIPT: Act[][] = [
  [[0.2, go(0.26)], [3.2, "somersault"], [6.3, "pirouette"], [11, "shoulder"], [16.2, go(0.48, true)], [17.9, "cartwheel"], [20.6, go(0.26)], [23.2, "hips"], [26.4, "bows"], [28.7, (a) => a.e.wave()]],
  [[0.2, go(0.76)], [3.6, em("happy")], [5.4, "glide"], [11.2, "sits"], [19.7, em("love")], [21.4, "somersault"], [25, "shimmy"], [27.2, "bows"], [29.2, (a) => a.e.wave()]],
];
const cast: Actor[] = who.map((w, i) => { const e = new OwlEngine(3 + i); e.setSkin(w); e.shadow = 1; e.reducedMotion = false; e.ambientIdle = false; return { e, x: i ? W + S * 0.4 : -S * 0.4, vx: 0, to: null, run: false, acts: SCRIPT[i % 2], done: 0, look: null }; });
let t = 0;
function step(dt: number): void {
  t += dt;
  cast.forEach((a, i) => {
    while (a.done < a.acts.length && a.acts[a.done][0] <= t) { const what = a.acts[a.done++][1]; if (typeof what === "string") { if (!a.e.act(what)) console.log("no", what, t); } else what(a); }
    const left = a.to === null ? 0 : a.to * W - a.x; const way = Math.abs(left) < 6 ? 0 : Math.sign(left);
    if (!way) a.to = null;
    a.e.walk = way as never; a.e.gait = a.run ? "run" : "walk";
    a.vx += (way * GO * (a.run ? 2.1 : 1) * Math.min(1, Math.abs(left) / 40 + 0.25) - a.vx) * Math.min(1, dt * 7); a.x += a.vx * dt;
    const other = cast[1 - i]; a.e.lookX = way ? way * 0.4 : other ? Math.sign(other.x - a.x) * 0.55 : 0; a.e.lookY = 0;
    a.e.update(dt);
  });
}
function draw(): void {
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#202844"); g.addColorStop(1, "#0f1118"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#232a3c"; ctx.fillRect(0, floor - 6, W, H); ctx.fillStyle = "#ffffff14"; ctx.fillRect(0, floor - 6, W, 1);
  for (const a of cast) { ctx.save(); ctx.translate(a.x - S / 2, floor - (CH / 2 + S * 0.525)); a.e.draw(ctx, S, CH); ctx.restore(); }
}
Object.assign(window, { film: { step: (n: number) => { for (let i = 0; i < n; i++) { step(1 / 60); step(1 / 60); } draw(); return t; } } }); draw(); (window as unknown as { done: unknown }).done = { ok: 1 };
