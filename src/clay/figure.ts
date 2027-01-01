// A figure: what parts a mascot is made of, and how they hang together when it moves. The mascot engine (owl.ts) says
// what it does, as it always did; here that becomes bones: a body that turns where it walks, a head on a neck, arms in
// their shoulders, feet on the floor.

import type { Stage } from "../baykus/stage";
import type { Outfit } from "../core/outfit";
import { NECK_Y } from "../baykus/stage";
import { castForm, STRIDE, type Form, type Mesh, type Rgb } from "./cast";
import { LIMB_REST, LIMB_TURN, reachOf } from "./reach";
import { ball, facing, front, meet, ring, swell, turning, type Solid, type V3 } from "./solids";
import { AWAY, patch, type EyeLook, type M4, type Stuff, type Studio } from "./studio";

const GROUND = 51;
const MIDDLE = 3;

/** "floor": it lies where the figure stands, and stays there when that hops, leans or rolls. */
export type Bone = "body" | "head" | "limb" | "foot" | "floor";

/** How a figure stands this frame, as the engine has it. */
export interface Pose {
  g: Stage;
  /** The whole of it: aside, off the ground, head over heels (rad), leant about its feet, and the foot that stays put. */
  aside: number; lift: number; spin: number; flip: number; lean: number; heel: number;
  sx: number; sy: number;
  /** Bent towards you from its feet (rad); sat down (0..1), and its feet going to and fro then, so far, on that beat. */
  dip: number; sit: number; dangle: number; beat: number;
  /** Where the body faces, and the head (rad); a nod, a tilt, and how far the head is pulled in. */
  faces: number; yaw: number; pitch: number; roll: number; headDy: number;
  /** Each arm: how far it is raised, waved and brought to the front. */
  arms: readonly [Arm, Arm];
  eyes: { size: number; shut: readonly [number, number]; wide: number; spiral: number };
  /** What swings on it, kept from picture to picture; none for a picture that stands alone. */
  swings: Swings | null;
  /**
   * Its room ends so far to either side of where it stands, and so far above and below its middle (the window of the
   * mascot on the desktop is hardly wider than it is): a limb held out further is smaller for as long, what else would
   * be cut off there takes it aside, and head over heels, where it is longer than its room is wide, all of it is smaller.
   */
  room?: readonly [number, number];
  /** The session's colour, for its collar. */
  accent: Rgb | null;
  /** The colour it takes on, and how far (0..1): for the parts that change (`Part.changes`). */
  tint: readonly [number, number, number, number];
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
  /** Moved, turned and sized as a whole against its bone, about `about` (or its root); null: it isn't there just now. */
  moves?: (p: Pose, side: number) => Move | null;
  /** Takes on the colour of what is going on, with a mascot that does (`Character.changes`). */
  changes?: boolean;
  /** The colour it takes on this frame and how far (0..1), where that is its own affair: a lamp that burns brighter and dimmer, the session's colour (`Pose.accent`). Null: none. Goes before `changes`. */
  tint?: (p: Pose, side: number) => readonly [number, number, number, number] | null;
  /**
   * What bends also swings by its own weight, against everything its bone does: how quickly (times a second; else by its
   * length), and how soon it is at rest (1: at once). 0: it doesn't.
   */
  loose?: readonly [hz: number, rest: number] | 0;
  /**
   * A tail that stands out to one side: so far (rad, about the body's upright middle) it goes round, about its root, to straight behind
   * the body as that turns to go somewhere, whichever way: it trails, and is seen whole. At rest it stands as it is made.
   */
  trails?: number;
  /**
   * It is only there on one side of a plane, in its own frame: where nx·x + ny·y + nz·z is no more than d. What is poured
   * into a glass stands so high and lies level, however the glass is held.
   */
  upTo?: (p: Pose) => readonly [nx: number, ny: number, nz: number, d: number];
  /** So much of it shows, 0..1, where that is not all of it. */
  shows?: (p: Pose, side: number) => number;
  /** How much light of its own it gives just now, 0..1, where that changes: a flame that burns up. Else `stuff.glows`. */
  glows?: (p: Pose, side: number) => number;
}
export interface Move { at?: V3; turn?: V3; about?: V3; size?: number | V3 }

export interface EyeKind {
  x: number; y: number; r: number;
  /** How far it sits in the head, against its radius; how much it looks the way the head's surface does (0) or straight ahead (1). */
  sunk?: number; ahead?: number;
  tall?: number; tilt?: number; slit?: number;
  /** How far it stands out and goes back, against a ball's 1: less for an eye that lies on glass, where its side would show. */
  flat?: number;
  iris: Rgb; right?: Rgb; rim: Rgb; pupil: Rgb; lid: Rgb; face: Rgb; line: Rgb;
  /** One eye in the middle instead of two. */
  single?: boolean;
  /** It shines by itself, as on a screen, 0..1. */
  lamp?: number;
  /** What it sits in moves with it: a turret, a stalk. As `Part.moves`, on the head. */
  rides?: (p: Pose, side: number) => Move;
  /** So far its pupil goes to either side, 1 as the owl's. */
  reach?: number;
  /** Its lids take on the colour of what is going on, as the skin round them does (`Part.changes`). */
  changes?: boolean;
}

