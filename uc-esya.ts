// A sheet of what the figures wear, hold and show (src/clay/things): every piece from the front, at three quarters,
// from the side and from behind, on the owl and the fox and on rough stand-ins for heads nobody has made yet.
//   ?show=clothes|hands|seats  &who=owl|fox|tall|wide|low|bare  &only=beanie  &day  &s=220
import { CAST } from "./src/baykus/cast";
import { standOn } from "./src/baykus/ground";
import { OwlEngine } from "./src/baykus/owl";
import { Stage } from "./src/baykus/stage";
import { fading, plain, rgb } from "./src/clay/cast";
import { make, onCast, pose, type Bones, type Figure, type Pose } from "./src/clay/figure";
import { arm, CLAY, eyeOf, FUR, paw } from "./src/clay/figures/common";
import { figureOf, inTheRound, lit } from "./src/clay/index";
import { profile } from "./src/clay/relief";
import { blown } from "./src/clay/solids";
import { wardrobe } from "./src/clay/things/clothes";
import { carry, IDLE, ready, type Carried } from "./src/clay/things/index";
import { pastimeThings } from "./src/clay/things/pastimes";
import { workshop } from "./src/clay/things/props";
import { brought } from "./src/clay/things/tricks";
import type { Activity } from "./src/baykus/props";
import { weigh, type Bit } from "./src/clay/things/kit";
import type { MascotTheme } from "./src/core/mascot-theme";
import { OUTFITS, type Outfit } from "./src/core/outfit";
import { SIGNS } from "./src/baykus/aim";
import { SEALS } from "./src/core/letter";
import { letterThings } from "./src/clay/things/letter";

const q = new URLSearchParams(location.search);
if (!q.has("bare")) { const was = WebGLRenderingContext.prototype.getParameter; WebGLRenderingContext.prototype.getParameter = function (k: number) { return k === 0x9246 ? "a card" : was.call(this, k); }; }
const day = q.has("day"); standOn(day ? "light" : "dark");
const S = Number(q.get("s") ?? 220);
const show = q.get("show") ?? "clothes";
const c = document.getElementById("c") as HTMLCanvasElement;
const ctx = c.getContext("2d")!;
const studio = lit()!;

