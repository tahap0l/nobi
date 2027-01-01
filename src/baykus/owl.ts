// Nobi's night-watch owl — a small Canvas 2D character engine. The owl is
// the default; the other mascots (cast.ts) have bodies and parts of their own
// on the same engine, so they share every movement below.
//
// Geometry is authored in "owl units": the body box is 100 × 100 units centred
// on the origin (y grows downwards) and draw() maps it onto the caller's w × w
// area. Expression is a vector of pose parameters, each chased by its own
// spring, so moods, emotes and pokes blend into one another without hard cuts.
// update() owns all time; draw() is a pure function of the current state.
//
// Interruptions blend as well: a hop started in the air carries on from where
// the body is, a new reaction cross-fades from the one it replaces, and ears,
// tails, manes and tentacles trail the body. With the system's "reduce motion"
// setting nothing travels, shakes or spins: moods and reactions still show, as
// changes of expression and badges that fade in place.

import { best, grainOf, isCast, pose, soon, type Bones, type Figure, type Made, type Pose, type Swings } from "../clay/figure";
import { Air, carry, ready, THINGS, type Carried } from "../clay/things/index";
import { bearing, type OnIt } from "../clay/things/day";
import { lap } from "../clay/things/props";
import { broughtBy } from "../clay/things/tricks";
import { figureOf, lit } from "../clay/index";
import type { Studio } from "../clay/studio";
import { rgb as linear } from "../clay/cast";
import { Ease, Spring, clamp, lerp, seg } from "../core/anim";
import type { Seal } from "../core/letter";
import type { MascotTheme } from "../core/mascot-theme";
import { prefersReducedMotion } from "../core/motion";
import type { Garment, Outfit } from "../core/outfit";
import { doneOf, type Pastime, type Piece } from "../core/pastime";
import { isSign, RESTS_LEAST, type Lean, type Sign } from "./aim";
import { Answers } from "./answers";
import { CAST, type Character, type Gait, type Palette, type SignPlaces } from "./cast";
import { Carries, doorway, hourglass, LOOKS_AT_WATCH, satchel, strap, watch } from "./carries";
import { Clothes, ceiling } from "./clothes";
import { Garb, type Fit } from "./garb";
import { dance } from "./dance";
import { HALF, envelope as letterAt, note as noteAt } from "./envelope";
import { Gaze } from "./gaze";
import { signColors, standsOn, type Ground } from "./ground";
import { dip, knitting, umbrella, untilDip } from "./pastimes";
import { MOST_HELPERS, book, glasses, globe, headphones, helpers, laptop, magnifier, monocle, type Activity } from "./props";
import { smallThings } from "./quirks";
import { GESTURES, syllables, type Gesture, type Saying, type Told } from "./saying";
import { Headroom } from "./headroom";
import { drawBubble, drawCloud, drawSign, ownTint, type Inks } from "./signs";
import { NECK_Y, Stage, type Glow } from "./stage";
import { dayOf, type Mood, type Temper } from "./temper";
import { ROUND_NUMBERS, ROUND_SMALL } from "./rounds";
import { EVERYONE, OWN, type Kicks, type Moves, type Trick } from "./tricks";
import { Whims, drowsy, type Choice } from "./whims";

export type { Activity, Saying };

export type OwlMood =
  | "idle"
  | "working"
  | "thinking"
  | "approval"
  | "danger"
  | "question"
  | "error"
  | "finished"
  | "sleeping"
  | "dizzy"
  /** The microphone is open, and it is talked with: a wing behind the ear. */
  | "listening";

/**
 * One-shot reactions. `approve` and `deny` are what a person's decision on a
 * permission request looks like: a cheer with a nod, or a stern head shake.
 */
export type OwlEmote = "happy" | "love" | "annoyed" | "surprised" | "hoot" | "approve" | "deny";

/** What the island has its desktop twin do once: a reaction, a yawn, or some bars of a new song. */
export type OwlNews = OwlEmote | "yawn" | "dance";

const TAU = Math.PI * 2;

/** The light each mood throws on the mascot's edges, and how strong it is. */
const LIGHT: Record<OwlMood, readonly [color: string, a: number, tint?: number]> = {
  idle: ["#DCE6FF", 0.34],
  working: ["#5CAEFF", 0.6],
  thinking: ["#B39BFF", 0.6],
  approval: ["#FFB53F", 0.8, 0.8],
  danger: ["#FF4B5B", 0.95, 0.84],
  question: ["#FFB53F", 0.7, 0.7],
  error: ["#FF7A6B", 0.45, 0.5],
  finished: ["#4BE39C", 0.75, 0.66],
  sleeping: ["#9FB0FF", 0.3],
  dizzy: ["#B39BFF", 0.6],
  listening: ["#4FD6CC", 0.75, 0.6],
};