/** What a mouth or a cheek lies on moves: as `EyeKind.rides`. */
type Rides = (p: Pose) => Move;

/** A mouth painted on the head. A beak is made of parts instead. */
export interface MouthKind {
  y: number;
  /** Half its width; how high it is wide open; how thick its line; how much it is two bows under a nose (1) or one (0). */
  wide: number; tall?: number; thick?: number; two?: number;
  /** How far its corners are up when nothing is the matter. */
  curl?: number;
  line: Rgb; inside: Rgb; tongue: Rgb;
  rides?: Rides;
}

export interface Figure {
  parts: readonly Part[];
  /** The head as one solid: its eyes are set on it, its mouth and cheeks painted, its hats put on. */
  head: Solid;
  eye: EyeKind;
  mouth?: MouthKind;
  /** Where its cheeks redden: to the right, their size and colour. */
  cheeks?: { x: number; y: number; r: number; color: Rgb; rides?: Rides };
  /**
   * The band round its neck that has the session's colour: how high, how thick. It lies on the body as that is there; with
   * `r` it is a ring of its own, for what is not worn on a body (so wide, so deep for that, so far to the front).
   */
  collar?: { y: number; thick?: number; r?: number; deep?: number; z?: number };
  /**
   * Where what is worn round a neck lies, where that is not where its collar is or it has none: so high, on its body
   * as that is there, or with `r` a ring of its own, as `collar` has it. `rides`: it goes with a head that moves by
   * itself, as `crown` does, and is said in the head's own frame.
   */
  throat?: { y: number; r?: number; deep?: number; z?: number; rides?: (p: Pose) => Move };
  shoulder: V3;
  /** A wing lies along its body with its broad side out, and turns that to you as it is raised: so far (rad). */
  folds?: number;
  /** Where its feet stand, and how far to the front. One without any has no parts on "foot". */
  foot: V3;
  /** What its flat self has on the floor under it (`Character.under`, `floor`) is drawn there, flat: a pool of light, a nest. */
  floor?: boolean;
  /** As balls, for the light they take from each other: the head's and the body's middle and size. */
  headBall: readonly [number, number, number, number];
  bodyBall: readonly [number, number, number, number];
  /** Where clothes suit it, where the places worked out from its head don't (things/seat.ts). */
  wears?: Wears;
  /** What a hat, a flower or a bow sits on, where that goes its own way: the mushroom's cap bobs, and what is on it bobs along. */
  crown?: (p: Pose) => Move;
  /** What is worn before its eyes goes with this, where its face is not where its head's bone is: a fish in a bowl, a head on a long neck. */
  face?: (p: Pose) => Move;
  /** How far it has drawn itself in, 0 to 1: an egg, a ball of quills, a head in its shell. What it wears on its body is put away that far. */
  tucked?: (p: Pose) => number;
  /**
   * What of it is drawn flat, in its own units, behind it and over it: the light that a lamp gives, the steam that
   * rises from a glass. `at`: where the whole of it is this frame, and how its head is held.
   */
  behind?: (s: Stage, at: Flat) => void;
  over?: (s: Stage, at: Flat) => void;
  /** How high its head turns, where that is not at its neck: a glass tilts on its foot. */
  neck?: number;
  /** Where its hand is on its limb, where that is not the limb's lower end (things/hands.ts). */
  hand?: V3;
  /**
   * It is all of a piece: its limbs and its body go where its head goes. "stands": it tilts and nods about where it
   * stands, as a cube tips onto its edge; "hangs": all of it hangs under its head, as a basket under a balloon.
   */
  whole?: "stands" | "hangs";
  /** All of it moved at once, as `Part.moves` moves a part: for one that tips over its edges, rolls on its rim or spins down like a coin. */
  rolls?: (p: Pose) => Move | null;
  /** How far it turns to where it goes, 1 as the others: a wheel that rolls on its rim doesn't (0). */
  turns?: number;
  /** What it makes of a frame itself before its bones are laid out: one that rolls up draws its head in, one that bounds gives as it lands. */
  bears?: (p: Pose) => Pose;
}

/** Where a figure is in a frame, for what is drawn flat with it (`Figure.behind`, `over`). */
export interface Flat {
  aside: number; lift: number; roll: number; headDy: number;
  /** How far it is the right way up, 1, or on its head, −1, in a somersault or a cartwheel. */
  upright: number;
}

/** Where a piece sits on a head in the round, as far as the head itself does not say it: the middle of its lower edge, how far it is turned (rad about x, y, z) and how large it is. */
export interface Sits {
  at?: V3; turn?: V3; size?: number;
  /** Moved so far from where the head alone would have it: higher where something of its own stands before a hat. */
  by?: V3;
}
/** A place of its own for every hat ("hat"), and for single pieces. */
export type Wears = Partial<Record<"hat" | Outfit | "headphones", Sits>>;

/** Where the ends of what is loose are, and how fast they go; `t` is when that was. */
export interface Swings {
  t: number;
  ends: Map<string, Float32Array>;
  /** How each was bent when it was last drawn: its shadow is bent alike. */
  bent: Map<string, V3>;
}

interface Cast {
  part: Part;
  mesh: Mesh;
  /** The end that swings, from its root, and its name among the swings. */
  end: V3 | null;
  name: string;
}

