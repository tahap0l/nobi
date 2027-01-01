// The film of what is new: everybody, the six newcomers, and what the mascot does for its user.
import { standOn } from "./src/baykus/ground";
import { OwlEngine } from "./src/baykus/owl";
import { make } from "./src/clay/figure";
import { figureOf } from "./src/clay/index";
import { MASCOT_THEMES, type MascotTheme } from "./src/core/mascot-theme";
const was = WebGLRenderingContext.prototype.getParameter;
WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : k === 0x846e ? new Float32Array([1, 1]) : was.call(this, k); };
standOn("light");
const [W, H] = [1280, 720];
const c = document.getElementById("c") as HTMLCanvasElement; c.width = W; c.height = H;
const ctx = c.getContext("2d")!;
const FONT = '"Onest Variable", "Onest", system-ui, sans-serif';
const ease = (v: number) => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x); };
const seg = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

class Actor {
  e: OwlEngine; x: number; y: number; S: number;
  constructor(who: MascotTheme, x: number, y: number, S: number, seed = 5) {
    make(figureOf(who)!, S < 140 ? 1.8 : 1);
    this.e = new OwlEngine(seed); this.e.setSkin(who); this.e.shadow = 1; this.e.reducedMotion = false; this.e.ambientIdle = false;
    [this.x, this.y, this.S] = [x, y, S];
    for (let i = 0; i < 60; i++) this.e.update(1 / 60);
  }
  /** Its feet at x, y. */
  draw() { const { S } = this, CH = S * 1.7; ctx.save(); ctx.translate(this.x - S / 2, this.y - (CH / 2 + S * 0.52)); this.e.draw(ctx, S, CH); ctx.restore(); }
}
interface Scene { secs: number; says: string; make(): { step(t: number, dt: number): void; draw(t: number): void } }

function ground(a: string, b: string) { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
function box(x: number, y: number, w: number, h: number, r: number, fill: string, shadow = 0) { ctx.save(); if (shadow) { ctx.shadowColor = "rgba(30,40,80,.22)"; ctx.shadowBlur = shadow; ctx.shadowOffsetY = shadow / 3; } ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); ctx.restore(); }
function text(s: string, x: number, y: number, size: number, color: string, weight = 500, font = FONT, align: CanvasTextAlign = "left") { ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillStyle = color; ctx.fillText(s, x, y); }
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", monospace';
function win(x: number, y: number, w: number, h: number, title: string, lines: [string, string][], front: boolean) {
  box(x, y, w, h, 14, "#1d2130", front ? 44 : 20); box(x, y, w, 38, 14, front ? "#323950" : "#262b3c"); ctx.fillStyle = front ? "#323950" : "#262b3c"; ctx.fillRect(x, y + 20, w, 18);
  ["#ff6159", "#ffbd2e", "#28c941"].forEach((k, i) => { ctx.beginPath(); ctx.arc(x + 20 + 20 * i, y + 19, 5.5, 0, 7); ctx.fillStyle = front ? k : "#4a5166"; ctx.fill(); });
  text(title, x + w / 2, y + 19, 14, "#c9d0e4", 500, FONT, "center");
  lines.forEach(([s, k], i) => text(s, x + 20, y + 64 + 27 * i, 16, k, 400, MONO));
}
function bubble(x: number, y: number, title: string, say: string, press: string[], k: number) {
  if (k <= 0) return; ctx.save(); ctx.globalAlpha = ease(k); ctx.translate(0, 14 * (1 - ease(k)));
  ctx.font = `500 19px ${FONT}`; const w = Math.max(ctx.measureText(say).width, 210) + 44, h = (title ? 30 : 4) + 44 + (press.length ? 52 : 8);
  box(x - w / 2, y - h, w, h, 24, "#ffffff", 36); ctx.beginPath(); ctx.moveTo(x - 11, y - 1); ctx.lineTo(x, y + 12); ctx.lineTo(x + 11, y - 1); ctx.fillStyle = "#fff"; ctx.fill();
  let at = y - h + 26; if (title) { text(title, x - w / 2 + 22, at, 15, "#7a8194", 500); at += 30; } text(say, x - w / 2 + 22, at, 19, "#141824", 600);
  let px = x - w / 2 + 20; press.forEach((p, i) => { ctx.font = `600 15px ${FONT}`; const pw = ctx.measureText(p).width + 30; box(px, at + 22, pw, 34, 17, i ? "#eff1f6" : "#161a27"); text(p, px + pw / 2, at + 39.5, 15, i ? "#141824" : "#fff", 600, FONT, "center"); px += pw + 8; });
  ctx.restore();
}
function pointer(x: number, y: number) { ctx.save(); ctx.translate(x, y); ctx.scale(1.35, 1.35); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 17); ctx.lineTo(4.3, 13.1); ctx.lineTo(7.2, 19.8); ctx.lineTo(10.2, 18.5); ctx.lineTo(7.3, 12); ctx.lineTo(13, 12); ctx.closePath(); ctx.fillStyle = "#111"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.4; ctx.fill(); ctx.stroke(); ctx.restore(); }
const once = () => { const did = new Set<string>(); return (is: boolean, name: string, f: () => void) => { if (is && !did.has(name)) { did.add(name); f(); } }; };
const desk = () => { ground("#c9d6f2", "#f0dfd2"); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(W * 0.75, H * 1.05, 700, 260, 0, 0, 7); ctx.fill(); };

