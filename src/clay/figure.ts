// A figure: what parts a mascot is made of, and how they hang together when it moves. The mascot engine (owl.ts) says
// what it does, as it always did; here that becomes bones: a body that turns where it walks, a head on a neck, arms in
// their shoulders, feet on the floor.

import type { Stage } from "../baykus/stage";
import { NECK_Y } from "../baykus/stage";
import { castForm, type Form, type Mesh, type Rgb } from "./cast";
import { facing, front, turning, type Solid, type V3 } from "./solids";
import type { EyeLook, Lamp, M4, Stuff, Studio } from "./studio";

const GROUND = 51;
const MIDDLE = 3;

export type Bone = "body" | "head" | "limb" | "foot";

/** How a figure stands this frame, as the engine has it. */
export interface Pose {
  g: Stage;
  /** The whole of it: aside, off the ground, head over heels (rad), leant about its feet, and the foot that stays put. */
  aside: number; lift: number; spin: number; flip: number; lean: number; heel: number;
  sx: number; sy: number;
  /** Where the body faces, and the head (rad); a nod, a tilt, and how far the head is pulled in. */
  faces: number; yaw: number; pitch: number; roll: number; headDy: number;
  /** Each arm: how far it is raised, waved and brought to the front. */
  arms: readonly [Arm, Arm];
  eyes: { size: number; shut: readonly [number, number]; wide: number; spiral: number };
}
export interface Arm { raise: number; wave: number; fore: number }

export interface Part {
  on: Bone;
  form: Form;
  stuff: Stuff;
  /** It is there on both sides: made for your right, and its mirror image for your left. */
  both?: boolean;
  /** What it bends about, and how far this frame (rad about x, y, z at its free end). */
  root?: V3;
  bend?: (p: Pose, side: number) => V3;
  /** Moved and turned as a whole against its bone. */
  moves?: (p: Pose, side: number) => { at?: V3; turn?: V3; about?: V3; size?: number } | null;
}

export interface EyeKind {
  x: number; y: number; r: number;
  /** How far it sits in the head, against its radius; how much it looks the way the head's surface does (0) or straight ahead (1). */
  sunk?: number; ahead?: number;
  tall?: number; tilt?: number; slit?: number;
  iris: Rgb; right?: Rgb; rim: Rgb; pupil: Rgb; lid: Rgb; face: Rgb; line: Rgb;
}

export interface Figure {
  parts: readonly Part[];
  /** The head as one solid: its eyes are set on it. */
  head: Solid;
  eye: EyeKind;
  shoulder: V3;
  /** A wing lies along its body with its broad side out, and turns that to you as it is raised: so far (rad). */
  folds?: number;
  foot: V3;
  /** As balls, for the light they take from each other: the head's and the body's middle and size. */
  headBall: readonly [number, number, number, number];
  bodyBall: readonly [number, number, number, number];
}

interface Made {
  parts: { part: Part; mesh: Mesh }[];
  eyeAt: V3;
  eyeTurn: V3;
}

const made = new WeakMap<Figure, Made>();
/** What is likely to hide the rest comes first. */
const ORDER: Record<Bone, number> = { head: 0, limb: 1, foot: 2, body: 3 };

/** Its meshes: made when it is first seen, and kept. */
export function make(f: Figure, coarse = 1): Made {
  let m = made.get(f);
  if (m) return m;
  const { x, y, r, sunk = 0.24, ahead = 0.55 } = f.eye;
  const z = front(f.head, x, y);
  const n = facing(f.head, x, y, z, 1.5);
  m = {
    parts: [...f.parts].sort((a, b) => ORDER[a.on] - ORDER[b.on]).map((part) => ({ part, mesh: castForm(part.form, coarse) })),
    eyeAt: [x, y, z - sunk * r],
    eyeTurn: [-Math.asin(Math.max(-1, Math.min(1, n[1]))) * (1 - ahead), Math.atan2(n[0], n[2]) * (1 - ahead), 0],
  };
  made.set(f, m);
  return m;
}

// ── Matrices, in columns ─────────────────────────────────────────────────────

const one = (): M4 => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
function times(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3];
  return o;
}
function at(x: number, y: number, z: number): M4 { const m = one(); m[12] = x; m[13] = y; m[14] = z; return m; }
function size(x: number, y: number, z: number): M4 { const m = one(); m[0] = x; m[5] = y; m[10] = z; return m; }
function turned([ax, ay, az]: V3): M4 {
  const t = turning(ax, ay, az);
  const m = one();
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[4 * c + r] = t[3 * c + r];
  return m;
}
const chain = (...all: M4[]): M4 => all.reduce(times);
/** Turned about a place. */
const about = (p: V3, t: M4): M4 => chain(at(p[0], p[1], p[2]), t, at(-p[0], -p[1], -p[2]));
const through = (m: M4, [x, y, z]: V3): V3 => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** How much wider the grid is where there is no graphics card. */
export const BARE = 1.9;
const LIMB_REST = 0.12;
const LIMB_TURN = 2.05;

