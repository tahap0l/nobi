// What a mascot holds while its agent works, in the round (src/baykus/props.ts has them drawn): a laptop for writing
// code or running a command, a book and glasses for reading, a magnifying glass for a search, a globe for the web,
// three little helpers in the air while subagents run, and headphones while music plays.
//
// What it holds sits where its hands are when they are brought to the front (`reachOf`): before its belly, between
// the two. Every prop comes by a weight `w` (0..1), as the drawn ones do: it grows in its place.

import { clamp, lerp } from "../../core/anim";
import type { Activity } from "../../baykus/props";
import { fading, mixed, plain, rgb, soft, type Form } from "../cast";
import { at, chain, moved, size, standing, through, turned, type Figure, type Pose } from "../figure";
import { reachOf, solidOf } from "../reach";
import { ball, block, both, front, join, limb, ring, rope, turn, type Solid, type V3 } from "../solids";
import { BULGE, type EyeLook, type M4, type Stuff } from "../studio";
import { between, handAt, reaching } from "./hands";
import { GLAZE, MATT, METAL, tintOf, VINYL, type Bit, type Shown } from "./kit";
import { crownOf, eyeFront, wide } from "./seat";

const { sin, cos, abs, max, min, hypot, atan2, PI } = Math;
const TAU = 2 * PI;

/** Grown in its place about `about`, as the drawn props are: half its size as it comes. */
const grown = (w: number, about: V3, by = 1): M4 => { const k = (0.5 + 0.5 * clamp(w, 0, 1.1)) * by; return chain(at(about[0], about[1], about[2]), size(k, k, k), at(-about[0], -about[1], -about[2])); };
const faded = (p: Pose, w: number): number => Math.min(1, w * 1.6) * p.g.d1;

/** Where what it holds sits: between its hands, before its belly. And how far before that the belly itself comes, in its middle. */
export function lap(f: Figure): { at: V3; gap: number; half: number; belly: number; size: number } {
  const { at: hand, half } = reachOf(f);
  const belly = front(solidOf(f, "body") ?? f.head, 0, hand[1] + 2, 90, hand[2]);
  // Hands that lie far apart hold something larger between them.
  return { at: [0, hand[1], hand[2]], gap: hand[0], half, belly, size: clamp(hand[0] / 12.5, 1, 1.4) };
}

/** What is held: how high it stands over its place and how far behind that its standing part begins, at its own size. */
export interface Stands { rise: number; back: number }
/** Where it then is: its place, its size, and how far that is below and before where the hands would lie by themselves. */
export interface Held { o: V3; size: number; down: number; out: number }
const helds = new WeakMap<Figure, Map<string, Held>>();

/**
 * What is held before the belly stays under the chin: the face is always free, and no snout goes through a lid. First
 * it is made smaller, then it goes down, and the hands with it; and where the head still hangs over it, it goes
 * further out. Reckoned once for a figure and a thing, from the front of its head as that is at rest.
 */
export function held(f: Figure, name: string, o: V3, size: number, { rise, back }: Stands): Held {
  let known = helds.get(f);
  if (!known) helds.set(f, (known = new Map()));
  let it = known.get(name);
  if (it) return it;
  const ahead = (y: number): number => max(front(f.head, 0, y, 90, -999), front(f.head, 5, y, 90, -999));
  // Where its face ends below: under its mouth; without one, under what stands out farthest, a beak's tip.
  let [tip, far] = [0, -999];
  for (let y = -80; y < 50; y += 1.5) { const z = ahead(y); if (z > far) [tip, far] = [y, z]; }
  const low = (f.mouth ? f.mouth.y + 1.2 * (f.mouth.tall ?? 4) : tip + 1.5) + 3;
  // Hardly smaller: under a long snout it was a toy. It goes further down and further out instead.
  const small = clamp((o[1] - low) / rise, 0.9 * size, size);
  const down = clamp(low - (o[1] - rise * small), 0, 11);
  // The head that hangs over it, as low as it is then: a nod brings it a little further still.
  let out = 0;
  for (let y = o[1] + down - rise * small; y <= o[1] + down; y += 1.5) out = max(out, ahead(y - 2) + 1.5 - (o[2] + back * small));
  out = clamp(out, 0, 17);
  known.set(name, (it = { o: [o[0], o[1] + down, o[2] + out], size: small, down, out }));
  return it;
}
/** What each of them is like, standing. */
const STANDS = {
  laptop: (): Stands => ({ rise: LAP.h * cos(OPEN) + 1.5, back: LAP.d - 2 * LAP.t - 1 }),
  book: (): Stands => ({ rise: BOOK.h * cos(TILT) + 1.5, back: -BOOK.h * sin(TILT) }),
  globe: (): Stands => ({ rise: 0.62 * WORLD + 2, back: -0.62 * WORLD }),
} as const;
const placeOfLaptop = (f: Figure): Held => { const here = lap(f); return held(f, "laptop", [0, here.at[1] + 0.45 * here.half, max(here.at[2] + 3.2, here.belly + (LAP.d - 2.5) * here.size)], here.size, STANDS.laptop()); };
const placeOfBook = (f: Figure): Held => { const here = lap(f); return held(f, "book", [0, here.at[1] - 1.5, max(here.at[2] + 5.5, here.belly + 4.5 * here.size)], here.size, STANDS.book()); };
const placeOfGlobe = (f: Figure): Held => { const here = lap(f); return held(f, "globe", [0, here.at[1] + 1, max(here.at[2] + 0.4 * WORLD, here.belly + 0.72 * WORLD * here.size)], here.size, STANDS.globe()); };
/** Where the thing it works with is held; null: it holds none before its belly. */
const placeOfWork = (f: Figure, prop: Work["prop"]): Held | null => (prop === "write" || prop === "run" ? placeOfLaptop(f) : prop === "read" ? placeOfBook(f) : prop === "web" ? placeOfGlobe(f) : null);