export interface Made {
  parts: Cast[];
  /** Those of glass, which come last. */
  clear: Cast[];
  eyeAt: V3;
  eyeTurn: V3;
  mouth: Mesh | null;
  cheek: Mesh | null;
  collar: Mesh | null;
}

/** What is likely to hide the rest comes first. */
const ORDER: Record<Bone, number> = { head: 0, limb: 1, foot: 2, body: 3, floor: 4 };

/** Casts a figure, one part at a time: whoever has no time may stop in between. */
function* casting(f: Figure, coarse: number): Generator<void, Made> {
  const { x, y, r, sunk = 0.24, ahead = 0.55 } = f.eye;
  const z = front(f.head, x, y);
  const n = facing(f.head, x, y, z, 1.5);
  const all: Cast[] = [];
  for (const part of [...f.parts].sort((a, b) => ORDER[a.on] - ORDER[b.on])) {
    const mesh = castForm(part.form, coarse);
    all.push({ part, mesh, end: part.form.gives && part.root && part.loose !== 0 ? endOf(mesh, part.root) : null, name: `${f.parts.indexOf(part)}` });
    yield;
  }
  const { mouth, cheeks, collar } = f;
  const band = collar ? banded(f, collar) : null;
  return {
    parts: all.filter((one) => !one.part.stuff.clear),
    clear: all.filter((one) => one.part.stuff.clear),
    eyeAt: [x, y, z - sunk * r],
    eyeTurn: [Math.asin(Math.max(-1, Math.min(1, n[1]))) * (1 - ahead), Math.atan2(n[0], n[2]) * (1 - ahead), 0],
    mouth: mouth ? patch(f.head, 0, mouth.y + 1.5, mouth.wide + 2, (mouth.tall ?? 6) + 2.5) : null,
    cheek: cheeks ? patch(f.head, cheeks.x, cheeks.y, cheeks.r, cheeks.r * 0.66) : null,
    collar: band ? castForm(band, coarse) : null,
  };
}

/** A band that lies round its neck as its body is there, lower in front as they hang, with a small round tag. */
function banded(f: Figure, { y, thick = 1.9, r, deep = 0.9, z = 0 }: NonNullable<Figure["collar"]>): Form | null {
  if (r !== undefined) {
    const own = ring([0, 0, 0], r, thick, "y", 1.25 * thick);
    return {
      // Lower in front, as they all hang.
      solid: (a, b, d) => own(a, b - y - 0.14 * (d - z), (d - z) / deep) * deep, paint: () => [1, 1, 1], fine: 1.5,
      from: [-r - 4, y - 0.14 * deep * r - 5, z - deep * r - 5], to: [r + 4, y + 0.14 * deep * r + 5, z + deep * r + 5],
    };
  }
  const body = f.parts.find((part) => part.on === "body" && !part.both && !part.root)?.form;
  if (!body) return null;
  const low = (d: number) => 0.16 * d;
  let at = y;
  for (let i = 0; i < 4; i++) at = y + low(front(body.solid, 0, at));
  const nose = front(body.solid, 0, at);
  const tag = ball([0, at + 1.2 * thick + 3, front(body.solid, 0, at + 1.2 * thick + 3) + 2.6], 3.9, 3.9, 1.9);
  const band = meet(1.4, swell(body.solid, 2.7), (_a, b, d) => Math.abs(b - y - low(d)) - 1.35 * thick);
  return {
    solid: (a, b, d) => Math.min(band(a, b, d), tag(a, b, d)), under: body.solid,
    from: [body.from[0] - 4, y + low(body.from[2]) - 7, body.from[2] - 4], to: [body.to[0] + 4, at + thick + 12, nose + 9], fine: 1.5,
    // The tag is a little lighter than the band.
    paint: (a, b, d) => (tag(a, b, d) < 0.3 ? [1, 1, 1] : [0.74, 0.74, 0.74]),
  };
}

/** The middle of what gives most, from the root. */
export function endOf({ data }: Mesh, root: V3): V3 | null {
  let most = 0;
  for (let i = STRIDE - 1; i < data.length; i += STRIDE) most = Math.max(most, data[i]);
  if (most < 0.3) return null;
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = 0; i < data.length; i += STRIDE) if (data[i + STRIDE - 1] > 0.9 * most) { x += data[i]; y += data[i + 1]; z += data[i + 2]; n++; }
  const end: V3 = [x / n - root[0], y / n - root[1], z / n - root[2]];
  return Math.hypot(...end) > 3 ? end : null;
}

const made = new WeakMap<Figure, Map<number, Made>>();
let first = true;
const kept = (f: Figure): Map<number, Made> => { let m = made.get(f); if (!m) made.set(f, (m = new Map())); return m; };

/** Its meshes: cast when they are first asked for, and kept. */
export function make(f: Figure, coarse = 1): Made {
  let m = kept(f).get(coarse);
  if (m) return m;
  first = false;
  const casts = casting(f, coarse);
  for (;;) {
    const step = casts.next();
    if (step.done) { m = step.value; break; }
  }
  kept(f).set(coarse, m);
  return m;
}

const waiting: { of: object; coarse: number; step: () => boolean }[] = [];
let busy = false;

/** Whether that is in the queue already. */
export const pending = (of: object, coarse: number): boolean => waiting.some((one) => one.of === of && one.coarse === coarse);