/** Draws it into the studio's sheet, which has been laid out for it (`Studio.begin`). */
export function pose(studio: Studio, f: Figure, p: Pose, _lamp: Lamp, bust = false): void {
  const m = make(f, studio.bare ? BARE : 1);
  const { g } = p;
  const root = bust ? one() : chain(
    at(p.aside, -p.lift, 0),
    about([0, MIDDLE, 0], turned([p.flip, 0, p.spin])),
    about([p.heel, GROUND, 0], chain(turned([0, 0, p.lean]), size(p.sx, p.sy, p.sx))),
  );
  const body = times(root, turned([0, p.faces, 0]));
  const head = chain(root, at(0, NECK_Y + p.headDy, 0), turned([0, 0, p.roll]), turned([0, p.yaw, 0]), turned([p.pitch, 0, 0]), at(0, -NECK_Y, 0));
  const bones = new Map<string, M4>([["body", body], ["body-", times(body, size(-1, 1, 1))], ["head", head], ["head-", times(head, size(-1, 1, 1))]]);
  if (!bust) {
    for (const side of [-1, 1] as const) {
      const a = p.arms[side < 0 ? 0 : 1];
      const key = side < 0 ? "-" : "";
      const r = Math.max(0, Math.min(1.5, a.raise));
      bones.set(`limb${key}`, chain(
        body, size(side, 1, 1), at(f.shoulder[0], f.shoulder[1], f.shoulder[2]),
        turned([0, 0, -(LIMB_REST + r * LIMB_TURN + a.wave)]),
        turned([1.25 * a.fore + 0.22 * Math.sin(Math.min(r, 1) * Math.PI), 0.9 * a.fore, 0]),
        turned([0, (f.folds ?? 0) * Math.max(0, 1 - 1.3 * r), 0]),
      ));
      const at0 = f.foot[0] * side;
      const fall = g.footfall(at0, side < 0 && !g.together ? 0.5 : 0);
      const [c, s] = [Math.cos(p.faces), Math.sin(p.faces)];
      const [fx, fz] = [at0 * c + f.foot[2] * s, f.foot[2] * c - at0 * s];
      bones.set(`foot${key}`, chain(root, at(fx + fall.x, GROUND + fall.y, fz), turned([0, 0, fall.turn * Math.abs(c)]), turned([-fall.turn * s, p.faces, 0]), size(side, 1, 1)));
    }
  }
  const hb = through(head, [f.headBall[0], f.headBall[1], f.headBall[2]]);
  const bb = through(body, [f.bodyBall[0], f.bodyBall[1], f.bodyBall[2]]);
  const ball = (i: number, b: V3 | null, r: number) => { const n = studio.near; n[4 * i] = b?.[0] ?? 0; n[4 * i + 1] = b?.[1] ?? 0; n[4 * i + 2] = b?.[2] ?? 0; n[4 * i + 3] = b ? r : 0; };
  const light = (on: Bone) => {
    studio.near.fill(0);
    if (on === "body") ball(0, hb, f.headBall[3]);
    else if (on === "limb") { ball(0, hb, f.headBall[3]); ball(1, bb, f.bodyBall[3] * 0.8); }
    else if (on === "foot") ball(0, bb, f.bodyBall[3]);
  };
  let lit: Bone | null = null;
  for (const { part, mesh } of m.parts) {
    if (bust && part.on !== "head") continue;
    if (lit !== part.on) light((lit = part.on));
    for (const side of part.both ? [1, -1] : [1]) {
      let bone = bones.get(side < 0 ? `${part.on}-` : part.on)!;
      const move = part.moves?.(p, side);
      if (part.moves && !move) continue;
      if (move) bone = chain(bone, at(...(move.at ?? [0, 0, 0])), about(move.about ?? part.root ?? [0, 0, 0], times(turned(move.turn ?? [0, 0, 0]), size(move.size ?? 1, move.size ?? 1, move.size ?? 1))));
      studio.part(mesh, bone, part.stuff, part.bend?.(p, side), part.root, undefined, 1 - g.gone);
    }
  }
  light("head");
  const e = f.eye;
  for (const side of [1, -1]) {
    const bone = chain(
      head, at(m.eyeAt[0] * side, m.eyeAt[1], m.eyeAt[2]), turned([m.eyeTurn[0], m.eyeTurn[1] * side, 0]), turned([0, 0, -side * (e.tilt ?? 0)]),
      size(e.r * p.eyes.size, e.r * p.eyes.size * (e.tall ?? 1), e.r * p.eyes.size),
    );
    const pupil = 0.56 * p.eyes.wide * (1 - p.eyes.spiral) * (1 - g.love);
    const reach = Math.max(0, 1 - pupil - 0.06);
    let [ox, oy] = [g.gazeX * 0.42, -g.gazeY * 0.42];
    const d = Math.hypot(ox, oy);
    if (d > reach) { ox *= reach / d; oy *= reach / d; }
    const isSlit = e.slit ?? 0;
    const narrow = 1 + (0.42 + 0.58 * Math.min(1, Math.max(0, (p.eyes.wide - 0.5)) * 1.1) - 1) * isSlit;
    const look: EyeLook = {
      iris: irisOf(side > 0 ? e.right ?? e.iris : e.iris, g), rim: e.rim, pupil: e.pupil, lid: e.lid, face: e.face, line: e.line,
      at: [ox, oy], size: pupil, slit: narrow, isSlit, around: 1 + 1.25 / e.r, side,
      open: Math.max(0, g.open * p.eyes.shut[side < 0 ? 0 : 1]), slant: g.slant, happy: g.happy, love: g.love, spiral: p.eyes.spiral, turn: g.still ? 0 : g.t * 7 * side,
      lash: Math.max(0.055, 0.75 / e.r),
    };
    studio.eyeball(bone, e.r * p.eyes.size, look, 1 - g.gone);
  }
}

const AMBER: Rgb = [1, 0.42, 0.02];
const RED: Rgb = [0.86, 0.03, 0.03];
function irisOf(own: Rgb, g: Stage): Rgb {
  const to = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  return to(to(own, AMBER, g.amber), RED, g.red);
}