// ── The laptop ──────────────────────────────────────────────────────────────

/** Half as wide as it is, how deep its lower half is, how high its lid, and how thick both are: a toy's. */
const LAP = { w: 17.5, d: 6.4, h: 14.6, t: 1.75 } as const;
const deck = block([0, LAP.t, 0], LAP.w, LAP.t, LAP.d, 1.5);
/** The lid, standing on its hinge at 0, 0, 0 with its screen to the back. */
const lid = block([0, -LAP.h / 2, 0], LAP.w, LAP.h / 2 + 0.6, LAP.t, 1.5);
const screen = block([0, -LAP.h / 2 - 0.2, -LAP.t], LAP.w - 2.4, LAP.h / 2 - 2, 0.9, 0.7);
const SILVER: Stuff = { ...VINYL, gloss: 0.55 };
const laptopDeck: Bit = {
  form: {
    solid: deck, from: [-LAP.w - 3, -3, -LAP.d - 3], to: [LAP.w + 3, 2 * LAP.t + 3, LAP.d + 3], fine: 2.05,
    paint: (() => {
      const [light, dark, keys] = [rgb("#DDE3F0"), rgb("#8C98B4"), rgb("#5C6784")];
      // Where the keys are: a darker bed, row by row.
      return (x, y, z) => (y < 0.8 && abs(x) < LAP.w - 3 && z > -LAP.d + 1.6 && z < LAP.d - 3.4 ? mixed(keys, light, 0.24 * (0.5 + 0.5 * cos(z * 2.1)) * (0.5 + 0.5 * cos(x * 1.9))) : mixed(light, dark, soft(y, 0, 3.5)));
    })(),
  },
  stuff: SILVER,
};
const laptopLid: Bit = {
  form: { solid: lid, under: screen, from: [-LAP.w - 3, -LAP.h - 3.6, -LAP.t - 3], to: [LAP.w + 3, 3.6, LAP.t + 3], fine: 2.05, paint: fading(-LAP.h, 0, "#E6EBF6", "#9AA5BF") },
  stuff: SILVER,
};
/** What is on its screen: a few lines of different lengths, as code has them. */
const LINES: readonly (readonly [y: number, from: number, to: number])[] = [[-11, -11.5, 2], [-8.2, -8.5, 8], [-5.4, -8.5, 4.5], [-2.6, -11.5, -3]];
const laptopScreen: Bit = {
  form: {
    solid: screen, from: [-LAP.w, -LAP.h - 1, -LAP.t - 3.6], to: [LAP.w, 1.6, -LAP.t + 2], fine: 1.4,
    paint: (x, y) => { const on = LINES.some(([ly, a, b]) => abs(y - ly) < 0.8 && x > a && x < b); return on ? [1, 1, 1] : [0.2, 0.26, 0.36]; },
  },
  stuff: { ...GLAZE, glows: 0.82 },
};
/** What its lid says of the work, for whoever sees it from the front: brackets for code, a prompt for a command. */
const stroke = (...pts: readonly (readonly [number, number])[]): Solid => rope(pts.map(([x, y]) => [x, y - LAP.h / 2, LAP.t + 0.2, 1.25] as const), 0.4);
const SIGNS = {
  write: join(0, stroke([-5, -4.4], [-9.4, 0], [-5, 4.4]), stroke([5, -4.4], [9.4, 0], [5, 4.4]), stroke([1.7, -5.2], [-1.7, 5.2])),
  run: stroke([-6.4, -4.2], [-2, 0], [-6.4, 4.2]),
  cursor: stroke([1.4, 4.3], [7, 4.3]),
};
const sign = (solid: Solid): Bit => ({ form: { solid, under: (x, y, z) => lid(x, y, z) - 0.2, from: [-13, -LAP.h / 2 - 9, LAP.t - 2], to: [13, -LAP.h / 2 + 9, LAP.t + 4.4], fine: 1, paint: () => [1, 1, 1] }, stuff: { ...GLAZE, glows: 0.55 } });
const laptopSign = { write: sign(SIGNS.write), run: sign(SIGNS.run), cursor: sign(SIGNS.cursor) };
const INK = { write: tintOf("#5B6EEA"), run: tintOf("#18B36F") };
const GLOW = { write: rgb("#8FD0FF"), run: rgb("#7DFFB4") };
/** How far its lid leans back when it is open (rad). */
const OPEN = 0.3;