const ALL = Object.keys(MASCOT_THEMES) as MascotTheme[];
const trio = (who: [MascotTheme, string, string][]): Scene["make"] => () => {
  const all = who.map(([w], i) => new Actor(w, W * (0.19 + 0.31 * i), 520, 290, 3 + i)); const at = once();
  return {
    step(t, dt) { all.forEach((a, i) => { at(t > 0.35 + 0.25 * i, `a${i}`, () => void a.e.act(who[i][1])); a.e.lookX = 0.5 * Math.sin(t + i); a.e.update(dt); }); },
    draw() { ground("#dfe7f8", "#f8e7d8"); all.forEach((a, i) => { a.draw(); text(who[i][2], a.x, 576, 26, "#1b2030", 650, FONT, "center"); }); },
  };
};
const FLOOR = 604;
const SCENES: Scene[] = [
  { secs: 5, says: "36 maskot, hepsi üç boyutlu", make: () => {
    const all = ALL.map((w, i) => new Actor(w, 71 + 142 * (i % 9), 150 + 150 * Math.floor(i / 9), 106, 11 + i)); const at = once();
    const does = ["happy", "love", "approve"] as const;
    return { step(t, dt) { all.forEach((a, i) => { at(t > 0.5 + 0.07 * ((i * 7) % 36), `w${i}`, () => (i % 3 ? a.e.triggerEmote(does[i % 3]) : a.e.wave())); a.e.lookX = Math.sin(1.4 * t + a.x / 300); a.e.update(dt); }); }, draw() { ground("#222a46", "#12141d"); all.forEach((a) => a.draw()); } };
  } },
  { secs: 6.2, says: "Altı yeni maskot", make: trio([["hedgehog", "ball", "Kirpi"], ["seal", "beachball", "Akdeniz foku"], ["bee", "honey", "Arı"]]) },
  { secs: 6.2, says: "Her birinin kendi numarası var", make: trio([["lokum", "dice", "Lokum"], ["balloon", "sunrise", "Kapadokya balonu"], ["simit", "spindle", "Simit"]]) },
  { secs: 8, says: "Cevap bekleyen pencereye gidip tıklatır", make: () => {
    const a = new Actor("owl", 1060, FLOOR, 200); const at = once(); const [X, Y] = [330, 282];
    return {
      step(t, dt) {
        const k = ease(seg(t, 1.9, 3.5)); a.x = lerp(1060, X, k); a.y = lerp(FLOOR, Y, k) - 130 * Math.sin(Math.PI * k);
        a.e.flight += ((k > 0 && k < 1 ? 1 : 0) - a.e.flight) * Math.min(1, dt * 9); a.e.lookX = k < 1 ? -0.8 : 0.2; a.e.lookY = 0;
        at(t > 1, "q", () => a.e.setMood("question")); at(t > 3.5, "l", () => { a.e.setMood("idle"); a.e.land(0.6); }); at(t > 4.1, "k", () => a.e.knock()); at(t > 6, "k2", () => a.e.knock());
        a.e.update(dt);
      },
      draw(t) {
        desk(); win(620, 130, 470, 270, "editör", [["export function login() {", "#9ecbff"], ["  return session;", "#c9d0e4"], ["}", "#9ecbff"]], t < 7);
        win(90, 282, 480, 250, "shop-web", [["● Giriş testini düzelttim.", "#c9d0e4"], ...(t > 0.8 ? [["Testleri de güncelleyeyim mi?", "#ffc46b"] as [string, string]] : [])], t >= 7); a.draw();
        const m = ease(seg(t, 5.6, 6.7)); pointer(lerp(900, X + 10, m), lerp(560, Y - 70, m));
      },
    };
  } },
  { secs: 7, says: "Uzun iş bitince sonucu mühürlü mektupla getirir", make: () => {
    const a = new Actor("fox", 1180, FLOOR, 250); const at = once(); a.e.setLetter("verified");
    return {
      step(t, dt) { const go = t > 0.2 && t < 3; a.e.walk += ((go ? -1 : 0) - a.e.walk) * Math.min(1, dt * 7); a.x += a.e.walk * 91 * 2.5 * 0.9 * dt; a.e.lookX = go ? -0.4 : 0; at(t > 3.5, "h", () => a.e.triggerEmote("happy")); at(t > 5.1, "g", () => a.e.setLetter(null)); a.e.update(dt); },
      draw(t) { desk(); win(90, 110, 520, 300, "rapor", [["Yılbaşı raporu", "#c9d0e4"], ["Bu ay üç sürüm çıktı.", "#c9d0e4"]], true); a.draw(); bubble(a.x + 20, a.y - 250, "shop-web", "Ödeme testlerini düzelttim.", ["Göster"], seg(t, 4.9, 5.3)); const m = ease(seg(t, 3.8, 4.8)); pointer(lerp(420, a.x + 30, m), lerp(330, FLOOR - 110, m)); },
    };
  } },
  { secs: 7.6, says: "Anlamadığın şeyin üstüne bırak, sorsun", make: () => {
    const a = new Actor("vancat", 1040, FLOOR, 210); const at = once(); const [X, Y] = [470, 462];
    return {
      step(t, dt) { const k = ease(seg(t, 1, 2.8)); a.x = lerp(1040, X, k); a.y = lerp(FLOOR, Y, k) - 60 * Math.sin(Math.PI * k); const held = t > 0.9 && t < 5; a.e.flight += ((held && t < 3 ? 0.7 : 0) - a.e.flight) * Math.min(1, dt * 9); at(t > 3.2, "s", () => (a.e.stoops = true)); at(t > 6.9, "u", () => (a.e.stoops = false)); a.e.lookX = k < 1 ? -0.5 : -0.2; a.e.update(dt); },
      draw(t) { desk(); win(90, 210, 760, 330, "terminal", [["$ npm run dev", "#c9d0e4"], ["Error: listen EADDRINUSE: address already", "#ff8d85"], ["in use :::3000", "#ff8d85"]], true); a.draw(); bubble(a.x + 30, a.y - 205, "Seçtiğin yer", "address already in use :::3000", ["Bu ne?", "Ne yapmalıyım?"], seg(t, 5, 5.4)); const k = ease(seg(t, 1, 2.8)); const m = ease(seg(t, 0, 0.9)); const out = ease(seg(t, 5.2, 6)); pointer(lerp(lerp(lerp(700, 1040, m), X, k), X - 40, out), lerp(lerp(lerp(200, FLOOR - 120, m), Y - 120, k) - 60 * Math.sin(Math.PI * k), Y - 250, out)); },
    };
  } },
  { secs: 7.4, says: "Gününü çantasında taşır, toplantı saatinde kapıyı açar", make: () => {
    const a = new Actor("panda", 640, FLOOR, 290); const at = once(); a.e.carries.full = 0.8; a.e.carries.papers = 3;
    return {
      step(t, dt) { at(t > 0.9, "t", () => { a.e.carries.sand = 1; a.e.carries.turn(); }); if (a.e.carries.sand !== null) a.e.carries.sand = Math.max(0, 1 - seg(t, 1.4, 4)); at(t > 4, "e", () => { a.e.carries.sand = null; }); at(t > 4.3, "d", () => { a.e.carries.door = true; }); at(t > 6.2, "h", () => a.e.triggerEmote("happy")); a.e.lookX = 0.4 * Math.sin(t); a.e.update(dt); },
      draw(t) { desk(); a.draw(); const m = ease(seg(t, 4.8, 5.9)); pointer(lerp(1010, 812, m), lerp(300, 540, m)); },
    };
  } },
  { secs: 3.4, says: "", make: () => {
    const all = (["fox", "hedgehog", "owl", "bee", "simit"] as MascotTheme[]).map((w, i) => new Actor(w, 260 + 190 * i, 600, i === 2 ? 230 : 180, 20 + i)); const at = once();
    return { step(t, dt) { all.forEach((a, i) => { at(t > 0.3 + 0.12 * Math.abs(i - 2), `w${i}`, () => a.e.wave()); a.e.update(dt); }); }, draw(t) { ground("#222a46", "#12141d"); all.forEach((a) => a.draw()); ctx.globalAlpha = ease(seg(t, 0.2, 0.9)); text("Nobi", W / 2, 190, 110, "#fff", 700, '"Geologica Variable", "Geologica", sans-serif', "center"); text("Maskotlar artık üç boyutlu, üstelik işe yarıyor.", W / 2, 284, 30, "#c9d0e4", 500, FONT, "center"); ctx.globalAlpha = 1; } };
  } },
];
const q = new URLSearchParams(location.search);
let [now, t, turn] = [Number(q.get("scene") ?? 0), 0, null as ReturnType<Scene["make"]> | null];
const FADE = 0.28;
function step(dt: number): boolean {
  const scene = SCENES[now]; if (!scene) return false;
  turn ??= scene.make(); t += dt; turn.step(t, dt);
  return true;
}
function draw(): void {
  const scene = SCENES[now]; if (!scene || !turn) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0); turn.draw(t);
  if (scene.says) { const k = ease(seg(t, 0.15, 0.55)); ctx.save(); ctx.globalAlpha = k; ctx.font = `650 30px ${FONT}`; const w = ctx.measureText(scene.says).width + 56; box(W / 2 - w / 2, H - 78, w, 58, 29, "rgba(16,19,30,.86)"); text(scene.says, W / 2, H - 48, 30, "#fff", 650, FONT, "center"); ctx.restore(); }
  const dark = Math.max(1 - seg(t, 0, FADE), seg(t, scene.secs - FADE, scene.secs)); if (dark > 0) { ctx.fillStyle = `rgba(12,14,22,${dark})`; ctx.fillRect(0, 0, W, H); }
  if (t >= scene.secs) { now++; t = 0; turn = null; }
}
const total = SCENES.reduce((s, x) => s + x.secs, 0);
Object.assign(window, { film: { total, step: (n: number) => { for (let i = 0; i < n; i++) { step(1 / 60); step(1 / 60); draw(); } return [now, t]; }, jump: (s: number, at: number) => { now = s; t = 0; turn = null; for (let i = 0; i < at * 60; i++) step(1 / 60); draw(); } } });
void Promise.all([document.fonts.load(`600 20px ${FONT}`), document.fonts.load(`400 16px ${MONO}`), document.fonts.load('700 90px "Geologica Variable"')]).then(() => { (window as unknown as { done: unknown }).done = { total }; });
