// What a frame costs in this very browser: ?flat, ?full (the fine figure).
import { OwlEngine } from "./src/baykus/owl";
import { figureOf, inTheRound, lit } from "./src/clay/index";
import { make } from "./src/clay/figure";
const q = new URLSearchParams(location.search);
const who = (q.get("who") ?? "owl") as "owl";
inTheRound(!q.has("flat"));
const c = document.getElementById("c") as HTMLCanvasElement; c.width = 248; c.height = 312;
const ctx = c.getContext("2d", { willReadFrequently: q.has("cpu") })!;
const studio = lit();
if (studio) make(figureOf(who)!, studio.bare ? 1.9 : 1);
const e = new OwlEngine(5); e.setSkin(who); e.shadow = 1;
const gl = studio?.canvas.getContext("webgl");
const info = gl?.getExtension("WEBGL_debug_renderer_info"); const named = gl && String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) + " " + navigator.platform;
const px = new Uint8Array(4);
const mean = (n: number, f: () => void) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return Math.round(((performance.now() - t) / n) * 100) / 100; };
const draw = () => { e.update(1 / 24); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 248, 312); ctx.translate(76, 40); e.draw(ctx, 96, 150); };
for (let i = 0; i < 20; i++) draw();
const r: Record<string, unknown> = { named, aa: gl?.getContextAttributes()?.antialias, larger: studio?.larger, bare: studio?.bare ?? null, size: studio ? [studio.canvas.width, studio.canvas.height] : null };
r.update = mean(60, () => e.update(1 / 24));
r.js = mean(60, draw);
r.read1 = mean(60, () => { draw(); ctx.getImageData(0, 0, 1, 1); });
r.readAll = mean(60, () => { draw(); ctx.getImageData(0, 0, 248, 312); });
if (gl) r.glOnly = mean(60, () => { draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); });
// And as the page has it: a frame every 42 ms, for the processor time of the whole.
document.title = "DONE " + JSON.stringify(r);
(window as unknown as { done: unknown }).done = r;
if (q.has("run")) { let last = 0; const go = (now: number) => { requestAnimationFrame(go); if (now - last < 41) return; last = now; draw(); }; requestAnimationFrame(go); }