function laptop(shown: Shown, f: Figure, p: Pose, w: number, run: boolean): void {
  const { g } = p;
  // Its lower half lies under the hands, as far to the front as the belly lets it.
  const { o, size: k } = placeOfLaptop(f);
  const bone = chain(shown.bones.body, grown(w, o, k), at(o[0], o[1], o[2]), turned([0.1, 0, 0]));
  const fade = faded(p, w);
  shown.bones.shade("limb");
  shown.bit(laptopDeck, bone, fade);
  // It opens as it comes.
  const hinge = chain(bone, at(0, 0, LAP.d - LAP.t), turned([lerp(PI / 2 - 0.1, -OPEN, clamp(w * 1.25, 0, 1)), 0, 0]));
  shown.bit(laptopLid, hinge, fade);
  const kind = run ? "run" : "write";
  shown.bit(laptopScreen, hinge, fade, [GLOW[kind][0], GLOW[kind][1], GLOW[kind][2], 0.35]);
  shown.bit(laptopSign[kind], hinge, fade, INK[kind]);
  // A cursor that blinks.
  if (run && (g.still || (g.t * 1.7) % 1 < 0.6)) shown.bit(laptopSign.cursor, hinge, fade, INK.run);
}

/** The light its screen throws on whoever sits before it: where, in the picture, and how strong. */
function screenLight(f: Figure, p: Pose, w: number, run: boolean): { at: V3; light: V3; reach: number } {
  const { o } = placeOfLaptop(f);
  const { body } = standing(f, p);
  const c = GLOW[run ? "run" : "write"];
  const k = 1.5 * clamp(w, 0, 1) * p.g.d1;
  return { at: through(body, [0, o[1] - 7, o[2] + 5]), light: [c[0] * k, c[1] * k, c[2] * k], reach: 52 };
}

// ── The book ────────────────────────────────────────────────────────────────

/** Half as wide as one of its halves is, half as high, and how thick: a board book. */
const BOOK = { w: 9, h: 11.4 } as const;
const board = both(turn(block([BOOK.w + 0.3, 0, -1.2], BOOK.w, BOOK.h, 1.3, 1.1), [0, 0.14, 0]));
const leaves = both(turn(block([BOOK.w - 0.5, 0, 0.9], BOOK.w - 1.2, BOOK.h - 1.1, 1.35, 1.1), [0, 0.14, 0]));
/** The page that turns: it stands on the spine, and lies to the right until it is turned. */
const leaf = block([BOOK.w - 0.8, 0, 0], BOOK.w - 1.3, BOOK.h - 1.3, 1.3, 1.1);
const bookBody: Bit = {
  form: {
    solid: join(0.5, board, leaves), from: [-2 * BOOK.w - 4, -BOOK.h - 3.5, -6.5], to: [2 * BOOK.w + 4, BOOK.h + 3.5, 5.5], fine: 1.9,
    paint: (() => {
      const [cover, deep, page, ink] = [rgb("#C8434F"), rgb("#8E2638"), rgb("#FFF9EA"), rgb("#BFB394")];
      return (x, y, z, _nx, _ny, nz) => {
        if (leaves(x, y, z) > 0.45) return mixed(cover, deep, soft(-nz, 0.2, 0.9));
        // Lines, as a page has them; and darker towards the fold.
        const line = nz > 0.5 && abs(x) > 2.2 && abs(x) < 2 * BOOK.w - 4 ? 1 - soft(abs(((y + 40) % 4.6) - 2.3), 0.5, 1.1) : 0;
        return mixed(mixed(page, ink, 0.55 * line), ink, 0.5 * soft(abs(x), 2.4, 0.2));
      };
    })(),
  },
  stuff: { ...MATT, gloss: 0.18 },
};
const bookLeaf: Bit = { form: { solid: leaf, from: [-2.5, -BOOK.h - 2, -4], to: [2 * BOOK.w + 1, BOOK.h + 2, 4], fine: 1.6, paint: plain("#F3EAD2") }, stuff: MATT };
/** How far its pages are turned towards whoever looks on (rad): the mascot reads it from above, and we see what it reads. */
const TILT = 0.86;