// ── Stand-ins: heads nobody has made yet ────────────────────────────────────
const C = CAST.fox.colors;
function standIn(head: readonly (readonly [number, number])[], body: readonly (readonly [number, number])[], eye: { x: number; y: number; r: number }, limbs = true, deep = 0.88): Figure {
  const [top, low] = [head[0][0], head[head.length - 1][0]];
  const skull = blown(profile(...head), top, low, deep, 2.1);
  const [btop, blow] = [body[0][0], body[body.length - 1][0]];
  const trunk = blown(profile(...body), btop, blow, 0.86, 2.05);
  const wide = Math.max(...body.map((p) => p[1]));
  const span = Math.max(...head.map((p) => p[1]));
  return {
    parts: [
      { on: "head", form: { solid: skull, from: [-span - 4, top - 4, -span - 4], to: [span + 4, low + 4, span + 4], fine: 2.6, paint: fading(top, low, "#7FA6D9", "#A9C4EA") }, stuff: FUR },
      { on: "body", form: { solid: trunk, from: [-wide - 4, btop - 4, -wide - 4], to: [wide + 4, blow + 4, wide + 4], fine: 2.8, paint: fading(btop, blow, "#6C93C8", "#9BB8E2") }, stuff: FUR },
      ...(limbs ? [arm(C, { long: 22, thick: 6, paw: 6 }), paw(C)] : []),
      { on: "foot", both: true, form: { solid: blown(() => 0.5, -1, 0), from: [-2, -3, -2], to: [2, 2, 2], fine: 2, paint: plain("#333333") }, stuff: CLAY },
    ],
    head: skull,
    eye: eyeOf(C, { ...eye, sunk: 0.3 }),
    shoulder: [0.78 * profile(...body)(btop + 0.32 * (blow - btop)), btop + 0.3 * (blow - btop), 4],
    foot: [10, 0, 10],
    headBall: [0, (top + low) / 2, 0, span * 0.8],
    bodyBall: [0, (btop + blow) / 2, 0, wide * 0.85],
  };
}
const STAND: Record<string, Figure> = {
  // A tall narrow head; a very wide one; one whose top is where the window ends; a tall one; one without limbs.
  tall: standIn([[-66, 5], [-63, 12], [-52, 17], [-30, 19], [-8, 18], [8, 13], [14, 6]], [[-10, 10], [0, 17], [20, 22], [40, 21], [50, 12]], { x: 8.6, y: -22, r: 6.4 }),
  wide: standIn([[-30, 12], [-27, 30], [-19, 46], [-8, 54], [2, 50], [10, 36], [15, 16]], [[-10, 14], [2, 24], [22, 31], [42, 28], [50.5, 14]], { x: 22, y: -8, r: 9.4 }),
  low: standIn([[-74, 8], [-72, 18], [-64, 27], [-48, 32], [-30, 32], [-14, 26], [-4, 14], [2, 6]], [[-8, 12], [4, 20], [24, 25], [42, 23], [50.5, 12]], { x: 12.5, y: -52, r: 8.2 }),
  thin: standIn([[-44, 8], [-42, 17], [-34, 25], [-22, 28], [-8, 26], [6, 18], [12, 8]], [[-14, 7], [-4, 11], [16, 13.5], [38, 13], [50.5, 8]], { x: 11, y: -16, r: 7.4 }),
  bare: standIn([[-42, 9], [-40, 20], [-33, 30], [-22, 35], [-10, 35], [2, 28], [10, 16], [14, 7]], [[-12, 14], [-2, 21], [12, 27], [28, 29], [42, 25], [50.5, 13]], { x: 13.6, y: -14, r: 8.6 }, false),
};
const who = q.get("who") ?? "owl";
const figure = (name: string): Figure => STAND[name] ?? figureOf(name as MascotTheme)!;
const flat = (name: string) => (STAND[name] ? null : CAST[name as MascotTheme]);

// ── A figure that stands still, with what it has ────────────────────────────
const VIEWS: [string, number][] = [["front", 0], ["three quarters", 0.7], ["side", -1.5], ["back", Math.PI]];
interface Cell { name: string; draw(x: number, y: number): void }
const lamp = { glow: [0.72, 0.79, 1] as const, strong: 0.48, day: day ? 1 : 0 };
function still(name: string, turn: number, has: Partial<Carried>, po: Partial<Pose> = {}, st: Partial<Stage> = {}, zoom = 152, middle = 0): (x: number, y: number) => void {
  const fig = figure(name);
  const cast = make(fig, 1);
  return (x, y) => {
    const g = Object.assign(new Stage(), { ctx, glow: { color: "#DCE6FF", a: 0.3 } }, st);
    studio.begin(S, S, zoom, zoom, lamp, middle);
    const P = { g, aside: 0, lift: 0, spin: 0, flip: 0, lean: 0, heel: 0, sx: 1, sy: 1, dip: 0, sit: 0, dangle: 0, beat: 0, faces: turn, yaw: turn, pitch: 0, roll: 0, headDy: 0, arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0, wave: 0, fore: 0 }], eyes: { size: 1, shut: [1, 1], wide: 1, spiral: 0 }, accent: null, swings: null, tint: [0, 0, 0, 0] as const, ...po } as Pose;
    const carried: Carried = { who: flat(name), worn: null, accent: null, work: IDLE, ...has };
    const how = ready(studio, fig, P, carried);
    const also = (bones: Bones) => carry(studio, bones, fig, how, carried, true);
    studio.shadows(() => pose(studio, fig, how, cast, false, also));
    pose(studio, fig, how, cast, false, also);
    ctx.drawImage(studio.canvas, 0, 0, S, S, x, y, S, S);
  };
}
const worn = (piece: Outfit, yarn: number | null = null, more: Partial<NonNullable<Carried["worn"]>> = {}): Partial<Carried> => ({ worn: { piece, yarn, on: 1, sway: 0, brow: 0, ...more } });

