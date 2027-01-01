import { Stage } from "./src/baykus/stage";
import { Studio } from "./src/clay/studio";
import { make, pose, type Pose } from "./src/clay/figure";
import { owl } from "./src/clay/figures/owl";
const q = new URLSearchParams(location.search);
if (!q.has("bare")) { const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 /* UNMASKED_RENDERER */ ? "a card" : was.call(this, k); }; }
const studio = Studio.open()!;
const c = document.getElementById("c") as HTMLCanvasElement;
const t0 = performance.now(); const m = make(owl); const took = performance.now() - t0;
const g = new Stage(); g.ctx = c.getContext("2d")!;
const base = (): Pose => ({ g, aside: 0, lift: 0, spin: 0, flip: 0, lean: 0, heel: 0, sx: 1, sy: 1, faces: 0, yaw: 0, pitch: 0, roll: 0, headDy: 0, arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0, wave: 0, fore: 0 }], eyes: { size: 1, shut: [1, 1], wide: 1, spiral: 0 } });
const SET: [string, Partial<Stage>, Partial<Pose>][] = [
  ["rest", {}, {}], ["turned", { gazeX: 0.5 }, { yaw: 0.55, faces: 0.4 }], ["side", {}, { yaw: -1.3, faces: -1.3 }], ["back", {}, { yaw: Math.PI, faces: Math.PI }],
  ["up", { up: 1, surprise: 1 }, { pitch: -0.35, arms: [{ raise: 1, wave: 0, fore: 0 }, { raise: 1, wave: 0, fore: 0 }] }], ["down, tired", { open: 0.45, down: 0.6, slant: -0.4 }, { pitch: 0.4, roll: 0.12 }], ["stern", { slant: 0.8, open: 0.7, up: 0.5, glow: { color: "#F4505E", a: 1 } }, {}], ["happy", { happy: 1, mouth: 0.7, blush: 1 }, { roll: -0.12, arms: [{ raise: 0.6, wave: 0, fore: 0 }, { raise: 1.1, wave: 0, fore: 0 }] }],
];
const S = Number(q.get("s") ?? 300); const dpr = Number(q.get("d") ?? 1);
const cols = 4;
c.width = cols * S * dpr; c.height = Math.ceil(SET.length / cols) * S * dpr; c.style.width = `${cols * S}px`;
const ctx = c.getContext("2d")!;
ctx.fillStyle = q.get("bg") ?? "#15171c"; ctx.fillRect(0, 0, c.width, c.height);
const t1 = performance.now();
SET.forEach(([name, st, po], i) => {
  Object.assign(g, new Stage(), { ctx, glow: { color: "#DCE6FF", a: 0.3 } }, st);
  const n = Math.round(S * dpr);
  const hex = g.glow.color; const v = [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2) as [number, number, number];
  const lamp = { glow: v, strong: g.glow.a * 1.6, day: 0 };
  studio.begin(n, n, 150, 150, lamp, -4);
  pose(studio, owl as never, { ...base(), ...po }, lamp);
  ctx.drawImage(studio.canvas, 0, 0, n, n, (i % cols) * n, Math.floor(i / cols) * n, n, n);
  ctx.fillStyle = "#888"; ctx.font = `${11 * dpr}px sans-serif`; ctx.fillText(name, (i % cols) * n + 8, Math.floor(i / cols) * n + 16 * dpr);
});
ctx.getImageData(0, 0, 1, 1);
(window as unknown as { done: unknown }).done = { cast: Math.round(took), draw: Math.round(performance.now() - t1), parts: m.parts.map((p) => [p.part.on, p.mesh.data.length / 11, p.mesh.index.length / 3]) };