function book(shown: Shown, f: Figure, p: Pose, w: number): void {
  const { g } = p;
  const { o, size: k } = placeOfBook(f);
  const bone = chain(shown.bones.body, grown(w, o, k), at(o[0], o[1], o[2]), turned([-TILT, 0, 0]));
  const fade = faded(p, w);
  shown.bones.shade("limb");
  shown.bit(bookBody, bone, fade);
  // Now and then a page turns.
  const q = g.still ? 1 : (g.t / 3.4) % 1;
  const turnt = q > 0.86 ? (q - 0.86) / 0.14 : 0;
  if (turnt > 0 && turnt < 1) shown.bit(bookLeaf, chain(bone, at(0, 0, 1.6), turned([0, -PI * turnt, 0])), fade);
}

// ── Reading glasses and the monocle ─────────────────────────────────────────

/** A rim made for an eye of radius 10; it is sized to the eye it is before. */
const RIM = 10;
const rimForm: Form = { solid: ring([0, 0, 0], RIM, 1.1, "z", 1.5), from: [-RIM - 4.2, -RIM - 4.2, -4.6], to: [RIM + 4.2, RIM + 4.2, 4.6], fine: 0.92, paint: () => [1, 1, 1] };
const rim: Bit = { form: rimForm, stuff: { ...GLAZE, gloss: 0.7 } };
const goldRim: Bit = { form: rimForm, stuff: METAL };
const nosepiece: Bit = { form: { solid: rope([[-1.5, 0.4, 0, 1.45], [0, -1.1, 0.4, 1.5], [1.5, 0.4, 0, 1.45]], 0.5), from: [-5, -5, -3.5], to: [5, 4.5, 4], fine: 0.9, paint: () => [1, 1, 1] }, stuff: { ...GLAZE, gloss: 0.7 } };
/** The glass in it: hardly there, but for the light on it. */
const pane: Bit = { form: { solid: ball([0, 0, 0], RIM - 0.4, RIM - 0.4, 1.7), from: [-RIM - 3, -RIM - 3, -5], to: [RIM + 3, RIM + 3, 5], fine: 2.1, paint: plain("#E4F2FF") }, stuff: { ...GLAZE, clear: 0.9 } };
const chain_: Bit = { form: { solid: rope([[0, 0, 0, 1.1], [3.4, 5.5, -0.5, 1.1], [1.2, 10.5, -1, 1.1], [2.2, 16.4, -1.5, 1.1]], 0.6), from: [-4, -4, -5], to: [8, 21, 4], fine: 0.8, paint: plain("#E0AE4C"), gives: (_x, y) => clamp(y / 16, 0, 1) }, stuff: METAL, root: [0, 0, 0], loose: [2.4, 0.2] };

/** Where an eye is before the head, and how large: for what is worn before it. */
function eyes(f: Figure): { x: number; y: number; z: number; r: number } {
  const e = f.eye;
  return { x: e.single ? 0 : e.x, y: e.y, z: eyeFront(f), r: e.r * 1.13 };
}

/** `slid`: how far down its nose they have slid, 0 to 1; `much`: how much of them shows, where that is not for `w` to say. */
export function spectacles(shown: Shown, f: Figure, p: Pose, w: number, frame: string, slid = 0, much = faded(p, w)): void {
  const e = eyes(f);
  const fade = much;
  const drop = (1 - clamp(w, 0, 1)) * -8 + 0.5 * slid * e.r;
  const k = (e.r + 1.7) / RIM;
  const head = f.face ? moved(shown.bones.head, f.face(p)) : shown.bones.head;
  shown.bones.shade("head");
  const tint = tintOf(frame);
  if (f.eye.single) {
    // One great eye: a single glass with a golden rim, on the chain it would hang by.
    const bone = chain(head, at(0, e.y + drop, e.z + 1.2), size(k, k, k));
    shown.bit(goldRim, bone, fade, tintOf("#F2C25E"));
    shown.bit(pane, bone, fade);
    shown.bit(chain_, chain(head, at(0.86 * e.r, e.y + drop + 0.5 * e.r, e.z + 1.2)), fade, undefined, undefined, "monocle");
    return;
  }
  for (const side of [-1, 1]) {
    const bone = chain(head, at(side * e.x, e.y + drop, e.z + 1.2), size(k, k, k));
    shown.bit(rim, bone, fade, tint);
    shown.bit(pane, bone, fade);
  }
  const gap = max(1, e.x - (RIM + 0.4) * k);
  shown.bit(nosepiece, chain(head, at(0, e.y + drop - 0.2 * e.r, e.z + 1.2), size(gap / 1.5, k, k)), fade, tint);
}

// ── The magnifying glass ────────────────────────────────────────────────────