/** The same through the engine, as the app draws it. */
function engine(name: MascotTheme, f: (e: OwlEngine) => void, secs = 2.5, flatly = false): (x: number, y: number) => void {
  const e = new OwlEngine(5); e.setSkin(name); e.ambient = true; e.ambientIdle = false; e.reducedMotion = false; f(e);
  for (let i = 0; i < secs * 60; i++) e.update(1 / 60);
  return (x, y) => { inTheRound(!flatly); ctx.save(); ctx.translate(x + S * 0.17, y + (flatly ? S * 0.12 : 0)); e.draw(ctx, S * (flatly ? 0.8 : 0.66), S); ctx.restore(); inTheRound(true); };
}

const cells: Cell[] = [];
const add = (name: string, draw: (x: number, y: number) => void) => cells.push({ name, draw });
let cols = 4;

if (show === "clothes") {
  const only = q.get("only");
  const names = who.split(",");
  const pieces: [string, Partial<Carried>][] = [
    ...OUTFITS.map((piece): [string, Partial<Carried>] => [piece, worn(piece)]),
    ["shades, pushed up", worn("shades", null, { brow: 1 })],
    ...[1, 2, 3, 4].map((yarn): [string, Partial<Carried>] => [`knitted ${yarn}`, worn("beanie", yarn)]),
  ];
  cols = 5;
  for (const name of names) for (const [label, has] of pieces) if (!only || label.startsWith(only)) {
    // Beside the drawn one, where there is one.
    const { worn: on } = has;
    if (flat(name) && on) add(`${label}, as it was drawn`, engine(name as MascotTheme, (e) => { e.setOutfit(on.piece, on.yarn); if (on.brow) e.setMood("thinking"); }, on.brow ? 1.5 : 0.1, true));
    else add("", () => {});
    for (const [view, turn] of VIEWS) add(`${name}: ${label}, ${view}`, still(name, turn, has, {}, {}, Number(q.get("zoom") ?? 124), Number(q.get("mid") ?? -24)));
  }
} else if (show === "props") {
  // What it holds for its work, with its hands on it.
  cols = 5;
  const names = who.split(",");
  const only = q.get("only");
  const held = [{ raise: 0, wave: 0, fore: 1 }, { raise: 0, wave: 0, fore: 1 }] as const;
  const works: [string, Activity | null, Partial<Pose>, Partial<Stage>, number][] = [
    ["write", "write", { arms: held }, { gazeY: -0.8 }, 0], ["run", "run", { arms: held }, { gazeY: -0.8 }, 0], ["read", "read", { arms: [{ raise: 0, wave: 0, fore: 0.8 }, { raise: 0, wave: 0, fore: 0.8 }] }, { gazeY: -0.85 }, 0],
    ["web", "web", { arms: [{ raise: 0, wave: 0, fore: 0.8 }, { raise: 0, wave: 0, fore: 0.8 }] }, { gazeY: -0.9 }, 0], ["search", "search", {}, { gazeX: 0.5 }, 0],
    ["agents", "agents", { arms: [{ raise: 0.6, wave: 0, fore: 0 }, { raise: 0.5, wave: 0, fore: 0 }] }, { gazeY: 0.9 }, 0], ["music", null, {}, {}, 1],
  ];
  const past: [string, Carried["pastime"], Partial<Pose>][] = [["knit, begun", { knit: { done: 0.15, yarn: 2 } }, { arms: held }], ["knit, half", { knit: { done: 0.55, yarn: 3 } }, { arms: held }], ["knit, done", { knit: { done: 1, yarn: 1 } }, { arms: held }], ["umbrella", "umbrella", { arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0.2, wave: 0, fore: 0 }] }]];
  for (const name of names) for (const [label, pastime, po] of past) if (!only || label.startsWith(only)) {
    if (flat(name)) add(`${label}, as it was drawn`, engine(name as MascotTheme, (e) => e.setPastime(pastime === "umbrella" ? pastime : { from: Date.now() - 1e6 * pastime!.knit.done, until: Date.now() + 1e6 * (1 - pastime!.knit.done), yarn: pastime!.knit.yarn }), 2.2, true));
    else add("", () => {});
    for (const [view, turn] of VIEWS) add(`${name}: ${label}, ${view}`, still(name, turn, { work: { prop: null, w: 1, music: 0 }, pastime }, po, { t: 1.3, gazeY: -0.5 }, Number(q.get("zoom") ?? 170), Number(q.get("mid") ?? -12)));
  }
  const act: Record<string, string> = { write: "write", run: "run", read: "read", web: "web", search: "search", agents: "agents" };
  for (const name of names) for (const [label, prop, po, st, music] of works) if (!only || label.startsWith(only)) {
    if (flat(name)) add(`${label}, as it was drawn`, engine(name as MascotTheme, (e) => { if (prop) { e.setMood("working"); e.setActivity(act[label] as Activity); } else e.setMusic(true); }, 2.2, true));
    else add("", () => {});
    for (const [view, turn] of VIEWS) add(`${name}: ${label}, ${view}`, still(name, turn, { work: { prop, w: 1, music } }, po, { t: 1.3, ...st }, Number(q.get("zoom") ?? 150), Number(q.get("mid") ?? 0)));
  }
} else if (show === "seats") {
  // Every hat on every head, from the front and at three quarters.
  cols = 8;
  const names = (q.get("who") ?? "owl,fox,tall,wide,low,thin").split(",");
  for (const name of names) for (const piece of OUTFITS) add(`${name}: ${piece}`, still(name, piece === "cap" || piece === "beret" ? 0 : 0.5, worn(piece), {}, {}, 150, -18));
} else if (show === "hands") {
  // Both hands before the belly, a hand's width apart: on a round one, a tall one, a thin one and one without limbs.
  cols = 6;
  const names = (q.get("who") ?? "owl,fox,tall,thin,wide,bare").split(",");
  const fore = Number(q.get("fore") ?? 1);
  const arms: Pose["arms"] = [{ raise: 0, wave: 0, fore }, { raise: 0, wave: 0, fore }];
  for (const name of names) for (const [view, turn] of [["front", 0], ["three quarters", 0.7], ["side", -1.5], ["three quarters, other", -0.7], ["from above", 0], ["half way", 0]] as const) {
    add(`${name}: ${view}`, still(name, turn, {}, view === "half way" ? { arms: [{ raise: 0, wave: 0, fore: 0.5 }, { raise: 0, wave: 0, fore: 0.5 }] } : view === "from above" ? { arms, dip: 0.6 } : { arms }));
  }
} else if (show === "signs") {
  // What stands in the air about it: as it was drawn, and in the round beside it.
  cols = 6;
  const name = who as MascotTheme;
  const only = q.get("only");
  const shows: [string, (e: OwlEngine) => void, number][] = [
    ...SIGNS.map((sign): [string, (e: OwlEngine) => void, number] => [sign, (e) => e.sign(sign, 4), 1.2]),
    ["dream", (e) => { e.setMood("sleeping"); e.update(3); e.dream("moon", 8); }, 3],
    ["z's", (e) => e.setMood("sleeping"), 4.3], ["danger", (e) => e.setMood("danger"), 1.5], ["question", (e) => e.setMood("question"), 1.5],
    ["thinking", (e) => e.setMood("thinking"), 2.2], ["error", (e) => e.setMood("error"), 2.4], ["listening", (e) => e.setMood("listening"), 1.5],
    ["love", (e) => e.triggerEmote("love"), 1.1], ["approve", (e) => e.triggerEmote("approve"), 0.75], ["deny", (e) => e.triggerEmote("deny"), 0.7], ["dizzy", (e) => e.setMood("dizzy"), 1.5],
  ];
  for (const [label, f, secs] of shows) if (!only || label.startsWith(only)) {
    add(`${label}, as it was drawn`, engine(name, f as (e: OwlEngine) => void, secs, true));
    add(`${label}, in the round`, engine(name, f as (e: OwlEngine) => void, secs));
    add(`${label}, a moment later`, engine(name, f as (e: OwlEngine) => void, secs + 0.45));
  }
} else if (show === "tricks") {
  // What a trick brings along: as it was drawn, and in the round at three moments.
  cols = 4;
  const only = q.get("only");
  const shows: [MascotTheme, string, number[]][] = [
    ["kangal", "bone", [1.2, 2.4, 4.2]], ["vancat", "yarn", [0.8, 1.6, 2.6]], ["panda", "bamboo", [1.2, 2.6, 4]], ["penguin", "fish", [0.6, 1.1, 1.5]],
    ["squirrel", "acorns", [1, 2, 3]], ["octopus", "juggle", [1.2, 2.2, 4.1]], ["wolf", "howl", [1, 2.2, 3.4]], [who as MascotTheme, "firefly", [1.2, 3.6, 5]],
    ["lantern", "moth", [0.8, 2.4, 4]], ["stag", "toss", [1.5, 2.5, 3.4]], ["stork", "balance", [1.8, 2.1, 4.5]], ["chameleon", "tongue", [1, 1.8, 1.88]],
    ["nazar", "swing", [1, 2.5, 4]], ["cactus", "drink", [0.5, 2.5, 3.8]], ["goldfish", "leap", [1.2, 2, 2.6]], ["canary", "peck", [0.3, 0.6, 1]],
    ["penguin", "shiver", [0.6, 1.2, 1.8]], ["dragon", "coin", [0.8, 1.3, 2]], ["astronaut", "pen", [0.8, 1.3, 1.9]], ["squirrel", "stash", [0.6, 1.5, 2.1]],
    ["squirrel", "nibble", [0.5, 1, 1.5]], ["phoenix", "plume", [1.3, 2, 2.6]],
  ];
  const doing = (name: string, secs: number) => (e: OwlEngine) => { e.update(0.2); e.act(name); for (let i = 0; i < secs * 30; i++) e.update(1 / 30); };
  for (const [name, trick, at] of shows) if (!only || trick.startsWith(only)) {
    add(`${name}: ${trick}, as it was drawn`, engine(name, doing(trick, at[1]), 0, true));
    for (const secs of at) add(`${name}: ${trick}, ${secs} s in`, engine(name, doing(trick, secs), 0));
  }
} else if (show === "touch") {
  // A hand at the face, for arms and for wings; and a head by itself with what it has on.
  cols = 6;
  for (const name of who.split(",")) {
    for (const [view, turn] of [["front", 0], ["three quarters", 0.7], ["other side", -0.7]] as const) add(`${name}: touch, ${view}`, still(name, turn, {}, {}, { touch: 1 }));
    const busts: [string, (e: OwlEngine) => void][] = [["beanie", (e) => e.setOutfit("beanie")], ["shades and music", (e) => { e.setOutfit("shades"); e.setMusic(true); }], ["reading", (e) => { e.setMood("working"); e.setActivity("read"); }]];
    for (const [label, f] of busts) {
      const e = new OwlEngine(5); e.setSkin(name as MascotTheme); f(e);
      for (let i = 0; i < 150; i++) e.update(1 / 60);
      add(`${name}: head alone, ${label}`, (x, y) => e.drawBust(ctx, x + S / 2, y + S / 2 + 8, S * 0.62));
    }
  }
} else if (show === "motion") {
  // A hat in motion, frame by frame: as it hops on, and as the head under it turns and nods.
  cols = 8;
  const name = who as MascotTheme;
  const piece = (q.get("only") ?? "beanie") as Outfit;
  for (let i = 0; i < 8; i++) add(`${piece} hops on, ${(0.06 * (i + 1)).toFixed(2)} s`, engine(name, (e) => { e.update(0.5); e.setOutfit(piece); }, 0.06 * (i + 1)));
  for (let i = 0; i < 8; i++) add(`a glad hop, ${(0.1 * (i + 1)).toFixed(1)} s`, engine(name, (e) => { e.setOutfit(piece); for (let k = 0; k < 90; k++) e.update(1 / 60); e.triggerEmote("happy"); }, 0.1 * (i + 1)));
  for (let i = 0; i < 8; i++) add(`a no, ${(0.12 * (i + 1)).toFixed(2)} s`, engine(name, (e) => { e.setOutfit(piece); for (let k = 0; k < 90; k++) e.update(1 / 60); e.triggerEmote("deny"); }, 0.12 * (i + 1)));
} else if (show === "letter") {
  // The letter with each of its seals, and the note: as drawn, and in the round from three sides.
  cols = 5;
  for (const name of who.split(",")) for (const kind of [...SEALS, "note"] as const) {
    if (flat(name)) add(`${kind}, as it was drawn`, engine(name as MascotTheme, (e) => e.setLetter(kind), 1.5, true));
    else add("", () => {});
    add(`${name}: ${kind}, as the app has it`, engine(name as MascotTheme, (e) => e.setLetter(kind), 1.5));
    for (const [view, turn] of VIEWS.slice(0, 3)) add(`${name}: ${kind}, ${view}`, still(name, turn, { letter: { kind, w: 1 } }, { arms: [{ raise: 0, wave: 0, fore: 0 }, { raise: 0.5, wave: 0, fore: 0.3 }] }, {}, 150, 0));
  }
} else if (show === "engine") {
  cols = 4;
  const name = who as MascotTheme;
  for (const piece of OUTFITS) add(`${name}: ${piece}, as the app has it`, engine(name, (e) => e.setOutfit(piece), 0.2));
  for (const piece of OUTFITS.slice(0, 4)) add(`${name}: ${piece} hops on`, engine(name, (e) => { e.update(0.1); e.setOutfit(piece); }, 0.3));
}