/** Casts something while nobody waits: `step` does a part of it, and says whether that was the last one. A part now and a part then, so that nothing stands still meanwhile. */
export function later(of: object, coarse: number, step: () => boolean): void {
  if (!pending(of, coarse)) waiting.push({ of, coarse, step });
  if (busy) return;
  busy = true;
  const go = () => {
    const until = performance.now() + 7;
    while (waiting.length && performance.now() < until) {
      if (!waiting[0].step()) continue;
      const { of } = waiting.shift()!;
      for (const told of heard) told(of);
    }
    busy = waiting.length > 0;
    if (busy) setTimeout(go, 4);
  };
  setTimeout(go, 0);
}

/** Another place to cast in, beside the page (caster.ts): it says whether it takes that one on, and calls `adopt` when it is done. */
let elsewhere: ((f: Figure, coarse: number) => boolean) | null = null;
export const castElsewhere = (there: typeof elsewhere): void => void (elsewhere = there);

/** A figure as it passes from there to here: meshes only, its parts by their number. */
export interface Parcel extends Omit<Made, "parts" | "clear"> {
  all: { part: number; mesh: Mesh; end: V3 | null }[];
}
export function parcel(f: Figure, coarse: number): Parcel {
  const { parts, clear, ...rest } = make(f, coarse);
  return { ...rest, all: [...parts, ...clear].map(({ part, mesh, end }) => ({ part: f.parts.indexOf(part), mesh, end })) };
}
export function adopt(f: Figure, coarse: number, { all, ...rest }: Parcel): void {
  const casts: Cast[] = all.map(({ part, mesh, end }) => ({ part: f.parts[part], mesh, end, name: `${part}` }));
  kept(f).set(coarse, { ...rest, parts: casts.filter(({ part }) => !part.stuff.clear), clear: casts.filter(({ part }) => part.stuff.clear) });
  for (const told of heard) told(f);
}

/** As fine as it is there: the whole of it is cast meanwhile, and until then it is the rough one. */
export function best(f: Figure, coarse: number): Made {
  return kept(f).get(coarse) ?? soon(f, coarse) ?? make(f, Math.max(coarse, ROUGH));
}
/** Whether it is there as fine as that. */
export const isCast = (f: Figure, coarse: number): boolean => kept(f).has(coarse);
/** The grid of small pictures: that much is cast in a moment. */
export const ROUGH = 1.8;

/** The same for who can wait: null until it has been cast. The first of a page is its own mascot, and that is never seen flat. */
export function soon(f: Figure, coarse: number): Made | null {
  const m = kept(f).get(coarse) ?? (first ? make(f, Math.max(coarse, ROUGH)) : null);
  if (m || pending(f, coarse) || elsewhere?.(f, coarse)) return m ?? null;
  const casts = casting(f, coarse);
  later(f, coarse, () => {
    const step = casts.next();
    if (step.done) kept(f).set(coarse, step.value);
    return step.done === true;
  });
  return null;
}

/** Whether something is still being cast on the page itself. */
export const casts = (): boolean => waiting.length > 0;

const heard = new Set<(of: object) => void>();
/** Called each time a figure, or a thing, is there that was waited for: pictures that don't move are drawn again then (still.ts). */
export function onCast(told: (of: object) => void): () => void {
  heard.add(told);
  return () => void heard.delete(told);
}

// ── Matrices, in columns ─────────────────────────────────────────────────────

export const one = (): M4 => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export function times(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[4 * c + r] = a[r] * b[4 * c] + a[4 + r] * b[4 * c + 1] + a[8 + r] * b[4 * c + 2] + a[12 + r] * b[4 * c + 3];
  return o;
}
export function at(x: number, y: number, z: number): M4 { const m = one(); m[12] = x; m[13] = y; m[14] = z; return m; }
export function size(x: number, y: number, z: number): M4 { const m = one(); m[0] = x; m[5] = y; m[10] = z; return m; }
export function turned([ax, ay, az]: V3): M4 {
  const t = turning(ax, ay, az);
  const m = one();
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m[4 * c + r] = t[3 * c + r];
  return m;
}
export const chain = (...all: M4[]): M4 => all.reduce(times);
/** Turned about a place. */
export const about = (p: V3, t: M4): M4 => chain(at(p[0], p[1], p[2]), t, at(-p[0], -p[1], -p[2]));
/** Turned about an axis through the middle, so far (rad). */
export function spun([x, y, z]: V3, angle: number): M4 {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const k = 1 - c;
  const m = one();
  m.set([c + x * x * k, y * x * k + z * s, z * x * k - y * s], 0);
  m.set([x * y * k - z * s, c + y * y * k, z * y * k + x * s], 4);
  m.set([x * z * k + y * s, y * z * k - x * s, c + z * z * k], 8);
  return m;
}
export const through = (m: M4, [x, y, z]: V3): V3 => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];

/** How much wider the grid is where there is no graphics card. */
export const BARE = 1.9;
/** So far down it goes when it sits. */
const SAT = 8;

export const sized = (by: number | V3 | undefined): M4 => (by === undefined ? one() : typeof by === "number" ? size(by, by, by) : size(by[0], by[1], by[2]));
export const moved = (bone: M4, move: Move, root: V3 = [0, 0, 0]): M4 =>
  chain(bone, at(...(move.at ?? [0, 0, 0])), about(move.about ?? root, times(turned(move.turn ?? [0, 0, 0]), sized(move.size))));