/** Its glass is made 12 wide from its middle, its rim and all; it is sized to the eye it is held before. */
const LENS = 12;
const glassDisc = join(0.6, ((): Solid => { const flat = ball([0, 0, 0], LENS - 0.6, LENS - 0.6, 1.5); return (x, y, z) => flat(x, y, z); })(), ring([0, 0, 0], LENS - 1.1, 1.9, "z"));
/** The handle leaves it below and to the right. */
const HANDLE: V3 = [0.78, 0.62, 0];
const handle = limb([LENS * HANDLE[0], LENS * HANDLE[1], 0], [LENS * HANDLE[0] + 13.4, LENS * HANDLE[1] + 10.4, 0], 2.3, 2.6);
const magnifier: { glass: Bit; handle: Bit } = {
  glass: {
    form: {
      solid: glassDisc, from: [-LENS - 3.6, -LENS - 3.6, -5.2], to: [LENS + 3.6, LENS + 3.6, 5.2], fine: 1.45,
      paint: (() => {
        const [pale, light, deep] = [rgb("#EAF5FF"), rgb("#FFE9B0"), rgb("#B97A2A")];
        return (x, y, z) => (hypot(x, y) < LENS - 2.7 && abs(z) < 2.2 ? pale : mixed(light, deep, soft(x + y, -12, 14)));
      })(),
    },
    stuff: { ...METAL, gloss: 0.8 },
  },
  handle: { form: { solid: handle, from: [LENS * HANDLE[0] - 5.5, LENS * HANDLE[1] - 5.5, -5.5], to: [LENS * HANDLE[0] + 19, LENS * HANDLE[1] + 16, 5.5], fine: 1.5, paint: fading(6, 20, "#7A5238", "#4A2E1E") }, stuff: { ...VINYL, gloss: 0.3 } },
};
/** How much larger the eye is in it. */
const LARGER = 1.36;

/** Where the magnifying glass is held: before the right eye, a little way off, and swaying as it looks about. In the head's own frame. */
function lensAt(f: Figure, p: Pose, w: number): { at: V3; k: number } {
  const { g } = p;
  const e = eyes(f);
  const k = (e.r * 1.44) / LENS;
  const sway: V3 = g.still ? [0, 0, 0] : [sin(g.t * 1.3) * 1.2, cos(g.t * 1.7) * 0.9, 0];
  const far = 1 - clamp(w, 0, 1);
  return { at: [e.x + sway[0] + far * 18, e.y + sway[1] + far * 14, e.z + 5.5 + 2 * far], k };
}

function magnifying(shown: Shown, f: Figure, p: Pose, w: number, look: EyeLook | null): void {
  const { at: o, k } = lensAt(f, p, w);
  const fade = faded(p, w);
  const bone = chain(shown.bones.head, at(o[0], o[1], o[2]), size(k, k, k));
  shown.bones.shade("head");
  shown.bit(magnifier.glass, bone, fade);
  shown.bit(magnifier.handle, bone, fade);
  // The eye behind it, larger: on the glass, as the glass shows it.
  if (look && fade > 0.05) {
    const r = f.eye.r * LARGER * 0.86;
    shown.studio.eyeball(chain(shown.bones.head, at(o[0], o[1], o[2] + 1.6 * k - BULGE * r * 0.25), size(r, r * (f.eye.tall ?? 1), r * 0.5)), r, { ...look, side: 1 }, fade * shown.bones.here);
  }
}

// ── The globe ───────────────────────────────────────────────────────────────

const WORLD = 12.4;
/** Its lands: where each lies (round it, and up or down), and how far it reaches. */
const LANDS = [[0.2, -0.42, 0.5, 0.26], [0.9, 0.12, 0.34, 0.4], [2.2, -0.3, 0.6, 0.3], [3, 0.36, 0.36, 0.24], [4.1, -0.1, 0.5, 0.42], [5.3, 0.3, 0.42, 0.28]] as const;
/** How far into a land a place on the ball is, above 0 inside of it. */
function land(x: number, y: number, z: number): number {
  const r = hypot(x, y, z) || 1;
  const [lon, lat] = [atan2(x, z), y / r];
  let most = -1;
  for (const [at0, up, dx, dy] of LANDS) {
    let d = lon - at0;
    d -= TAU * Math.round(d / TAU);
    most = max(most, 1 - hypot(d / (1.25 * dx), (lat - up) / (1.1 * dy)));
  }
  return most;
}
const globe: Bit = {
  form: {
    // Its lands stand a little out of the sea.
    solid: (x, y, z) => hypot(x, y, z) - WORLD - 0.55 * soft(land(x, y, z), 0, 0.3),
    from: [-WORLD - 4, -WORLD - 4, -WORLD - 4], to: [WORLD + 4, WORLD + 4, WORLD + 4], fine: 1.85,
    paint: (() => {
      const sea = fading(-WORLD, WORLD, "#7FD4FF", "#2B7FE0");
      const [green, shore] = [rgb("#6BD38A"), rgb("#49B979")];
      return (x, y, z, nx, ny, nz) => { const k = land(x, y, z); return k > 0.04 ? mixed(shore, green, soft(k, 0.04, 0.4)) : sea(x, y, z, nx, ny, nz); };
    })(),
  },
  stuff: { ...GLAZE, gloss: 0.66 },
};
/** What goes round it: a ring of beads, and the request that travels along it. */
const bead: Bit = { form: { solid: ball([0, 0, 0], 1.25), from: [-4, -4, -4], to: [4, 4, 4], fine: 0.85, paint: () => [1, 1, 1] }, stuff: { ...GLAZE, glows: 0.5 } };
const BEADS = 14;