/** Parse "#rgb", "#rrggbb" or "#rrggbbaa" (the "#" is optional). Invalid input yields black. */
function hexToRGB(hex: string): [number, number, number] {
  let s = hex.trim();
  if (s.charCodeAt(0) === 35) s = s.slice(1);
  if (/^[0-9a-f]{3,4}$/i.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  if (!/^[0-9a-f]{6}/i.test(s)) return [0, 0, 0];
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgb(r: number, g: number, b: number): string {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** 0 at or below `a`, 1 at or above `b`, with an eased step in between. */
function smooth(t: number, a: number, b: number): number {
  const x = seg(t, a, b);
  return x * x * (3 - 2 * x);
}

/** An angle brought into (−π, π]: the same direction, without the whole turns. */
function wrapAngle(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

// Iris colours are quantised to a small grid so tint blends never allocate
// a new colour string per frame. One grid per iris colour.
const IRIS_STEPS = 16;
const irisCaches = new Map<string, string[]>();

function irisColor(iris: string, C: Palette, amber: number, red: number): string {
  let cache = irisCaches.get(iris);
  if (!cache) irisCaches.set(iris, (cache = []));
  const ai = Math.round(clamp(amber, 0, 1) * IRIS_STEPS);
  const ri = Math.round(clamp(red, 0, 1) * IRIS_STEPS);
  const key = ai * (IRIS_STEPS + 1) + ri;
  let c = cache[key];
  if (c === undefined) {
    const [r0, g0, b0] = hexToRGB(iris);
    const [r1, g1, b1] = hexToRGB(C.irisAmber);
    const [r2, g2, b2] = hexToRGB(C.irisRed);
    const a = ai / IRIS_STEPS;
    const r = ri / IRIS_STEPS;
    c = rgb(lerp(lerp(r0, r1, a), r2, r), lerp(lerp(g0, g1, a), g2, r), lerp(lerp(b0, b1, a), b2, r));
    cache[key] = c;
  }
  return c;
}

// ── Geometry (owl units) ────────────────────────────────────────────────────

/** The line its feet stand on, in hundredths of its width below its middle; squash and breathing are anchored here. */
export const GROUND = 48;

const DIZZY_EP = 2.4; // one swivel + wobble after three quick pokes
const BLINK_DUR = 0.3;
/** So long it looks at what was said beside it (`glance`). */
const GLANCE_S = 1.6;
const POKE_DUR = 0.45;
/** Small legs take many steps: two in this many seconds, with a small bob. */
const STEPS: Gait = { stride: 0.44, hold: 0.42, up: 6, bob: 2.6 };
/**
 * How fast the ground goes by on a stroll, owl units a second: what `stroll.rs`
 * moves the window by (WALK of its width, 124 to a body of 96, and a little more
 * between its soft ends). A foot that holds the ground goes back as fast.
 */
const GOING = 91;
/** How far the body leans over the foot it stands on (rad). */
const SWAY = 0.075;

/** How it goes on foot: at a walk, at a run, in hops with both feet at once, or on tiptoe. */
export type Way = "walk" | "run" | "hop" | "sneak";

/**
 * What each of them makes of a walk: how many times as fast the ground goes by (whoever moves it has the same
 * numbers: `GAITS` in stroll.rs), how long a stride takes and how much of it a foot holds the ground, how high the
 * foot and the body go, how far it leans into its way (rad) and how low it keeps (`Moves.tall`). In hops it is
 * `hops` off the ground between two of them.
 */
export const WAYS: Record<Way, { speed: number; stride: number; hold: number; up: number; bob: number; lean: number; low: number; hops?: number }> = {
  walk: { speed: 1, stride: 1, hold: 1, up: 1, bob: 1, lean: 0.045, low: 0 },
  run: { speed: 1.7, stride: 0.72, hold: 0.8, up: 1.4, bob: 1.6, lean: 0.12, low: -0.015 },
  hop: { speed: 1.15, stride: 1.15, hold: 0.62, up: 1, bob: 1, lean: 0.03, low: 0, hops: 11.5 },
  sneak: { speed: 0.55, stride: 1.45, hold: 1.12, up: 0.75, bob: 0.4, lean: 0.075, low: -0.07 },
};

/** A tail's end is about this far above the feet it leans about: so far out a lean of 1 rad takes it. */
const TAIL_ARM = 58;
/** In a narrow room (the desktop's window: 124 px about a mascot of 96) so far from its middle is the last that is seen, less a little air. */
const NARROW = 57;
/** And so far above and below its middle, where that window ends 81 units from it. */
const NARROW_TALL = 77;
/** So small a limb is at the least for that (`LEAST` in src/clay/figure.ts). */
const LEAST_LIMB = 0.5;
/** In a narrow room a body with a tail that stands far out goes no further towards it than this. */
const BODY_OUT = 2;

/** Whether a trick takes the body further to its right than to its left, as it is written. */
function goesRight(trick: Trick): boolean {
  const m = {} as Moves;
  let [right, left] = [0, 0];
  for (let i = 1; i < 24; i++) {
    m.x = m.lean = 0;
    trick.move?.(m, (trick.dur * i) / 24);
    const out = m.x + TAIL_ARM * m.lean;
    right = Math.max(right, out);
    left = Math.max(left, -out);
  }
  return right > left;
}

/**
 * How much of a walk shows: it goes to where it is sent at a steady rate, and is there at once where it is led
 * slowly. Feet have to keep up with the ground under them, and a spring would always be a moment behind.
 */
class Ramp {
  value = 0;
  target = 0;
  private readonly rate: number;

  constructor(rate: number) {
    this.rate = rate;
  }

  get settled(): boolean {
    return this.value === this.target;
  }

  step(dt: number): void {
    const left = this.target - this.value;
    const most = this.rate * dt;
    this.value += Math.abs(left) <= most ? left : Math.sign(left) * most;
  }
}
/** What it turns about in the air. */
const MIDDLE = 3;
const WAVE_DUR = 1.1;
/** It knocks on what it stands on: its foot, and its hand with it, come down at these moments (seconds), and it is done then. */
const KNOCKS = [0.4, 0.64, 0.88] as const;
const KNOCK_DUR = 1.35;
/** How far they are up, 0–1: slower up than down. */
const knockUp = (t: number): number => KNOCKS.reduce((up, at) => Math.max(up, smooth(t, at - 0.22, at - 0.07) * (1 - seg(t, at - 0.06, at) ** 2)), 0);
/** So far beside its middle the window of the one on the desktop goes, with a little air (ROOM in buddy/main.ts). */
const ROOM_BESIDE = 62;
/** A limb hangs so far outwards (rad), and turns up by so much more when it is raised by 1. */
const LIMB_REST = 0.12;
/** So many units its picture in the round is wide: wings, hats and a leap to the side have room in it. */
const ROUND_W = 160;
const STILL = { raise: 0, wave: 0, fore: 0 } as const;
/** How many of a canvas's pixels one of its units is now. */
function scaleOf(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
}
const glows = new Map<string, readonly [number, number, number]>();
/** The island's light as the studio reckons with it. */
function glowOf(hex: string): readonly [number, number, number] {
  let c = glows.get(hex);
  if (!c) glows.set(hex, (c = linear(hex)));
  return c;
}
const LIMB_TURN = 2.05;
const APPROVE_DUR = 1.8;
const DENY_DUR = 1.7;
const YAWN_DUR = 1.7;
/** Two bites and it is down, seconds. */
const CHEW_DUR = 0.86;
/** Quieter than this nobody says anything. */
const AUDIBLE = 0.06;
/** A gap between two words is no longer than this, and one between two sentences no longer than that, seconds. */
const WORD_GAP = 0.7;
const SENTENCE_GAP = 1.4;
/** The "no" head shake inside a deny, seconds. */
const SHAKE_DUR = 1.05;
/** How long a reaction takes to hand over to the one that replaces it, seconds. */
const XFADE = 0.18;
/** How long a trick takes to be dropped when something happens in the middle of it, seconds. */
const TRICK_DROP = 0.2;
/** Smaller than this (px) nobody could tell what a trick is about. */
const TRICK_SIZE = 44;
/**
 * Between two small things it rests for this share of its rest between two numbers (`setRests`), and no shorter
 * or longer than this, in seconds; and so much more often than what everybody does it does what only its kind does.
 */
const SMALL_REST = 0.24;
const SMALL_GAP = [2.3, 5.5] as const;
const OWN_WEIGHT = 4;
/** It stands for at least so long after a small thing before a number begins, seconds. */
const BETWEEN = 1.2;
/** What it does where anything more could not be seen, or is not wanted: no more than a look or a twitch (`stepIdle`). */
/** How often what only a figure in the round can do comes, against what everybody does: it is new, and it is what it is in the round for. */
const ROUND_WEIGHT = 1.8;
const TINY: readonly Choice[] = [
  { name: "glance", weight: 2 }, { name: "tilt", weight: 1.5 }, { name: "ear", weight: 1.5 }, { name: "tail", weight: 1 }, { name: "settle", weight: 1 },
];
/**
 * One thing because of another (`OwlEngine.aware`): what may come after what, and how likely. It yawned, so it
 * stretches; it sneezed, so it looks who saw. The first that the dice allow comes, a moment after.
 */
const THEN: Readonly<Record<string, readonly (readonly [name: string, chance: number])[]>> = {
  yawn: [["stretch", 0.5], ["shift", 0.25]],
  stretch: [["wiggle", 0.4], ["sigh", 0.25]],
  sneeze: [["around", 0.5], ["scratch", 0.3]],
  scratch: [["wiggle", 0.35]],
  hop: [["around", 0.3]],
  twice: [["around", 0.45]],
  sigh: [["shift", 0.4]],
  march: [["sigh", 0.3]],
  wave: [["shrug", 0.35]],
  around: [["shrug", 0.18], ["twice", 0.14]],
};
/** So long after the one thing the other comes (s): at least, and up to so much more. */
const THEN_IN = [1.3, 0.9] as const;
/** How often it stops short as it begins a small thing, thinks, and goes on or lets it be; and how often it lets it be. */
const BALKS = 0.13;
const GIVES_UP = 0.38;
/** A hand on it: how it takes a stroke, by turns; each lasts as long as the hand does. */
const PETS = ["lean", "melt", "push", "peer"] as const;
type Pet = (typeof PETS)[number];
/** How it is touched (`OwlEngine.touch`). */
export type Touch = "stroke" | "tickle" | "poke" | "lift" | "hold" | "setdown" | "drop" | "throw" | "catch" | "shake" | "near";
/** The colours that come over one that changes colour for the fun of it (`Moves.hue`). */
const HUES = ["#FF7A6B", "#FFB53F", "#5CAEFF", "#FF8FC8", "#B39BFF", "#4FD6CC"] as const;
/** Anticipation: the crouch before a hop takes off, seconds. */
const CROUCH = 0.07;
/** Between two bounces the feet stay down this long, so the landing squash happens on the ground. */
const GROUND_HOLD = 0.075;
/** Where the signs stand beside a head like the owl's; `Character.signs` has other places for other heads. */
const SIGN_AT: SignPlaces = {
  bang: [45, -44], question: [-42, -44], z: [30, -42], dots: [36, -48], drop: [41, -30], voice: [37, -22], badge: -55,
};
/** So far to the side a sleeper's z's may drift: a window ends there. */
const Z_FAR = 58;
/** What one z takes up, its edge and all. */
const Z_ROOM = 10;
/** The edge round a sign, in owl units. */
const SIGN_EDGE = 1.7;
/** The edge round what it has in mind, which is larger than the others. */
const SIGN_RIM = 2.3;
/** A sign of what it has in mind stands over its head for so long (s), and a dream beside it. */
const SIGN_S = 2.2;
const DREAM_S = 5.5;
/**
 * A sign has risen after so long (s) and fades for so long at its end; between the two it is drawn so often (ms),
 * and where nothing moves so often: there it only waits for its end. The same for a dream, in which nothing is quick.
 */
const SIGN_UP_S = 0.9;
const SIGN_OFF_S = 0.45;
const SIGN_MS = 50;
const SIGN_STILL_MS = 250;
const DREAM_UP_S = 1;
const DREAM_OFF_S = 0.7;
const DREAM_MS = 60;
/**
 * How large such a sign is, in owl units, and how large where there is no room for that; and the cloud of a dream
 * (so wide and so high before its puffs), with the sign in it.
 */
const SIGN_SIZE = 27;
const SIGN_LESS = 20;
/** So far it floats above whatever the head has on it, and so far it rises as it comes. */
const SIGN_GAP = 3;
const SIGN_RISES = 3;
/** Beside the crown it stands no further out than this: a window ends there. */
const SIGN_FAR = 63;
const CLOUD = [30, 21] as const;
const DREAMT = 14.5;
/** The line round a dream's cloud. */
const CLOUD_RIM = 1.1;

/** The edge of a sign: a faint sign has none, or it would be a smudge of its own on a ground that is not its colour. */
function signEdge(ctx: CanvasRenderingContext2D, width: number): void {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * a * a;
  ctx.lineWidth = width;
  ctx.strokeStyle = signColors().edge;
  ctx.stroke();
  ctx.globalAlpha = a;
}

/** The line on the canvas as a sign: a thin edge of the ground's own colour, then the line in its own. */
function lineSign(ctx: CanvasRenderingContext2D, color: string, width: number, edge: number): void {
  signEdge(ctx, width + 2 * edge);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** The shape on the canvas as a sign, with the same edge. */
function solidSign(ctx: CanvasRenderingContext2D, color: string, edge: number): void {
  signEdge(ctx, 2 * edge);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Attack/release envelope over a one-shot of length `dur`. */
function envelope(t: number, dur: number, attack: number, release: number): number {
  return Ease.inOut(seg(t, 0, attack)) * (1 - Ease.inOut(seg(t, dur - release, dur)));
}

/** Half-sine bump over [a, b]. */
function bump(t: number, a: number, b: number): number {
  return t <= a || t >= b ? 0 : Math.sin((Math.PI * (t - a)) / (b - a));
}

/** Where eyes are: to the left and to the right, or one in the middle. */
/** Where limbs are that are where the body is (`Character.limbsAt`). */
const AT_ITS_BODY = [0, 0, 1] as const;
const TWO_EYES = [-1, 1] as const;
const ONE_EYE = [0] as const;

/** What a reaction does with the head, at `u` seconds into it. */
interface HeadMotion {
  yaw: number;
  nod: number;
  roll: number;
  beak: number;
}

const HEAD_NOW: HeadMotion = { yaw: 0, nod: 0, roll: 0, beak: 0 };
const HEAD_WAS: HeadMotion = { yaw: 0, nod: 0, roll: 0, beak: 0 };

/** Body language of a decision: a head shake for "no", two nods for "yes", an open beak for a hoot. */
function emoteHead(e: OwlEmote | null, u: number, still: boolean, out: HeadMotion): HeadMotion {
  out.yaw = out.nod = out.roll = out.beak = 0;
  if (e === "deny") {
    if (u < SHAKE_DUR && !still) {
      const env = envelope(u, SHAKE_DUR, 0.1, 0.4);
      out.yaw = Math.sin(u * 16) * 0.5 * env;
      out.roll = Math.sin(u * 16 + 0.6) * 0.06 * env;
    }
  } else if (e === "approve") {
    if (!still) {
      out.nod = 3.6 * (bump(u, 0.08, 0.4) + 0.8 * bump(u, 0.46, 0.78));
      out.roll = Math.sin(u * 7) * 0.08 * envelope(u, APPROVE_DUR, 0.15, 0.5);
    }
  } else if (e === "hoot") {
    out.beak = bump(u, 0.12, 0.48) + bump(u, 0.6, 1.0);
  }
  return out;
}

// ── Pose vector ─────────────────────────────────────────────────────────────

const P = {
  open: 0, // eyelid openness (1 open … 0 shut)
  squint: 1, // extra closure of the left eye only
  slant: 2, // lid slant: + stern (inner corners low), − sad (outer corners low)
  eye: 3, // eye size multiplier
  pupil: 4, // pupil size multiplier
  happy: 5, // 0..1 morph to ^ ^ eyes
  spiral: 6, // 0..1 morph to spiral eyes
  tuft: 7, // ear tufts: −1 drooped · 0 rest · 1 fully raised
  puff: 8, // feather puff
  tilt: 9, // head roll (rad)
  nod: 10, // head lowered (units)
  wingL: 11, // left wing raise
  wingR: 12, // right wing raise
  amber: 13, // iris tint → amber
  red: 14, // iris tint → red
  gazeX: 15, // gaze bias (−1 left … 1 right)
  gazeY: 16, // gaze bias (−1 down … 1 up)
  blush: 17, // cheek blush
} as const;
type Param = keyof typeof P;
const NP = 18;
/** What takes its time on somebody of little weight (`Character.light`). */
const DRIFTS: ReadonlySet<number> = new Set([P.tuft, P.tilt, P.nod, P.wingL, P.wingR]);
const PARAMS = Object.keys(P) as Param[];

const REST: Record<Param, number> = {
  open: 1, squint: 0, slant: 0, eye: 1, pupil: 1, happy: 0, spiral: 0, tuft: 0, puff: 0,
  tilt: 0, nod: 0, wingL: 0, wingR: 0, amber: 0, red: 0, gazeX: 0, gazeY: 0, blush: 0,
};

/** Spring feel per parameter: [response s, damping ratio]. */
const FEEL: Record<Param, readonly [number, number]> = {
  open: [0.2, 0.85], squint: [0.3, 0.9], slant: [0.3, 0.85], eye: [0.3, 0.5],
  pupil: [0.25, 0.7], happy: [0.22, 1], spiral: [0.3, 1], tuft: [0.36, 0.42],
  puff: [0.36, 0.5], tilt: [0.5, 0.62], nod: [0.6, 0.8], wingL: [0.36, 0.55],
  wingR: [0.36, 0.55], amber: [0.4, 1], red: [0.4, 1], gazeX: [0.4, 0.9],
  gazeY: [0.4, 0.9], blush: [0.4, 1],
};

function fullPose(o: Partial<Record<Param, number>>): Float32Array {
  const a = new Float32Array(NP);
  for (const k of PARAMS) a[P[k]] = o[k] ?? REST[k];
  return a;
}

/** Partial pose: unset parameters are NaN and leave the mood pose untouched. */
function overlayPose(o: Partial<Record<Param, number>>): Float32Array {
  const a = new Float32Array(NP).fill(NaN);
  for (const k of PARAMS) {
    const v = o[k];
    if (v !== undefined) a[P[k]] = v;
  }
  return a;
}

const MOODS: readonly OwlMood[] = [
  "idle", "working", "thinking", "approval", "danger",
  "question", "error", "finished", "sleeping", "dizzy", "listening",
];
const M_WORK = 1;
const M_THINK = 2;
const M_APPROVAL = 3;
const M_DANGER = 4;
const M_QUESTION = 5;
const M_ERROR = 6;
const M_FINISHED = 7;
const M_SLEEP = 8;
const M_DIZZY = 9;
const M_LISTEN = 10;

const MOOD_POSE: Record<OwlMood, Float32Array> = {
  idle: fullPose({}),
  working: fullPose({ open: 0.93, pupil: 0.9, tuft: 0.25 }),
  thinking: fullPose({ open: 0.92, squint: 0.42, tilt: -0.17, gazeX: 0.45, gazeY: 0.75, tuft: 0.1 }),
  approval: fullPose({ eye: 1.12, pupil: 1.06, tuft: 0.7, wingR: 1, amber: 1 }),
  danger: fullPose({
    open: 0.58, slant: 0.62, eye: 1.04, pupil: 0.58, tuft: 1, puff: 1,
    wingL: 0.3, wingR: 0.3, red: 1,
  }),
  question: fullPose({ eye: 1.06, tilt: 0.3, tuft: 0.35, gazeX: -0.3, gazeY: 0.35 }),
  error: fullPose({ open: 0.5, slant: -0.7, tuft: -1, nod: 3, gazeY: -0.75, pupil: 0.95 }),
  finished: fullPose({ happy: 1, tuft: 0.45 }),
  sleeping: fullPose({ open: 0, tuft: -0.35, nod: 4.5, tilt: 0.07 }),
  dizzy: fullPose({ spiral: 1, tuft: -0.25 }),
  listening: fullPose({ eye: 1.1, pupil: 1.12, tuft: 0.85, tilt: 0.2, wingR: 0.84, gazeX: 0.2, gazeY: 0.15 }),
};

interface EmoteDef {
  dur: number;
  pose: Float32Array;
}

const EMOTES: Record<OwlEmote, EmoteDef> = {
  happy: { dur: 1.2, pose: overlayPose({ happy: 1, tuft: 0.55, spiral: 0 }) },
  love: {
    dur: 1.6,
    pose: overlayPose({ open: 1, slant: -0.1, eye: 1.16, blush: 1, tuft: 0.35, happy: 0, squint: 0, spiral: 0, gazeX: 0, gazeY: 0 }),
  },
  annoyed: {
    dur: 1.2,
    pose: overlayPose({ open: 0.48, slant: 0, tuft: -0.7, puff: 0.55, happy: 0, gazeX: 0, gazeY: 0 }),
  },
  surprised: {
    dur: 1.1,
    pose: overlayPose({ open: 1, slant: 0, eye: 1.3, pupil: 0.52, tuft: 1, puff: 0.8, happy: 0, squint: 0 }),
  },
  hoot: { dur: 1.4, pose: overlayPose({ open: 0.78, slant: 0, tuft: 0.25, happy: 0, squint: 0 }) },
  // Delighted: smiling eyes, rosy cheeks, ears up, both wings in the air.
  approve: {
    dur: APPROVE_DUR,
    pose: overlayPose({
      happy: 1, blush: 0.85, tuft: 1, wingL: 1, wingR: 1, eye: 1.06, slant: 0, squint: 0,
      spiral: 0, red: 0, amber: 0, puff: 0.15, gazeY: 0.2,
    }),
  },
  // Stern: narrowed, frowning eyes, ears pinned back, feathers bristling.
  deny: {
    dur: DENY_DUR,
    pose: overlayPose({
      open: 0.52, slant: 0.85, tuft: -0.6, puff: 0.75, eye: 0.96, pupil: 0.8, happy: 0, spiral: 0,
      red: 0.5, amber: 0, blush: 0, gazeX: 0, gazeY: 0, wingL: 0.35, wingR: 0.35,
    }),
  },
};

/** What a frame's motion adds up to, for the parts the engine places itself. */
interface Frame {
  headDy: number;
  roll: number;
  shakeX: number;
  sx: number;
  sy: number;
  puff: number;
  lag: number;
  /** Off the ground, and leaning about its feet, or about the one that far beside their middle. */
  lift: number;
  lean: number;
  heel: number;
}

let seedCounter = 0x2f6b1;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── Engine ──────────────────────────────────────────────────────────────────

/** The shortest pause between two drawings that is not every frame: every other one of a usual display. */
export const HALF_RATE_MS = 25;
/** Every frame, but no more than a hundred a second: a display may show 144 or 240, and each of them a whole drawing. */
const EVERY_FRAME_MS = 14;
/** The shortest pause without a graphics card, for a figure in the round. */
const BARE_PAUSE_MS = 42;
/** The longest, for a mascot that only breathes: a big one, and one as small as the pill's. */
const LONG_PAUSE_MS = [50, 110] as const;
/** So far (px) may the quickest part of it go between two drawings: nobody sees that much, and in the pill less. */
const UNSEEN = [0.25, 0.66] as const;
/**
 * A head that turns faster than this (rad a second) wants every frame. Slower, as
 * when it looks after a mouse that is busy elsewhere, every other one will do: its
 * face moves by some two pixels from one to the next.
 */
const QUICK_TURN = 1.3;
/** A head that turns faster than this (rad a second) blinks as it sets out. */
const QUICK_BLINK = 2.4;
/** What goes on by itself, in hundredths of its width a second: breathing and a swaying tail, eyes that wander, hands at work. */
const DRIFT = { breath: 5, eyes: 12, hands: 60 } as const;

/**
 * Asks for the next frame of a loop that is to draw again in `pause` ms
 * (`OwlEngine.pause`): the display's next one, or the first after a sleep, so that
 * nothing wakes the page 60 times a second only to see that nothing is due.
 * What it returns ends the sleep.
 */
export function nextFrame(frame: (now: number) => void, pause: number): () => void {
  if (pause < HALF_RATE_MS) {
    requestAnimationFrame(frame);
    return () => {};
  }
  const wake = () => {
    window.clearTimeout(sleep);
    sleep = 0;
    requestAnimationFrame(frame);
  };
  // A little early, so that it finds the frame it is meant for.
  let sleep = window.setTimeout(wake, pause - 8);
  return () => void (sleep && wake());
}

export class OwlEngine {
  /** Where the cursor is horizontally, −1..1 (right = +). */
  lookX = 0;
  /** Where the cursor is vertically, −1..1 (up = +). */
  lookY = 0;
  /** Extra canvas height (px) split above/below the body for particles. */
  overhang = 40;
  /** Called when three pokes land within ~1.2 s. */
  onDizzy: (() => void) | null = null;
  /** Flight pose used by the greeting: 0 perched … 1 wings spread and flapping. */
  flight = 0;
  /**
   * On its way somewhere on foot: −1 to the left … 1 to the right, 0 standing.
   * Whoever sets it moves the ground (the desktop mascot's window).
   */
  walk = 0;
  /** Thrown: how far round it has turned in the air, about its middle (rad, + to the right). */
  tumble = 0;
  /**
   * It shows somebody something: where that is from the middle of its face, in its own widths, right and up
   * positive. The wing on that side goes out to it and dabs at it: this here.
   */
  points: readonly [number, number] | null = null;
  private pointT = 0;
  /** How far that wing is held out, and which one it is. */
  private readonly reach = new Spring(0, 0.34, 0.72);
  private reaching: -1 | 1 = 1;
  /** Held still over something it bends down to that, and looks at it through its glasses. */
  stoops = false;
  private readonly stoopW = new Spring(0, 0.46, 0.78);
  private stoopT = 0;
  /**
   * Reduced motion: null follows the system's "reduce motion" setting, true or
   * false overrides it. When on, nothing hops, flaps, shakes or spins, nothing
   * moves on its own, and particles fade in place instead of flying.
   */
  reducedMotion: boolean | null = null;
  /**
   * Life of its own: breathing, random blinks and, when idle, the occasional
   * glance, head tilt or flick. Off for pictures that must come out the same on
   * every run (the installer's frames).
   */
  ambient = true;
  /** Idle glances, tilts and flicks (part of `ambient`; scripted scenes can switch just these off). */
  ambientIdle = true;

  private _accent: string | null = null;
  private accentDark = "";
  private who: Character = CAST.owl;
  private theme: MascotTheme = "owl";
  private signs: SignPlaces = { ...SIGN_AT, ...CAST.owl.signs };
  private readonly stage = new Stage();

  private mood: OwlMood = "idle";
  private moodI = 0;
  private t = 0;
  private readonly rnd: () => number;
  /** Idle behaviour has its own stream, so blinks and pokes stay as they were for a given seed. */
  private readonly rndIdle: () => number;

  private readonly springs: Spring[] = [];
  /** How far a picture's lids are lifted beyond open (`pose`). */
  private wide = 0;
  private readonly target = new Float32Array(NP);
  private readonly moodW = new Float32Array(MOODS.length);

  private readonly yaw = new Spring(0, 0.55, 0.78);
  private readonly pitch = new Spring(0, 0.6, 0.85);
  private readonly pupilX = new Spring(0, 0.14, 0.82);
  private readonly pupilY = new Spring(0, 0.14, 0.82);
  private readonly squash = new Spring(0, 0.34, 0.3); // + squash / − stretch
  private readonly ruffle = new Spring(0, 0.42, 0.4); // transient feather puff
  private readonly jolt = new Spring(0, 0.34, 0.42); // transient head roll
  /** Follow-through: + appendages trail downwards (the body rises or lands), − they float up (it falls). */
  private readonly lag = new Spring(0, 0.3, 0.32);
  /** A quick flick of one ear, tuft or crest (idle). */
  private readonly flick = new Spring(0, 0.16, 0.28);
  private flickSide = 1;
  /** A flick of the tail (idle). */
  private readonly tailFlick = new Spring(0, 0.24, 0.3);
  /** How far the right wing is up for a wave, eased in and out. */
  private readonly waveAmp = new Spring(0, 0.2, 1);
  /** How much of a walk shows, and which way; where in the stride it is. */
  private readonly walkW = new Ramp(9);
  private walkPh = 0;
  /**
   * How it goes while it is on its way (`walk`): whoever moves the ground moves it as fast as that takes
   * (`WAYS`). It keeps to the way it set out with until it stands again.
   */
  gait: Way = "walk";
  private goes: Way = "walk";
  /** Which way it was going a moment ago: it leans back as it sets off and on past where it stops (rad), and swings back. */
  private went = 0;
  private readonly poise = new Spring(0, 0.3, 0.42);
  /** What hangs on it stays behind when it goes to the side, and swings past (ears, a tail, a mane); where it was, for that. */
  private readonly drag = new Spring(0, 0.34, 0.38);
  private across = 0;
  /** Its body goes a little after what its eyes are on (rad). */
  private readonly heed = new Spring(0, 0.7, 0.78);
  /** How fast its head turned a moment ago (rad a second): a quick turn begins with a blink. And how far a trick had it turned. */
  private turning = 0;
  private turned = 0;
  /**
   * Its shadow on what it stands on, 0 to 1: for a mascot that stands on somebody's desktop. None where it has a
   * floor of its own (the island's light), and none for those who draw theirs themselves.
   */
  shadow = 0;
  /** The room it is drawn in is hardly wider than it is (the window of the mascot on the desktop): see `Character.tailOut`. */
  narrow = false;
  /** So far from the middle of its body its room ends this frame, as it is drawn; 0: nowhere near. */
  private span = 0;
  /** What it stands on is pulled along under it: how far it leans back (rad), and how far its ears are blown up or down. */
  private readonly tug = new Spring(0, 0.3, 0.55);
  private readonly tugUp = new Spring(0, 0.24, 0.6);

  /** What it holds while it works, and what it will hold once that is put away. */
  private prop: Activity | "knit" | "umbrella" | null = null;
  private wanted: Activity | null = null;
  /** What it does with its hands while it is calm, and the last thing it knitted at. */
  private pastime: Pastime | null = null;
  private piece: Piece | null = null;
  private readonly propW = new Spring(0, 0.32, 0.72);
  /** How many helpers it has in the air; a part of one comes or goes. */
  private readonly helpersW = new Spring(3, 0.4, 0.9);
  /** The letter in its hand, or that it has just given away: what its seal says; "note": what it runs off with. */
  private letter: Seal | "note" | null = null;
  private readonly letterW = new Spring(0, 0.36, 0.66);
  private readonly clothes = new Clothes();
  /** And what it has on its body beside that. */
  private readonly garb = new Garb();
  /** What it has with it on the desktop: the day in a satchel, an hourglass, a door (carries.ts). */
  readonly carries = new Carries();
  /** Headphones on while music plays. */
  private music = false;
  /** While it is `listening`: how loud the voice is, 0 to 1, and how much of that has reached its ears. */
  loud = 0;
  private heard = 0;
  /**
   * In a talk out loud: how loud its own voice is, 0 to 1; null outside of one. Its mouth goes with every
   * syllable. For as long as it speaks it turns to whoever it talks with, and its hands talk along.
   */
  voice: number | null = null;
  private mouth = 0;
  /** Seconds since it last said something, and since it last heard something. */
  private silent = Infinity;
  private unheard = 0;
  /** How much of its speaking shows, and in a talk, how much of its listening. */
  private readonly speaks = new Spring(0, 0.34, 0.9);
  private readonly attends = new Spring(1, 0.4, 0.8);
  private readonly musicW = new Spring(0, 0.4, 0.7);
  /** Seconds into the yawn before it falls asleep, −1 otherwise. */
  private yawnT = -1;
  /** Something is held out to it: it opens its mouth, and wide eyes. */
  gape = false;
  private readonly gapeW = new Spring(0, 0.26, 0.72);
  /** Seconds into eating it, −1 otherwise. */
  private chewT = -1;

  private emote: OwlEmote | null = null;
  private emoteT = 0;
  /** The reaction being replaced, faded out over XFADE. */
  private prevEmote: OwlEmote | null = null;
  private prevEmoteT = 0;
  private xfadeT = 0;
  private blinkT = -1; // 0..1 progress, −1 idle
  private blinkSide = 0; // 0 both eyes, −1 left only, 1 right only
  private blinkLen = BLINK_DUR;
  /** Its last blink was the first of two. */
  private blinkedTwice = false;
  private nextBlink = 2.5;
  // Hops: height above the ground (units) and its speed (units/s, + up) under the
  // current hop's gravity. A new hop kicks from wherever the body is.
  private lift = 0;
  private liftV = 0;
  private hopG = 0;
  private hopH = 0;
  private hopsLeft = 0;
  private crouchT = -1; // seconds of crouch left before the take-off
  private groundT = -1; // seconds left on the ground between two bounces
  private flapT = -1;
  private flapDur = 0.6;
  private flapN = 1;
  private flutter = false; // flap around the raised pose (approve) or one raise from rest (finished)
  private waveT = -1;
  private knockT = -1;
  private wavePh = 0;
  private pokeT = -1;
  private readonly pokes = [-9, -9, -9];
  private pokeI = 0;
  private dizzyT = -1; // poke-triggered dizzy episode
  private spinT = 0; // time spent in the dizzy mood
  private dangerT = 0;
  private breathPh = 0;
  /** 1 while the mascot moves on its own (breathing, sways), easing to 0 with reduced motion or ambient off. */
  private live = 1;
  // Idle micro-behaviours.
  private idleWait = 0;
  private nextIdle = 4;
  private idleT = -1;
  private idleLen = 0;
  private glanceX = 0;
  private glanceY = 0;
  private idleTilt = 0;
  /** So long it still looks at where something was said (`glance`). */
  private heeds = 0;
  // Tricks (tricks.ts): the one that is on, how far into it, how much of it shows, and which way round it is done.
  private trick: Trick | null = null;
  private trickT = 0;
  private trickW = 0;
  private trickDropped = false;
  private side: -1 | 1 = 1;
  /** The number that waits until the small thing that is on has been let go of, and whether somebody asked for it. */
  private pending: Trick | null = null;
  private pendingAsked = false;
  /** It was asked for this one: what it held in its hands is put away meanwhile. */
  private asked = false;
  /** Idle seconds until the next one, and whether the last one was its own. */
  private nextTrick = 14;
  private rests = 16;
  /** Somebody types beside it: no trick now, and none of the small things that are more than a look. */
  hushed = false;
  /** Its user wants quiet (an hour for it, a call): its numbers come as they do, and between them no more than a look. */
  quiet = false;
  private lastOwn = false;
  /** The small things it does between two numbers (fidgets.ts, quirks.ts), what there is to choose from, and which of the tiny ones it is at. */
  private small: readonly Trick[] = [];
  private choices: readonly Choice[] = [];
  private tiny: string | null = null;
  /** What it feels like next (whims.ts): of the small things, and of the numbers everybody has. */
  private readonly whims: Whims;
  private readonly numbers: Whims;
  /** The hour of the day, 0 to 23: late and early it would rather yawn than hop. */
  hour: () => number = () => new Date().getHours();
  /**
   * It minds what goes on: its eyes choose what they look at (gaze.ts), one thing leads to another, it stops short
   * when something happens beside it, and stands on one leg rather than on two. For a mascot somebody lives with
   * (the island, the desktop); a picture and a scripted scene leave it off, and there it is as it always was.
   */
  aware = false;
  /** How it is over minutes (temper.ts): what touches it is written there, and how it stands and what it chooses is read from it. */
  temper: Temper | null = null;
  /** What time it is, for its temper (ms). */
  clock: () => number = Date.now;
  private readonly gaze: Gaze;
  /** How it took a hand the last time: not that way again (answers.ts). */
  private readonly takes: Answers;
  /** What it is about just now has a say in how it stands there (`leans`); null: none, and all is as it always was. */
  private lean: Lean | null = null;
  /**
   * Where its eyes rest between two looks, from its face (−1 to 1; right and up are +): on whoever it keeps company,
   * on the work it watches. Null: ahead. Only one that minds what goes on has such a place (`aware`).
   */
  regard: readonly [number, number] | null = null;
  /** The small things there are to choose from with that taken in. */
  private leant: readonly Choice[] = [];
  /** What stands over its head, or beside it as a dream: which sign, how far into it (s), and for how long. */
  private signed: { what: Sign; t: number; dur: number; dream: boolean; at: { x: number; y: number; size: number } | null } | null = null;
  /** What its signs are drawn in before each ground, as far as that has been worked out. */
  private inks: Partial<Record<Ground, Inks>> = {};
  /** Its temper as it was last read, and when (in its own seconds): once a second is often enough. */
  private vigor = 0.7;
  private keen = 0.5;
  private fond = 0.5;
  private feels: Mood = "calm";
  private shy = 0;
  private rough = 0;
  private readAt = -Infinity;
  /** How hard it has worked of late, 0 to 1.5: it breathes faster and deeper for it. */
  private exert = 0;
  /** Which foot its weight is on (−1 its left, 1 its right, 0 both), and seconds until it shifts. */
  private readonly stance = new Spring(0, 1.1, 0.85);
  private shiftIn = 5;
  /** What comes of what it has just done, and in how many seconds. */
  private then: { name: string; in_: number } | null = null;
  /** It stops short in what it does: seconds left of that, whether it lets it be afterwards, and how far into a small thing it will. */
  private stops = 0;
  private givesUp = false;
  private balksAt = -1;
  /** What it says: the gesture, how far into the line (s), how long that is, how much of it shows, which way round, and what its syllables are made of. */
  private gesture: Gesture | null = null;
  private sayT = 0;
  private sayLen = 0;
  private sayW = 0;
  private saySide = 1;
  private saySeed = 0;
  private sayEnds = false;
  private readonly told: Told = { mouth: 0, roll: 0, turn: 0, lean: 0, tall: 0, lift: 0, x: 0, touch: 0, hold: 0 };
  /** A hand strokes it: how much of that shows, where the hand is (−1 to 1 across it), how it takes it this time, seconds since the last stroke, and for how long it has gone on. */
  private readonly petW = new Spring(0, 0.5, 0.9);
  private petAt = 0;
  private pet: Pet = "lean";
  private petIdle = 9;
  private petFor = 0;
  /** It is tickled: how much of that shows, seconds since the last of it, and for how long it has gone on. */
  private readonly tickleW = new Spring(0, 0.3, 0.8);
  private tickleIdle = 9;
  private tickleFor = 0;
  /** A hand has it up in the air and keeps still: it hangs there, and looks. */
  held = false;
  private readonly heldW = new Spring(0, 0.6, 0.9);
  /** A fright, and a joy, that come over it and go by themselves. */
  private readonly scare = new Spring(0, 0.9, 0.7);
  private readonly joy = new Spring(0, 1.2, 0.75);
  /** Seconds since it last shrank from a pointer that came fast. */
  private flinched = 9;
  /** When it last did what only its kind does about something beside it (`Character.heeds`), in its own seconds. */
  private heeded = -60;
  /** So many more small things come at once before it is still again, for one that does them in bursts (`Character.bursts`). */
  private atOnce = 0;
  /**
   * What is liquid in it (`Character.sloshes`) stays behind as it sets off, runs up its side as it stops, and swings
   * to rest; where its body was to the side a moment ago, for that.
   */
  private readonly slosh = new Spring(0, 0.85, 0.16);
  private sloshed = 0;
  /** How much it keeps to itself because its user wants quiet, or types: for one that shows that on itself. */
  private readonly hushW = new Spring(0, 0.6, 0.9);
  private readonly moves: Moves = {
    mouth: 0, roll: 0, turn: 0, lift: 0, x: 0, lean: 0, tall: 0, flight: 0, wag: 0, hold: 0, touch: 0, gone: 0, spin: 0, own: 0, other: 0, steps: 0, beat: 0,
    apart: 0, flush: 0, hue: 0, face: 0, flip: 0, dip: 0, sit: 0, dangle: 0,
  };
  private readonly aim = (part: Param, value: number) => {
    let k = P[part];
    // The other way round: what was to the left is to the right.
    if (this.side < 0) {
      if (part === "wingL") k = P.wingR;
      else if (part === "wingR") k = P.wingL;
      else if (part === "gazeX" || part === "tilt") value = -value;
    }
    this.target[k] = lerp(this.target[k], value, this.trickW);
  };
  private readonly kicks: Kicks = {
    squash: (v) => this.kick(this.squash, v),
    ruffle: (v) => this.kick(this.ruffle, v),
    jolt: (v) => this.kick(this.jolt, v * this.side),
    blink: () => this.blink(),
    hop: (height, seconds) => this.startHop(height, seconds, 1, false),
    flick: (side, v) => {
      this.flickSide = side * this.side;
      this.kick(this.flick, v);
    },
    tail: (v) => this.kick(this.tailFlick, v * this.side),
  };
  /** How wide it was last drawn (px), and into how high a canvas. */
  private drawn = 0;
  /** What it is in the round, where there is one of it (src/clay). */
  private figure: Figure | null = figureOf("owl");
  /** What is loose on it, and how it swings just now. */
  private readonly swings: Swings = { t: 0, ends: new Map(), bent: new Map() };
  /** Whether it was in the round when it last learnt what to do with itself. */
  private round = false;
  private drawnTall = 0;

  // Per-frame derived values shared by the draw helpers.
  private fDizzy = 0;
  private fSmall = 0; // 1 at island size, 0 from ~30 px: blends the small-size tweaks
  private fStill = false;

  private cacheCtx: CanvasRenderingContext2D | null = null;

  constructor(seed?: number) {
    this.stage.iris = (side) => {
      const C = this.who.colors;
      const own = side > 0 ? this.who.eye.right ?? C.iris : C.iris;
      return irisColor(own, C, this.springs[P.amber].value, this.springs[P.red].value);
    };
    const s = seed ?? (seedCounter = (seedCounter * 1103515245 + 12345) >>> 0);
    this.rnd = mulberry32(s);
    // What it does when it is left alone is another day every time it starts; a picture that names its seed gets the same one.
    this.rndIdle = mulberry32(s ^ 0x5bd1e995 ^ (seed === undefined ? Date.now() & 0x7fffffff : 0));
    this.whims = new Whims(this.rndIdle);
    this.numbers = new Whims(this.rndIdle);
    this.gaze = new Gaze(mulberry32(s ^ 0x2545f491 ^ (seed === undefined ? Date.now() & 0x7fffffff : 0)));
    // A stream of its own: what it did when it was left alone stays as it was for a given seed.
    this.takes = new Answers(mulberry32(s ^ 0x1b873593));
    this.learn();
    const rest = MOOD_POSE.idle;
    for (const k of PARAMS) {
      const [resp, damp] = FEEL[k];
      this.springs.push(new Spring(rest[P[k]], resp, damp));
    }
    this.moodW[0] = 1;
    this.nextBlink = 1.5 + this.rnd() * 3;
    this.breathPh = this.rnd() * TAU;
    this.nextIdle = 3 + this.rndIdle() * 3;
    this.nextTrick = 10 + this.rndIdle() * 12;
    this.fStill = this.stillNow();
    this.live = this.fStill ? 0 : 1;
  }

  /** Optional session colour, drawn as a collar band; null = none. */
  get accent(): string | null {
    return this._accent;
  }

  set accent(v: string | null) {
    if (v === this._accent) return;
    this._accent = v;
    if (v !== null) {
      const [r, g, b] = hexToRGB(v);
      this.accentDark = rgb(r * 0.62, g * 0.62, b * 0.62);
    }
  }

  private stillNow(): boolean {
    return this.reducedMotion ?? prefersReducedMotion();
  }

  /** A transient kick; with reduced motion only feather puffs remain, and softer. */
  private kick(spring: Spring, v: number): void {
    if (!this.fStill) spring.velocity += v;
    else if (spring === this.ruffle) spring.velocity += v * 0.4;
  }

  // ── Inputs ──────────────────────────────────────────────────────────────

  /** Which mascot to draw. Movement, moods and emotes are the same for all of them. */
  setSkin(theme: MascotTheme): void {
    const who = Object.prototype.hasOwnProperty.call(CAST, theme) ? CAST[theme] : CAST.owl;
    if (who === this.who && this.inRound === this.round) return;
    this.who = who;
    this.signs = { ...SIGN_AT, ...who.signs };
    this.inks = {};
    this.theme = who === CAST[theme] ? theme : "owl";
    this.figure = figureOf(this.theme);
    this.swings.ends.clear();
    this.swings.bent.clear();
    this.trick = this.pending = null;
    this.learn();
    this.cacheCtx = null; // gradients are per palette
  }

  /** What has yet to be cast of what was last drawn: flat until then. */
  awaits: object | null = null;
  /** A picture that is taken once and kept: what it has on is cast as it is drawn, however small it is, and not a moment later. */
  once = false;

  /** Whether there is a figure of it, and a studio to show it in. */
  private get inRound(): boolean {
    return this.figure !== null && lit() !== null;
  }

  /** The numbers anybody does: in the round there are more of them. Who has no feet leaves out what takes some. */
  private get numbersOf(): readonly Trick[] {
    if (!this.inRound) return EVERYONE;
    const feet = !this.who.glides && !this.who.rooted;
    return [...EVERYONE, ...ROUND_NUMBERS.filter((trick) => feet || !trick.feet)];
  }

  /** What this one does between its numbers: everybody's small things, its own more often, and the tiny ones. */
  private learn(): void {
    const { everybodys, own } = smallThings(this.theme);
    this.round = this.inRound;
    const round = this.round ? ROUND_SMALL : [];
    this.small = [...everybodys, ...own, ...round];
    this.choices = [
      ...TINY.filter(({ name }) => name !== "tail" || this.who.hasTail),
      ...round.map(({ name, suits }) => ({ name, weight: ROUND_WEIGHT, suits })),
      ...everybodys.map(({ name, suits }) => ({ name, weight: 1, suits })),
      ...own.map(({ name, suits }) => ({ name, weight: OWN_WEIGHT, suits })),
    ];
    // Who it is comes first: what only its kind does, before what everybody does.
    this.whims.owes(own.map(({ name }) => name));
    this.retilt();
  }

  /** The small things to choose from, as often as what it is about has them come: "own" stands for those only its kind has. */
  private retilt(): void {
    const small = this.lean?.small;
    if (small === undefined) {
      this.leant = this.choices;
      return;
    }
    const own = new Set(smallThings(this.theme).own.map(({ name }) => name));
    const times = (name: string): number => small[name] ?? (own.has(name) ? small.own ?? 1 : 1);
    this.leant = this.choices.map((choice) => ({ ...choice, weight: choice.weight * times(choice.name) })).filter(({ weight }) => weight > 0);
  }

  /**
   * What it is about has a say in how it stands there from now on (aim.ts): where its eyes are, which small things
   * come more often, and how long it rests between two numbers. Null: none any more.
   */
  leans(lean: Lean | null): void {
    if (lean === this.lean) return;
    this.lean = lean;
    this.retilt();
    // Its next number comes by the new measure, and not at once because the old one ran out meanwhile.
    this.nextTrick = this.restsNow * (0.6 + 0.9 * this.rndIdle());
  }

  /** How long it rests at least between two numbers just now, in seconds; Infinity: it does none. */
  private get restsNow(): number {
    const times = this.lean?.rests ?? 1;
    return times === 1 ? this.rests : Math.max(RESTS_LEAST, this.rests * times);
  }

  /** Something waits for its user, or it shows what they decided: nothing of its own stands over its head then. */
  private get needed(): boolean {
    return this.mood === "approval" || this.mood === "danger" || this.mood === "question" || this.emote === "approve" || this.emote === "deny";
  }

  /**
   * Its mind is made up, or something came true: `what` rises over its head, for `seconds`. Whether it does: never
   * while something waits for its user. With reduced motion it only fades in and out.
   */
  sign(what: Sign, seconds = SIGN_S): boolean {
    if (!isSign(what) || this.needed) return false;
    this.signed = { what, t: 0, dur: Math.max(0.6, seconds), dream: false, at: this.signPlace() };
    return true;
  }

  /** Asleep, it dreams of `what`: for `seconds` that stands where its z's are. Whether it does: only a sleeper dreams. */
  dream(what: Sign, seconds = DREAM_S): boolean {
    if (!isSign(what) || this.mood !== "sleeping") return false;
    this.signed = { what, t: 0, dur: Math.max(2, seconds), dream: true, at: null };
    return true;
  }

  /**
   * Where a sign has room: over its head, free of whatever that has on it (a hat, antlers, steam); where the window
   * ends before that, beside the crown, up and on the side its face isn't turned to; smaller only where neither
   * will do. Nobody can say where a figure ends but its drawing: it is drawn once, on nothing, as it stands now.
   * Null: it has not been drawn yet, and the sign stands where the badge of a decision would.
   */
  private signPlace(): { x: number; y: number; size: number } | null {
    const [w, h] = [this.drawn, this.drawnTall];
    if (!(w > 0 && h > 0)) return null;
    const s = w / 100;
    const k = clamp(0.36 / s, 1, 1.9);
    const tall = h / s;
    const ceiling = -tall / 2;
    const room = new Headroom(50, tall / 2);
    try {
      this.draw(room as unknown as CanvasRenderingContext2D, 100, tall);
    } catch {
      return null;
    } finally {
      // Its gradients are the real canvas's again with the next drawing.
      [this.drawn, this.drawnTall, this.cacheCtx] = [w, h, null];
    }
    const crown = room.top(0, 8);
    if (crown === Infinity) return null;
    const away = this.yaw.value > 0 ? -1 : 1;
    /** Where the smallest of them is least in the way, if it has room nowhere. */
    let least: { x: number; y: number; size: number; into: number } | null = null;
    for (const size of [SIGN_SIZE * k, (0.5 * (SIGN_SIZE + SIGN_LESS)) * k, SIGN_LESS * k]) {
      const half = size / 2 + SIGN_RIM * k;
      const highest = ceiling + half + 0.5;
      /** As low as it may stand about x, free of the figure. */
      const free = (x: number): number => room.top(x, half) - SIGN_GAP - half;
      if (free(0) >= highest) return { x: 0, y: free(0), size };
      // From beside the crown outwards, and as far out as the window goes.
      const far = SIGN_FAR - half;
      for (let out = half + 4; out < far + 2; out += 2) {
        for (const side of [away, -away]) {
          out = Math.min(out, far);
          const y = Math.max(highest, Math.min(free(side * out), crown + half));
          if (y <= free(side * out)) return { x: side * out, y, size };
          if (least === null || y - free(side * out) < least.into) least = { x: side * out, y, size, into: y - free(side * out) };
          if (out === far && side === -away) out = Infinity;
        }
      }
    }
    return least;
  }

  /** Whatever stands over its head, or in its dream, is gone at once: its bubble opens there. */
  unsign(): void {
    this.signed = null;
  }

  /** The sign that stands over its head or in its dream just now; null: none. */
  get showing(): Sign | null {
    return this.signed?.what ?? null;
  }

  /**
   * The colour of its own that its signs are drawn in before the ground its page stands on, and that ground's for the
   * rest. In the cloud of a dream it knows what lies behind them: the cloud, which is as light or as dark as that ground.
   */
  private signInks(dreamt = false): Inks {
    const stands = standsOn();
    const ground = dreamt && stands === "any" ? "light" : stands;
    return (this.inks[ground] ??= { tint: ownTint(this.who.colors, ground), ground: signColors().edge });
  }

  setMood(m: OwlMood): void {
    if (m === this.mood || !MOOD_POSE[m]) return;
    this.mood = m;
    this.moodI = MOODS.indexOf(m);
    switch (m) {
      case "finished":
        this.startHop(7, 0.36, 1, true);
        this.startFlap(0.62, 1, false);
        break;
      case "danger":
        this.dangerT = this.t;
        this.kick(this.ruffle, 7);
        break;
      case "approval":
        this.kick(this.squash, -3.5);
        break;
      case "question":
      case "listening":
        this.kick(this.squash, -2);
        break;
      case "error":
        this.kick(this.squash, 2.5);
        break;
      case "dizzy":
        this.spinT = 0;
        break;
      case "sleeping":
        this.yawn();
        break;
      default:
        break;
    }
    if (m !== "sleeping") this.yawnT = -1;
  }

  /** A long, wide yawn: as it falls asleep, and after hours of work (core/long-day.ts). */
  yawn(): void {
    if (!this.fStill && this.ambient && this.yawnT < 0) this.yawnT = 0;
  }

  /** Somebody says something beside it: it looks at the words for a moment, whatever it is at. */
  glance(): void {
    if (!this.fStill && this.ambient) this.heeds = GLANCE_S;
  }

  /** It got what was held out to it, and likes it. */
  swallow(): void {
    this.temper?.feel("fed", 1, this.clock(), this.hour());
    this.gape = false;
    this.chewT = 0;
    this.kick(this.squash, 3);
    this.triggerEmote("happy");
  }

  /** What belongs in its hands now: what it works with, or while it is calm its own things; never in the middle of a reaction. */
  private get holds(): typeof this.prop {
    if (this.emote !== null || this.asked) return null;
    if (this.mood === "working") return this.wanted;
    if (this.pastime === null || this.flight > 0) return null;
    if (this.pastime === "umbrella") return this.mood === "idle" || this.mood === "sleeping" ? "umbrella" : null;
    return this.mood === "idle" ? "knit" : null;
  }

  /** What the agent is doing while the mood is `working`; null for nothing in particular. `many`: as many helpers work for it, while it is "agents". */
  setActivity(a: Activity | null, many = 3): void {
    this.wanted = a;
    if (a !== "agents") return;
    this.helpersW.target = clamp(many, 1, MOST_HELPERS);
    // None of them comes or goes before anybody has seen them.
    if (this.prop !== "agents" || this.stillNow()) this.helpersW.set(this.helpersW.target);
  }

  /** What it does with its own hands while it is calm (core/pastime.ts); null for nothing. */
  setPastime(p: Pastime | null): void {
    this.pastime = p;
    if (p !== null && p !== "umbrella") this.piece = p;
  }

  /** It has a letter in its hand from now on, or the note it was sent off with, or none. Whatever else it holds, and whatever its mood is: that one waits for somebody. */
  setLetter(seal: Seal | "note" | null): void {
    if (seal !== null) this.letter = seal;
    this.letterW.target = seal === null ? 0 : 1;
    if (this.stillNow()) this.letterW.set(this.letterW.target);
  }

  /** Whether music is playing: an idle mascot puts its headphones on and nods along. */
  setMusic(on: boolean): void {
    this.music = on;
  }

  /** What it wears; null for nothing. It hops on and off again; on a mascot that has not moved yet it simply is on. `yarn`: a beanie it knitted itself. */
  setOutfit(outfit: Outfit | null, yarn: number | null = null): void {
    this.clothes.put(outfit, this.t === 0, yarn);
  }

  /** What it wears on its body beside that; null for nothing. It comes and goes as a hat does. */
  setGarment(garment: Garment | null): void {
    this.garb.put(garment, this.t === 0);
  }

  /** Whether the eyes have something to say, or need to be seen for another reason: dark glasses go up for that. */
  private get telling(): boolean {
    return (this.mood !== "idle" && this.mood !== "sleeping") || this.emote !== null || this.dizzyT >= 0;
  }

  /**
   * Holds an expression for a picture: call it after the last update and before
   * drawing. An `open` above 1 lifts the lids right out of sight.
   */
  pose(face: Partial<Record<Param, number>>): void {
    for (const [name, value] of Object.entries(face) as [Param, number][]) this.springs[P[name]].value = value;
    this.wide = Math.max(0, (face.open ?? 1) - 1);
  }

  triggerEmote(e: OwlEmote): void {
    if (!EMOTES[e]) return;
    this.handOver();
    this.emote = e;
    this.emoteT = 0;
    switch (e) {
      case "happy":
        this.startHop(6, 0.32, 2, true);
        break;
      case "surprised":
        // A startle has no wind-up.
        this.startHop(4, 0.26, 1, false);
        this.kick(this.ruffle, 9);
        break;
      case "annoyed":
        this.kick(this.ruffle, 4);
        break;
      case "love":
        this.kick(this.squash, -2.5);
        break;
      case "hoot":
        break;
      case "approve":
        // Two little jumps for joy, flapping all the way.
        this.startHop(8, 0.34, 2, true);
        this.startFlap(0.95, 3, true);
        this.kick(this.ruffle, 3);
        break;
      case "deny":
        // Puffs up and plants its feet. A blink in progress finishes on its own.
        this.kick(this.squash, 4);
        this.kick(this.ruffle, 8);
        break;
    }
  }

  /** The reaction on screen hands over to the next one instead of vanishing. */
  private handOver(): void {
    if (this.emote === null) return;
    this.prevEmote = this.emote;
    this.prevEmoteT = this.emoteT;
    this.xfadeT = 0;
  }

  blink(): void {
    if (this.blinkT >= 0) return;
    this.blinkT = 0;
    this.blinkSide = 0;
    this.blinkLen = BLINK_DUR;
  }

  poke(): void {
    const t = this.t;
    this.temper?.feel("poke", 1, this.clock(), this.hour());
    this.readAt = -Infinity;
    this.pokes[this.pokeI] = t;
    this.pokeI = (this.pokeI + 1) % this.pokes.length;
    this.pokeT = 0;
    this.kick(this.squash, 7);
    this.kick(this.ruffle, 10);
    const side = this.rnd() < 0.5 ? -1 : 1;
    this.kick(this.jolt, 3 * side);
    if (this.who.sloshes) this.kick(this.slosh, 2.6 * side);
    if (this.dizzyT >= 0) return;
    const oldest = Math.min(this.pokes[0], this.pokes[1], this.pokes[2]);
    if (t - oldest <= 1.2) {
      this.dizzyT = 0;
      this.pokes[0] = this.pokes[1] = this.pokes[2] = -9;
      this.handOver();
      this.emote = null;
      this.temper?.feel("shake", 0.6, this.clock(), this.hour());
      this.onDizzy?.();
    } else {
      // Poked again it does not make the face it made the last time; and one that is fond of the hand takes it as a game.
      const how = this.takes.to("poke", { mood: this.temper === null ? null : this.feels });
      this.triggerEmote(how === "start" ? "surprised" : how === "giggle" ? "happy" : how === "hoot" ? "hoot" : "annoyed");
    }
  }

  /** Landing squash (greeting). */
  land(strength = 1): void {
    this.kick(this.squash, 9 * strength);
    this.kick(this.ruffle, 3 * strength);
    // Now up one side, now up the other.
    if (this.who.sloshes) this.kick(this.slosh, (this.sloshed >= 0 ? -2.2 : 2.2) * strength);
  }

  /** What it stands on goes along so fast, in its own widths and heights a second (right and down are +); 0, 0: no more. */
  pull(x: number, y: number): void {
    this.tug.target = this.fStill ? 0 : -0.42 * Math.tanh(x / 10);
    this.tugUp.target = this.fStill ? 0 : -0.55 * Math.tanh(y / 7);
  }

  /** It has been turned about too often. */
  giddy(): void {
    this.temper?.feel("shake", 1, this.clock(), this.hour());
    if (this.fStill || this.dizzyT >= 0) return;
    this.dizzyT = 0;
    this.handOver();
    this.emote = null;
  }

  /** A wave of the right wing (greeting / hover). Waving again keeps the wing up. */
  wave(): void {
    this.waveT = 0;
  }

  /** Three taps with its foot and its hand on what it stands on, whatever its mood is: somebody waits in there. */
  knock(): void {
    if (!this.fStill) this.knockT = 0;
  }

  /**
   * Does something of its own accord now (tricks.ts): the trick only its kind
   * does, or `n` of the ones every mascot does. Nothing with reduced motion, and
   * nothing in the middle of something else.
   */
  play(n: number | "own" = "own"): void {
    if (this.fStill || this.playing || !this.free) return;
    this.start(n === "own" ? OWN[this.theme] : this.numbersOf[n % this.numbersOf.length], false);
  }

  /** Asked for its trick, or for a dance: whatever small thing it was doing can wait. For how many seconds it is busy with that; 0: it stays as it is. */
  perform(what: "own" | "dance"): number {
    if (this.fStill || this.mood !== "idle") return 0;
    this.emote = this.prevEmote = null;
    this.waveT = this.pokeT = this.dizzyT = -1;
    const trick = what === "dance" ? dance(this.theme) : OWN[this.theme];
    return trick.dur + this.start(trick, true);
  }

  /**
   * Does one of the things it does of its own accord now, by its name (`repertoire`): for a picture of it, and
   * for a page that has a reason of its own (a stretch once the work is done). Whether it has begun: not with
   * reduced motion, not in the middle of something else, and nothing it doesn't know.
   */
  act(name: string): boolean {
    if (this.fStill || this.playing || !this.free) return false;
    // "trick": its number; "own": a small thing only its kind has, and not the one it did last.
    if (name === "trick") {
      this.play("own");
      return this.playing || this.trick !== null;
    }
    if (name === "own") {
      const own = smallThings(this.theme).own;
      name = (own.find((one) => !this.whims.lately(one.name)) ?? own[0])?.name ?? name;
    }
    const trick = this.small.find((small) => small.name === name) ?? [OWN[this.theme], ...this.numbersOf, LOOKS_AT_WATCH].find((number) => number.name === name);
    if (trick) {
      this.start(trick, false);
      return true;
    }
    if (this.trick !== null || this.idleT >= 0 || !this.choices.some((choice) => choice.name === name)) return false;
    this.twitch(name, this.rndIdle() < 0.5 ? -1 : 1);
    return true;
  }

  /** Something stirs beside it, to its left (less than 0) or its right: the ear on that side turns to it. Not while it is at something, or may not move. */
  notice(side: number): void {
    if (this.fStill || !this.free || this.trick !== null || this.idleT >= 0) return;
    this.flickSide = side < 0 ? -1 : 1;
    this.flick.velocity += 8;
    this.heedful(0.5);
  }

  /** What only its kind does when something happens beside it (`Character.heeds`): now and then, and not twice in a quarter of a minute. */
  private heedful(chance: number): void {
    const own = this.who.heeds;
    if (own === undefined || !this.alive || this.t - this.heeded < 14 || this.rndIdle() >= chance) return;
    if (this.act(own)) this.heeded = this.t;
  }

  /**
   * Something happens beside it, at x, y from its face (−1 to 1; right and up are +): a bubble opens, a card
   * comes, a neighbour moves. It looks there for about `hold` seconds, eyes first; what matters (`much` of 1 or
   * more) stops it short in a small thing it is at, which it then goes on with or lets be. Nothing where it is not
   * `aware`, or may not move.
   */
  attend(x: number, y: number, much = 1, hold = 1.4): void {
    if (!this.alive) return;
    this.gaze.attend(x, y, much, hold);
    if (much >= 1 && this.trick?.small && this.stops <= 0 && !this.trickDropped) {
      this.stops = 0.3 + 0.4 * hold;
      this.givesUp = this.rndIdle() < 0.45;
    }
    if (much >= 0.8 && Math.abs(x) > 0.3 && this.trick === null) {
      this.flickSide = x < 0 ? -1 : 1;
      this.flick.velocity += 6;
    }
    // It stays with what happened for a moment before it is at its own things again.
    this.nextIdle = Math.max(this.nextIdle, this.idleWait + hold + 0.7);
    if (much >= 0.8 && this.trick === null && this.idleT < 0) this.heedful(0.55);
  }

  /**
   * It says something, of this kind: its head, its brows and its hands go with it (saying.ts), for `seconds` (the time the
   * line takes to say or to read; without, as long as suits the kind), and where no voice moves its mouth, that goes in
   * syllables. Whether it has begun: never over a request. With reduced motion only its face shows the kind.
   */
  say(kind: Saying, seconds?: number): boolean {
    const gesture = Object.prototype.hasOwnProperty.call(GESTURES, kind) ? GESTURES[kind] : null;
    if (gesture === null || this.mood === "approval" || this.mood === "danger" || this.mood === "question" || this.mood === "sleeping") return false;
    this.gesture = gesture;
    this.sayT = 0;
    this.sayLen = clamp(seconds !== undefined && seconds > 0 ? seconds : gesture.dur, 0.7, 30);
    this.sayEnds = false;
    this.saySide = gesture.sided && this.rndIdle() < 0.5 ? -1 : 1;
    this.saySeed = 1000 * this.rndIdle();
    // What it was at can wait.
    if (this.trick !== null) this.trickDropped = true;
    this.then = null;
    return true;
  }

  /** It stops in the middle of what it says. */
  hush(): void {
    this.sayEnds = true;
  }

  /** It says something just now, with or without a voice. */
  get saying(): boolean {
    return this.gesture !== null;
  }

  /**
   * A hand is on it. `at`: where, −1 to 1 across it; `much`: how strongly (how fast it was thrown). What it makes of
   * it depends on how it is, and it remembers (`temper`): a stroke is taken another way each time, a tickle is laughed
   * at, lifted it starts, set down gently it is glad, and thrown it has not forgotten a minute later.
   */
  touch(kind: Touch, at = 0, much = 1): void {
    if (kind === "poke") return this.poke();
    if (kind === "shake") return this.giddy();
    this.temper?.feel(kind, much, this.clock(), this.hour());
    this.readAt = -Infinity;
    if (this.fStill) return;
    switch (kind) {
      case "stroke":
        // A new hand: not the way it took the last one.
        if (this.petW.target === 0) {
          const others = PETS.filter((how) => how !== this.pet);
          this.pet = others[Math.floor(this.rndIdle() * others.length)];
          this.petFor = 0;
        }
        this.petAt = clamp(at, -1, 1);
        this.petIdle = 0;
        break;
      case "tickle":
        this.petAt = clamp(at, -1, 1);
        this.tickleIdle = 0;
        this.exert = Math.min(1.5, this.exert + 0.12);
        break;
      case "lift":
        // The first time it starts. Lifted again it knows the hand, and likes the ride or lets it happen.
        switch (this.takes.to("lift", { mood: this.temper === null ? null : this.feels })) {
          case "ride":
            this.kick(this.squash, -2.5);
            this.kick(this.ruffle, 3);
            this.joy.velocity += 7 * (0.5 + 0.5 * this.fond);
            break;
          case "limp":
            this.kick(this.squash, 2);
            this.kick(this.ruffle, 2.5);
            this.scare.velocity += 3;
            break;
          default:
            this.kick(this.squash, -2.5);
            this.kick(this.ruffle, 5);
            this.scare.velocity += 9 * (0.5 + 0.5 * Math.min(1.5, much));
        }
        break;
      case "setdown":
        // Glad to stand again; the next time it shakes its feathers into place, or looks up at the hand that put it there.
        switch (this.takes.to("setdown", { mood: this.temper === null ? null : this.feels })) {
          case "settle":
            this.springs[P.wingL].velocity += 2.4;
            this.springs[P.wingR].velocity += 1.6;
            this.ruffle.velocity += 2.5;
            this.joy.velocity += 3;
            break;
          case "look":
            if (this.alive) this.gaze.attend(0.5 * clamp(at, -1, 1), 0.85, 1, 0.9);
            this.blink();
            this.joy.velocity += 4;
            break;
          default:
            this.joy.velocity += 8 * (0.6 + 0.8 * this.fond);
        }
        break;
      case "drop":
        this.kick(this.ruffle, 6);
        this.scare.velocity += 9;
        this.then = { name: "wiggle", in_: 1.5 };
        break;
      case "throw":
        this.scare.velocity += 13;
        this.exert = Math.min(1.5, this.exert + 0.5);
        break;
      case "catch":
        this.joy.velocity += 9;
        break;
      case "near":
        // The hand that threw it comes back fast: it shrinks from it. One it is fond of: it is glad.
        if (this.rough > 0.3 && much >= 1 && this.flinched > 4) {
          this.flinched = 0;
          this.scare.velocity += 10;
          this.kick(this.squash, 2.4);
          this.poise.velocity += at < 0 ? 1.6 : -1.6;
        } else if (this.fond > 0.6 && this.rough < 0.1 && this.flinched > 6 && this.alive) {
          this.flinched = 0;
          this.joy.velocity += 5;
          this.flickSide = at < 0 ? -1 : 1;
          this.flick.velocity += 6;
        }
        break;
      default:
        break;
    }
  }

  /** How far its head hangs for how it is and what it shows, in hundredths of its width: without its breath and what swings. */
  get nod(): number {
    return this.springs[P.nod].value;
  }

  /** A hand has stroked or tickled it within the last moments: what it makes of that still shows. */
  get touchedLately(): boolean {
    return this.petIdle < 2.6 || this.tickleIdle < 1.1;
  }

  /** Begins a trick. A small thing that is on is let go of first: for how many seconds the trick waits for that. */
  private start(trick: Trick, asked: boolean): number {
    if (this.trick === null) {
      this.begin(trick, asked);
      return 0;
    }
    this.pending = trick;
    this.pendingAsked = asked;
    this.trickDropped = true;
    return TRICK_DROP;
  }

  private begin(trick: Trick, asked: boolean): void {
    this.trick = trick;
    this.trickT = this.trickW = 0;
    this.trickDropped = false;
    this.asked = asked;
    this.pending = null;
    this.side = trick.sided && this.rndIdle() < 0.5 ? -1 : 1;
    // A tail that stands far out has little room: what can be done either way round is done the way that takes it in.
    if (trick.sided && this.who.tailOut !== undefined) this.side = goesRight(trick) ? -1 : 1;
    (trick.small ? this.whims : this.numbers).did(trick.name);
    this.stops = 0;
    this.then = null;
    // Now and then it stops short as it sets out, and thinks: the more often the less sure of itself it is.
    const unsure = BALKS * (1.5 - this.vigor) * (this.feels === "playful" ? 0.4 : 1);
    this.balksAt = this.alive && !asked && trick.small && trick.dur >= 1.4 && this.rndIdle() < unsure ? Math.min(0.36, 0.2 * trick.dur) : -1;
    this.temper?.did(trick.name, this.clock(), this.hour());
    if (!trick.small) {
      this.temper?.feel("play", 1, this.clock(), this.hour());
      this.exert = Math.min(1.5, this.exert + 0.2);
    }
  }

  /** How long it rests at least between two tricks of its own accord, in seconds; Infinity: it plays none. */
  setRests(seconds: number): void {
    if (seconds === this.rests) return;
    this.rests = seconds;
    this.nextTrick = this.restsNow * (0.6 + 0.9 * this.rndIdle());
  }

  /** One of its numbers is on, or about to be: a trick or a dance, and none of the small things between them. */
  get playing(): boolean {
    return (this.trick !== null && !this.trick.small) || this.pending !== null;
  }

  /** What it is doing of its own accord just now, by name; null: nothing but standing there. */
  get doing(): string | null {
    return this.trick?.name ?? (this.idleT >= 0 ? this.tiny : null);
  }

  /** Everything it does of its own accord, by name: the number only its kind has, everybody's, and the small things: its own, everybody's, and the tiny ones. */
  get repertoire(): { number: string; numbers: string[]; own: string[]; small: string[]; tiny: string[] } {
    const { everybodys, own } = smallThings(this.theme);
    return {
      number: OWN[this.theme].name,
      numbers: this.numbersOf.map((trick) => trick.name),
      own: own.map((trick) => trick.name),
      small: everybodys.map((trick) => trick.name),
      tiny: this.choices.filter(({ name }) => TINY.some((tiny) => tiny.name === name)).map(({ name }) => name),
    };
  }

  /** Idle, with nothing else to do or to show. */
  private get free(): boolean {
    return (
      this.mood === "idle" && (this.prop === null || this.asked) && this.emote === null && this.prevEmote === null && this.pokeT < 0 &&
      this.dizzyT < 0 && this.flight === 0 && this.waveT < 0 && this.walk === 0 && this.tug.settled &&
      !this.carries.door && !this.carries.up
    );
  }

  /**
   * It minds what goes on just now (`aware`): idle, free to move, big enough for that to show, and not asked to be
   * calm. Else it is as it was before it minded anything. A page that has a pointer for it to look at tells it where
   * that is all the time then, and lets it choose.
   */
  get minds(): boolean {
    return this.alive;
  }

  private get alive(): boolean {
    return (
      this.aware && this.ambient && this.ambientIdle && !this.fStill && this.mood === "idle" && this.drawn >= TRICK_SIZE && !this.hushed &&
      !this.quiet && this.rests !== Infinity
    );
  }

  /** How much it breathes and sways: not at all where nothing may move, and half as much over its knitting, which goes on for hours. */
  private get liveTo(): number {
    return !this.ambient || this.fStill ? 0 : this.prop === "knit" ? 0.5 : 1;
  }

  /** Nothing is playing and every spring is at rest: the next frame would look like this one. */
  get calm(): boolean {
    if (
      this.emote !== null || this.prevEmote !== null || this.blinkT >= 0 || this.lift > 0 || this.liftV !== 0 ||
      this.crouchT >= 0 || this.groundT >= 0 || this.flapT >= 0 || this.waveT >= 0 || this.knockT >= 0 || this.pokeT >= 0 ||
      this.dizzyT >= 0 || this.flight > 0 || this.idleT >= 0 || this.heeds > 0 || this.trick !== null ||
      this.walk !== 0 || !this.walkW.settled || !this.tug.settled || !this.tugUp.settled || this.tumble !== 0 ||
      !this.poise.settled || !this.drag.settled || !this.heed.settled
    ) {
      return false;
    }
    if (this.moodW[this.moodI] < 0.995 || this.yawnT >= 0 || this.chewT >= 0 || !this.gapeW.settled) return false;
    if (this.mouth > 0.002 || !this.speaks.settled || !this.attends.settled) return false;
    if (!this.carries.calm) return false;
    if (!this.stoopW.settled || (this.stoopW.target > 0 && !this.fStill)) return false;
    if (!this.reach.settled || (this.points !== null && !this.fStill && this.pointT < 1.5)) return false;
    if (this.gesture !== null || this.stops > 0 || this.signed !== null) return false;
    if (!this.hushW.settled || (this.who.sloshes && !this.slosh.settled)) return false;
    if (!this.stance.settled || !this.petW.settled || !this.tickleW.settled || !this.heldW.settled || !this.scare.settled || !this.joy.settled) return false;
    if (this.holds !== this.prop || !this.propW.settled || !this.helpersW.settled || !this.letterW.settled || !this.musicW.settled) return false;
    if (Math.abs(this.live - this.liveTo) > 0.002 || !this.clothes.calm || !this.garb.calm) return false;
    for (let i = 0; i < NP; i++) if (!this.springs[i].settled) return false;
    return (
      this.yaw.settled && this.pitch.settled && this.pupilX.settled && this.pupilY.settled &&
      this.squash.settled && this.ruffle.settled && this.jolt.settled && this.lag.settled &&
      this.flick.settled && this.tailFlick.settled && this.waveAmp.settled
    );
  }

  /**
   * Whether the next frame differs from this one. Awake, the mascot breathes and
   * some moods loop (the working sway, the thinking dots), so it is always busy;
   * asleep, or with reduced motion, it rests once it is calm.
   */
  get busy(): boolean {
    if (!this.calm) return true;
    return this.mood !== "sleeping" && !this.fStill;
  }

  /**
   * Whether it moves fast enough to want every frame of the display. Breathing,
   * a swaying tail and typing paws look the same at every other one (`HALF_RATE_MS`),
   * for half the work; hops, reactions and a head that turns do not.
   */
  get brisk(): boolean {
    if (
      this.emote !== null || this.prevEmote !== null || this.lift > 0 || this.liftV !== 0 || this.crouchT >= 0 ||
      this.groundT >= 0 || this.flapT >= 0 || this.waveT >= 0 || this.knockT >= 0 || this.pokeT >= 0 || this.dizzyT >= 0 || this.flight > 0 ||
      (this.trick !== null && !this.trick.small) || this.walk !== 0 || this.clothes.hops || this.garb.hops || this.tumble !== 0
    ) {
      return true;
    }
    if (this.moodW[this.moodI] < 0.98 || Math.abs(this.yaw.velocity) > QUICK_TURN) return true;
    if (this.fStill) return false;
    return this.mood === "dizzy" || (this.mood === "danger" && (this.t - this.dangerT) % 1.5 < 0.4);
  }

  /**
   * How long its next drawing may wait (ms) when it is `w` px wide: a frame while it
   * is `brisk`, else until its quickest part has gone so little a way that nobody
   * could tell. Breathing, nothing on a mascot of 108 px moves by more than some 5 px
   * a second, and in the pill by 1; hands at work, a blink or a look want more.
   */
  pause(w: number): number {
    const pause = this.pauseFor(w);
    // Where the processor does a graphics card's work it has every third frame to do it in.
    return w >= TRICK_SIZE && this.figure && lit()?.bare ? Math.max(pause, BARE_PAUSE_MS) : pause;
  }

  private pauseFor(w: number): number {
    const small = w < TRICK_SIZE ? 1 : 0;
    if (this.brisk) return small ? HALF_RATE_MS : EVERY_FRAME_MS;
    // What stands over its head, or in its dream: every other frame while it comes and goes.
    const signs = this.signPause();
    if (signs <= HALF_RATE_MS) return HALF_RATE_MS;
    // A sleeper's breath is slow enough to be drawn as often as its dream.
    if (this.signed?.dream) return signs;
    // One of the small things between two tricks, or what it does while it speaks: every other frame shows it as well.
    if (this.trick !== null || this.gesture !== null || this.tickleW.value > 0.05) return HALF_RATE_MS;
    const v = (spring: Spring, reach: number) => Math.abs(spring.velocity) * reach;
    const of = (part: Param, reach: number) => v(this.springs[P[part]], reach);
    const { flows = 0 } = this.who;
    const own = (typeof flows === "number" ? flows : flows(this.stage)) * this.live;
    let fast = Math.max(
      DRIFT.breath * this.live * (1 + this.exert), own, this.clothes.speed, this.garb.speed, v(this.stance, 5), v(this.slosh, 26), v(this.hushW, 30), v(this.petW, 12), v(this.heldW, 10), v(this.scare, 14), v(this.joy, 16), v(this.yaw, 38), v(this.pitch, 4), v(this.pupilX, 4), v(this.pupilY, 4),
      v(this.squash, 9), v(this.ruffle, 5), v(this.jolt, 6), v(this.lag, 6), v(this.flick, 14), v(this.tailFlick, 40), v(this.tug, 90),
      this.carries.speed, v(this.reach, 20), v(this.stoopW, 40), v(this.propW, 30), v(this.letterW, 30), v(this.musicW, 30), v(this.poise, 60), v(this.drag, 40), v(this.heed, 60), of("open", 24), of("happy", 20), of("eye", 14), of("pupil", 8), of("tuft", 14),
      of("puff", 6), of("tilt", 45), of("nod", 1), of("wingL", 55), of("wingR", 55),
    );
    if (this.yawnT >= 0 || this.heard > 0.02 || this.mouth > 0.02 || this.chewT >= 0 || !this.gapeW.settled) fast = DRIFT.hands;
    if (this.musicW.value > 0.02 || this.mood === "approval") fast = Math.max(fast, DRIFT.eyes);
    // A tail wags for joy.
    if (this.springs[P.happy].value > 0.1 || this.springs[P.blush].value > 0.1) fast = DRIFT.hands;
    if (this.mood === "working") {
      const { prop } = this;
      // The page and the globe of the pill's are too small to see them turn.
      const hands = prop === "write" || prop === "run" || prop === "agents" || (!small && (prop === "read" || prop === "web"));
      fast = Math.max(small ? own : fast, hands ? DRIFT.hands : DRIFT.eyes);
    }
    if (this.prop === "knit" && !small && untilDip(this.t) === 0) fast = Math.max(fast, DRIFT.eyes);
    if (this.blinkT >= 0) return HALF_RATE_MS;
    const long = LONG_PAUSE_MS[small] / Math.max(this.live, 0.5);
    return Math.min(signs, clamp(Math.min((UNSEEN[small] * 1e5) / (fast * w), 1e3 * this.before), HALF_RATE_MS, long));
  }

  /** How long a drawing may wait for what stands over its head or in its dream (ms): it sways a little while it stands there. Infinity: nothing does. */
  private signPause(): number {
    const { signed } = this;
    if (signed === null) return Infinity;
    const { t, dur, dream } = signed;
    const [up, off, stands] = dream ? [DREAM_UP_S, DREAM_OFF_S, DREAM_MS] : [SIGN_UP_S, SIGN_OFF_S, SIGN_MS];
    return t > up && t < dur - off ? (this.fStill ? SIGN_STILL_MS : stands) : HALF_RATE_MS;
  }

  /** Seconds until it does something quick by itself (a blink, a twitch, a shake), so that no drawing comes late for that. */
  private get before(): number {
    let s = this.ambient && this.mood !== "sleeping" ? this.nextBlink : Infinity;
    if (this.mood === "danger") s = Math.min(s, 1.5 - ((this.t - this.dangerT) % 1.5));
    if (this.mood !== "idle") return s;
    if (this.prop === "knit") s = Math.min(s, untilDip(this.t) || Infinity);
    if (this.alive) s = Math.min(s, this.gaze.before, this.then?.in_ ?? Infinity);
    return Math.min(s, this.nextIdle - this.idleWait, this.nextTrick > 0 ? this.nextTrick : Infinity);
  }

  // ── Simulation ──────────────────────────────────────────────────────────

  update(dt: number): void {
    if (!(dt > 0)) return; // also rejects NaN
    dt = Math.min(dt, 0.05);
    const t = (this.t += dt);
    const still = (this.fStill = this.stillNow());
    this.mind();
    // What it has just done to itself wears off: it gets its breath back, sooner when it is fresh.
    if (this.exert > 0) {
      this.exert *= Math.exp(-dt / (5 + 6 * (1 - this.vigor)));
      if (this.exert < 1e-3) this.exert = 0;
    }
    if (this.walk !== 0 && !still) this.exert = Math.min(1.5, this.exert + dt * 0.5 * Math.max(0, WAYS[this.goes].speed - 0.6));
    if (this.flight > 0.5 && !still) this.exert = Math.min(1.5, this.exert + dt * 0.3);
    this.touched(dt);

    const kw = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < MOODS.length; i++) {
      const w = this.moodW[i];
      this.moodW[i] = w + ((MOODS[i] === this.mood ? 1 : 0) - w) * kw;
    }
    // Breathing and sways fade out (and back in) rather than stopping dead.
    const { liveTo } = this;
    this.live += (liveTo - this.live) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.live - liveTo) < 0.001) this.live = liveTo;

    // One-shot timers.
    if (this.emote !== null) {
      this.emoteT += dt;
      if (this.emoteT >= EMOTES[this.emote].dur) {
        this.emote = null;
        this.emoteT = 0;
      }
    }
    if (this.prevEmote !== null) {
      this.prevEmoteT += dt;
      this.xfadeT += dt;
      if (this.xfadeT >= XFADE || this.prevEmoteT >= EMOTES[this.prevEmote].dur) this.prevEmote = null;
    }
    if (this.dizzyT >= 0) {
      this.dizzyT += dt;
      if (this.dizzyT >= DIZZY_EP) this.dizzyT = -1;
    }
    if (this.mood === "dizzy") this.spinT += dt;
    if (this.pokeT >= 0 && (this.pokeT += dt) > POKE_DUR) this.pokeT = -1;
    if (this.waveT >= 0 && (this.waveT += dt) > WAVE_DUR) this.waveT = -1;
    if (this.knockT >= 0) {
      const was = this.knockT;
      this.knockT += dt;
      // Each tap goes through it.
      if (KNOCKS.some((at) => was < at && this.knockT >= at)) this.kick(this.squash, 1.7);
      if (this.knockT > KNOCK_DUR || still) this.knockT = -1;
    }
    if (this.flapT >= 0 && (this.flapT += dt) > this.flapDur) this.flapT = -1;
    if (this.yawnT >= 0 && (this.yawnT += dt) > YAWN_DUR) this.yawnT = -1;
    if (this.chewT >= 0 && (this.chewT += dt) > CHEW_DUR) this.chewT = -1;
    this.gapeW.target = this.gape ? 1 : 0;
    this.gapeW.step(dt);
    // What stands over its head goes when its time is over, and at once when something waits for its user; a dream goes with the sleep.
    if (this.signed !== null && ((this.signed.t += dt) >= this.signed.dur || (this.signed.dream ? this.mood !== "sleeping" : this.needed))) this.signed = null;
    this.stepHop(dt);
    this.stepBlink(dt);
    this.stepIdle(dt);
    this.stepTrick(dt);

    const sleepW = this.moodW[M_SLEEP];
    // It breathes faster after a run, slower when it is worn out or stroked, and slowest asleep.
    const breathes = (1 + 0.8 * this.exert) * (this.temper === null ? 1 : lerp(0.86, 1.06, this.vigor)) * (1 - 0.2 * clamp(this.petW.value, 0, 1));
    if (this.live > 0) this.breathPh = (this.breathPh + dt * lerp(2.25, 1.55, sleepW) * breathes) % TAU;

    // One prop is put away before the next is taken out.
    const holds = this.holds;
    if (holds !== this.prop && this.propW.value < 0.04) this.prop = holds;
    this.propW.target = holds !== null && holds === this.prop ? 1 : 0;
    this.propW.step(dt);
    this.helpersW.step(dt);
    this.letterW.step(dt);
    if (this.letterW.target === 0 && this.letterW.settled) this.letter = null;
    this.musicW.target = this.music && this.mood === "idle" ? 1 : 0;
    this.musicW.step(dt);

    // Pose targets: mood, then emote overlay, then transient overrides.
    const tg = this.target;
    tg.set(MOOD_POSE[this.mood]);
    if (this.mood === "idle" && !still) {
      if (this.temper !== null) this.bearing(tg);
      // What it is about shows in how it carries itself: heavy lids before a nap, its head up and its ears pricked where it looks on.
      const { lean } = this;
      if (lean !== null) {
        tg[P.open] *= lean.lids;
        tg[P.nod] += lean.head;
        tg[P.tuft] += lean.ears;
      }
    }
    if (this.prop !== null) this.workPose(tg, clamp(this.propW.value, 0, 1));
    // Held out a little, so that its seal is to be seen.
    if (this.letter !== null) tg[P.wingR] = lerp(tg[P.wingR], Math.max(tg[P.wingR], 0.26), clamp(this.letterW.value, 0, 1));
    this.pointT = this.points ? this.pointT + dt : 0;
    if (this.points) this.pointPose(tg, this.points);
    this.reach.target = this.points ? 1 : 0;
    this.reach.step(dt);
    if (this.yawnT >= 0) {
      const wide = bump(this.yawnT, 0.1, YAWN_DUR);
      tg[P.nod] = lerp(tg[P.nod], -4, wide);
      tg[P.open] = lerp(tg[P.open], Math.min(tg[P.open], 0.08), wide);
    }
    const gape = clamp(this.gapeW.value, 0, 1);
    if (gape > 0.001) {
      for (const [part, value] of [[P.open, 1], [P.eye, 1.16], [P.pupil, 1.18], [P.tuft, 0.8], [P.nod, -2.5], [P.happy, 0]] as const) tg[part] = lerp(tg[part], value, gape);
    }
    this.trick?.look?.(this.aim, this.trickT);
    if (this.emote !== null) {
      const def = EMOTES[this.emote];
      const env = envelope(this.emoteT, def.dur, 0.12, 0.3);
      for (let i = 0; i < NP; i++) {
        const v = def.pose[i];
        if (v === v) tg[i] = lerp(tg[i], v, env);
      }
    }
    this.talk(tg, dt);
    this.speak(tg, dt);
    this.handled(tg);
    this.stoop(tg, dt);
    this.bears(tg, dt);
    const ep = this.dizzyT >= 0 ? envelope(this.dizzyT, DIZZY_EP, 0.08, 0.45) : 0;
    if (ep > 0) {
      tg[P.spiral] = lerp(tg[P.spiral], 1, ep);
      tg[P.happy] *= 1 - ep;
      tg[P.open] = lerp(tg[P.open], 1, ep);
      tg[P.slant] *= 1 - ep;
      tg[P.tuft] = lerp(tg[P.tuft], -0.25, ep);
    }
    if (this.pokeT >= 0) tg[P.open] *= 1 - 0.75 * bump(this.pokeT, 0, POKE_DUR);
    if (!still) tg[P.tuft] += 0.12 * this.moodW[M_APPROVAL] * (0.5 - 0.5 * Math.cos((TAU * t) / 1.3));
    // Every word it hears goes through its ears and its head.
    this.heard += ((this.mood === "listening" ? clamp(this.loud, 0, 1) : 0) - this.heard) * (1 - Math.exp(-dt * 16));
    if (!still && this.heard > 0.001) {
      tg[P.tuft] += 0.45 * this.heard;
      tg[P.eye] += 0.05 * this.heard;
      tg[P.nod] += 1.6 * this.heard;
    }
    // Wings: a cheer flutters around the raised pose, a finish lifts them once.
    // Both go through the wing springs, so each stroke eases and the last one
    // settles instead of stopping dead, and a new cheer never snaps them down.
    if (this.flapT >= 0) {
      const u = this.flapT / this.flapDur;
      const f = this.flutter
        ? 0.5 * Math.sin(Math.PI * u) * Math.sin(TAU * this.flapN * u)
        : 0.85 * Math.sin(Math.PI * u) ** 2;
      tg[P.wingL] += f;
      tg[P.wingR] += f;
    }
    tg[P.tilt] += this.idleTilt;

    // With little weight the limbs and the head come after slowly; the eyes don't.
    const slow = dt / (this.who.light ?? 1);
    for (let i = 0; i < NP; i++) {
      const s = this.springs[i];
      s.target = tg[i];
      s.step(DRIFTS.has(i) ? slow : dt);
    }

    // Gaze: the head follows the cursor slowly, the pupils quickly.
    const awake = 1 - sleepW;
    // With something in its hands it looks at that instead of from side to side.
    const wk = still ? 0 : this.moodW[M_WORK] * (1 - clamp(this.propW.value, 0, 1));
    // Walking, it looks where it is going.
    const ahead = this.walkW.value;
    // At its knitting it minds neither the mouse nor what else there is to see.
    const minds = this.prop === "knit" ? awake * (1 - clamp(this.propW.value, 0, 1)) : awake;
    // What the island says stands to its right, folded or open.
    this.heeds = Math.max(0, this.heeds - dt);
    const aside = this.heeds > 0 ? 1.4 : this.glanceX;
    // Where the page has it look: at the pointer. One that minds what goes on chooses for itself, eyes first and the head after (gaze.ts);
    // not while the page has its eyes for something of its own: a flight, something to show, a talk.
    let [hx, hy] = [clamp(this.lookX, -1, 1), clamp(this.lookY, -1, 1)];
    let [ex, ey] = [hx, hy];
    const looks = this.alive && this.flight === 0 && this.points === null && this.voice === null && this.tumble === 0;
    if (looks) {
      const taken =
        this.trick !== null || this.walk !== 0 || this.prop !== null || this.gesture !== null || this.petW.target > 0 || this.tickleW.target > 0 ||
        this.heeds > 0 || this.emote !== null || this.pokeT >= 0 || this.dizzyT >= 0;
      const { lean } = this;
      const [keen, shy] = lean === null ? [this.keen, this.shy] : [clamp(this.keen + lean.keen, 0, 1), Math.max(this.shy, lean.shy)];
      const [rx, ry] = this.regard ?? [0, 0];
      this.gaze.step(dt, { px: hx, py: hy, curiosity: keen, energy: this.vigor, shy, wanders: this.free, taken, rx, ry });
      [ex, ey, hx, hy] = [this.gaze.x, this.gaze.y, this.gaze.hx, this.gaze.hy];
      // Eyes that go far take a blink along, more often than not.
      if (this.gaze.jumped > 0.5 && this.rndIdle() < 0.55) this.blink();
    } else if (this.aware) this.gaze.rest();
    // One that sulks keeps its head turned from whoever it sulks at.
    if (looks && this.feels === "sulky" && !this.held) hx = clamp(hx - 0.4 * Math.sign(this.lookX || 1), -1, 1);
    const far = Math.min(1, Math.abs(ahead));
    const lx = clamp(lerp(hx, ahead, far) + aside, -1, 1) * minds;
    const ly = clamp(hy + this.glanceY, -1, 1) * minds;
    const eyeX = clamp(lerp(ex, ahead, far) + aside, -1, 1) * minds;
    const eyeY = clamp(ey + this.glanceY, -1, 1) * minds;
    // In a trick the head goes along with what the eyes follow.
    this.yaw.target = lx * 0.44 + Math.sin(t * 1.25) * 0.12 * wk + (this.trick !== null ? 0.24 * this.springs[P.gazeX].target * this.trickW : 0);
    this.pitch.target = ly;
    // The body goes a little after the eyes: it leans to what it looks at, further to somebody it is close to.
    this.heed.target = still ? 0 : 0.045 * lx * (looks ? 0.5 + this.fond : 1);
    this.heed.step(dt);
    // Until the head has come round the eyes are ahead of it; then they come back to the middle of it.
    const lead = looks ? 0.8 : 0;
    this.pupilX.configure(looks ? 0.09 : 0.14, 0.82);
    this.pupilY.configure(looks ? 0.09 : 0.14, 0.82);
    this.pupilX.target = clamp(eyeX + lead * (eyeX - this.yaw.value / 0.44) + this.springs[P.gazeX].value + Math.sin(t * 2.6) * 0.8 * wk, -1, 1);
    this.pupilY.target = clamp(eyeY + lead * (eyeY - this.pitch.value) + this.springs[P.gazeY].value, -1, 1);
    this.yaw.step(lerp(dt, slow, 0.5));
    this.pitch.step(dt);
    this.pupilX.step(dt);
    this.pupilY.step(dt);
    this.squash.step(slow);
    this.ruffle.step(dt);
    this.jolt.step(slow);
    // Ears, tails, manes and tentacles trail the body: they hang back while it
    // rises or lands and float up while it drops, then overshoot and settle.
    this.tug.step(dt);
    this.tugUp.step(dt);
    // So do they when it goes to the side: they stay behind, and swing past where it stops.
    const { moves } = this;
    const across = this.trick !== null ? (moves.x + 60 * moves.lean) * this.trickW : 0;
    // And when the head turns: what stands on it comes round a moment later.
    const swung = looks ? -0.045 * this.yaw.velocity : 0;
    this.drag.target = still ? 0 : clamp((-0.0035 * (across - this.across)) / dt + swung, -0.4, 0.4);
    this.across = across;
    this.drag.step(slow);
    this.lag.target = still ? 0 : clamp(this.liftV * 0.0045 + this.squash.value * 0.55 + this.tugUp.value + 0.5 * Math.abs(this.drag.value), -0.6, 0.6);
    this.lag.step(slow);
    // A head that turns quickly takes its eyes along shut: three times out of four.
    const turning = Math.abs(this.yaw.velocity + (this.trick !== null ? (moves.turn - this.turned) / dt : 0));
    this.turned = moves.turn;
    if (turning > QUICK_BLINK && this.turning <= QUICK_BLINK && !still && this.ambient && this.mood === "idle" && this.rndIdle() < 0.75) this.blink();
    this.turning = turning;
    this.flick.step(dt);
    this.tailFlick.step(dt);
    this.waveAmp.target = this.waveT >= 0 && this.waveT < WAVE_DUR - 0.28 ? 1 : 0;
    this.waveAmp.step(dt);
    const turned = still ? 0 : this.yaw.velocity + 2 * this.springs[P.tilt].velocity;
    const bent = this.prop === "read" || this.stoops;
    if (this.clothes.step(dt, turned, this.telling, bent, Math.abs(this.lag.value), still)) this.kick(this.squash, 3);
    this.garb.step(dt, turned, still ? 0 : this.walkW.value);
    if (this.waveAmp.value > 0.001) this.wavePh += slow * 17;
    if (Math.abs(this.walkW.value) <= 0.004) {
      // It sets off with the foot on the side it goes to, and the way it was told to go.
      this.walkPh = this.walk > 0 ? Math.PI : 0;
      this.goes = this.gait;
    }
    this.walkW.target = still ? 0 : clamp(this.walk, -1, 1);
    this.walkW.step(dt);
    const steps = this.who.gait ?? STEPS;
    if (Math.abs(this.walkW.value) > 0.004) {
      const way = WAYS[this.goes];
      const was = this.walkPh;
      this.walkPh = (was + (dt * TAU) / (steps.stride * way.stride)) % TAU;
      if (way.hops !== undefined) {
        // Both feet at once: it stretches as they leave the ground, and gives as they meet it again.
        const hold = steps.hold * way.hold;
        const at = (ph: number) => (((ph / TAU - 0.25 + hold / 2) % 1) + 1) % 1;
        const [u0, u1] = [at(was), at(this.walkPh)];
        if (u1 < u0) this.kick(this.squash, 3.4 * Math.abs(this.walkW.value));
        else if (u0 < hold && u1 >= hold) this.kick(this.squash, -2.4 * Math.abs(this.walkW.value));
      }
    }
    // Back against its way before the first step, and on past where it stops: then it swings to rest.
    const going = still ? 0 : Math.sign(this.walk);
    if (going !== this.went) {
      this.poise.velocity += going !== 0 ? -2.4 * going : 2.3 * this.went;
      this.drag.velocity += going !== 0 ? 0 : -2.2 * this.went;
      this.kick(this.squash, 2.2);
      this.went = going;
    }
    this.poise.step(dt);
    // Left alone it stands on one leg rather than on two, and changes legs when it has stood for long enough.
    if (this.alive && this.free && this.trick === null) {
      this.shiftIn -= dt;
      if (this.shiftIn <= 0) {
        this.shiftIn = (6 + 14 * this.rndIdle()) * (1.5 - 0.7 * this.vigor);
        const to = this.stance.target;
        this.stance.target = to === 0 ? (this.rndIdle() < 0.5 ? -1 : 1) : this.rndIdle() < 0.3 ? 0 : -to;
      }
    } else if (!this.alive) this.stance.target = 0;
    this.stance.step(dt);
    this.hushW.target = (this.quiet || this.hushed) && this.mood === "idle" ? 1 : 0;
    if (this.hushW.settled) this.hushW.set(this.hushW.target);
    else this.hushW.step(dt);
    // What holds nothing liquid has nothing that swings: a spring that nobody steps would never come to rest.
    if (!this.who.sloshes) this.slosh.set(0);
    if (this.who.sloshes) {
      // Where its body is to the side, with what leans taken along: what is liquid goes the other way, and swings.
      const out =
        moves.x * this.trickW + this.told.x +
        50 * (moves.lean * this.trickW + this.told.lean + this.poise.value + this.tug.value + this.heed.value + 0.03 * this.stance.value) +
        50 * SWAY * this.walkW.value * Math.sin(this.walkPh);
      this.slosh.target = still ? 0 : clamp((-0.011 * (out - this.sloshed)) / dt, -0.45, 0.45);
      this.sloshed = out;
      // Held still, nothing swings on.
      if (still || (this.slosh.settled && this.slosh.target === 0)) this.slosh.set(0);
      else this.slosh.step(dt);
    }
  }

  /** Reads the hour and its temper anew, once a second. */
  private mind(): void {
    if (this.t - this.readAt < 1) return;
    this.readAt = this.t;
    const now = this.clock();
    // How dark it is outside, for whoever shows that on itself; and the long nights round the new year.
    const hour = this.hour();
    const g = this.stage;
    g.hour = hour;
    g.night = hour >= 20 || hour < 6 ? 1 : hour === 19 || hour === 6 ? 0.5 : 0;
    const day = new Date(now);
    g.lights = g.night > 0 && ((day.getMonth() === 11 && day.getDate() >= 20) || (day.getMonth() === 0 && day.getDate() <= 5));
    const { temper } = this;
    if (temper === null) return;
    // Whose temper it is: an owl is fresh when a canary is long asleep.
    temper.lives(dayOf(this.theme));
    const r = temper.read(now, this.hour());
    [this.vigor, this.keen, this.fond, this.feels] = [r.energy, r.curiosity, r.closeness, r.mood];
    this.rough = temper.recalls(["throw", "drop", "shake"], now);
    // Told to be quiet, sulking, or just thrown: it keeps its eyes to itself.
    this.shy = Math.max(temper.recalls("shush", now), r.mood === "sulky" ? 0.85 : 0, 0.7 * this.rough);
  }

  /** How it carries itself by how it is: lower and heavy-lidded when it is worn out, turned in on itself when it sulks. */
  private bearing(tg: Float32Array): void {
    const tired = clamp((0.42 - this.vigor) / 0.26, 0, 1);
    const fresh = clamp((this.vigor - 0.72) / 0.22, 0, 1);
    tg[P.open] *= 1 - 0.22 * tired;
    tg[P.nod] += 1.9 * tired;
    tg[P.tuft] += 0.16 * fresh - 0.3 * tired;
    switch (this.feels) {
      case "sulky":
        tg[P.slant] += 0.3;
        tg[P.tuft] -= 0.35;
        tg[P.open] *= 0.86;
        break;
      case "shaken":
        tg[P.eye] *= 1.05;
        tg[P.pupil] *= 0.82;
        tg[P.tuft] -= 0.4;
        tg[P.puff] += 0.25;
        break;
      case "fond":
        tg[P.tuft] += 0.12;
        tg[P.eye] *= 1.02;
        break;
      case "playful":
        tg[P.tuft] += 0.2;
        tg[P.eye] *= 1.03;
        break;
      case "lonely":
      case "bored":
        tg[P.slant] -= 0.14;
        tg[P.tuft] -= 0.15;
        break;
      default:
        break;
    }
  }

  /** A hand that is on it, or was: what is left of the stroke, the tickle and the hold, and the fright and the joy that go by themselves. */
  private touched(dt: number): void {
    this.petIdle += dt;
    this.tickleIdle += dt;
    this.flinched += dt;
    const pets = this.petIdle < 2.6 && !this.fStill;
    const tickles = this.tickleIdle < 1.1 && !this.fStill;
    this.petW.target = pets && !tickles ? 1 : 0;
    this.tickleW.target = tickles ? 1 : 0;
    this.heldW.target = this.held && !this.fStill ? 1 : 0;
    if (pets) this.petFor += dt;
    this.tickleFor = tickles ? this.tickleFor + dt : 0;
    // Tickled for too long, it is giddy with it.
    if (this.tickleFor > 4.5) {
      this.tickleFor = 0;
      this.tickleIdle = 9;
      this.giddy();
    }
    // Stroked for long when it is worn out, it could fall asleep on the spot.
    if (pets && this.petFor > 7 && this.vigor < 0.4 && this.yawnT < 0 && this.petFor - dt <= 7) this.yawn();
    for (const spring of [this.petW, this.tickleW, this.heldW, this.scare, this.joy]) {
      if (spring.settled && spring.target === 0) spring.set(0);
      else spring.step(dt);
    }
  }

  /** How it takes a hand, laid over whatever else it shows. */
  private handled(tg: Float32Array): void {
    const to = (k: number, v: number, w: number) => {
      tg[k] = lerp(tg[k], v, w);
    };
    const pet = clamp(this.petW.value, 0, 1);
    if (pet > 0.001 && this.emote === null) {
      // The longer the hand stays, the more it gives itself up to it.
      const deep = pet * (0.6 + 0.4 * Math.min(1, this.petFor / 5));
      const at = this.petAt;
      to(P.blush, 0.55, deep);
      to(P.squint, 0, pet);
      switch (this.pet) {
        // Eyes that smile are shut for it or hardly narrowed: half way they are neither.
        case "lean":
          to(P.open, 0.46, deep);
          to(P.happy, 0.2, deep);
          to(P.tilt, 0.13 * at, pet);
          to(P.tuft, -0.2, pet);
          break;
        case "melt":
          to(P.happy, 1, smooth(deep, 0.2, 0.7));
          to(P.nod, 2.2, pet);
          to(P.tuft, -0.5, pet);
          break;
        case "push":
          to(P.happy, 1, smooth(deep, 0.2, 0.7));
          to(P.nod, -2.6, pet);
          to(P.tuft, 0.3, pet);
          break;
        default:
          // It looks up at the hand, and shuts the eye on that side.
          to(P.gazeX, 0.8 * at, pet);
          to(P.gazeY, 0.7, pet);
          to(P.squint, at < 0 ? 1 : 0, deep);
          to(P.happy, 0.2, deep);
          to(P.tilt, -0.1 * (at < 0 ? -1 : 1), pet);
          to(P.tuft, 0.2, pet);
          break;
      }
    }
    const tickle = clamp(this.tickleW.value, 0, 1);
    if (tickle > 0.001) {
      const t = this.t;
      to(P.happy, 1, tickle);
      to(P.open, 1, tickle);
      to(P.blush, 0.6, tickle);
      to(P.tuft, 0.5 + 0.3 * Math.sin(t * 13), tickle);
      to(P.wingL, 0.3 + 0.16 * Math.sin(t * 21), tickle);
      to(P.wingR, 0.3 + 0.16 * Math.sin(t * 21 + 2), tickle);
      to(P.tilt, 0.1 * Math.sin(t * 9), tickle);
    }
    const held = clamp(this.heldW.value, 0, 1);
    if (held > 0.001 && this.emote === null) {
      // It hangs there: a look down, how high is this, and a look at whoever has it.
      const down = Math.sin(this.t * 0.9) > 0.55 ? 1 : 0;
      to(P.gazeY, lerp(0.1, -0.8, down), held);
      to(P.tuft, this.rough > 0.3 ? -0.5 : 0.25, held);
      to(P.slant, this.rough > 0.3 ? 0.3 : -0.1, held);
      to(P.wingL, 0.08, held);
      to(P.wingR, 0.08, held);
    }
    const scare = clamp(this.scare.value, -0.3, 1.2);
    if (Math.abs(scare) > 0.001) {
      tg[P.eye] += 0.2 * scare;
      tg[P.pupil] -= 0.28 * scare;
      tg[P.tuft] += 0.9 * scare;
      tg[P.puff] += 0.5 * Math.max(0, scare);
      tg[P.open] = lerp(tg[P.open], 1, clamp(scare, 0, 1));
    }
    const joy = clamp(this.joy.value, 0, 1);
    if (joy > 0.001) {
      to(P.happy, 0.85, joy);
      tg[P.tuft] += 0.4 * joy;
    }
  }

  /** What its head, its brows and its hands do with what it says (saying.ts), laid over the line. */
  private speak(tg: Float32Array, dt: number): void {
    const told = this.told;
    told.mouth = told.roll = told.turn = told.lean = told.tall = told.lift = told.x = told.touch = told.hold = 0;
    const gesture = this.gesture;
    if (gesture === null) return;
    const was = this.sayT / this.sayLen;
    this.sayT += dt;
    if (this.sayT >= this.sayLen || this.mood === "approval" || this.mood === "danger") this.sayEnds = true;
    this.sayW = clamp(this.sayW + (this.sayEnds ? -dt / 0.2 : dt / 0.16), 0, 1);
    if (this.sayEnds && this.sayW === 0) {
      this.gesture = null;
      return;
    }
    const u = clamp(this.sayT / this.sayLen, 0, 1);
    // Worn out or sulking it makes less of it, and leaves out the hop and the wink.
    const dull = this.feels === "sleepy" || this.feels === "tired" || this.feels === "sulky" || this.feels === "shaken";
    const w = this.sayW * (dull ? 0.6 : 1);
    const still = this.fStill;
    const side = this.saySide;
    gesture.look?.((part, value) => {
      let k = P[part];
      // With less movement its face shows the kind, and nothing travels.
      if (still && (k === P.tilt || k === P.nod || k === P.wingL || k === P.wingR || k === P.gazeX || k === P.gazeY)) return;
      if (side < 0) {
        if (k === P.wingL) k = P.wingR;
        else if (k === P.wingR) k = P.wingL;
        else if (k === P.gazeX || k === P.tilt) value = -value;
      }
      tg[k] = lerp(tg[k], value, w);
    }, u);
    if (still) return;
    gesture.move?.(told, u);
    const way = side < 0 ? -w : w;
    told.roll *= way;
    told.turn *= way;
    told.lean *= way;
    told.x *= way;
    told.mouth *= w;
    told.tall *= w;
    told.lift *= w;
    told.touch *= w;
    told.hold *= w;
    if (this.sayEnds) return;
    for (const [at, what, spirited] of gesture.beats ?? []) if (was < at && u >= at && !(spirited && dull)) what(this.kicks);
    if (gesture.wave !== undefined && was < gesture.wave && u >= gesture.wave) this.wave();
  }

  /** Bent over something: its eyes are down on that, and go over it. A wing has put the glasses on first. */
  private stoop(tg: Float32Array, dt: number): void {
    this.stoopT = this.stoops ? this.stoopT + dt : 0;
    this.stoopW.target = this.stoops ? 1 : 0;
    if (this.stoopW.settled) this.stoopW.set(this.stoopW.target);
    else this.stoopW.step(dt);
    const w = clamp(this.stoopW.value, 0, 1);
    if (w === 0) return;
    // Along it, and back a little quicker.
    const u = this.fStill ? 0.5 : (this.stoopT / 2.1) % 1;
    const across = u < 0.7 ? -0.6 + (1.2 * u) / 0.7 : 0.6 - (1.2 * (u - 0.7)) / 0.3;
    const pose = [
      [P.open, 0.96], [P.squint, 0], [P.slant, 0], [P.happy, 0], [P.eye, 1.08], [P.pupil, 1.12], [P.gazeX, across], [P.gazeY, -1],
      [P.tuft, 0.3], [P.tilt, this.fStill ? 0 : 0.05], [P.nod, this.fStill ? 2 : 6.5], [P.wingL, 0.12], [P.wingR, 0.12],
    ] as const;
    for (const [part, value] of pose) tg[part] = lerp(tg[part], value, w);
  }

  /** What its wings do for what it has with it: one holds the door open and it looks there, the other turns the hourglass over or holds it up. */
  private bears(tg: Float32Array, dt: number): void {
    const { carries } = this;
    carries.away = this.walk !== 0 || this.flight > 0.3 || this.held || this.tumble !== 0;
    carries.step(dt, this.fStill);
    const [open, up, turns] = [carries.holdsOpen, carries.showsIt, carries.turnsIt];
    if (open > 0.001) {
      // Now out of the door, now at whoever is to go.
      const there = this.fStill || this.t % 3.4 < 1.9 ? 1 : 0;
      for (const [part, value] of [[P.wingR, 0.47], [P.tuft, 0.6], [P.eye, 1.07], [P.gazeX, 0.85 * there], [P.gazeY, 0.1], [P.tilt, 0.05]] as const) tg[part] = lerp(tg[part], value, open);
    }
    if (up > 0.001) tg[P.wingL] = lerp(tg[P.wingL], 1, up);
    if (turns > 0.001) {
      tg[P.wingL] = lerp(tg[P.wingL], 0.34, turns);
      tg[P.gazeX] = lerp(tg[P.gazeX], -0.8, turns);
      tg[P.gazeY] = lerp(tg[P.gazeY], -0.7, turns);
    }
  }

  /** How far the wing is up that puts its glasses on. */
  private get putsOn(): number {
    return this.fStill ? 0 : 0.8 * bump(this.stoopT, 0.02, 0.62);
  }

  /** A wing goes out to what it shows, the other one hangs. */
  private pointPose(tg: Float32Array, [x, y]: readonly [number, number]): void {
    const { shoulder } = this.who;
    const side = (this.reaching = x < 0 ? -1 : 1);
    // From hanging down, level is a quarter turn. Not much above that: there is its face.
    const up = Math.atan2(100 * y + shoulder.y, Math.max(1, 100 * Math.abs(x) - shoulder.x));
    const turn = Math.PI / 2 + clamp(up, -0.9, 0.5);
    const dab = this.fStill ? 0 : 0.17 * (bump(this.pointT, 0.55, 0.95) + bump(this.pointT, 1, 1.4));
    tg[side < 0 ? P.wingL : P.wingR] = (turn - LIMB_REST) / LIMB_TURN - dab;
    tg[side < 0 ? P.wingR : P.wingL] = 0;
    for (const [part, value] of [[P.tilt, 0.07 * side], [P.tuft, 0.5], [P.slant, -0.12], [P.eye, 1.1], [P.pupil, 1.1]] as const) tg[part] = value;
  }

  /** A talk out loud: how it listens to the other one, and how it speaks. */
  private talk(tg: Float32Array, dt: number): void {
    // A line nobody speaks out loud: its mouth goes in syllables of its own.
    const { gesture } = this;
    const lips = gesture !== null && !this.sayEnds && this.voice === null ? (gesture.mouth ?? 1) * syllables(this.sayT, this.sayLen, this.saySeed) : 0;
    const says = clamp(this.voice ?? lips, 0, 1);
    // Between two of them it has not fallen silent: the line goes on.
    const midLine = gesture !== null && !this.sayEnds && this.voice === null;
    this.silent = says > AUDIBLE || midLine ? 0 : this.silent + dt;
    this.unheard = this.voice === null || this.loud > AUDIBLE ? 0 : this.unheard + dt;
    this.speaks.target = this.silent < WORD_GAP ? 1 : 0;
    this.speaks.step(dt);
    // It may listen for minutes: the wing is behind its ear only while there is something to hear.
    this.attends.target = this.unheard < SENTENCE_GAP ? 1 : 0;
    this.attends.step(dt);
    // A mouth opens faster than it closes.
    if (this.fStill) this.mouth = 0;
    else this.mouth += (says - this.mouth) * (1 - Math.exp(-dt * (says > this.mouth ? 42 : 20)));
    const calm = 1 - clamp(this.attends.value, 0, 1);
    if (calm > 0.001 && this.mood === "listening") {
      for (const [part, value] of [[P.wingR, 0], [P.tilt, 0.09], [P.tuft, 0.4], [P.gazeX, 0]] as const) tg[part] = lerp(tg[part], value, calm);
    }
    const w = clamp(this.speaks.value, 0, 1);
    if (w <= 0.001) return;
    const t = this.fStill ? 0 : this.t;
    // Now one hand goes up for a word, now the other.
    const hand = (when: number) => 0.44 * Math.max(0, Math.sin(t * 1.9 + when)) ** 2;
    const speaking = [
      [P.open, 1], [P.squint, 0], [P.eye, 1.04], [P.pupil, 1.06], [P.gazeX, 0], [P.gazeY, 0.05], [P.tuft, 0.3],
      [P.tilt, 0.075 * Math.sin(t * 1.3)], [P.nod, 1.6 * this.mouth], [P.wingL, hand(0)], [P.wingR, hand(2.5)],
    ] as const;
    for (const [part, value] of speaking) tg[part] = lerp(tg[part], value, w);
  }

  /** How it stands and where it looks with a prop in its hands, by weight `w`. */
  private workPose(tg: Float32Array, w: number): void {
    const t = this.fStill ? 0 : this.t;
    const to = (k: number, v: number) => {
      tg[k] = lerp(tg[k], v, w);
    };
    switch (this.prop) {
      case "read": {
        // Along a line, then quickly back to the start of the next.
        const u = (t / 1.5) % 1;
        to(P.gazeX, u < 0.84 ? -0.8 + (1.6 * u) / 0.84 : 0.8 - (1.6 * (u - 0.84)) / 0.16);
        to(P.gazeY, -0.85);
        to(P.nod, 2.6);
        break;
      }
      case "write":
      case "run":
        to(P.gazeX, 0.3 * Math.sin(t * 1.1));
        to(P.gazeY, -0.8);
        to(P.nod, 2.2);
        break;
      case "search":
        to(P.gazeX, 0.85 * Math.sin(t * 1.3));
        to(P.gazeY, 0.4 * Math.cos(t * 1.7));
        to(P.tilt, 0.1);
        to(P.wingR, 0.92);
        break;
      case "web":
        to(P.gazeY, -0.9);
        to(P.nod, 2.4);
        break;
      case "knit": {
        // From one needle to the other, and now and then up: is anybody there?
        const up = t % 14 > 12.6;
        to(P.gazeX, up ? 0 : t % 4 < 2 ? 0.24 : -0.24);
        to(P.gazeY, up ? 0.1 : -0.85);
        to(P.nod, up ? 0 : 2.2);
        break;
      }
      case "umbrella":
        to(P.wingR, 0.2);
        break;
      case "agents":
        to(P.gazeX, 0.9 * Math.sin(t * 4.2));
        to(P.gazeY, 0.9);
        to(P.eye, 1.08);
        to(P.wingL, 0.56 + 0.2 * Math.sin(t * 4.2));
        to(P.wingR, 0.56 - 0.2 * Math.sin(t * 4.2));
        break;
      default:
        break;
    }
  }

  /** Starts `count` hops of `height` units, each `dur` seconds in the air. */
  private startHop(height: number, dur: number, count: number, crouch: boolean): void {
    if (this.fStill) return;
    const light = this.who.light ?? 1;
    height *= Math.sqrt(light);
    dur *= light;
    this.hopH = height;
    this.hopG = (8 * height) / (dur * dur);
    this.hopsLeft = count - 1;
    if (this.lift > 0 || this.liftV > 0) {
      // Already in the air: a fresh kick from where the body is, never a drop to the ground.
      this.liftV = Math.max(this.liftV, Math.sqrt(2 * this.hopG * Math.max(0, height - this.lift)));
      this.squash.velocity -= 1.5;
    } else if (this.crouchT < 0 && this.groundT < 0) {
      if (crouch) {
        // Anticipation: the knees bend first, and the take-off comes at the bottom of the crouch.
        this.crouchT = CROUCH;
        this.squash.velocity += 2.6;
      } else {
        this.launch();
      }
    }
    // Crouching or between two bounces: the next take-off uses the new hop.
  }

  private launch(): void {
    this.liftV = Math.sqrt(2 * this.hopG * this.hopH);
    this.squash.velocity -= 3.4; // stretch on the way up
  }

  /** Hops in flight, integrated exactly, so 30, 60 and 144 Hz trace the same path. */
  private stepHop(dt: number): void {
    let rest = dt;
    for (let guard = 0; guard < 8 && rest > 1e-9; guard++) {
      if (this.crouchT >= 0 || this.groundT >= 0) {
        const left = this.crouchT >= 0 ? this.crouchT : this.groundT;
        if (left > rest) {
          if (this.crouchT >= 0) this.crouchT -= rest;
          else this.groundT -= rest;
          return;
        }
        rest -= left;
        this.crouchT = this.groundT = -1;
        this.launch();
        continue;
      }
      if (this.lift <= 0 && this.liftV <= 0) {
        this.lift = 0;
        this.liftV = 0;
        return;
      }
      const g = this.hopG;
      const touch = (this.liftV + Math.sqrt(Math.max(0, this.liftV * this.liftV + 2 * g * this.lift))) / g;
      if (touch > rest) {
        this.lift = Math.max(0, this.lift + this.liftV * rest - 0.5 * g * rest * rest);
        this.liftV -= g * rest;
        return;
      }
      rest -= touch;
      this.lift = 0;
      this.liftV = 0;
      // Contact: the squash starts as the feet touch, and the next bounce waits for it.
      this.squash.velocity += (0.9 * this.hopH) / (this.who.light ?? 1);
      if (this.hopsLeft > 0) {
        this.hopsLeft--;
        this.groundT = GROUND_HOLD;
      }
    }
  }

  private startFlap(dur: number, n: number, flutter: boolean): void {
    if (this.fStill) return;
    this.flapT = 0;
    this.flapDur = dur;
    this.flapN = n;
    this.flutter = flutter;
  }

  private stepBlink(dt: number): void {
    if (this.blinkT >= 0) {
      this.blinkT += dt / this.blinkLen;
      if (this.blinkT >= 1) this.blinkT = -1;
      return;
    }
    if (!this.ambient || this.mood === "sleeping" || this.mood === "finished" || this.mood === "dizzy") return;
    this.nextBlink -= dt;
    if (this.nextBlink > 0) return;
    this.nextBlink = 2.4 + this.rnd() * 4;
    this.blinkT = 0;
    // Owls sometimes blink one eye at a time.
    const one = this.rnd() < 0.18;
    this.blinkSide = one ? (this.rnd() < 0.5 ? -1 : 1) : 0;
    this.blinkLen = one ? BLINK_DUR * 1.6 : BLINK_DUR;
    if (this.temper === null) return;
    // One that is alive blinks in twos now and then, and slower and oftener in twos the more worn out it is.
    const tired = clamp((0.45 - this.vigor) / 0.3, 0, 1);
    this.blinkLen *= 1 + 0.7 * tired;
    const twos = 0.14 + 0.3 * tired;
    const again = !this.blinkedTwice && !one && (this.nextBlink - 2.4) / 4 < twos;
    // Its lids are shut no more of the time for that: what the second blink and the slower ones take, the pauses give back.
    if (again) this.nextBlink = 0.12;
    else this.nextBlink *= Math.min(1.8, (1 + 0.7 * tired) * (1 + twos));
    this.blinkedTwice = again;
  }

  /**
   * An idle mascot is never quite still. Every few seconds it does something
   * small of its own accord: one of the things everybody does (fidgets.ts), one
   * of its own (quirks.ts), or no more than a glance, a tilt of the head, a
   * twitch of an ear or a tail. Now and then it does a number (tricks.ts). Only
   * when it is idle and nothing else is going on; never asleep, never with
   * reduced motion. Where it is too small for more to be seen, where somebody
   * types beside it, and where it is to be calm (`setRests`), it keeps to the
   * tiny things, as rarely as ever.
   */
  private stepIdle(dt: number): void {
    const { trick } = this;
    if (trick !== null && !trick.small) return;
    const quiet =
      this.ambient && this.ambientIdle && !this.fStill && this.mood === "idle" && this.moodW[0] > 0.98 &&
      this.emote === null && this.prevEmote === null && this.lift === 0 && this.crouchT < 0 &&
      this.groundT < 0 && this.pokeT < 0 && this.dizzyT < 0 && this.flight === 0 && this.flapT < 0 &&
      this.waveT < 0 && this.walk === 0;
    if (trick !== null) {
      // A small thing is on: the next number comes nearer meanwhile.
      if (quiet) this.nextTrick -= dt;
      return;
    }
    if (this.idleT >= 0) {
      this.idleT += dt;
      if (quiet && this.idleT < this.idleLen) return;
      this.idleT = -1;
      this.tiny = null;
      this.glanceX = this.glanceY = this.idleTilt = 0;
      return;
    }
    if (!quiet) {
      this.idleWait = 0;
      return;
    }
    this.idleWait += dt;
    this.nextTrick -= dt;
    const seen = this.drawn >= TRICK_SIZE && !this.hushed;
    const hour = this.hour();
    const alive = this.alive;
    // Worn out it takes its time and would rather yawn than hop; out of sorts it keeps to itself.
    const tired = this.temper === null ? 0 : clamp((0.45 - this.vigor) / 0.3, 0, 1);
    const sore = this.temper !== null && (this.feels === "sulky" || this.feels === "shaken");
    const slow = (1 + 0.7 * tired) * (sore ? 1.5 : this.feels === "playful" ? 0.8 : 1);
    // One thing because of another: what the last thing leads to comes before whatever else it might feel like.
    if (this.then !== null && (this.then.in_ -= dt) <= 0) {
      const { name } = this.then;
      this.then = null;
      if (alive && this.idleWait >= BETWEEN && !this.whims.lately(name) && this.act(name)) {
        this.idleWait = 0;
        this.nextIdle = clamp(SMALL_REST * this.rests, SMALL_GAP[0], SMALL_GAP[1]) * (0.7 + 0.9 * this.rndIdle()) * drowsy(hour) * slow;
        return;
      }
    }
    if (this.nextTrick <= 0 && seen && this.idleWait >= BETWEEN && !sore) {
      // Its own trick every other time, and in between one that all of them know: not the one of last time.
      this.nextTrick = this.restsNow * (1 + 0.9 * this.rndIdle()) * drowsy(hour);
      this.idleWait = 0;
      if (this.lastOwn) {
        const numbers = this.numbersOf;
        const next = this.numbers.pick(numbers.map(({ name, suits }) => ({ name, weight: 1, suits })), hour);
        this.play(Math.max(0, numbers.findIndex(({ name }) => name === next)));
      } else this.play("own");
      this.lastOwn = !this.lastOwn;
      return;
    }
    if (this.idleWait < this.nextIdle) return;
    this.idleWait = 0;
    if (!seen || this.quiet || this.rests === Infinity || !this.free) {
      this.nextIdle = 6 + this.rndIdle() * 9;
      const r = this.rndIdle();
      const side = this.rndIdle() < 0.5 ? -1 : 1;
      this.twitch(r < 0.34 ? "glance" : r < 0.56 ? "tilt" : r < 0.78 ? "ear" : r < 0.88 && this.who.hasTail ? "tail" : "settle", side);
      return;
    }
    this.nextIdle = clamp(SMALL_REST * this.rests, SMALL_GAP[0], SMALL_GAP[1]) * (0.7 + 0.9 * this.rndIdle()) * drowsy(hour) * slow * this.rhythm();
    const { lean } = this;
    const own = this.temper === null ? undefined : { sleepy: 1 + 2.5 * tired, lively: sore ? 0.2 : 0.5 + 0.9 * this.vigor };
    const bias = lean === null ? own : { sleepy: (own?.sleepy ?? 1) * lean.sleepy, lively: (own?.lively ?? 1) * lean.lively };
    const name = this.whims.pick(this.leant, hour, bias);
    const small = this.small.find((it) => it.name === name);
    if (small) this.begin(small, false);
    else if (name !== null) this.twitch(name, this.rndIdle() < 0.5 ? -1 : 1);
  }

  /**
   * How many times as long as the others it rests before its next small thing: one that does them in bursts
   * (`Character.bursts`) hardly at all between two or three of them, and then for long.
   */
  private rhythm(): number {
    if (!this.who.bursts || !this.alive) return 1;
    if (this.atOnce > 0) {
      this.atOnce--;
      return 0.14;
    }
    this.atOnce = 1 + Math.floor(2 * this.rndIdle());
    return 2.2;
  }

  /** One of the tiny things, to that side. */
  private twitch(name: string, side: number): void {
    this.idleT = 0;
    this.tiny = name;
    if (name === "glance") {
      // A look to one side, the pupils first and the head after.
      this.glanceX = side * (0.55 + 0.35 * this.rndIdle());
      this.glanceY = -0.15 + 0.45 * this.rndIdle();
      this.idleLen = 0.9 + 0.7 * this.rndIdle();
    } else if (name === "tilt") {
      this.idleTilt = side * (0.12 + 0.08 * this.rndIdle());
      this.idleLen = 1.2 + 0.6 * this.rndIdle();
    } else if (name === "ear") {
      // An ear (tuft, crest, crown or mantle) twitches.
      this.flickSide = side;
      this.flick.velocity += 7 + 3 * this.rndIdle();
      this.idleLen = 0.5;
    } else if (name === "tail") {
      this.tailFlick.velocity += (5 + 2 * this.rndIdle()) * side;
      this.idleLen = 0.6;
    } else {
      // Settles its feathers: both wings lift a little, one more than the other.
      this.springs[P.wingL].velocity += 2.4;
      this.springs[P.wingR].velocity += 1.6;
      this.ruffle.velocity += 2.5;
      this.idleLen = 0.6;
    }
  }

  /** The trick that is on goes its way, until it is over or something real happens. */
  private stepTrick(dt: number): void {
    const trick = this.trick;
    if (trick === null) return;
    if (!this.free || this.fStill) this.trickDropped = true;
    const was = this.trickT;
    if (this.stops > 0) {
      // It has stopped short: it holds what it was at, and then goes on with it or lets it be.
      this.stops -= dt;
      if (this.stops <= 0 && this.givesUp) {
        this.trickDropped = true;
        // And is at something else before long.
        this.nextIdle = Math.min(this.nextIdle, 1.3 + 0.8 * this.rndIdle());
      }
    } else this.trickT += dt;
    if (this.balksAt >= 0 && was < this.balksAt && this.trickT >= this.balksAt) {
      this.balksAt = -1;
      this.stops = 0.35 + 0.45 * this.rndIdle();
      this.givesUp = this.rndIdle() < GIVES_UP;
      this.gaze.attend((this.rndIdle() < 0.5 ? -1 : 1) * (0.4 + 0.4 * this.rndIdle()), 0.1 + 0.2 * this.rndIdle(), 0.5, this.stops);
    }
    this.trickW = clamp(this.trickW + (this.trickDropped ? -dt / TRICK_DROP : dt / 0.15), 0, 1);
    const m = this.moves;
    m.mouth = m.roll = m.turn = m.lift = m.x = m.lean = m.tall = m.flight = m.wag = m.hold = m.touch = m.gone = m.spin = m.own = m.steps = m.beat = 0;
    m.apart = m.flush = m.hue = m.other = 0;
    m.face = m.flip = m.dip = m.sit = m.dangle = 0;
    if (this.trickT >= trick.dur || (this.trickDropped && this.trickW === 0)) {
      const done = this.trickT >= trick.dur && !this.trickDropped;
      this.trick = null;
      this.trickW = 0;
      this.asked = false;
      this.stops = 0;
      if (done && this.pending === null) this.follow(trick.name);
      // The number that waited for it: now, unless something has come up meanwhile.
      const next = this.pending;
      this.pending = null;
      if (next !== null && !this.fStill && (this.pendingAsked ? this.mood === "idle" : this.free)) this.begin(next, this.pendingAsked);
      return;
    }
    trick.move?.(m, this.trickT);
    if (this.side < 0) {
      m.roll = -m.roll;
      m.turn = -m.turn;
      m.x = -m.x;
      m.lean = -m.lean;
      m.wag = -m.wag;
      m.spin = -m.spin;
      m.face = -m.face;
    }
    if (this.trickDropped) return;
    for (const [at, what] of trick.beats ?? []) if (was < at && this.trickT >= at) what(this.kicks);
  }

  /** One thing because of another: it yawned, so it stretches. What comes of `name`, if anything does this time. */
  private follow(name: string): void {
    if (!this.alive) return;
    for (const [next, chance] of THEN[name] ?? []) {
      if (this.rndIdle() >= chance || this.whims.lately(next)) continue;
      this.then = { name: next, in_: THEN_IN[0] + THEN_IN[1] * this.rndIdle() };
      return;
    }
  }

  private blinkClose(side: number): number {
    // One eye in the middle has nothing to wink with: it blinks.
    if (this.blinkT < 0 || (side !== 0 && this.blinkSide !== 0 && this.blinkSide !== side)) return 0;
    const p = this.blinkT;
    return p < 0.4 ? Ease.inOut(p / 0.4) : 1 - Ease.inOut((p - 0.4) / 0.6);
  }

  /** Full 360° swivel then a wobble, alternating direction each cycle. */
  private static spin(tt: number): number {
    const cyc = 2.4;
    const n = Math.floor(tt / cyc);
    const u = tt - n * cyc;
    const dir = n % 2 === 0 ? 1 : -1;
    if (u < 1.1) return dir * Ease.inOut(u / 1.1) * TAU;
    const v = u - 1.1;
    return dir * (TAU + Math.sin(v * 9) * 0.38 * Math.exp(-v * 2.4));
  }

  // ── Rendering ───────────────────────────────────────────────────────────

  /**
   * The light of the island on the mascot's edges: a cool white at rest, and the
   * colour of what is going on otherwise. Two colours never mix; one fades out
   * before the next comes up.
   */
  private light(out: Glow): void {
    let most = 0;
    for (let i = 1; i < MOODS.length; i++) if (this.moodW[i] > this.moodW[most]) most = i;
    const [color, a, tint = 0] = LIGHT[MOODS[most]];
    const full = smooth(this.moodW[most], 0.5, 1);
    out.color = color;
    out.a = a * full;
    this.stage.tint = tint * full;
    const e = this.emote;
    if (e !== "approve" && e !== "deny") return;
    const k = envelope(this.emoteT, EMOTES[e].dur, 0.24, 0.5);
    if (k < 0.5) {
      out.a *= 1 - 2 * k;
      this.stage.tint *= 1 - 2 * k;
    } else {
      out.color = signColors()[e === "approve" ? "ok" : "no"];
      out.a = 2 * k - 1;
      this.stage.tint = 0.7 * out.a;
    }
  }

  /**
   * Fills in the stage: where the pose is this frame, for a mascot `w` px wide.
   * Returns the head's roll and drop and the body's shake, stretch and puff.
   */
  private frame(ctx: CanvasRenderingContext2D, w: number): Frame {
    const g = this.stage;
    const who = this.who;
    if (ctx !== this.cacheCtx) {
      this.cacheCtx = ctx;
      g.reset(); // gradients are per canvas and palette
    }
    // Detail fades in with size instead of switching at one pixel: the compact
    // island's 24 px mascot stays the plainest, and the 64 px card mascot and the
    // 68 px overview one blend into each other while the island resizes.
    const d1 = smooth(w, 24, 30);
    const still = this.fStill;
    const live = this.live;
    const sp = this.springs;
    const W = this.moodW;
    const t = this.t;

    // Transients. The dizzy swivel is a whole turn: its release only unwinds the
    // wobble that is left, never a second turn back.
    const ep = this.dizzyT >= 0 ? envelope(this.dizzyT, DIZZY_EP, 0.08, 0.45) : 0;
    const dz = Math.max(W[M_DIZZY], ep);
    let spin = 0;
    if (!still) {
      if (ep > 0) spin = wrapAngle(OwlEngine.spin(this.dizzyT)) * ep;
      else if (W[M_DIZZY] > 0.001) {
        spin = this.mood === "dizzy" ? OwlEngine.spin(this.spinT) : wrapAngle(OwlEngine.spin(this.spinT)) * W[M_DIZZY];
      }
    }
    this.fDizzy = dz;
    // A reaction's head motion, cross-faded from the one it replaced.
    const head = emoteHead(this.emote, this.emoteT, still, HEAD_NOW);
    if (this.prevEmote !== null) {
      const was = emoteHead(this.prevEmote, this.prevEmoteT, still, HEAD_WAS);
      const k = smooth(this.xfadeT, 0, XFADE);
      head.yaw = lerp(was.yaw, head.yaw, k);
      head.nod = lerp(was.nod, head.nod, k);
      head.roll = lerp(was.roll, head.roll, k);
      head.beak = lerp(was.beak, head.beak, k);
    }
    // It knocks: its weight goes onto the other foot, and its head bends to the one that does it.
    const knocks = this.knockT < 0 ? 0 : bump(this.knockT, 0.05, KNOCK_DUR);
    g.tap = this.knockT < 0 ? 0 : knockUp(this.knockT);
    head.nod += 1.6 * knocks;

    const breath = Math.sin(this.breathPh) * lerp(1, 1.8, W[M_SLEEP]) * (1 + 0.6 * Math.min(1.5, this.exert)) * live;
    const pulse = still ? 0 : W[M_APPROVAL] * (0.5 - 0.5 * Math.cos((TAU * t) / 1.3));
    const sq = this.squash.value;
    const puff = Math.max(0, sp[P.puff].value) + Math.max(0, this.ruffle.value) * 0.07;
    const lag = this.lag.value;

    let shakeX = still ? 0 : Math.sin(t * 3.1) * 1.4 * dz;
    const dW = W[M_DANGER];
    let quiver = 0;
    g.shock = 0;
    if (dW > 0.01 && !still) {
      const c = (t - this.dangerT) % 1.5;
      if (c < 0.36) {
        const a = Math.sin((c / 0.36) * Math.PI) * dW;
        g.shock = a;
        g.shocks = Math.floor((t - this.dangerT) / 1.5);
        shakeX += Math.sin(t * 64) * 1.8 * a;
        quiver = Math.sin(t * 51) * 0.1 * a;
      }
    }
    if (this.pokeT >= 0 && !still) shakeX += Math.sin(this.pokeT * 75) * 2.2 * (1 - this.pokeT / POKE_DUR);

    const own = this.moves;
    const ow = this.trickW;
    // What it does with what it says, and with a hand that is on it.
    const told = this.told;
    const pet = clamp(this.petW.value, 0, 1);
    const tickle = clamp(this.tickleW.value, 0, 1);
    const hangs = clamp(this.heldW.value, 0, 1);
    const stance = this.stance.value;
    shakeX += this.carries.aside + own.x * ow + told.x + (still ? 0 : 1.6 * tickle * Math.sin(t * 17));
    // A waddle: from one foot onto the other, the body over the one it stands on.
    // The feet hold the ground meanwhile and take their steps (`Stage.foot`).
    // One that floats has none to take: it leans into its way.
    // In a dance the steps are on the beat, and on the spot.
    const danced = own.steps * ow;
    const ph = danced > 0 ? Math.PI * own.beat : this.walkPh;
    const pace = danced > 0 ? danced * Math.sin(ph) : clamp(this.walkW.value, -1, 1);
    const gait = who.gait ?? STEPS;
    // On its way it goes as it set out: at a walk, at a run, in hops or on tiptoe.
    const way = WAYS[danced > 0 ? "walk" : this.goes];
    const hold = gait.hold * way.hold;
    const hops = way.hops !== undefined;
    const over = who.glides || hops ? 0 : Math.abs(pace) * Math.sin(ph);
    g.pace = pace;
    g.stride = ph / TAU;
    g.hold = hold;
    g.footUp = gait.up * way.up;
    g.leaps = (gait.leaps ?? false) || hops;
    g.together = hops;
    g.haste = way.speed;
    g.reach = danced > 0 ? 0 : GOING * way.speed * gait.stride * way.stride * hold;
    g.bob = gait.bob * way.bob * Math.abs(over);
    if (hops) {
      // Off the ground with both feet, for all of the stride they don't stand on it.
      const air = (((((g.stride - 0.25 + hold / 2) % 1) + 1) % 1) - hold) / (1 - hold);
      g.bob = air > 0 ? Math.max(gait.bob, way.hops ?? 0) * Math.abs(pace) * 4 * air * (1 - air) : 0;
    } else if (gait.leaps) {
      // In the air between two steps: the way up and down of something thrown.
      const off = Math.abs(((g.stride * 2 + 0.5) % 1) - 0.5) / (0.5 - hold);
      g.bob = gait.bob * way.bob * Math.abs(pace) * Math.max(0, 1 - off * off);
    }
    // One that glides leans far into its way, and no further for being fast.
    g.sway = SWAY * over + (who.glides ? Math.min(3.3 * way.lean, 0.2) : way.lean) * pace;
    let lean =
      own.lean * ow + told.lean - 0.035 * knocks + g.sway + this.tug.value + this.poise.value + this.heed.value + 0.03 * stance +
      // Into the hand that strokes it; from side to side under one that tickles; and to and fro like something that hangs.
      (this.pet === "lean" ? 0.07 : 0.025) * pet * this.petAt + (still ? 0 : 0.045 * tickle * Math.sin(t * 13) + 0.035 * hangs * Math.sin(t * 1.7));
    if (this.narrow && who.tailOut !== undefined) {
      // No room beside its tail: what would push that out, a step to its side or a lean, is held back.
      const out = shakeX + TAIL_ARM * lean;
      const held = out > 0 ? (BODY_OUT * Math.tanh(out / BODY_OUT)) / out : 1;
      shakeX *= held;
      lean *= held;
    }
    const tall =
      own.tall * ow + told.tall + way.low * Math.abs(pace) + pet * (this.pet === "melt" ? -0.045 : this.pet === "push" ? 0.035 : 0) -
      (still ? 0 : 0.02 * tickle * Math.abs(Math.sin(t * 11)) + 0.07 * this.stoopW.value) - 0.03 * Math.max(0, this.scare.value);
    // One that is stiff keeps its shape, and shows these on itself in its own way.
    const give = 1 - (who.stiff ?? 0);
    const sx = (1 + 0.075 * sq * give) * (1 + (0.05 * puff + 0.022 * pulse) * give) * (1 - 0.6 * tall * give);
    const sy = (1 - 0.09 * sq * give) * (1 + 0.013 * breath * give) * (1 + (0.03 * puff + 0.022 * pulse) * give) * (1 + tall * give);

    // What the character's parts read.
    const tuft = sp[P.tuft].value;
    g.ctx = ctx;
    g.px = 100 / w;
    g.d1 = d1;
    g.d2 = smooth(w, 64, 68);
    g.small = this.fSmall = clamp((30 - w) / 8, 0, 1);
    g.t = t;
    g.live = live;
    g.still = still;
    // A turn cut short goes back the nearest way.
    g.yaw = this.yaw.value + spin + head.yaw + (this.trickDropped ? wrapAngle(own.turn) * ow : own.turn) + told.turn;
    g.c0 = Math.cos(g.yaw);
    g.a = who.round ?? who.head.a;
    g.py = -this.pitch.value * 3.2;
    g.up = Math.max(0, tuft);
    g.down = Math.max(0, -tuft);
    g.quiver = quiver;
    g.flick = this.flick.value;
    g.flickSide = this.flickSide;
    g.lag = lag;
    g.puff = puff;
    g.happy = clamp(sp[P.happy].value, 0, 1);
    g.open = clamp(sp[P.open].value, 0, 1) + this.wide;
    g.slant = sp[P.slant].value;
    g.surprise = clamp((sp[P.eye].value - 1) / 0.3, 0, 1);
    // A yawn opens the beak too, slowly and wide.
    const chew = this.chewT >= 0 ? 0.6 * (bump(this.chewT, 0.04, 0.4) + bump(this.chewT, 0.46, CHEW_DUR)) : 0;
    // With reduced motion a mouth that speaks stands open.
    g.speaks = clamp(this.speaks.value, 0, 1);
    const speech = still ? 0.42 * g.speaks : 0.95 * this.mouth;
    g.mouth = Math.max(head.beak, own.mouth * ow, told.mouth, still ? 0 : 0.42 * tickle * (0.6 + 0.4 * Math.sin(t * 9)), chew, speech, 0.92 * clamp(this.gapeW.value, 0, 1.08), this.yawnT >= 0 ? 0.95 * bump(this.yawnT, 0.2, YAWN_DUR - 0.1) : 0);
    g.blush = Math.max(sp[P.blush].value, who.blush ?? 0);
    g.danger = dW;
    g.approval = W[M_APPROVAL];
    g.asleep = W[M_SLEEP];
    g.working = W[M_WORK];
    g.thinking = W[M_THINK];
    g.question = W[M_QUESTION];
    g.error = W[M_ERROR];
    g.finished = W[M_FINISHED];
    g.listening = W[M_LISTEN];
    g.alone = false;
    g.dizzy = dz;
    g.love = Math.max(
      this.emote === "love" ? envelope(this.emoteT, EMOTES.love.dur, 0.2, 0.25) : 0,
      this.prevEmote === "love" ? envelope(this.prevEmoteT, EMOTES.love.dur, 0.2, 0.25) * (1 - smooth(this.xfadeT, 0, XFADE)) : 0,
    );
    // A tail wags when the mascot is pleased (eased in and out with the joy and
    // the blush), sways a little otherwise, and trails the body on a hop.
    const pleased = g.happy + 0.8 * clamp(sp[P.blush].value, 0, 1);
    const { tailOut } = who;
    // A tail that stands far out is swung in by what it does of its own accord, never further out.
    const swung = tailOut === undefined ? own.wag : Math.min(own.wag, 0);
    g.wag =
      (still ? 0 : Math.sin(t * 10) * 0.22 * Math.min(1, pleased) + Math.sin(t * 1.4) * 0.05 * live) +
      lag * 0.45 + this.tailFlick.value + swung * ow - 0.1 * over + this.drag.value - 0.1 * way.speed * pace;
    // Where there is no room beside it, a tail that stands far out swings in rather than out.
    if (this.narrow && tailOut !== undefined && g.wag > 0) g.wag = tailOut * Math.tanh(g.wag / tailOut);
    this.light(g.glow);
    const flush = own.flush * ow;
    if (flush > 0.01 && who.changes) {
      // A colour of its own for the fun of it. Two colours never mix: its light goes out first, then the colour comes.
      if (flush < 0.5) g.glow.a *= 1 - 2 * flush;
      else {
        g.glow.color = HUES[Math.abs(Math.round(own.hue)) % HUES.length];
        g.glow.a = 0.7 * (2 * flush - 1);
        g.tint = Math.max(g.tint, 0.85 * (2 * flush - 1));
      }
    }
    g.tint = who.changes ? who.changes * g.tint : 0;
    g.apart = own.apart * ow;
    g.gazeX = this.pupilX.value;
    g.gazeY = this.pupilY.value;
    g.pupil = clamp(sp[P.pupil].value, 0.4, 1.5);
    g.amber = clamp(sp[P.amber].value, 0, 1);
    g.red = clamp(sp[P.red].value, 0, 1);
    g.touch = Math.min(1, own.touch * ow + told.touch + this.putsOn + this.clothes.pushes);
    g.gone = own.gone * ow;
    g.vigor = this.vigor;
    g.fond = this.fond;
    g.ruffled = this.rough;
    g.breath = still ? 0 : Math.sin(this.breathPh) * live;
    g.stance = stance;
    g.slosh = who.sloshes ? this.slosh.value : 0;
    g.hush = clamp(this.hushW.value, 0, 1);
    g.scare = clamp(this.scare.value, 0, 1);
    g.pet = pet;
    g.petAt = this.petAt;
    g.joy = clamp(this.joy.value, 0, 1);
    g.squash = sq;
    g.stretch = tall;
    g.aloft = this.tumble !== 0 ? 1 : clamp(Math.max(this.flight, hangs), 0, 1);
    g.accent = this._accent;

    // Head: it bobs on the neck a beat behind the body.
    const workBob = still ? 0 : -Math.abs(Math.sin(t * 3.6)) * 1.2 * W[M_WORK];
    const beat = still ? 0 : clamp(this.musicW.value, 0, 1) * Math.abs(Math.sin(t * 5.2)) * 1.8;
    const headDy = sp[P.nod].value - 0.75 * breath - head.beak * 2.2 + workBob + head.nod + lag * 1.1 + beat;
    const roll =
      // On a stroll the head stays level over the waddle, and on a ride it tries to.
      head.roll + sp[P.tilt].value + this.jolt.value * 0.12 + this.yaw.value * 0.12 + own.roll * ow + told.roll - 0.7 * SWAY * over - 0.4 * this.tug.value -
      0.02 * stance +
      (still ? 0 : Math.sin(t * 5.2) * 0.13 * dz + Math.sin(t * 2) * 0.04 * W[M_FINISHED]);
    // A trick cut short turns back the nearest way.
    g.spin = (this.trickDropped ? wrapAngle(own.spin) * ow : own.spin) + this.tumble;
    const lift = this.clothes.under(g, who, this.lift + own.lift * ow + told.lift + g.bob + (who.floats?.(g) ?? 0), g.spin);
    g.headDy = headDy;
    g.roll = roll;
    g.own = own.own * ow;
    g.other = own.other * ow;
    g.lift = lift;
    g.aside = shakeX;
    g.tall = sy;
    // One that is never quite in balance leans a little by itself.
    if (who.sways) lean += who.sways(g) * (1 - ow);
    g.lean = lean;
    // Pulled along it stands on its heel, the other foot in the air.
    // Pulled along it stands on its heel; left alone, on the foot its weight is on.
    return { headDy, roll, shakeX, sx, sy, puff, lag, lift, lean, heel: clamp(45 * this.tug.value, -15, 15) + 11 * stance };
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!(w > 0)) return;
    const g = this.stage;
    const who = this.who;
    const C = who.colors;
    const framed = this.frame(ctx, w);
    const round = this.figure ? lit() : null;
    // A large one is waited for; a small one is drawn flat until it has been cast.
    const grain = round && grainOf(round, 100 / (w * scaleOf(ctx)));
    const cast = grain && (w >= 56 ? best(this.figure!, grain) : soon(this.figure!, grain));
    // What is drawn of a rough one meanwhile is drawn again, too.
    this.awaits = round && !isCast(this.figure!, grain || 1) ? this.figure : null;
    if (round && cast) return this.drawRound(round, this.figure!, cast, framed, ctx, w, h);
    const { headDy, roll, shakeX, sx, sy, puff, lag, lift, lean, heel } = framed;
    const s = w / 100;
    const { still, t, d1 } = g;
    const sp = this.springs;
    const W = this.moodW;

    // Wings: pose raise (flaps included, through their springs) + greeting flight + wave.
    const { moves, trick, trickT, trickW } = this;
    this.drawn = w;
    this.drawnTall = h;
    const fl = clamp(Math.max(this.flight, moves.flight * trickW), 0, 1);
    const flightRaise = fl * (still ? 0.95 : 0.95 + 0.42 * Math.sin(t * TAU * 3.3));
    const wave = Math.max(0, this.waveAmp.value);
    const waveWiggle = still ? 0 : Math.sin(this.wavePh) * 0.28 * wave;
    const wiggleR = still ? 0 : Math.sin(t * 3.4) * 0.07 * W[M_APPROVAL];
    // A falling body lifts its wings a little, like a parachute.
    const lagWing = Math.max(0, -lag) * 0.35;
    // In hops they go up with it.
    const hopping = g.together ? 0.028 * g.bob : 0;
    const wingL = Math.max(sp[P.wingL].value, 0) + flightRaise + lagWing + hopping;
    const wingR = Math.max(sp[P.wingR].value, 0) + flightRaise + wave + 0.42 * g.tap + lagWing + hopping;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, s);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (who.under) who.under(g, C);
    else if (this.shadow > 0.01) this.drawShadow(g, who.rooted ? 0 : lift);
    who.floor?.(g, C);
    // What a trick brings along is the other way round with it.
    const mirrored = (draw: NonNullable<Trick["back"]>) => {
      if (this.side > 0) return draw(g, trickT, trickW);
      ctx.save();
      ctx.scale(-1, 1);
      draw(g, trickT, trickW);
      ctx.restore();
    };
    if (d1 > 0.01 && trick?.back) mirrored(trick.back);
    const load = this.carries.load();
    doorway(g, load);
    // Its limbs are drawn about its body's middle: that much of the window's half is left for them.
    this.span = this.narrow ? Math.max(8, (NARROW - Math.abs(shakeX) - 40 * Math.abs(lean)) / Math.max(0.6, sx)) : 0;
    ctx.save();
    ctx.translate(shakeX, who.rooted ? 0 : -lift);
    if (g.spin !== 0) {
      ctx.translate(0, MIDDLE);
      ctx.rotate(g.spin);
      ctx.translate(0, -MIDDLE);
    }
    ctx.translate(heel, GROUND);
    if (lean !== 0) ctx.rotate(lean);
    ctx.scale(sx, sy);
    ctx.translate(-heel, -GROUND);

    const prop = this.prop;
    const pw = clamp(this.propW.value, 0, 1.1);
    // Off the ground there is so much less room above it.
    if (prop === "umbrella") umbrella(g, Math.min(pw, 1), who.shoulder, ceiling(g.small) + lift, who.grip?.(g));
    who.tail?.(g, C);
    this.garb.behind(g, who);
    if (who.body) {
      who.body.path(ctx, 0.09 * puff * (who.fluff ?? 1), 1, true);
      ctx.fillStyle = g.down2("body", who.body.top, GROUND, C.bodyTop, C.bodyBottom);
      ctx.fill();
      if (!who.headChanges) g.wash();
      g.solid("body", 0, 20, 34, C.shadow, 0.8, 0.4);
    }
    who.torso(g, C);
    strap(g, who, load);

    // Wings fold behind the head; arms would vanish behind a mane or a ruff, so they go in front.
    const typing = prop === "write" || prop === "run";
    // Both hands come together on what they hold, and take turns on the keys.
    const hold = (typing || prop === "knit" ? 0.5 * pw : prop === "read" || prop === "web" ? 0.4 * pw : 0) + moves.hold * trickW + this.told.hold;
    const tap = typing && !still ? 0.1 * pw : 0;
    const tug = prop === "knit" && !still ? 0.08 * pw * dip(t) : 0;
    g.holding = clamp(hold * 2, 0, 1);
    // The arms swing against the feet, at a run more; in hops there is nothing to swing against.
    const swing = (g.together ? 0 : 0.17 * WAYS[this.goes].up) * Math.abs(g.pace) * Math.sin(this.walkPh);
    // The hand with the umbrella keeps still.
    const free = prop === "umbrella" ? 1 - Math.min(pw, 1) : 1;
    const left = () => this.drawLimb(g, -1, wingL, swing - hold + tug + tap * Math.sin(t * 21));
    const right = () => this.drawLimb(g, 1, wingR, waveWiggle + wiggleR - swing * free - hold + tug - 3.16 * g.touch + tap * Math.sin(t * 21 + 2.4));
    // The one that shows something is not behind the head, nor is a hand that comes up to the face.
    const shown = this.reach.value > 0.3 ? this.reaching : g.touch > 0.25 ? 1 : 0;
    const limbs = () => {
      if (prop === "read") book(g, pw);
      else if (prop === "web") globe(g, pw);
      if (shown >= 0) left();
      if (shown <= 0) right();
      if (typing) laptop(g, pw, prop === "run");
      if (prop === "knit" && this.piece) knitting(g, pw, doneOf(this.piece), this.piece.yarn);
      satchel(g, who, load);
    };
    const inFront = who.limbsInFront === "holding" ? g.holding > 0.02 : who.limbsInFront;
    if (!inFront) limbs();

    // The head's shadow on the chest, and on what is folded beside it.
    if (d1 > 0.01 && who.body) {
      who.body.path(ctx, 0.09 * puff * (who.fluff ?? 1), 1, true);
      g.shadow("neck", 0, who.head.bottom - 3 + headDy * 0.6, who.head.a * 0.94, 13, who.neck ?? 0.5, C.shadow);
    }
    ctx.save();
    who.within?.(g, "head");
    ctx.translate(0, NECK_Y + headDy);
    ctx.rotate(roll);
    ctx.translate(0, -NECK_Y);
    this.drawHead(g);
    ctx.restore();
    who.rim?.(g, C, this._accent);
    const neckAt = (who.collar ?? who.head.bottom + 1.6) + headDy * 0.6;
    const neckwear = () => {
      if (who.neckwear) who.neckwear(g, C, this._accent, neckAt);
      else if (this._accent !== null && !who.rim) this.drawCollar(ctx, d1, 1 / s, headDy);
    };
    if (who.belted) neckwear();
    if (inFront) limbs();
    if (shown !== 0) (shown < 0 ? left : right)();
    if (prop === "agents") helpers(g, pw, this.helpersW.value);
    this.drawLetter(g, wingR + waveWiggle / LIMB_TURN);
    if (!who.belted) neckwear();
    this.clothes.neck(g, who, neckAt, this._accent, this.accentDark);
    this.garb.front(g, who, this.fit(neckAt), this.musicW.value, this._accent, this.accentDark);
    ctx.restore();
    // On the floor it stands by itself; taken along it goes where the mascot goes.
    ctx.save();
    ctx.translate(Math.min(1, load.held) * shakeX, -Math.min(1, load.held) * lift);
    hourglass(g, load);
    ctx.restore();
    who.over?.(g, C);
    if (trick === LOOKS_AT_WATCH) watch(g, who, trickT, trickW);
    if (d1 > 0.01 && trick?.front) mirrored(trick.front);

    this.drawParticles(ctx, s, h / s, d1);
    ctx.restore();
  }

  /**
   * The same frame in the round (src/clay): the figure is photographed in the page's studio, and what is still drawn
   * lies behind and before it.
   */
  private drawRound(studio: Studio, figure: Figure, cast: Made, { headDy, roll, shakeX, sx, sy, lag, lift, lean, heel }: Frame, ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const g = this.stage;
    const s = w / 100;
    const { still, t, d1 } = g;
    const sp = this.springs;
    const W = this.moodW;
    const { moves, trick, trickT, trickW } = this;
    this.drawn = w;
    this.drawnTall = h;
    const fl = clamp(Math.max(this.flight, moves.flight * trickW), 0, 1);
    const flap = fl * (still ? 0.95 : 0.95 + 0.42 * Math.sin(t * TAU * 3.3));
    const wave = Math.max(0, this.waveAmp.value);
    const waveWiggle = still ? 0 : Math.sin(this.wavePh) * 0.28 * wave;
    const wiggleR = still ? 0 : Math.sin(t * 3.4) * 0.07 * W[M_APPROVAL];
    const lagWing = Math.max(0, -lag) * 0.35;
    const hopping = g.together ? 0.028 * g.bob : 0;
    const wingL = Math.max(sp[P.wingL].value, 0) + flap + lagWing + hopping;
    const wingR = Math.max(sp[P.wingR].value, 0) + flap + wave + 0.42 * g.tap + lagWing + hopping;
    const prop = this.prop;
    const pw = clamp(this.propW.value, 0, 1.1);
    const typing = prop === "write" || prop === "run";
    const hold = (typing || prop === "knit" ? 0.5 * pw : prop === "read" || prop === "web" ? 0.4 * pw : 0) + moves.hold * trickW + this.told.hold;
    const tap = typing && !still ? 0.1 * pw : 0;
    const tug = prop === "knit" && !still ? 0.08 * pw * dip(t) : 0;
    g.holding = clamp(hold * 2, 0, 1);
    const swing = (g.together ? 0 : 0.17 * WAYS[this.goes].up) * Math.abs(g.pace) * Math.sin(this.walkPh);
    const free = prop === "umbrella" ? 1 - Math.min(pw, 1) : 1;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(s, s);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (this.shadow > 0.01) this.drawShadow(g, lift);
    if (figure.floor) {
      this.who.under?.(g, this.who.colors);
      this.who.floor?.(g, this.who.colors);
    }
    const flat = { aside: shakeX, lift, roll, headDy, upright: Math.cos(g.spin) * Math.cos(moves.flip * trickW) };
    figure.behind?.(g, flat);
    g.hat = this.clothes.over(g);
    const mirrored = (draw: NonNullable<Trick["back"]>) => {
      ctx.save();
      if (this.side < 0) ctx.scale(-1, 1);
      draw(g, trickT, trickW);
      ctx.restore();
    };
    // What a trick brings along is a thing in the picture where it is one; what is only drawn of it stays drawn.
    const air = new Air(t, still);
    const brings = d1 > 0.01 && trick ? broughtBy(trick.name) : undefined;
    if (brings) {
      air.side = this.side;
      brings.show({
        air, s: g, front: lap(figure).belly,
        behind: (draw) => mirrored(draw),
        over: (draw) => air.after(() => mirrored(draw)),
      }, trickT, trickW);
      air.side = 1;
    }
    if (d1 > 0.01 && trick?.back && (!brings || brings.back)) mirrored(trick.back);

    // A letter is held out to whoever looks, not to the side.
    const shows = this.letter === null ? 0 : 0.5 * clamp(this.letterW.value, 0, 1);

    // Both hands on what they hold: brought to the front all the way, they lie before the belly.
    const posed = this.posed({
      // Bent towards you about its heels, its toes would be below the floor.
      aside: shakeX, lift: lift + (still ? 0 : 7 * this.stoopW.value), lean, heel, sx, sy, roll, headDy, swings: this.swings,
      // In the window on the desktop a wing held out ends where the window does.
      room: this.narrow ? [NARROW, NARROW_TALL] : undefined,
      arms: [
        { raise: wingL, wave: -swing * 0.4 + tap * Math.sin(t * 21), fore: hold * 2 + tug + swing },
        { raise: wingR, wave: waveWiggle + wiggleR + tap * Math.sin(t * 21 + 2.4), fore: (hold * 2 - swing) * free + tug + shows },
      ],
    });
    // As many pixels as the canvas has for it, whatever it is scaled by.
    const scale = scaleOf(ctx);
    const wide = ROUND_W;
    const high = Math.max(ROUND_W, (h / s) * 1.1);
    const fine = scale * studio.larger;
    const [pw2, ph2] = [Math.max(1, Math.round(wide * fine)), Math.max(1, Math.round(high * fine))];
    const lamp = { glow: glowOf(g.glow.color), strong: 1.6 * g.glow.a, day: standsOn() === "light" ? 1 : 0 };
    studio.begin(pw2, ph2, wide, high, lamp);
    // What it wears and holds is in both pictures, the lamp's and ours: a hat throws its shadow on the face.
    const work = prop === "knit" || prop === "umbrella" ? null : prop;
    const pastime = prop === "umbrella" ? prop : prop === "knit" && this.piece ? { knit: { done: doneOf(this.piece), yarn: this.piece.yarn } } : null;
    // Its signs are things in that picture too; what of them is only drawn comes once it lies on the canvas.
    this.drawParticles(ctx, s, h / s, d1, air);
    const carried: Carried = { who: this.who, worn: this.clothes.worn, also: this.garb.worn, accent: this._accent, work: { prop: work, w: pw, music: this.musicW.value, frames: this.who.frames }, pastime, air, letter: this.letter === null ? null : { kind: this.letter, w: clamp(this.letterW.value, 0, 1.1) } };
    const how = ready(studio, figure, posed, carried);
    // What is still being cast is there a moment later: a picture that stands still waits for it.
    const onIt: OnIt = { who: this.who, load: this.carries.load(), watch: trick === LOOKS_AT_WATCH ? [trickT, trickW] : null, stoops: prop === "read" || this.clothes.specs ? 0 : this.stoopW.value };
    const also = (bones: Bones) => {
      const all = [carry(studio, bones, figure, how, carried, w >= 56 || this.once), bearing(studio, bones, figure, how, onIt, w >= 56 || this.once)];
      if (all.includes(false)) this.awaits = THINGS;
    };
    studio.shadows(() => pose(studio, figure, how, cast, false, also));
    pose(studio, figure, how, cast, false, also);
    ctx.drawImage(studio.canvas, 0, 0, pw2, ph2, -wide / 2, -high / 2, wide, high);
    figure.over?.(g, flat);

    if (d1 > 0.01 && trick?.front && (!brings || brings.front)) mirrored(trick.front);
    air.done();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** Where its body has room for what it wears there, with its neck at `neck`: the drawn one's measures, and the feet of the figure it is. */
  private fit(neck: number): Fit {
    const { who, figure } = this;
    const feet = figure && figure.parts.some((part) => part.on === "foot") ? figure.foot[0] : null;
    // A neck beside its body is drawn about its own middle (`Character.throat`).
    return { neck: who.throat ? 0 : neck, half: Math.min(23, who.head.a * (who.throat ? 1.5 : 0.6)), feet };
  }

  /** The frame as a figure has it; what is not said stands still. */
  private posed(it: Partial<Pose>): Pose {
    const g = this.stage;
    const sp = this.springs;
    // On its way it goes where it looks: three quarters round, as one shows itself that walks past you.
    const { moves, trickW } = this;
    const own = (v: number) => (this.trickDropped ? wrapAngle(v) * trickW : v);
    const face = own(moves.face);
    // Steps on the spot lead nowhere.
    const way = (moves.steps * trickW > 0.01 ? 0 : clamp(g.pace, -1, 1)) * (this.figure?.turns ?? 1);
    const faces = 1.05 * way + 0.3 * clamp(wrapAngle(g.yaw), -1.2, 1.2) + face;
    const lids = (side: number) => (side < 0 ? 1 - clamp(sp[P.squint].value, 0, 1) : 1) * (1 - this.blinkClose(side));
    const tint = glowOf(g.glow.color);
    return {
      g, aside: 0, lift: 0, spin: g.spin, flip: own(moves.flip), lean: 0, dip: moves.dip * trickW + (g.still ? 0 : 0.34 * this.stoopW.value), sit: clamp(moves.sit * trickW, 0, 1.2), dangle: moves.dangle * trickW, beat: moves.beat, heel: 0, sx: 1, sy: 1, roll: 0, headDy: 0, arms: [STILL, STILL], swings: null,
      faces, yaw: g.yaw + 0.55 * way + face, pitch: -0.16 * this.pitch.value,
      eyes: {
        size: clamp(sp[P.eye].value, 0.6, 1.5), shut: [lids(-1), lids(1)], wide: clamp(sp[P.pupil].value, 0.4, 1.5),
        spiral: Math.max(clamp(sp[P.spiral].value, 0, 1), this.fDizzy),
      },
      accent: this._accent === null ? null : glowOf(this._accent), tint: [tint[0], tint[1], tint[2], g.tint], ...it,
    };
  }

  /** What it throws on the floor it stands on: smaller and fainter the higher it is, and none at all in the air. */
  private drawShadow(g: Stage, lift: number): void {
    const near = Math.max(0.4, 1 - lift / 46);
    const a = 0.3 * this.shadow * near * (1 - 0.8 * g.gone) * (1 - clamp(this.flight, 0, 1)) * (this.tumble !== 0 ? 0 : 1);
    if (a <= 0.01) return;
    const half = 0.92 * (this.who.body ?? this.who.head).a * near;
    const { ctx } = g;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(g.aside, GROUND + 1.6);
    ctx.scale(half / 10, (0.16 * half) / 10);
    ctx.fillStyle = g.grad("shadow", (c) => {
      const soft = c.createRadialGradient(0, 0, 0, 0, 0, 10);
      soft.addColorStop(0, "#0b1020ff");
      soft.addColorStop(0.55, "#0b1020a8");
      soft.addColorStop(1, "#0b102000");
      return soft;
    });
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }

  /**
   * The head alone, fitted into `size` px round cx, cy: for session rows, the
   * pill and pictures. The mascot is the same one, only closer.
   */
  drawBust(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
    if (!(size > 0)) return;
    const g = this.stage;
    const who = this.who;
    const [half, top, bottom = who.head.bottom] = who.bust;
    const s = size / Math.max(2 * half, bottom - top);
    const { roll } = this.frame(ctx, s * 100);
    // A head this small has room for its shading well before a whole mascot does.
    g.d1 = smooth(size, 15, 24);
    g.d2 = smooth(size, 40, 56);
    g.small = this.fSmall = clamp((34 - size) / 14, 0, 1);
    g.alone = true;
    const round = this.figure ? lit() : null;
    const grain = round && grainOf(round, 1 / (s * scaleOf(ctx)));
    const cast = grain && soon(this.figure!, grain);
    this.awaits = round && !isCast(this.figure!, grain || 1) ? this.figure : null;
    if (round && cast) {
      // Twice as many pixels as it takes: so small a head is all edges.
      // With a hat on it the picture is larger about the same middle: the hat is over the head's own square.
      const hat = this.clothes.worn !== null && !["bow", "shades", "specs"].includes(this.clothes.worn.piece);
      const wide = (hat ? 1.75 : 1.3) * Math.max(2 * half, bottom - top);
      const px = Math.max(8, Math.min(512, Math.round(wide * s * scaleOf(ctx) * (size < 48 ? 2 : 1))));
      const lamp = { glow: glowOf(g.glow.color), strong: 1.2 * g.glow.a, day: standsOn() === "light" ? 1 : 0 };
      round.begin(px, px, wide, wide, lamp, (top + bottom) / 2);
      // A head by itself has its hat on, its glasses and what it hears music with.
      g.hat = this.clothes.over(g);
      const work = this.prop === "knit" || this.prop === "umbrella" ? null : this.prop;
      const carried: Carried = { who, worn: this.clothes.worn, accent: this._accent, work: { prop: work, w: clamp(this.propW.value, 0, 1.1), music: this.musicW.value, frames: who.frames } };
      const posed = this.posed({ roll, pitch: -0.1 * this.pitch.value, faces: 0 });
      const also = (bones: Bones) => void (carry(round, bones, this.figure!, posed, carried, size >= 40 || this.once) || (this.awaits = THINGS));
      pose(round, this.figure!, posed, cast, true, also);
      const far = (wide * s) / 2;
      ctx.drawImage(round.canvas, 0, 0, px, px, cx - far, cy - far, 2 * far, 2 * far);
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(0, -(top + bottom) / 2);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.translate(0, NECK_Y);
    ctx.rotate(roll);
    ctx.translate(0, -NECK_Y);
    this.drawHead(g);
    ctx.restore();
  }

  /** Its letter, at the end of its right hand, which is raised so far: that is out beside it, and never past the edge of its window. */
  private drawLetter(g: Stage, raise: number): void {
    if (this.letter === null) return;
    const { shoulder } = this.who;
    const turn = LIMB_REST + clamp(raise, 0, 1.5) * LIMB_TURN;
    const at = this.who.grip?.(g) ?? [shoulder.x + 21 * Math.sin(turn), shoulder.y + 21 * Math.cos(turn)];
    const sways = this.fStill ? 0 : 0.03 * Math.sin(1.7 * this.t) * this.live;
    const [x, y, out] = [Math.min(at[0], ROOM_BESIDE - HALF[0] - 0.8), Math.min(at[1], GROUND - HALF[1] - 1), clamp(this.letterW.value, 0, 1.1)];
    if (this.letter === "note") noteAt(g, out, x, y, 0.08 + sways);
    else letterAt(g, out, this.letter, x, y, -0.1 + sways);
  }

  private drawLimb(g: Stage, side: number, raise: number, wiggle: number): void {
    const { shoulder, colors } = this.who;
    const r = clamp(raise, 0, 1.5);
    const out = side === this.reaching ? clamp(this.reach.value, 0, 1.2) : 0;
    // One whose limbs go with what swims in it has them where that is.
    const [ax, ay, k] = this.who.limbsAt?.(g) ?? AT_ITS_BODY;
    const from = ax + side * (shoulder.x + 3 * out) * k;
    const limb = (small: number) => {
      const { ctx } = g;
      ctx.save();
      this.who.within?.(g, "limb");
      ctx.translate(from, ay + (shoulder.y + 3 * out) * k);
      if (side > 0) ctx.scale(-1, 1);
      ctx.rotate(LIMB_REST + r * LIMB_TURN + wiggle);
      ctx.scale(small * k, small * k * (1 - 0.24 * Math.min(r, 1)) * (1 + 0.6 * out)); // a raised limb foreshortens, one held out does not
      g.pointing = clamp(out, 0, 1);
      this.who.limb(g, colors, r, side);
      ctx.restore();
    };
    let small = 1;
    if (this.span > 0 && (r > 0.2 || out > 0.02 || Math.abs(wiggle) > 0.1)) {
      // Where its room ends it is drawn on nothing first: held out further than that, it is smaller about its shoulder by as much.
      const paper = new Headroom(0, 0);
      g.onPaper(paper as unknown as CanvasRenderingContext2D, () => limb(1));
      const far = side < 0 ? -paper.left : paper.right;
      const at = side * from;
      if (far > this.span) small = clamp((this.span - at) / Math.max(1, far - at), LEAST_LIMB, 1);
    }
    limb(small);
  }

  private drawHead(g: Stage): void {
    const { ctx, d1 } = g;
    const who = this.who;
    const C = who.colors;
    const sp = this.springs;
    g.hat = this.clothes.over(g);
    who.behind?.(g, C, who.head);
    this.clothes.back(g, who);

    const outline = () => who.head.path(ctx, 0.045 * g.puff * (who.fluff ?? 1), who.crown?.(g) ?? 1);
    outline();
    if (who.skin) {
      who.skin(g, C);
      outline();
    } else {
      ctx.fillStyle = g.down2("head", who.head.top, who.head.bottom, C.headTop, C.headBottom);
      ctx.fill();
      g.wash();
      g.solid("head", 0, (who.head.top + who.head.bottom) / 2, 37, C.shadow, 0.85, 1);
    }

    ctx.save();
    ctx.clip();
    // From behind, during a swivel, there is no face to see.
    who.face?.(g, C);
    const { eye } = who;
    const ey = eye.y + g.py;
    if (g.blush > 0.02 && !who.single) {
      ctx.globalAlpha = 0.6 * Math.min(1, g.blush);
      for (const side of [-1, 1]) {
        const f = g.facing(side * (eye.x + 7));
        if (f > 0.1) g.dot(g.at(side * (eye.x + 7)), ey + eye.r + 3.2, 5.2 * f, 2.9, C.blush);
      }
      ctx.globalAlpha = 1;
    }
    const r = eye.r * clamp(sp[P.eye].value, 0.6, 1.5);
    const squint = clamp(sp[P.squint].value, 0, 1);
    for (const side of who.single ? ONE_EYE : TWO_EYES) {
      const f = g.facing(side * eye.x);
      if (f <= 0.02) continue;
      ctx.save();
      ctx.translate(g.at(side * eye.x), ey);
      ctx.scale(f, 1);
      ctx.save();
      ctx.rotate(-side * (eye.tilt ?? 0));
      ctx.scale(1, eye.tall ?? 1);
      const lid = (side < 0 ? 1 - squint : side > 0 ? 1 : 1 - 0.5 * squint) * (1 - this.blinkClose(side));
      if (who.eyeball) who.eyeball(g, C, side, r, g.open * lid);
      else this.drawEye(g, side, r, g.open * lid);
      ctx.restore();
      who.brow?.(g, C, side, r);
      ctx.restore();
    }
    if (g.c0 < -0.25 && d1 > 0.01 && who.nape) {
      g.fade(d1, () => who.nape?.(g, C, -g.a * Math.sin(g.yaw), -g.c0));
    } else if (g.c0 < -0.25 && d1 > 0.01) {
      // The back of the head: two small creases of fur or feathers.
      const xb = -g.a * Math.sin(g.yaw);
      const k = -g.c0;
      ctx.globalAlpha = d1;
      g.strokes(C.mark, 2.2, (c) => {
        for (const [y, half] of [[-24, 6], [-14, 4]] as const) {
          c.moveTo(xb - half * k, y - 5);
          c.lineTo(xb, y);
          c.lineTo(xb + half * k, y - 5);
        }
      });
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (g.c0 > 0.05) {
      ctx.save();
      ctx.translate(g.at(0, who.out ?? 2), g.py * (1 + (who.out ?? 2) * 0.03));
      ctx.scale(lerp(1, g.c0, 0.8), 1);
      ctx.globalAlpha = clamp((g.c0 - 0.05) * 8, 0, 1);
      who.muzzle(g, C);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    if (g.c0 > 0.2) who.front?.(g, C, who.head);

    // What it wears for the job.
    const mw = this.musicW.value;
    if (mw > 0.02) headphones(g, mw, who.round ?? who.head.a, who.head.top, eye.y + 4, who.corner);
    this.clothes.draw(g, who, mw, false);
    who.cap?.(g, C, who.head);
    this.clothes.draw(g, who, mw, true);
    if (g.c0 < 0.3) return;
    const wide = who.single ? r * 0.6 : r * (eye.socket ?? 1);
    // Glasses it wears anyway are the ones it reads with: they have slid down its nose a little by then.
    const own = this.clothes.specs;
    const lens = Math.max(this.prop === "read" ? this.propW.value : 0, this.stoopW.value, own ? this.clothes.shows(g) * Math.min(1, own.on) : 0);
    const low = own ? ey + 0.5 * own.slid * r : ey;
    if (lens > 0.02 && who.single) monocle(g, lens, low, r);
    else if (lens > 0.02) glasses(g, lens, eye.x, low, wide, who.frames);
    else if (this.prop === "search") {
      magnifier(g, this.propW.value, eye.x, ey, wide, () => {
        if (who.eyeball) who.eyeball(g, C, who.single ? 0 : 1, r, g.open);
        else this.drawEye(g, 1, r, g.open);
      });
    }
  }

  private drawEye(g: Stage, side: number, r: number, o: number): void {
    const { ctx, d1, px, happy, slant } = g;
    const C = this.who.colors;
    const sp = this.springs;
    const spiral = Math.max(clamp(sp[P.spiral].value, 0, 1), this.fDizzy);
    // At island size a heavy rim merges both eyes into one band; keep it hairline.
    const R = r + lerp(Math.max(1.4, 0.55 * px), 1, this.fSmall);
    const lineW = Math.max(2.1, lerp(1.15, 0.9, d1) * px);
    // The happy ^: an arc whose shape the lower lid takes on its way up.
    const hw = lerp(0.95, 0.82, d1);
    const ctrl = lerp(-0.9, -0.76, d1);
    const arc = smooth(happy, 0.45, 0.75);

    // From 0.9 on the lower lid covers the whole eye: only the ^ is left to draw.
    if (happy < 0.9) {
      // Joy closes the eye from below, as a smile pushes the cheeks up: the lower
      // lid rises in the shape of the ^, lands on it as the ^ takes over, then
      // hides the rest of the eye. (A top lid coming down instead read as bored
      // for a few frames of every cheer.) The lid is the face itself, so the eye
      // is cut off along it rather than painted over.
      const a2 = R + 1;
      const K = (a2 * a2 * (0.3 - ctrl)) / (2 * hw * hw * r);
      const arcApex = ((0.3 + ctrl) / 2) * r;
      const apex =
        happy < 0.6 ? lerp(R + 1, arcApex, smooth(happy, 0, 0.6)) : lerp(arcApex, -1.7 * R, smooth(happy, 0.6, 1));
      ctx.save();
      if (happy > 0.005) {
        ctx.beginPath();
        ctx.moveTo(-a2, -R - 2);
        ctx.lineTo(a2, -R - 2);
        ctx.lineTo(a2, apex + K);
        ctx.quadraticCurveTo(0, apex - K, -a2, apex + K);
        ctx.closePath();
        ctx.clip();
      }
      ctx.fillStyle = C.irisRim;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      ctx.fillStyle = g.iris(side);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      if (d1 > 0.01) this.drawIrisDepth(g, r);

      if (spiral < 0.98) {
        // Pupil follows the gaze, shrinking away as the spiral or a heart takes over.
        const pr = r * 0.56 * clamp(sp[P.pupil].value, 0.4, 1.5) * (1 - spiral) * (1 - g.love) * (1 + 0.12 * this.fSmall);
        const reach = Math.max(0, r - pr - 0.6);
        let ox = this.pupilX.value * r * 0.34;
        let oy = -this.pupilY.value * r * 0.34;
        const d = Math.hypot(ox, oy);
        if (d > reach) {
          ox *= reach / d;
          oy *= reach / d;
        }
        ctx.fillStyle = C.pupil;
        ctx.beginPath();
        // A slit is widest when it is calm.
        const slit = lerp(1, lerp(0.42, 1, clamp(sp[P.pupil].value - 0.5, 0, 1) * 1.1), this.who.eye.slit ?? 0);
        ctx.ellipse(ox, oy, pr * Math.min(1, slit), pr * (1 + 0.18 * (this.who.eye.slit ?? 0)), 0, 0, TAU);
        ctx.fill();
        g.heartEye(r);
        const hl = Math.max(d1, r * 0.22 > 0.45 * px ? 1 : 0);
        if (hl > 0.01) {
          ctx.globalAlpha = hl;
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.ellipse(ox * 0.4 - r * 0.28, oy * 0.4 - r * 0.34, r * lerp(0.26, 0.24, d1), r * 0.27, 0.5, 0, TAU);
          ctx.fill();
          if (g.d2 > 0.01) {
            ctx.globalAlpha = 0.85 * g.d2;
            const [gx, gy] = [ox * 0.4 + r * 0.24, oy * 0.4 + r * 0.28];
            ctx.beginPath();
            if (this.who.eye.star) {
              const far = r * 0.3;
              ctx.moveTo(gx, gy - far);
              for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) ctx.quadraticCurveTo(gx, gy, gx + x * far, gy + y * far);
            } else {
              ctx.arc(gx, gy, r * 0.11, 0, TAU);
            }
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
      if (spiral > 0.02) {
        ctx.globalAlpha = spiral;
        ctx.beginPath();
        const rot = this.fStill ? 0 : this.t * 7 * side;
        const turns = lerp(1.6, 2.4, d1);
        const N = 36;
        for (let i = 0; i <= N; i++) {
          const u = i / N;
          const a = u * turns * TAU + rot;
          const rr = (0.12 + 0.76 * u) * r;
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = C.pupil;
        ctx.lineWidth = Math.max(1.6, 0.7 * px);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Upper lid: it comes down from the top, optionally slanted; shut, it covers the rim too.
      const y0 = -r + (1 - o) * 2 * r + (o < 0.14 ? (1 - o / 0.14) * (R - r) : 0);
      const ds = slant * r * 0.55;
      const xin = -side * R;
      const xout = side * R;
      const yin = y0 + ds;
      const yout = y0 - ds;
      if (Math.max(yin, yout) > -R + 0.3) {
        const curve = r * 0.22 * (1 - Math.min(1, Math.abs(slant)));
        const cy = (yin + yout) / 2 + curve;
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, R + 0.2, 0, TAU);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(xout, -R - 1);
        ctx.lineTo(xin, -R - 1);
        ctx.lineTo(xin, yin);
        ctx.quadraticCurveTo(0, cy, xout, yout);
        ctx.closePath();
        ctx.fillStyle = this.who.lid?.(g) ?? C.lid;
        ctx.fill();
        g.wash();
        if (o > 0.03) {
          ctx.beginPath();
          ctx.moveTo(xin, yin);
          ctx.quadraticCurveTo(0, cy, xout, yout);
          ctx.strokeStyle = C.line;
          ctx.lineWidth = Math.max(1.8, 0.75 * px);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (o < 0.14) {
        // Closed: a relaxed lash line.
        ctx.globalAlpha = 1 - o / 0.14;
        ctx.beginPath();
        const tilt = -slant * r * 0.25 * side;
        ctx.moveTo(-0.82 * r, -tilt);
        ctx.quadraticCurveTo(0, 0.56 * r, 0.82 * r, tilt);
        ctx.strokeStyle = C.lash ?? C.line;
        ctx.lineWidth = lineW;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
      if (happy > 0.005 && arc < 0.995) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, TAU);
        ctx.clip();
        ctx.globalAlpha = 1 - arc;
        ctx.beginPath();
        ctx.moveTo(-a2, apex + K);
        ctx.quadraticCurveTo(0, apex - K, a2, apex + K);
        ctx.strokeStyle = C.line;
        ctx.lineWidth = Math.max(1.8, 0.75 * px);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (arc > 0.005) {
      // ^ eye: a bold arc.
      ctx.globalAlpha = arc;
      ctx.beginPath();
      ctx.moveTo(-hw * r, 0.3 * r);
      ctx.quadraticCurveTo(0, ctrl * r, hw * r, 0.3 * r);
      ctx.strokeStyle = C.lash ?? C.line;
      ctx.lineWidth = Math.max(2.8, lerp(1.3, 1.05, d1) * px);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** The brow's shade on the top of the iris, and the light that gathers at its bottom. */
  private drawIrisDepth(g: Stage, r: number): void {
    const { ctx } = g;
    const was = ctx.globalAlpha;
    ctx.globalAlpha = was * g.d1;
    ctx.save();
    ctx.scale(r / 10, r / 10);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.fillStyle = g.grad("eye/shade", (c) => {
      const q = c.createLinearGradient(0, -10, 0, 3);
      q.addColorStop(0, "#1a082080");
      q.addColorStop(1, "#1a082000");
      return q;
    });
    ctx.fill();
    ctx.fillStyle = g.grad("eye/light", (c) => {
      const q = c.createRadialGradient(0, 8.4, 0, 0, 8.4, 9.4);
      q.addColorStop(0, "#fffbe08c");
      q.addColorStop(1, "#fffbe000");
      return q;
    });
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = was;
  }

  /** Session colour as a slim collar along the neck line (plus a scarf tail when large). */
  private drawCollar(ctx: CanvasRenderingContext2D, d1: number, px: number, headDy: number): void {
    const y = this.who.head.bottom + 1.6 + headDy * 0.6; // lowest point of the band
    const half = Math.min(23, this.who.head.a * 0.6);
    if (d1 > 0.01) {
      ctx.globalAlpha = d1;
      ctx.beginPath();
      ctx.moveTo(8, y - 1);
      ctx.quadraticCurveTo(13.4, y + 5, 11.6, y + 12);
      ctx.quadraticCurveTo(14, y + 10.4, 17, y + 11);
      ctx.quadraticCurveTo(17.4, y + 4, 13.4, y - 2);
      ctx.closePath();
      ctx.fillStyle = this.accentDark;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.ellipse(0, y - 9, half, 9, 0, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.strokeStyle = this._accent as string;
    ctx.lineWidth = Math.max(4.6, 2 * px);
    ctx.stroke();
    if (d1 > 0.01) {
      // A thread of light along its upper edge.
      ctx.globalAlpha = 0.45 * d1;
      ctx.beginPath();
      ctx.ellipse(0, y - 10.4, half, 9, 0, 0.16 * Math.PI, 0.84 * Math.PI);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ── Particles ───────────────────────────────────────────────────────────

  /** `air`: in the round, where a sign is a thing: it is put there, and what is only drawn waits until the figure's picture lies on the canvas. */
  private drawParticles(ctx: CanvasRenderingContext2D, s: number, hUnits: number, d1: number, air: Air | null = null): void {
    const FX = signColors();
    const at = this.signs;
    const W = this.moodW;
    const t = this.t;
    const still = this.fStill;
    // Particles keep a minimum on-screen size in the compact island.
    const k = clamp(0.36 / s, 1, 1.9);
    const top = -hUnits / 2; // canvas top edge in owl units
    const lw = Math.max(1.6 * k, 0.9 / s);
    const edge = SIGN_EDGE * k;
    // Bigger there, they also stand further out.
    const out = (k - 1) * 4;

    // Sleeping: z's drifting up and to the right, as many as have room for themselves, three at most. With reduced
    // motion they stand still.
    const zw = W[M_SLEEP];
    // A dream stands where they are, and they give way to it.
    const dream = this.signed !== null && this.signed.dream ? this.signed : null;
    const dreams = dream === null ? 0 : envelope(dream.t, dream.dur, 0.5, 0.9);
    if (zw > 0.02) {
      const rise = Math.min(33, at.z[1] - top - 4);
      const drift = Math.min(15, Z_FAR - at.z[0]);
      const many = clamp(Math.floor(Math.max(rise, drift) / (Z_ROOM * k)), 1, 3);
      for (let i = 0; i < many; i++) {
        const q = still ? (i + 0.5) / many : (t / 2.6 + i / many) % 1;
        const a = (still ? 0.85 : Math.sin(Math.PI * q)) * zw * (1 - dreams);
        if (a < 0.02) continue;
        const sz = (3.4 + 3.6 * q) * k;
        const x = at.z[0] + out + q * drift + (still ? 0 : Math.sin(q * 5 + i) * 2);
        const y = at.z[1] - q * rise;
        if (air) { air.put("z", x, y, sz, a, FX.z, edge); continue; }
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(x - sz / 2, y - sz / 2);
        ctx.lineTo(x + sz / 2, y - sz / 2);
        ctx.lineTo(x - sz / 2, y + sz / 2);
        ctx.lineTo(x + sz / 2, y + sz / 2);
        lineSign(ctx, FX.z, lw, edge);
      }
      if (dream !== null) this.drawDream(ctx, dream, zw, k, top, air);
    }

    // Danger: a bold red "!" to the right of the head, beating with the shake.
    const dw = W[M_DANGER];
    if (dw > 0.02) {
      const c = (t - this.dangerT) % 1.5;
      const beat = still ? 1 : 1 + 0.18 * bump(c, 0, 0.36);
      const sz = 17 * k * beat;
      const x = at.bang[0] + out;
      const y = at.bang[1] - out;
      if (air) air.put("bang", x, y + sz * 0.02, sz, dw, FX.bang, edge);
      else {
      ctx.globalAlpha = dw;
      ctx.beginPath();
      ctx.moveTo(x - sz * 0.13, y - sz * 0.46);
      ctx.quadraticCurveTo(x, y - sz * 0.56, x + sz * 0.13, y - sz * 0.46);
      ctx.lineTo(x + sz * 0.06, y + sz * 0.14);
      ctx.lineTo(x - sz * 0.06, y + sz * 0.14);
      ctx.closePath();
      ctx.moveTo(x + sz * 0.1, y + sz * 0.36);
      ctx.arc(x, y + sz * 0.36, sz * 0.1, 0, TAU);
      solidSign(ctx, FX.bang, edge);
      }
    }

    // Question: a "?" bobbing above the raised side of the tilted head.
    const qw = W[M_QUESTION];
    if (qw > 0.02) {
      const sz = 15 * k;
      const x = at.question[0] - out;
      const y = at.question[1] + (still ? 0 : Math.sin(t * 2.4) * 1.6) - out;
      if (air) air.put("question", x, y, sz, qw, FX.question, edge, (still ? 0 : Math.sin(t * 1.7) * 0.12) - 0.12);
      else {
      ctx.globalAlpha = qw;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((still ? 0 : Math.sin(t * 1.7) * 0.12) - 0.12);
      ctx.beginPath();
      ctx.arc(0, -sz * 0.2, sz * 0.24, Math.PI * 1.08, Math.PI * 2.28);
      ctx.quadraticCurveTo(0, -sz * 0.02, 0, sz * 0.14);
      lineSign(ctx, FX.question, Math.max(sz * 0.14, 0.9 / s), edge);
      ctx.beginPath();
      ctx.arc(0, sz * 0.4, sz * 0.085 + 0.25 / s, 0, TAU);
      solidSign(ctx, FX.question, edge);
      ctx.restore();
      }
    }

    // Thinking: a trail of thought dots lighting up in turn.
    const tw = W[M_THINK];
    if (tw > 0.02) {
      const q = (t / 1.6) % 1;
      for (let i = 0; i < 3; i++) {
        const on = still ? 0.6 : clamp((q - i * 0.22) * 6, 0, 1) * (1 - seg(q, 0.86, 1));
        const rr = (1.6 + i * 0.7) * k;
        if (air) { air.put("dot", at.dots[0] + i * 6.5, at.dots[1] - i * 6 - out, 2 * rr, tw * (0.45 + 0.55 * on), FX.dots, edge); continue; }
        ctx.globalAlpha = tw * (0.45 + 0.55 * on);
        ctx.beginPath();
        ctx.arc(at.dots[0] + i * 6.5, at.dots[1] - i * 6 - out, rr, 0, TAU);
        solidSign(ctx, FX.dots, edge);
      }
    }

    // Listening: the voice comes in from the side of the raised wing, louder with more of it. None does while it speaks.
    const hw = W[M_LISTEN] * (1 - this.stage.speaks);
    const voice = () => {
      for (let i = 0; i < 3; i++) {
        const on = still ? 0.5 : clamp(this.heard * 3.4 - i * 0.8, 0, 1);
        ctx.globalAlpha = hw * (0.28 + 0.72 * on);
        ctx.beginPath();
        ctx.arc(at.voice[0], at.voice[1], (13 + i * 6) * k, -0.62, 0.5);
        lineSign(ctx, FX.sound, lw * 1.2, edge);
      }
    };
    if (hw > 0.02) air ? air.after(voice) : voice();

    // Error: a sweat drop sliding down the side of the head.
    const ew = W[M_ERROR];
    if (ew > 0.02) {
      const q = still ? 0.3 : (t / 2.2) % 1;
      const a = ew * Math.min(1, q * 5) * (1 - seg(q, 0.7, 1));
      if (a > 0.01) {
        const sz = 7.5 * k;
        const x = at.drop[0] + out;
        const y = at.drop[1] + q * 9;
        if (air) air.put("drop", x, y, sz, a, FX.sweat, edge);
        else {
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(x, y - sz * 0.55);
        ctx.bezierCurveTo(x + sz * 0.12, y - sz * 0.25, x + sz * 0.36, y - sz * 0.02, x + sz * 0.36, y + sz * 0.18);
        ctx.arc(x, y + sz * 0.18, sz * 0.36, 0, Math.PI);
        ctx.bezierCurveTo(x - sz * 0.36, y - sz * 0.02, x - sz * 0.12, y - sz * 0.25, x, y - sz * 0.55);
        solidSign(ctx, FX.sweat, edge);
        }
      }
    }

    // Dizzy: little stars circling above the head.
    const dz = this.fDizzy;
    if (dz > 0.02) {
      for (let i = 0; i < 3; i++) {
        const a = (still ? 0.5 : t * 3.6) + (i * TAU) / 3;
        const front = Math.sin(a);
        const x = Math.cos(a) * 25;
        const y = this.badgeY + 8 + front * 5 - (k - 1) * 3;
        const sz = (3.6 + 0.9 * front) * k;
        if (air) { air.put("star", x, y, 2 * sz, dz * (0.75 + 0.25 * front), FX.star, edge * 0.7, 0, { z: Air.round(front) }); continue; }
        ctx.globalAlpha = dz * (0.75 + 0.25 * front);
        ctx.beginPath();
        ctx.moveTo(x, y - sz);
        ctx.quadraticCurveTo(x, y, x + sz, y);
        ctx.quadraticCurveTo(x, y, x, y + sz);
        ctx.quadraticCurveTo(x, y, x - sz, y);
        ctx.quadraticCurveTo(x, y, x, y - sz);
        solidSign(ctx, FX.star, edge * 0.7);
      }
    }

    if (this.signed !== null && !this.signed.dream) this.drawSign(ctx, this.signed, k, top, air);

    // Reaction particles. The one being replaced keeps playing while it fades.
    if (this.prevEmote !== null) {
      const fade = 1 - smooth(this.xfadeT, 0, XFADE);
      if (fade > 0.01) this.drawEmoteFx(ctx, this.prevEmote, this.prevEmoteT, fade, k, lw, d1, air);
    }
    if (this.emote !== null) this.drawEmoteFx(ctx, this.emote, this.emoteT, 1, k, lw, d1, air);
    ctx.globalAlpha = 1;
  }

  /**
   * What it has in mind, over its head, where the badge of a decision would stand (the two are never there together):
   * it pops up, rises a little, stands and fades. With reduced motion it only fades in and out.
   */
  private drawSign(ctx: CanvasRenderingContext2D, { what, t, dur, at }: NonNullable<OwlEngine["signed"]>, k: number, top: number, air: Air | null = null): void {
    const still = this.fStill;
    const alpha = seg(t, 0, still ? 0.3 : 0.08) * (1 - seg(t, dur - 0.4, dur));
    const pop = still ? 1 : t < 0.34 ? Ease.back(seg(t, 0, 0.34)) : 1;
    const size = at?.size ?? SIGN_LESS * k;
    if (alpha < 0.01 || pop < 0.03) return;
    const edge = SIGN_RIM * k;
    // It comes up from a little lower, and sways where it stands.
    const rise = still ? 0 : SIGN_RISES * (Ease.out(seg(t, 0, 0.5)) - 1) + 0.8 * Math.sin(3 * (t - 0.5)) * seg(t, 0.5, 0.9);
    // Where it found room; and never out of the room above it.
    const y = Math.max((at?.y ?? this.badgeY - (k - 1) * 4) - rise, top + size / 2 + edge + 0.5);
    if (air) return air.sign(what, at?.x ?? 0, y, size * pop, alpha, this.signInks(), edge * Math.min(1, pop));
    ctx.globalAlpha = alpha;
    drawSign(ctx, what, at?.x ?? 0, y, size * pop, this.signInks(), edge * Math.min(1, pop));
  }

  /**
   * What it dreams of, where its z's are: two bubbles lead up to a small cloud with the sign in it, as far up and to
   * the side as its window goes. It grows there, sways a little and is gone again; with reduced motion it only fades
   * in and out.
   */
  private drawDream(ctx: CanvasRenderingContext2D, { what, t, dur }: { what: Sign; t: number; dur: number }, zw: number, k: number, top: number, air: Air | null = null): void {
    const still = this.fStill;
    const at = this.signs.z;
    const FX = signColors();
    const inks = this.signInks(true);
    const rim = CLOUD_RIM * k;
    const [w, h] = [CLOUD[0] * k, CLOUD[1] * k];
    // How far its puffs reach from its middle.
    const [wide, high] = [0.34 * w + 0.3 * h + rim, 0.54 * h + rim];
    const cx = Math.min(at[0] + 10 * k, Z_FAR + 5 - wide);
    const cy = Math.max(top + high + 0.5, at[1] - 23 * k);
    // It goes as it came: the cloud first, and the bubbles after it.
    const out = dur - t;
    const fade = still ? seg(t, 0, 0.5) * seg(out, 0, 0.6) : 1;
    const grows = (from: number, ends: number): number => (still ? 1 : Math.min(Ease.back(seg(t, from, from + 0.34)), seg(out, ends, ends + 0.22)));
    for (const [i, far] of [0.2, 0.52].entries()) {
      const grown = grows(0.24 * i, 0.2 * (1 - i));
      if (grown < 0.03 || fade < 0.02) continue;
      if (air) { air.bubble(lerp(at[0], cx - 0.2 * w, far), lerp(at[1], cy + 0.5 * h, far), (1.5 + 1.1 * i) * k * grown, zw * fade, FX.edge, FX.z, 0.8 * rim); continue; }
      ctx.globalAlpha = zw * fade;
      drawBubble(ctx, lerp(at[0], cx - 0.2 * w, far), lerp(at[1], cy + 0.5 * h, far), (1.5 + 1.1 * i) * k * grown, FX.edge, FX.z, 0.8 * rim);
    }
    const grown = grows(0.5, 0.42);
    if (grown < 0.03 || fade < 0.02) return;
    ctx.globalAlpha = zw * fade;
    const sway = still ? 0 : seg(t, 1, 1.8);
    const [x, y] = [cx + 0.9 * sway * Math.sin(0.9 * t), cy + 0.7 * sway * Math.sin(1.4 * t)];
    if (air) {
      air.cloud(x, y, w * grown, h * grown, zw * fade, FX.edge, FX.z, rim);
      return air.sign(what, x + 0.02 * w, y + 0.01 * h, DREAMT * k * grown, zw * fade, inks, 0);
    }
    drawCloud(ctx, x, y, w * grown, h * grown, FX.edge, FX.z, rim);
    drawSign(ctx, what, x + 0.02 * w, y + 0.01 * h, DREAMT * k * grown, inks, 0);
  }

  /** Where the badge of a decision stands: over a tall head in the open, and inside the folded island whatever the head. */
  private get badgeY(): number {
    return lerp(this.signs.badge, SIGN_AT.badge, this.fSmall);
  }

  /** Where the air begins on both sides of the head, whatever stands out there. */
  private get beside(): number {
    return this.signs.ring ?? Math.max(36, this.who.bust[0] - 3);
  }

  private drawEmoteFx(
    ctx: CanvasRenderingContext2D, e: OwlEmote, u: number, alpha: number, k: number, lw: number, d1: number, air: Air | null = null,
  ): void {
    const FX = signColors();
    const still = this.fStill;
    if (e === "love") {
      for (let i = 0; i < 3; i++) {
        const q = (u - i * 0.22) / 1.05;
        if (q <= 0 || q >= 1) continue;
        const x = (i - 1) * 22 + (still ? 0 : Math.sin(q * 6 + i * 2) * 3);
        const y = this.badgeY + (still ? 15 : 25 - q * 26) - (k - 1) * 3;
        const sz = 11 * k * (still ? 1 : 0.6 + 0.4 * Ease.out(Math.min(1, q * 3)));
        if (air) { air.put("heart", x, y - 0.06 * sz, sz * 0.96, alpha * seg(q, 0, 0.12) * (1 - seg(q, 0.65, 1)), FX.heart, SIGN_EDGE * k); continue; }
        ctx.globalAlpha = alpha * seg(q, 0, 0.12) * (1 - seg(q, 0.65, 1));
        this.stage.heart(x, y, sz);
        solidSign(ctx, FX.heart, SIGN_EDGE * k);
      }
    } else if (e === "approve") {
      this.drawApproveFx(ctx, u, alpha, k, lw, d1, air);
    } else if (e === "deny") {
      this.drawDenyFx(ctx, u, alpha, k, lw, d1, air);
    } else if (e === "hoot" && air) {
      air.after(() => this.drawEmoteFx(ctx, e, u, alpha, k, lw, d1));
    } else if (e === "hoot") {
      // Rings off both sides of the head, whatever stands out there.
      const near = this.beside;
      for (let p = 0; p < 2; p++) {
        const q = (u - (p === 0 ? 0.12 : 0.6)) / 0.6;
        if (q <= 0 || q >= 1) continue;
        for (let side = -1; side <= 1; side += 2) {
          for (let j = 0; j < 2; j++) {
            // The second ring shows on a mascot big enough for it.
            const a = alpha * (1 - q) * 0.9 * (j === 0 ? 1 : d1);
            if (a <= 0.01) continue;
            ctx.globalAlpha = a;
            const rr = near + (still ? 4 : q * 8) + j * 5;
            const c = side > 0 ? 0 : Math.PI;
            ctx.beginPath();
            ctx.arc(0, -8, rr, c - 0.32, c + 0.32);
            lineSign(ctx, FX.sound, lw, SIGN_EDGE * k);
          }
        }
      }
    }
  }

  /** A green badge with a tick that draws itself, and sparkles bursting outwards. */
  private drawApproveFx(
    ctx: CanvasRenderingContext2D, u: number, alpha: number, k: number, lw: number, d1: number, air: Air | null = null,
  ): void {
    const FX = signColors();
    const still = this.fStill;
    const fade = alpha * (1 - seg(u, APPROVE_DUR - 0.45, APPROVE_DUR)) * (still ? seg(u, 0, 0.15) : 1);
    const pop = still ? 1 : u < 0.32 ? Ease.back(seg(u, 0, 0.32)) : 1;
    const r = 9.5 * k * pop;
    const x = 0;
    const y = this.badgeY - (k - 1) * 4 - (still ? 0 : 4 * Ease.out(seg(u, 0, 0.5)));
    if (r > 0.1 && air) air.badge(x, y, r, fade, true, seg(u, 0.12, 0.5), SIGN_EDGE * k);
    else if (r > 0.1) {
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      solidSign(ctx, FX.ok, SIGN_EDGE * k);
      // The tick draws itself in two strokes.
      const d = seg(u, 0.12, 0.5);
      ctx.strokeStyle = FX.ink;
      ctx.lineWidth = Math.max(lw * 1.25, r * 0.22);
      ctx.beginPath();
      const a = [x - r * 0.45, y + r * 0.02];
      const b = [x - r * 0.12, y + r * 0.34];
      const c = [x + r * 0.5, y - r * 0.32];
      const first = Math.min(1, d / 0.35);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(lerp(a[0], b[0], first), lerp(a[1], b[1], first));
      if (d > 0.35) {
        const second = (d - 0.35) / 0.65;
        ctx.lineTo(lerp(b[0], c[0], second), lerp(b[1], c[1], second));
      }
      ctx.stroke();
    }
    if (d1 <= 0.01 || still) return;
    // Sparkles: eight four-point stars flying out from the badge and twinkling
    // away. Those that fly upwards stop short of the canvas's top edge.
    ctx.fillStyle = FX.star;
    for (let i = 0; i < 8; i++) {
      const q = seg(u, 0.18 + (i % 2) * 0.06, 1.25 + (i % 3) * 0.1);
      if (q <= 0 || q >= 1) continue;
      const ang = (i / 8) * TAU + 0.3;
      const dist = (14 + 24 * Ease.out(q)) * k;
      const sn = Math.sin(ang);
      const sx = x + Math.cos(ang) * dist;
      const sy = y + sn * dist * (sn < 0 ? 0.5 : 0.8) + 8 * q * q;
      const sz = (i % 2 ? 2.6 : 3.6) * k * (1 - q) * (0.7 + 0.3 * Math.sin(u * 30 + i));
      if (air) { air.put("star", sx, sy, 2 * sz, fade * d1 * (1 - q * 0.6), FX.star); continue; }
      ctx.globalAlpha = fade * d1 * (1 - q * 0.6);
      ctx.beginPath();
      ctx.moveTo(sx, sy - sz);
      ctx.quadraticCurveTo(sx, sy, sx + sz, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + sz);
      ctx.quadraticCurveTo(sx, sy, sx - sz, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - sz);
      ctx.fill();
    }
  }

  /** A red badge with a cross that shakes along with the head, and huffs of steam. */
  private drawDenyFx(ctx: CanvasRenderingContext2D, u: number, alpha: number, k: number, lw: number, d1: number, air: Air | null = null): void {
    const FX = signColors();
    const still = this.fStill;
    const fade = alpha * (1 - seg(u, DENY_DUR - 0.4, DENY_DUR)) * (still ? seg(u, 0, 0.15) : 1);
    const pop = still ? 1 : u < 0.28 ? Ease.back(seg(u, 0, 0.28)) : 1;
    const r = 9.5 * k * pop;
    const shake = u < SHAKE_DUR && !still ? Math.sin(u * 16) * 3 * envelope(u, SHAKE_DUR, 0.1, 0.4) : 0;
    const x = shake;
    const y = this.badgeY - (k - 1) * 4;
    if (r > 0.1 && air) air.badge(x, y, r, fade, false, seg(u, 0.1, 0.42), SIGN_EDGE * k);
    else if (r > 0.1) {
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      solidSign(ctx, FX.no, SIGN_EDGE * k);
      const d = seg(u, 0.1, 0.42);
      const arm = r * 0.4;
      ctx.strokeStyle = FX.ink;
      ctx.lineWidth = Math.max(lw * 1.25, r * 0.22);
      ctx.beginPath();
      const one = Math.min(1, d * 2);
      ctx.moveTo(x - arm, y - arm);
      ctx.lineTo(x - arm + 2 * arm * one, y - arm + 2 * arm * one);
      if (d > 0.5) {
        const two = (d - 0.5) * 2;
        ctx.moveTo(x + arm, y - arm);
        ctx.lineTo(x + arm - 2 * arm * two, y - arm + 2 * arm * two);
      }
      ctx.stroke();
    }
    if (d1 <= 0.01 || still) return;
    // Two huffs puffing out from either side of the head.
    if (air) return air.after(() => this.huffs(ctx, u, fade, k, d1));
    this.huffs(ctx, u, fade, k, d1);
  }

  private huffs(ctx: CanvasRenderingContext2D, u: number, fade: number, k: number, d1: number): void {
    const FX = signColors();
    ctx.fillStyle = FX.huff;
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j < 3; j++) {
        const q = seg(u, 0.25 + j * 0.12, 0.95 + j * 0.12);
        if (q <= 0 || q >= 1) continue;
        // As far as the narrowest window goes.
        const px = side * Math.min(61, Math.max(40, this.beside - 2) + 16 * Ease.out(q) + j * 2);
        const py = -12 - 10 * q - j * 3;
        ctx.globalAlpha = fade * d1 * 0.7 * (1 - q);
        ctx.beginPath();
        ctx.arc(px, py, (2.6 + 3.4 * q) * k * (1 - j * 0.18), 0, TAU);
        ctx.fill();
      }
    }
  }
}