/** How wide the grid is for a picture of that size, where there is a graphics card and where there is none. */
export const grainOf = (studio: Studio, units: number): number => (studio.bare ? BARE : units > 1.6 ? ROUGH : 1);

/**
 * A limb against the body it hangs on: out of its shoulder, raised, and brought to the front. There its hand lies before
 * the belly, a hand's width from the other one (`reachOf`), whatever shape the body has.
 */
export function limbOf(f: Figure, a: Arm, side: number, small = 1): M4 {
  const r = Math.max(0, Math.min(1.5, a.raise));
  const { axis, angle } = reachOf(f);
  return chain(
    size(side, 1, 1), at(f.shoulder[0], f.shoulder[1], f.shoulder[2]), size(small, small, small),
    spun(axis, angle * a.fore),
    turned([0, 0, -(LIMB_REST + r * LIMB_TURN + a.wave)]),
    turned([0.22 * Math.sin(Math.min(r, 1) * Math.PI), 0, 0]),
    turned([0, (f.folds ?? 0) * Math.max(0, 1 - 1.3 * r), 0]),
  );
}

/** So small a limb is at the least for a room that is too narrow for it. */
const LEAST = 0.6;
const outer = new WeakMap<Mesh, Float32Array>();
/** The corners of a mesh that are furthest out, each way round: where these are, all of it is between them. */
function outermost(mesh: Mesh): Float32Array {
  let far = outer.get(mesh);
  if (far) return far;
  const ways: V3[] = [];
  for (let i = 0; i < 16; i++) for (const up of [-0.6, 0, 0.6]) ways.push([Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8), up]);
  const best = ways.map(() => [-Infinity, 0]);
  const d = mesh.data;
  for (let i = 0; i < d.length; i += STRIDE) {
    for (let w = 0; w < ways.length; w++) {
      const v = d[i]! * ways[w]![0] + d[i + 1]! * ways[w]![1] + d[i + 2]! * ways[w]![2];
      if (v > best[w]![0]!) best[w] = [v, i];
    }
  }
  // Each with how much of a bend it takes (`Form.gives`).
  far = new Float32Array(4 * ways.length);
  best.forEach(([, i], w) => far!.set([d[i!]!, d[i! + 1]!, d[i! + 2]!, d[i! + STRIDE - 1]!], 4 * w));
  outer.set(mesh, far);
  return far;
}

/** Where a figure's bones are this frame: what it wears and holds is drawn on them (things/). */
export interface Bones {
  root: M4; body: M4; head: M4;
  /** Its left limb and its right one; null for a head by itself. So its feet, where it has some. */
  limbs: readonly [M4, M4] | null;
  feet: readonly [M4, M4] | null;
  /** How much of it is there: a ghost fades. */
  here: number;
  /** What hangs on that bone loses the light that the head and the body take from it. */
  shade(on: Bone): void;
}

/** Where it stands this frame: the whole of it, its body and its head. `bust`: its head alone, at rest where it is. */
export function standing(f: Pick<Figure, "neck" | "whole" | "rolls">, p: Pose, bust = false): { root: M4; body: M4; head: M4 } {
  const neck = f.neck ?? NECK_Y;
  // One that is all of a piece and stands tilts and nods about where it stands; one that hangs, about its neck like the others.
  const stands = f.whole === "stands" && !bust;
  const still = bust ? one() : chain(
    at(p.aside, -p.lift + SAT * p.sit, 0),
    about([0, MIDDLE + 14, 0], turned([p.flip, 0, 0])),
    about([0, MIDDLE, 0], turned([0, 0, p.spin])),
    about([p.heel, GROUND, 0], chain(turned([p.dip + (stands ? p.pitch : 0), 0, p.lean + (stands ? p.roll : 0)]), size(p.sx, p.sy, p.sx))),
  );
  const rolled = bust ? null : f.rolls?.(p);
  const root = rolled ? moved(still, rolled) : still;
  const head = stands ? times(root, turned([0, p.yaw, 0])) : chain(root, at(0, neck + p.headDy, 0), turned([0, 0, p.roll]), turned([0, p.yaw, 0]), turned([p.pitch, 0, 0]), at(0, -neck, 0));
  return { root, head, body: f.whole && !bust ? head : times(root, turned([0, p.faces, 0])) };
}

/**
 * Draws it into the studio's sheet, which has been laid out for it (`Studio.begin`). `bust`: its head alone. `also` draws
 * what it has on and in its hands, between what is solid of it and what is glass.
 */