function globeOf(shown: Shown, f: Figure, p: Pose, w: number): void {
  const { g } = p;
  const bob = g.still ? 0 : sin(g.t * 2) * 0.8;
  const { o: rest, size: k } = placeOfGlobe(f);
  const o: V3 = [rest[0], rest[1] + bob, rest[2]];
  const bone = chain(shown.bones.body, grown(w, o, k), at(o[0], o[1], o[2]));
  const fade = faded(p, w);
  shown.bones.shade("limb");
  shown.bit(globe, chain(bone, turned([0, g.still ? 0.6 : g.t * 0.9, 0])), fade);
  // The ring a request travels along: tilted, and the request on it brighter than the rest.
  const orbit = chain(bone, turned([0.36, 0, -0.36]));
  const a = g.still ? 1.2 : (g.t * 3) % TAU;
  for (let i = 0; i < BEADS; i++) {
    const b = (i / BEADS) * TAU;
    shown.bit(bead, chain(orbit, at(cos(b) * (WORLD + 5.6), 0, sin(b) * (WORLD + 5.6)), size(0.62, 0.62, 0.62)), fade * 0.9, tintOf("#BDE6FF"));
  }
  shown.bit(bead, chain(orbit, at(cos(a) * (WORLD + 5.6), 0, sin(a) * (WORLD + 5.6)), size(1.7, 1.7, 1.7)), fade, tintOf("#FFFFFF"));
}

// ── The helpers ─────────────────────────────────────────────────────────────

const HELPERS = ["#8FB4FF", "#FFB35C", "#7BE3A4"] as const;
const helper: Bit = { form: { solid: ball([0, -0.2, 0], 6.3, 6.5, 5.6), from: [-9.5, -10, -9], to: [9.5, 9.5, 9], fine: 1.35, paint: (_x, y) => { const k = 1 - 0.16 * soft(y, 0, 6); return [k, k, k]; } }, stuff: { ...GLAZE, gloss: 0.6 } };
const helperEye: Bit = { form: { solid: ball([0, 0, 0], 1.25, 1.65, 1), from: [-4, -4.5, -3.5], to: [4, 4.5, 3.5], fine: 0.8, paint: (_x, y) => (y < -0.7 ? [0.9, 0.9, 0.95] : [0.02, 0.02, 0.04]) }, stuff: { ...GLAZE, gloss: 0.9 } };

/** Three round little ones, juggled from hand to hand: over high and back low, before its face. */
function helpers(shown: Shown, f: Figure, p: Pose, w: number): void {
  const { g } = p;
  const fade = Math.min(1, w * 1.4) * g.d1;
  const { body } = shown.bones;
  // From hand to hand, where the hands are; who has none throws them as far as hands would be.
  const [l, r] = [handAt(f, p, -1) ?? [-41, 2, 8], handAt(f, p, 1) ?? [41, 2, 8]];
  const head = f.headBall;
  const before = head[2] + head[3] + 12;
  shown.bones.shade("limb");
  for (let i = 0; i < 3; i++) {
    // A cascade: each goes over high and comes back low, two thirds of a throw apart.
    const q = g.still ? i * 0.667 + 0.2 : (g.t / 0.95 + i * 0.667) % 2;
    const there = q < 1 ? 1 : -1;
    const u = q % 1;
    const [from, to] = there > 0 ? [l, r] : [r, l];
    const arc = 4 * u * (1 - u);
    const x = lerp(from[0], to[0], u);
    const y = lerp(from[1], to[1], u) - 4 - (there > 0 ? 62 : 40) * arc * w;
    const z = lerp(lerp(from[2], to[2], u), before, Math.sqrt(arc));
    const k = 0.6 + 0.4 * w;
    const bone = chain(body, at(x, y, z), turned([0, 0, g.still ? 0 : there * (u - 0.5) * 1.6]), size(k, k, k));
    shown.bit(helper, bone, fade, tintOf(HELPERS[i], 0.92));
    for (const side of [-1, 1]) shown.bit(helperEye, chain(bone, at(side * 2.3, -0.8, 5.1)), fade);
  }
}

// ── The headphones ──────────────────────────────────────────────────────────

