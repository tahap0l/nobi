import { OwlEngine } from "./src/baykus/owl";
import { inTheRound } from "./src/clay/index";
import { standOn } from "./src/baykus/ground";
import type { MascotTheme } from "./src/core/mascot-theme";
const q = new URLSearchParams(location.search);
if (!q.has("bare")) { const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 /* UNMASKED_RENDERER */ ? "a card" : was.call(this, k); }; }
if (q.has("flat")) inTheRound(false);
const who = (q.get("who") ?? "owl") as MascotTheme;
const [W, H, D] = [Number(q.get("w") ?? 800), Number(q.get("h") ?? 450), Number(q.get("d") ?? 1)];
const day = q.has("day"); standOn(day ? "light" : "dark");
const c = document.getElementById("c") as HTMLCanvasElement; c.width = W * D; c.height = H * D; c.style.width = `${W}px`;
const ctx = c.getContext("2d")!;
const e = new OwlEngine(3); e.setSkin(who); e.shadow = 1; e.reducedMotion = false;
const S = Number(q.get("s") ?? 230); const CH = S * 1.7; const floor = H - 60;
let t = 0, x = W * 0.3, y = 0, vy = 0, vx = 0, spun = 0, cur: [number, number] = [W * 0.6, 80];
const once = new Set<string>(); const at = (s: number, name: string, f: () => void) => { if (t >= s && !once.has(name)) { once.add(name); f(); } };
const during = (a: number, b: number) => t >= a && t < b;
const GO = 91 * (S / 100);
function step(dt: number): void {
  t += dt;
  cur = [W * (0.5 + 0.4 * Math.sin(t * 1.15 + 0.4)), H * (0.32 + 0.22 * Math.sin(t * 1.9 + 1))];
  const walks = during(2.4, 4.9) ? 1 : during(7.2, 9.1) ? -1 : 0;
  e.walk = walks; e.gait = during(7.2, 9.1) ? "run" : "walk";
  const pace = walks * GO * (e.gait === "run" ? 2.1 : 1) * 0.72;
  vx += (pace - vx) * Math.min(1, dt * 7);
  if (!during(13, 14.4)) x += vx * dt;
  x = Math.max(S * 0.55, Math.min(W - S * 0.55, x));
  e.lookX = walks ? walks * 0.4 : Math.max(-1, Math.min(1, (cur[0] - x) / (W * 0.33)));
  e.lookY = walks ? 0 : Math.max(-1, Math.min(1, (floor - S * 0.6 - cur[1]) / (H * 0.45)));
  at(5.2, "wave", () => e.wave());
  at(6.2, "cheer", () => e.triggerEmote("happy"));
  at(9.6, "trick", () => { e.act(q.get("act") ?? "hover"); });
  at(13, "throw", () => { vy = -2.9 * S; });
  if (during(13, 14.6)) { vy += 7 * S * dt; y = Math.min(0, y + vy * dt); x += S * 0.9 * dt * (y < 0 ? 1 : 0); spun = Math.min(1, spun + dt / 0.8); e.tumble = y < 0 ? spun * Math.PI * 2 : 0; if (y === 0 && vy > 0) { at(13.1, "land", () => e.land(1)); vy = 0; } }
  at(15, "danger", () => e.setMood("danger"));
  at(16.8, "ok", () => { e.setMood("idle"); e.triggerEmote("love"); });
  at(19, "sleep", () => e.setMood("sleeping"));
  e.update(dt);
}
function draw(): void {
  ctx.setTransform(D, 0, 0, D, 0, 0);
  const g = ctx.createLinearGradient(0, 0, W, H);
  if (day) { g.addColorStop(0, "#dfe7f6"); g.addColorStop(1, "#f6e9dc"); } else { g.addColorStop(0, "#1b2030"); g.addColorStop(1, "#0f1118"); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = day ? "#ffffffcc" : "#232a3c"; ctx.fillRect(0, floor, W, H - floor); ctx.fillStyle = day ? "#00000014" : "#ffffff14"; ctx.fillRect(0, floor, W, 1);
  ctx.save(); ctx.translate(x - S / 2, floor + y - (CH / 2 + S * 0.525)); e.draw(ctx, S, CH); ctx.restore();
  if (!q.has("nocur")) { ctx.save(); ctx.translate(cur[0], cur[1]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.1); ctx.lineTo(7.2, 19.8); ctx.lineTo(10.2, 18.5); ctx.lineTo(7.3, 12); ctx.lineTo(13, 12); ctx.closePath(); ctx.fillStyle = "#111"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore(); }
}
const api = { step: (n: number, dt = 1 / 30) => { for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) step(dt / 2); draw(); return t; }, bench: (n: number) => { const t0 = performance.now(); for (let i = 0; i < n; i++) { step(1 / 60); draw(); ctx.getImageData(0, 0, 1, 1); } return (performance.now() - t0) / n; } };
Object.assign(window, { film: api }); draw(); (window as unknown as { done: unknown }).done = { ok: 1 };