// What each thing weighs: its corners and how long it took to cast.
const weights: Record<string, string> = {};
const weighed = (all: Record<string, Bit[]>) => { for (const [name, bits] of Object.entries(all)) { const w = bits.map((bit) => weigh(bit)); weights[name] = `${w.reduce((n, one) => n + one.corners, 0)} (${w.map((one) => one.corners).join("+")}) ${Math.round(w.reduce((n, one) => n + one.ms, 0))} ms`; } };
if (show === "weigh") { weighed(wardrobe()); weighed(workshop(figure("owl"))); weighed(pastimeThings()); weighed(brought()); weighed(letterThings()); }
const rows = Math.ceil(cells.length / cols);
c.width = cols * S; c.height = rows * S;
const paint = () => {
  ctx.fillStyle = day ? "#eef1f7" : "#15171c"; ctx.fillRect(0, 0, c.width, c.height);
  cells.forEach(({ name, draw }, i) => {
    const [x, y] = [(i % cols) * S, Math.floor(i / cols) * S];
    draw(x, y);
    ctx.fillStyle = day ? "#667" : "#889"; ctx.font = "11px sans-serif"; ctx.fillText(name, x + 6, y + 13);
  });
};
const t0 = performance.now();
paint();
// What was cast while nobody waited is there a moment later: the sheet is drawn again then, and is done once it is quiet.
let quiet = setTimeout(() => finish(), 700);
const finish = () => { (window as unknown as { done: unknown }).done = { ms: Math.round(performance.now() - t0), cells: cells.length, w: c.width, h: c.height, ...weights }; };
onCast(() => { clearTimeout(quiet); paint(); quiet = setTimeout(finish, 700); });
void rgb;