const phones = new WeakMap<Figure, { band: Bit; cup: Bit; at: V3 } | null>();
/** Headphones are made to the head they are on: the band goes over it as the head itself goes, a box's over its corners. */
function phonesOf(f: Figure): { band: Bit; cup: Bit; at: V3 } | null {
  let it = phones.get(f);
  if (it !== undefined) return it;
  const crown = crownOf(f.head);
  const own = f.wears?.headphones;
  const y = own?.at?.[1] ?? f.eye.y + 4;
  // A little behind the middle of the head, so that what stands on it stands before the band.
  const z = own?.at?.[2] ?? crown.middle(y) - 0.12 * crown.deep(y);
  const half = wide(f.head, y, z);
  if (half < 4) { phones.set(f, null); return null; }
  // Over the head from ear to ear: where the head is, seen from its middle at ear height, and a little out of it.
  const pts: [number, number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * PI;
    const [dx, dy] = [cos(a), -sin(a)];
    let r = 120;
    for (; r > 2 && f.head(r * dx, y + r * dy, z) > 0; r -= 0.8);
    pts.push([(r + 2.2) * dx, y + (r + 2.2) * dy, z, 2.5]);
  }
  const band = rope(pts, 2.5);
  const xs = pts.map((q) => abs(q[0]));
  const top = min(...pts.map((q) => q[1]));
  const span = max(...xs);
  const cup = join(1.2, ball([half + 2.4, y, z], 4.6, 9.6, 7.6), ball([half + 5.2, y, z], 3.2, 6.6, 5.2));
  const [dark, light, soft0, mid] = [rgb("#2A2F45"), rgb("#7C8AFF"), rgb("#96A2FF"), rgb("#5560D8")];
  it = {
    band: {
      form: {
        solid: band, under: (px, py, pz) => f.head(px, py, pz) + 0.4, from: [-span - 6, top - 6, z - 6], to: [span + 6, y + 6, z + 6], fine: 2,
        // A thread of light along its back.
        paint: (_px, _py, pz, nx, ny) => mixed(dark, light, 0.9 * soft(hypot(nx, ny), 0.82, 0.98) * soft(abs(pz - z), 1.7, 0.6)),
      },
      stuff: { ...VINYL, gloss: 0.5 },
    },
    cup: {
      form: { solid: cup, from: [half - 6, y - 13, z - 11], to: [half + 12, y + 13, z + 11], fine: 1.6, paint: (px, py) => mixed(mixed(soft0, mid, soft(py, y - 9, y + 10)), dark, soft(-(px - half), -2.2, -0.6)) },
      stuff: { ...VINYL, gloss: 0.55 },
    },
    at: [half, y, z],
  };
  phones.set(f, it);
  return it;
}

function headphones(shown: Shown, f: Figure, p: Pose, w: number): void {
  const it = phonesOf(f);
  if (!it) return;
  const fade = faded(p, w);
  // They come down on the head from above.
  const bone = chain(shown.bones.head, at(0, (1 - clamp(w, 0, 1)) * -12, 0));
  shown.bones.shade("head");
  shown.bit(it.band, bone, fade);
  shown.bit(it.cup, bone, fade);
  shown.bit(it.cup, chain(bone, size(-1, 1, 1)), fade);
}

// ── What is in its hands, and what its arms do about it ─────────────────────

/** What it holds and wears for its work this frame. */
export interface Work {
  /** What it works with, and how much of it is there (0..1.1). */
  prop: Activity | null;
  w: number;
  /** Headphones, so far on. */
  music: number;
  /** The frame of its reading glasses, where a dark one would not show on its face. */
  frames?: string;
  /** It has glasses on anyway: none come with its book. */
  specs?: boolean;
}

/**
 * Its arms with what it holds in them: what the engine says of them, and the hand that holds a magnifying glass up
 * to it where that is. `arms` are as they would be with empty hands.
 */
const lowers = new WeakMap<Figure, Map<string, [Pose["arms"][0], Pose["arms"][1]]>>();
/** Both arms with their hands as far below and before their own place as what they hold is. */
export function lowered(f: Figure, p: Pose, name: string, { down, out }: Held): [Pose["arms"][0], Pose["arms"][1]] {
  let known = lowers.get(f);
  if (!known) lowers.set(f, (known = new Map()));
  let arms = known.get(name);
  if (!arms) {
    const one = (side: number) => {
      const full = { raise: 0, wave: 0, fore: 1 };
      const rest = handAt(f, p, side, full);
      return rest ? reaching(f, p, side, [rest[0], rest[1] + down, rest[2] + out], full) : full;
    };
    known.set(name, (arms = [one(-1), one(1)]));
  }
  return arms;
}

