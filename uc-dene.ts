// A sheet with one figure on it from all sides, in its moods and in its sizes, beside the flat one it was made after.
import { OwlEngine } from "./src/baykus/owl";
import { standOn } from "./src/baykus/ground";
import { Stage } from "./src/baykus/stage";
import { inTheRound, lit, figureOf } from "./src/clay/index";
import { make, pose, type Pose } from "./src/clay/figure";
import type { MascotTheme } from "./src/core/mascot-theme";
const q = new URLSearchParams(location.search);
if (!q.has("bare")) { const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : was.call(this, k); }; }
const who = (q.get("who") ?? "owl") as MascotTheme;
const day = q.has("day"); standOn(day ? "light" : "dark");
const c = document.getElementById("c") as HTMLCanvasElement;
const S = Number(q.get("s") ?? 260); const cols = 5;
const W = cols * S, H = 3 * S + 130; c.width = W; c.height = H;
const ctx = c.getContext("2d")!;
const fig = figureOf(who)!; const studio = lit()!;
const t0 = performance.now(); const cast = make(fig, studio.bare ? 1.9 : 1); const took = Math.round(performance.now() - t0);
ctx.fillStyle = day ? "#eef1f7" : "#15171c"; ctx.fillRect(0, 0, W, H);
const say = (x: number, y: number, t: string) => { ctx.fillStyle = day ? "#777" : "#888"; ctx.font = "11px sans-serif"; ctx.fillText(t, x + 8, y + 15); };
const engine = (f: (e: OwlEngine) => void, secs = 2.5, flat = false, look: [number, number] = [0, 0]) => { const e = new OwlEngine(5); e.setSkin(who); e.ambient = true; e.ambientIdle = false; e.reducedMotion = false; e.lookX = look[0]; e.lookY = look[1]; f(e); for (let i = 0; i < secs * 60; i++) e.update(1 / 60); return (x: number, y: number) => { inTheRound(!flat); ctx.save(); ctx.translate(x + S * 0.17, y); e.draw(ctx, S * 0.66, S); ctx.restore(); inTheRound(true); }; };
const still = (po: Partial<Pose>, st: Partial<Stage> = {}) => (x: number, y: number) => {
  const g = Object.assign(new Stage(), { ctx, glow: { color: "#DCE6FF", a: 0.3 } }, st);
  const n = S; const lamp = { glow: [0.72, 0.79, 1] as const, strong: 0.48, day: day ? 1 : 0 };
  studio.begin(n, n, 152, 152, lamp, 0);
  const P = { g, aside: 0, lift: 0, spin: 0, flip: 0, lean: 0, heel: 0, sx: 1, sy: 1, dip: 0, sit: 0, dangle: 0, beat: 0, faces: 0, yaw: 0, pitch: 0, roll: 0, headDy: 0, arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0, wave: 0, fore: 0 }], eyes: { size: 1, shut: [1, 1], wide: 1, spiral: 0 }, accent: null, swings: null, tint: [0, 0, 0, 0] as const, ...po } as Pose;
  studio.shadows(() => pose(studio, fig, P, cast)); pose(studio, fig, P, cast);
  ctx.drawImage(studio.canvas, 0, 0, n, n, x, y, n, n);
};
const cells: [string, (x: number, y: number) => void][] = [
  ["flat, as it was", engine(() => {}, 1, true)], ["front", still({})], ["three quarters", still({ yaw: 0.7, faces: 0.7 })], ["side", still({ yaw: -1.5, faces: -1.5 })], ["back", still({ yaw: Math.PI, faces: Math.PI })],
  ["happy", engine((e) => { e.triggerEmote("happy"); }, 0.9)], ["talks", engine((e) => { e.setMood("listening"); e.say("tell" as never, 4); }, 1.3)], ["danger", engine((e) => e.setMood("danger"), 2)], ["asleep", engine((e) => e.setMood("sleeping"), 4)], ["walks", engine((e) => { e.walk = 1; e.shadow = 1; }, 1.37)],
  ["flies", engine((e) => { e.flight = 1; }, 1)], ["looks up, left", engine(() => {}, 2, false, [-1, 1])], ["love, collar", engine((e) => { e.accent = "#3B9EFF"; e.triggerEmote("love"); }, 0.8)], ["works", engine((e) => { e.setMood("working"); e.setActivity("write"); }, 3)], ["arms to the front", still({ arms: [{ raise: 0.1, wave: 0, fore: 0.85 }, { raise: 0.1, wave: 0, fore: 0.85 }], yaw: -0.35, faces: -0.35 }, { mouth: 0.8 })],
];
cells.forEach(([name, f], i) => { const [x, y] = [(i % cols) * S, Math.floor(i / cols) * S]; f(x, y); say(x, y, name); });
// As large as it is on the desktop, in the island, in a row and in the pill.
make(fig, 1.8); let x = 20; const y = 3 * S;
for (const [n, bust] of [[108, false], [72, false], [56, true], [36, true], [24, true], [18, true]] as const) for (const mood of ["idle", "danger"] as const) { const e = new OwlEngine(5); e.setSkin(who); e.reducedMotion = false; e.ambientIdle = false; e.setMood(mood); for (let i = 0; i < 100; i++) e.update(1 / 60); ctx.save(); ctx.translate(x, y + 5); if (bust) e.drawBust(ctx, n / 2, 60, n); else e.draw(ctx, n, n * 1.1); ctx.restore(); x += n + 14; }
(window as unknown as { done: unknown }).done = { cast: took, corners: cast.parts.concat(cast.clear).reduce((n, p) => n + p.mesh.data.length / 11, 0), faces: cast.parts.concat(cast.clear).reduce((n, p) => n + p.mesh.index.length / 3, 0) };