export function pose(studio: Studio, f: Figure, p: Pose, m: Made, bust = false, also?: (bones: Bones) => void): void {
  if (f.bears) p = f.bears(p);
  const { g } = p;
  let { root, body, head } = standing(f, p, bust);
  const other = size(-1, 1, 1);
  const bones = new Map<string, M4>([["body", body], ["body-", times(body, other)], ["head", head], ["head-", times(head, other)], ["floor", at(bust ? 0 : p.aside, 0, 0)], ["floor-", times(at(bust ? 0 : p.aside, 0, 0), other)]]);
  if (!bust) {
    for (const side of [-1, 1] as const) {
      const key = side < 0 ? "-" : "";
      bones.set(`limb${key}`, times(body, limbOf(f, p.arms[side < 0 ? 0 : 1], side)));
      const at0 = f.foot[0] * side;
      const fall = g.footfall(at0, side < 0 && !g.together ? 0.5 : 0);
      const [c, s] = [Math.cos(p.faces), Math.sin(p.faces)];
      // Sat down they lie in front of it with their soles to you, and swing.
      const out = f.foot[2] + 17 * p.sit;
      const swing = p.dangle * Math.sin(Math.PI * p.beat * 2 + (side < 0 ? Math.PI : 0));
      const wide = at0 * (1 + 0.35 * p.sit);
      const [fx, fz] = [wide * c + out * s, out * c - wide * s];
      bones.set(`foot${key}`, chain(root, at(fx + fall.x, GROUND + fall.y - (SAT + 3.5) * p.sit, fz), turned([0, 0, fall.turn * Math.abs(c)]), turned([-fall.turn * s, p.faces, 0]), turned([-1.3 * p.sit + 0.5 * swing, 0, 0]), size(side, 1, 1)));
    }
  }
  /** Where a part is this frame, but for what bends of it; null: it isn't there. */
  const placed = (part: Part, side: number): M4 | null => {
    if ((part.shows?.(p, side) ?? 1) < 0.01) return null;
    let bone = bones.get(side < 0 ? `${part.on}-` : part.on)!;
    if (part.trails && !bust) {
      const k = Math.min(1, Math.abs(Math.sin(p.faces)) / 0.78);
      bone = times(bone, about(part.root ?? [0, 0, 0], turned([0, side * part.trails * k * k * (3 - 2 * k), 0])));
    }
    const move = part.moves?.(p, side);
    if (part.moves && !move) return null;
    return move ? moved(bone, move, part.root) : bone;
  };
  const { swings } = p;
  const dt = swings ? Math.max(0, g.t - swings.t) : 0;
  // What swings does so before anything is fitted into its room: how far it is bent says how far it reaches.
  if (swings && !g.still && !studio.shading) {
    for (const { part, end, name } of [...m.parts, ...m.clear]) {
      if (!end || (bust && part.on !== "head")) continue;
      for (const side of part.both ? [1, -1] : [1]) {
        const bone = placed(part, side);
        if (!bone) continue;
        const key = side < 0 ? `${name}-` : name;
        const by = swung(swings, key, dt, bone, part.root!, end, part.loose);
        const bend = part.bend?.(p, side);
        swings.bent.set(key, bend ? [bend[0] + by[0], bend[1] + by[1], bend[2] + by[2]] : by);
      }
    }
  }
  if (!bust && p.room !== undefined) {
    const [room, tall] = p.room;
    /** How far to the left and to the right what hangs on these bones is seen, and how far up and down. */
    const seen = (on: (part: Part) => boolean, only = 0): [number, number, number, number] => {
      let [low, high, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const { part, mesh, name } of [...m.parts, ...m.clear]) {
        if (part.on === "floor" || !on(part)) continue;
        for (const side of part.both ? [1, -1] : [1]) {
          if (only && side !== only) continue;
          const bone = placed(part, side);
          if (!bone) continue;
          // Bent as it swings; else as it is told to.
          const bend = p.swings?.bent.get(side < 0 ? `${name}-` : name) ?? part.bend?.(p, side);
          const about = part.root ?? [0, 0, 0];
          const far = outermost(mesh);
          for (let i = 0; i < far.length; i += 4) {
            let at: V3 = [far[i]!, far[i + 1]!, far[i + 2]!];
            const gives = far[i + 3]!;
            if (bend && gives > 0) {
              // As the studio bends it (`swung` in its shader): about x, then y, then z.
              let [a, b, c] = [at[0] - about[0], at[1] - about[1], at[2] - about[2]];
              let [s, k] = [Math.sin(bend[0] * gives), Math.cos(bend[0] * gives)];
              [b, c] = [b * k + c * s, c * k - b * s];
              [s, k] = [Math.sin(bend[1] * gives), Math.cos(bend[1] * gives)];
              [a, c] = [a * k + c * s, c * k - a * s];
              [s, k] = [Math.sin(bend[2] * gives), Math.cos(bend[2] * gives)];
              [a, b] = [a * k - b * s, b * k + a * s];
              at = [about[0] + a, about[1] + b, about[2] + c];
            }
            const [x, y, z] = through(bone, at);
            const [is, up] = [x / (1 - z / AWAY), y / (1 - z / AWAY)];
            if (is < low) low = is;
            if (is > high) high = is;
            if (up < top) top = up;
            if (up > bottom) bottom = up;
          }
        }
      }
      return [low, high, top, bottom];
    };
    // A limb that reaches past where its room ends is smaller about its shoulder, by as much as brings its end inside.
    for (const side of [-1, 1] as const) {
      const [low, high] = seen((part) => part.on === "limb", side);
      if (!(high > low)) continue;
      const out = side < 0 ? -low : high;
      if (!(out > room)) continue;
      const [sx, , sz] = through(body, [side * f.shoulder[0], f.shoulder[1], f.shoulder[2]]);
      const from = (side * sx) / (1 - sz / AWAY);
      const small = Math.max(LEAST, Math.min(1, (room - from) / Math.max(1, out - from)));
      bones.set(side < 0 ? "limb-" : "limb", times(body, limbOf(f, p.arms[side < 0 ? 0 : 1], side, small)));
    }
    // And what is still past it, a tail, a leap: all of it is smaller where it is larger than its room (head over heels it
    // is as wide as it is tall), and goes as far in as takes it inside.
    const [low, high, top, bottom] = seen(() => true);
    if (high > low) {
      const k = Math.max(LEAST, Math.min(1, (2 * room) / (high - low), (2 * tall) / (bottom - top)));
      const [cx, cy] = [(low + high) / 2, (top + bottom) / 2];
      const into = (c: number, half: number, ends: number): number => (half >= ends ? -c : c + half > ends ? ends - c - half : c - half < -ends ? -ends - c + half : 0);
      const [bx, by] = [into(cx, (k * (high - low)) / 2, room), into(cy, (k * (bottom - top)) / 2, tall)];
      if (k < 0.999 || Math.abs(bx) > 0.01 || Math.abs(by) > 0.01) {
        const aside = chain(at(bx, by, 0), about([cx, cy, 0], size(k, k, k)));
        for (const [key, bone] of bones) bones.set(key, times(aside, bone));
        [root, body, head] = [times(aside, root), bones.get("body")!, bones.get("head")!];
      }
    }
  }
  const hb = through(head, [f.headBall[0], f.headBall[1], f.headBall[2]]);
  const bb = through(body, [f.bodyBall[0], f.bodyBall[1], f.bodyBall[2]]);
  const ball = (i: number, b: V3, r: number) => { const n = studio.near; n[4 * i] = b[0]; n[4 * i + 1] = b[1]; n[4 * i + 2] = b[2]; n[4 * i + 3] = r; };
  const light = (on: Bone) => {
    studio.near.fill(0);
    if (bust) return;
    if (on === "body") ball(0, hb, f.headBall[3]);
    else if (on === "limb") { ball(0, hb, f.headBall[3]); ball(1, bb, f.bodyBall[3] * 0.8); }
    else if (on === "foot" || on === "floor") ball(0, bb, f.bodyBall[3]);
  };
  const here = 1 - g.gone;
  let now: Bone | null = null;
  const draw = ({ part, mesh, end, name }: Cast) => {
    if (bust && part.on !== "head") return;
    if (now !== part.on) light((now = part.on));
    for (const side of part.both ? [1, -1] : [1]) {
      const much = part.shows?.(p, side) ?? 1;
      const bone = placed(part, side);
      if (!bone) continue;
      // As it swings (reckoned above; in the lamp's picture, as it was last drawn), or as it is told to bend.
      const told = part.bend?.(p, side);
      const bend = (end && swings && !g.still) || studio.shading ? swings?.bent.get(side < 0 ? `${name}-` : name) ?? told : told;
      const tint = part.tint ? part.tint(p, side) ?? undefined : part.changes ? p.tint : undefined;
      studio.part(mesh, bone, part.glows ? { ...part.stuff, glows: part.glows(p, side) } : part.stuff, bend, part.root, tint, here * much, part.upTo?.(p));
    }
  };
  m.parts.forEach(draw);
  if (m.collar && p.accent && !bust) {
    light("body");
    now = null;
    studio.part(m.collar, moved(body, { at: [0, 0.6 * p.headDy, 0], turn: [0.25 * p.pitch, 0, 0.4 * p.roll], about: [0, f.collar!.y, 0] }), COLLAR, undefined, undefined, [p.accent[0], p.accent[1], p.accent[2], 1], here);
  }
  const worn: Bones = { root, body, head, limbs: bust ? null : [bones.get("limb-")!, bones.get("limb")!], feet: bust ? null : [bones.get("foot-")!, bones.get("foot")!], here, shade: light };
  // What it has on throws its shadow too; eyes, mouths and glass don't.
  if (studio.shading) return also?.(worn);
  light("head");
  now = null;
  const { eye: e, mouth, cheeks } = f;
  const rode = (rides: Rides | undefined): M4 => (rides ? moved(head, rides(p)) : head);
  for (const side of e.single ? [1] : [1, -1]) {
    const bone = chain(
      e.rides ? moved(side < 0 ? times(head, other) : head, e.rides(p, side)) : side < 0 ? times(head, other) : head,
      side < 0 ? other : one(),
      at(m.eyeAt[0] * side, m.eyeAt[1], m.eyeAt[2]), turned([m.eyeTurn[0], m.eyeTurn[1] * side, 0]), turned([0, 0, -side * (e.tilt ?? 0)]),
      size(e.r * p.eyes.size, e.r * p.eyes.size * (e.tall ?? 1), e.r * p.eyes.size * (e.flat ?? 1)),
    );
    const look = lookOf(f, p, side);
    studio.eyeball(bone, e.r * p.eyes.size, look, here);
  }
  if (cheeks && m.cheek && g.blush > 0.02) for (const side of [1, -1]) studio.cheek(m.cheek, side < 0 ? times(rode(cheeks.rides), other) : rode(cheeks.rides), cheeks.color, cheeks.r, 0.72 * Math.min(1, g.blush), here);
  if (mouth && m.mouth) {
    const curl = (mouth.curl ?? 1.7) + 1.5 * g.happy - 2.6 * Math.min(1, Math.abs(g.slant)) - 1.2 * g.error;
    studio.mouth(m.mouth, rode(mouth.rides), { line: mouth.line, inside: mouth.inside, tongue: mouth.tongue, wide: mouth.wide, open: Math.min(1.05, g.mouth), tall: mouth.tall ?? 6, curl, two: mouth.two ?? 0, thick: mouth.thick ?? 0.62 }, here);
  }
  also?.(worn);
  m.clear.forEach(draw);
  if (swings) swings.t = g.t;
}