export function armsAt(f: Figure, p: Pose, work: Work): Pose["arms"] {
  const w = clamp(work.w, 0, 1);
  const place = placeOfWork(f, work.prop);
  if (place && (place.down > 0.5 || place.out > 0.5) && w >= 0.01 && reachOf(f).hand) {
    // What went down and out to stay under the chin takes the hands with it.
    const arms = lowered(f, p, work.prop ?? "", place);
    return [between(p.arms[0], arms[0], clamp(p.arms[0].fore, 0, 1)), between(p.arms[1], arms[1], clamp(p.arms[1].fore, 0, 1))];
  }
  if (work.prop !== "search" || w < 0.01 || !reachOf(f).hand) return p.arms;
  // The end of its handle, against the body: the head may have turned from it.
  const { at: o, k } = lensAt(f, p, work.w);
  const { body, head } = standing(f, p);
  const grip: V3 = [o[0] + k * (LENS * HANDLE[0] + 10.5), o[1] + k * (LENS * HANDLE[1] + 8.2), o[2] - 1];
  const to = through(inverse(body), through(head, grip));
  return [p.arms[0], between(p.arms[1], reaching(f, p, 1, to, { raise: 0.5, wave: p.arms[1].wave, fore: 1.3 }), w)];
}

/** What undoes a bone: it is turned, moved and stretched, no more. */
export function inverse(m: M4): M4 {
  const [a, b, c, d, e, f0, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const det = a * (e * i - f0 * h) - d * (b * i - c * h) + g * (b * f0 - c * e) || 1;
  const o = new Float32Array(16);
  o.set([(e * i - f0 * h) / det, (c * h - b * i) / det, (b * f0 - c * e) / det, 0, (f0 * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f0) / det, 0, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det, 0]);
  o[12] = -(o[0] * m[12] + o[4] * m[13] + o[8] * m[14]);
  o[13] = -(o[1] * m[12] + o[5] * m[13] + o[9] * m[14]);
  o[14] = -(o[2] * m[12] + o[6] * m[13] + o[10] * m[14]);
  o[15] = 1;
  return o;
}

/** The light what it holds throws on it; null: none. For the studio to know before the figure is drawn. */
export function lightOf(f: Figure, p: Pose, work: Work): { at: V3; light: V3; reach: number } | null {
  return (work.prop === "write" || work.prop === "run") && work.w > 0.05 ? screenLight(f, p, work.w, work.prop === "run") : null;
}

/** Draws what it holds and wears for its work. `look`: its right eye as it is this frame, for a glass that shows it larger. */
export function working(shown: Shown, f: Figure, p: Pose, work: Work, look: EyeLook | null = null): void {
  const { prop, w } = work;
  const whole = shown.bones.limbs !== null;
  if (work.music > 0.02 && p.g.d1 > 0.01) headphones(shown, f, p, work.music);
  if (prop === null || w <= 0.02 || p.g.d1 <= 0.01) return;
  if (prop === "read" && !work.specs) spectacles(shown, f, p, w, work.frames ?? "#2B2F42");
  else if (prop === "search") magnifying(shown, f, p, w, look);
  if (!whole) return;
  if (prop === "write" || prop === "run") laptop(shown, f, p, w, prop === "run");
  else if (prop === "read") book(shown, f, p, w);
  else if (prop === "web") globeOf(shown, f, p, w);
  else if (prop === "agents") helpers(shown, f, p, w);
}

/** Every prop there is, by its name: for a sheet of them, and for whoever counts their corners. */
export const workshop = (f: Figure): Record<string, Bit[]> => ({
  laptop: [laptopDeck, laptopLid, laptopScreen, laptopSign.write], book: [bookBody, bookLeaf], glasses: [rim, nosepiece, pane], monocle: [goldRim, pane, chain_],
  magnifier: [magnifier.glass, magnifier.handle], globe: [globe, bead], helpers: [helper, helperEye], headphones: ((it) => (it ? [it.band, it.cup] : []))(phonesOf(f)),
});

const cheeks = new WeakMap<Figure, V3>();
/**
 * The right arm with its hand at the face, `k` of the way there: at its cheek, beside its mouth, for a salute, a
 * thought, a sneeze. The place is on the head as that is this frame; an arm too short for it comes as near as it can.
 */
export function touching(f: Figure, p: Pose, arm: Pose["arms"][1], k: number): Pose["arms"][1] {
  if (k < 0.02 || !handAt(f, p, 1)) return arm;
  let cheek = cheeks.get(f);
  if (!cheek) {
    const [x, y] = [0.8 * f.eye.x + 2, (f.mouth ? f.mouth.y : f.eye.y + f.eye.r + 5) - 1];
    cheeks.set(f, (cheek = [x, y, front(f.head, x, y, 90, f.shoulder[2]) + 2.5]));
  }
  const { body, head } = standing(f, p);
  const to = through(inverse(body), through(head, cheek));
  return between(arm, reaching(f, p, 1, to, { raise: 1, wave: arm.wave, fore: 1.2 }), Math.min(1, k));
}