/** How an eye looks this frame: where its pupil is and how large, its lids, its mood. Whatever shows an eye again (a magnifying glass) shows it so. */
export function lookOf(f: Figure, p: Pose, side: number): EyeLook {
  const { g } = p;
  const e = f.eye;
  const pupil = 0.56 * p.eyes.wide * (1 - p.eyes.spiral) * (1 - g.love);
  const reach = Math.max(0, 1 - pupil - 0.06);
  let [ox, oy] = [(g.gazeX + side * g.apart) * 0.42 * (e.reach ?? 1), -g.gazeY * 0.42 * (e.reach ?? 1)];
  const d = Math.hypot(ox, oy);
  if (d > reach) { ox *= reach / d; oy *= reach / d; }
  const isSlit = e.slit ?? 0;
  const narrow = 1 + (0.42 + 0.58 * Math.min(1, Math.max(0, (p.eyes.wide - 0.5)) * 1.1) - 1) * isSlit;
  const skin = (c: Rgb): Rgb => (e.changes ? [c[0] + (p.tint[0] - c[0]) * p.tint[3], c[1] + (p.tint[1] - c[1]) * p.tint[3], c[2] + (p.tint[2] - c[2]) * p.tint[3]] : c);
  return {
    iris: irisOf(side > 0 ? e.right ?? e.iris : e.iris, g), rim: e.rim, pupil: e.pupil, lid: skin(e.lid), face: skin(e.face), line: e.line,
    at: [ox, oy], size: pupil, slit: narrow, isSlit, around: 1.13, side, lamp: e.lamp,
    open: Math.max(0, g.open * p.eyes.shut[side < 0 ? 0 : 1]), slant: e.single ? 0 : g.slant, happy: g.happy, love: g.love, spiral: p.eyes.spiral, turn: g.still ? 0 : g.t * 7 * side,
    lash: Math.max(0.055, 0.75 / e.r),
  };
}

const COLLAR: Stuff = { skin: 0, size: 1, depth: 0, gloss: 0.5 };
/** The longest step a swing is reckoned in (s). */
const STEP = 1 / 90;

/**
 * How far something loose bends because of what its bone did: its end hangs on a spring where it would be at rest, and
 * is as far behind as anything with a weight is. In angles about the bone's own axes, as `Part.bend` has them.
 */
export function swung(s: Swings, name: string, dt: number, bone: M4, root: V3, end: V3, loose: Part["loose"]): V3 {
  const long = Math.hypot(end[0], end[1], end[2]);
  const home = through(bone, [root[0] + end[0], root[1] + end[1], root[2] + end[2]]);
  let e = s.ends.get(name);
  if (!e || dt > 0.5) {
    s.ends.set(name, (e = new Float32Array([...home, 0, 0, 0])));
    return NO;
  }
  const [hz, rest] = loose || [Math.max(2.1, Math.min(6.5, 95 / long)), 0.2];
  const k = (2 * Math.PI * hz) ** 2;
  const c = 2 * rest * 2 * Math.PI * hz;
  for (let left = Math.min(dt, 0.1); left > 1e-5; left -= STEP) {
    const h = Math.min(left, STEP);
    for (let i = 0; i < 3; i++) {
      e[3 + i] += ((home[i] - e[i]) * k - e[3 + i] * c) * h;
      e[i] += e[3 + i] * h;
    }
  }
  // Never further than it could bend, however it was thrown about.
  let d: V3 = [e[0] - home[0], e[1] - home[1], e[2] - home[2]];
  const far = Math.hypot(d[0], d[1], d[2]);
  const most = 0.75 * long;
  if (far > most) {
    const by = most / far;
    d = [d[0] * by, d[1] * by, d[2] * by];
    for (let i = 0; i < 3; i++) e[i] = home[i] + d[i];
  }
  // Into the bone's own frame: it is a turn and hardly a stretch, so its columns take back.
  const l: V3 = [0, 4, 8].map((col) => (bone[col] * d[0] + bone[col + 1] * d[1] + bone[col + 2] * d[2]) / (bone[col] ** 2 + bone[col + 1] ** 2 + bone[col + 2] ** 2)) as unknown as V3;
  const w = 1 / (long * long);
  const [x, y, z] = [(end[1] * l[2] - end[2] * l[1]) * w, (end[2] * l[0] - end[0] * l[2]) * w, (end[0] * l[1] - end[1] * l[0]) * w];
  return [-x, y, z];
}
const NO: V3 = [0, 0, 0];

const AMBER: Rgb = [1, 0.42, 0.02];
const RED: Rgb = [0.86, 0.03, 0.03];
function irisOf(own: Rgb, g: Stage): Rgb {
  const to = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  return to(to(own, AMBER, g.amber), RED, g.red);
}
