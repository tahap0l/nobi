// What a mascot wears on its body, in the round (`GARMENTS` in src/core/outfit.ts; src/baykus/garb.ts says what is on,
// how far, and has them drawn): a scarf whose long end trails when it runs, a bow tie, a cape, a backpack, a pocket
// watch that swings on its chain, headphones that wait round its neck for music, knitted booties.
//
// What goes round a neck is made to the neck it is on (neck.ts), as a strap is made to its body; what hangs from it is
// made once, with its root at 0, 0, 0 and down as +y, and swings there by its own weight (`Bit.loose`).

import { clamp } from "../../core/anim";
import { COLOURS, type Garbed } from "../../baykus/garb";
import { mixed, rgb, soft, type Form, type Paint } from "../cast";
import { at, chain, moved, size, turned, type Figure, type Pose } from "../figure";
import { solidOf } from "../reach";
import { ball, block, both, cut, front, join, limb, ring, rope, type Solid, type V3 } from "../solids";
import type { M4, Stuff } from "../studio";
import { FLUFF, GLAZE, METAL, tintOf, VINYL, WOOL, type Bit, type Shown } from "./kit";
import { neckOf, type Neck } from "./neck";
import { rear } from "./seat";

const { atan2, cos, sin, abs, hypot, max, min, PI } = Math;

/** What is made to one figure, kept for it. */
const fitted = new WeakMap<Figure, Map<string, unknown>>();
function once<T>(f: Figure, name: string, make: () => T): T {
  let known = fitted.get(f);
  if (!known) fitted.set(f, (known = new Map()));
  if (!known.has(name)) known.set(name, make());
  return known.get(name) as T;
}

/** The box a band round a neck lies in, with so much room about it. */
function about(neck: Neck, pad: number): Pick<Form, "from" | "to"> {
  const low = max(neck.at(0)[1], neck.at(PI)[1]);
  const high = min(neck.at(0)[1], neck.at(PI)[1]);
  return { from: [-neck.half - pad, high - pad, neck.back - pad], to: [neck.half + pad, low + pad, neck.front + pad] };
}

/** What hangs down a back needs so much room below where it is tied: a neck that is lower than this is no place for it. */
const BACK = 22;

/** The bone of what lies round its neck: the body's, or the head's for a neck that goes with that. It comes from above as it is put on. */
function atNeck(shown: Shown, f: Figure, p: Pose, on: number, high?: number): M4 {
  const neck = neckOf(f, high);
  const bone = neck.rides ? moved(shown.bones.head, neck.rides(p)) : shown.bones.body;
  const up = p.g.still ? 0 : (1 - on) * 14;
  return up > 0.01 ? chain(bone, at(0, -up, 0)) : bone;
}

// ── The scarf ───────────────────────────────────────────────────────────────

/** An end of it, hanging from 0, 0, 0: so long, in stripes, with a fringe. */
const END = 17;
const scarfEnd: Form = {
  solid: join(0.6, block([0, END / 2, 0], 4.3, END / 2, 1.5, 1.4), ...[-3, -1, 1, 3].map((k) => limb([k, END - 0.6, 0], [k * 1.08, END + 2.6, 0], 0.95, 0.7))),
  from: [-7.5, -3.5, -4.5], to: [7.5, END + 5.5, 4.5], fine: 1.25,
  paint: (() => {
    const [main, dark, stripe] = [rgb(COLOURS.scarf.main), rgb(COLOURS.scarf.dark), rgb(COLOURS.scarf.stripe)];
    return (_x, y) => mixed(mixed(main, dark, 0.3 * soft(y, 2, END)), stripe, max(1 - soft(abs(y - 6.2), 0.9, 1.5), 1 - soft(abs(y - 10.6), 0.9, 1.5)));
  })(),
  gives: (_x, y) => clamp(y / END, 0, 1),
};
const LONG: Bit = { form: scarfEnd, stuff: WOOL, root: [0, 0, 0], loose: [1.7, 0.16] };
const SHORT: Bit = { form: scarfEnd, stuff: WOOL, root: [0, 0, 0], loose: [2.6, 0.2] };

/** Round its neck: wound once, ribbed along its length as knitting is, with the knot its short end comes out of. And where its two ends leave it. */
function scarfOn(f: Figure): { loop: Bit; front: V3; back: V3 } {
  return once(f, "scarf", () => {
    const neck = neckOf(f);
    const [main, dark] = [rgb(COLOURS.scarf.main), rgb(COLOURS.scarf.dark)];
    const front = neck.at(-0.55, 2.6);
    const hangs = neck.hang(-0.55 - neck.aside, 3.2);
    const knot = ball([front[0], front[1] + 0.6, front[2]], 4.6, 4.4, 3.6);
    const band = neck.band(1.9, 2.5, 4.4);
    // Ribs along it, and darker in its folds below.
    const paint: Paint = (x, y, z) => mixed(main, dark, knot(x, y, z) < 0.6 ? 0.12 : 0.2 * soft(y - neck.high(z), -1, 4.5) + 0.3 * (0.5 - 0.5 * cos(2.2 * (y - 0.15 * z))));
    // Its long end leaves it in the middle of its back, and hangs clear of a back that is wider lower down.
    const back = neck.hang(PI, 2.2, 1.45 * END);
    const room = about(neck, 9);
    return {
      loop: { form: { solid: join(1.6, band, knot), under: neck.under && ((x, y, z) => neck.under!(x, y, z) + 0.5), from: room.from, to: [room.to[0], room.to[1], room.to[2] + 3], fine: 2.1, paint }, stuff: WOOL },
      front: hangs, back,
    };
  });
}

function scarf(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number, accent: string | null): void {
  const { g } = p;
  const it = scarfOn(f);
  const bone = atNeck(shown, f, p, on);
  // A session's colour is that scarf, so that it hides none of it.
  const tint = accent ? tintOf(accent, 0.84) : undefined;
  shown.bit(it.loop, bone, fade, tint);
  const going = g.still ? 0 : abs(g.pace) * min(1.7, g.haste);
  // The short one before its chest; the long one down its back, which trails when it goes, and further the faster.
  const short = chain(bone, at(it.front[0], it.front[1] + 2.2, it.front[2]), turned([-0.12, -0.5, 0.12]), size(0.92, 0.8, 0.92));
  shown.bit(SHORT, short, fade, tint, [0.3 * g.lag, 0, 0.5 * sway], "scarf-short");
  const long = chain(bone, at(it.back[0], it.back[1] + 1.2, it.back[2]), turned([0, PI, 0]), size(1, 1.45, 1));
  shown.bit(LONG, long, fade, tint, [-(0.1 + 1.05 * going + 0.5 * max(0, -g.lag)), 0, 0.6 * sway], "scarf-long");
}

// ── The bow tie ─────────────────────────────────────────────────────────────

/** One wing of it: narrow at the knot, broad at its end, with a fold where the knot pulls it in. */
const wing = both(((): ((x: number, y: number, z: number) => number) => {
  const s = limb([1, 0, 0], [9.4, 0, 0.6], 1.7, 5.4);
  const crease = limb([2.4, 0, 2.6], [9, 0, 3.4], 0.6, 1.5);
  return cut(0.9, (x, y, z) => s(x, y, z / 0.5) * 0.7, crease);
})());
const knotOf = ball([0, 0, 1], 2.6, 3, 2.4);
const SATIN: Stuff = { ...GLAZE, gloss: 0.46 };
const TIE: { wings: Bit; knot: Bit } = (() => {
  const [main, dark, dot] = [rgb(COLOURS.bowtie.main), rgb(COLOURS.bowtie.dark), rgb(COLOURS.bowtie.dot)];
  return {
    wings: {
      form: {
        solid: wing, from: [-16.5, -8, -4.5], to: [16.5, 8, 5.5], fine: 1.15,
        // Small dots all over it, and darker towards the knot.
        paint: (x, y, z) => mixed(mixed(main, dark, 0.55 * soft(abs(x), 6.5, 1.5)), dot, z > 0 ? 1 - soft(Math.hypot(((abs(x) + 1.4) % 3.4) - 1.7, ((y + 20) % 3.4) - 1.7), 0.5, 0.85) : 0),
        gives: (x) => clamp((abs(x) - 2) / 8, 0, 1),
      },
      stuff: SATIN, root: [0, 0, 0], loose: [4.2, 0.2],
    },
    knot: { form: { solid: knotOf, from: [-5, -5.5, -3.5], to: [5, 5.5, 5.5], fine: 1, paint: () => mixed(main, [1, 1, 1], 0.12) }, stuff: SATIN },
  };
})();

function bowtie(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number, accent: string | null): void {
  const { g } = p;
  const neck = neckOf(f);
  const to = neck.hang(0, 1.6, 4);
  const k = clamp(neck.half / 15, 0.85, 1.3);
  const bone = chain(atNeck(shown, f, p, on), at(to[0], to[1] + 1.6, to[2]), turned([-0.1, 0, 0.4 * sway]), size(k, k, k));
  const tint = accent ? tintOf(accent, 0.86) : undefined;
  // Its wings go on for a moment after everything it does, as a butterfly's.
  shown.bit(TIE.wings, bone, fade, tint, [0, 0, 0.5 * g.lag], "tie");
  shown.bit(TIE.knot, bone, fade, tint);
}

// ── The cape ────────────────────────────────────────────────────────────────

/**
 * Behind it from its neck down, wider towards its hem and out past its arms there, so that its lining shows to either
 * side of it; and the cord that holds it, with its clasp.
 */
function capeOn(f: Figure): { cloth: Bit; cord: Bit } {
  return once(f, "cape", () => {
    const neck = neckOf(f, BACK);
    const mid = (neck.front + neck.back) / 2;
    const trunk = neck.under ?? solidOf(f, "body") ?? f.head;
    const long = clamp(45 - neck.y, 15, 31);
    // Its arms hang inside of it, where they hang beside what it is tied round.
    const arms = f.parts.some((part) => part.on === "limb") && f.shoulder[0] < neck.half + 14 ? f.shoulder[0] + 8 : 0;
    // Round the neck in 32 steps: how far out its line is, how high, and how far out the body is below it at most.
    const N = 32;
    const [R, Y, B] = [new Float32Array(N + 1), new Float32Array(N + 1), new Float32Array(N + 1)];
    for (let i = 0; i <= N; i++) {
      const turn = -PI + (2 * PI * i) / N;
      const on = neck.at(turn);
      [R[i], Y[i]] = [hypot(on[0], on[2] - mid), on[1]];
      for (let h = on[1]; h <= on[1] + long; h += 5) { let r = 64; for (; r > R[i]! && trunk(r * sin(turn), h, mid + r * cos(turn)) > 0; r -= 1.5); B[i] = max(B[i]!, r + 0.7, arms * abs(sin(turn))); }
    }
    const of = (all: Float32Array, turn: number): number => { const u = ((turn + PI) / (2 * PI)) * N; const i = min(N - 1, max(0, u | 0)); return all[i] + (all[i + 1] - all[i]) * (u - i); };
    /** How far out it is so far down (0 to 1), that way round: clear of the body, and flaring to its hem; in folds that deepen on their way down. */
    const out = (turn: number, u: number): number => of(R, turn) + 1.5 + (of(B, turn) - of(R, turn) + 2) * soft(u, 0, 0.5) + 8 * u * u + 0.8 * u * cos(8 * turn);
    /** It is open in front, and stays behind its arms: from so far round on it is there. */
    const opens = (u: number): number => 2.1 - 0.52 * soft(u, 0.12, 0.8);
    const solid: Solid = (x, y, z) => {
      const [r, turn] = [hypot(x, z - mid), atan2(x, z - mid)];
      const top = of(Y, turn);
      const u = clamp((y - top) / long, 0, 1);
      const sheet = abs(r - out(turn, u)) - 2.1;
      const ends = max(top - y, y - top - long, (opens(u) - abs(turn)) * r);
      const [a, b] = [max(sheet + 1.4, 0), max(ends + 1.4, 0)];
      return hypot(a, b) + min(max(sheet, ends) + 1.4, 0) - 1.4;
    };
    const far = max(...Array.from({ length: N + 1 }, (_, i) => out(-PI + (2 * PI * i) / N, 1))) + 3;
    const [main, dark, lining, deep] = [rgb(COLOURS.cape.main), rgb(COLOURS.cape.dark), rgb(COLOURS.cape.lining), rgb("#7E1A38")];
    const top = of(Y, PI);
    const clasp = neck.hang(0, 1.6, 3);
    const gold = rgb(COLOURS.cape.clasp);
    return {
      cloth: {
        form: {
          solid, from: [-far, min(...Y) - 3, mid - far], to: [far, max(...Y) + long + 3.5, mid + 0.3 * far], fine: 2.3,
          // Its lining shows where it looks inwards.
          paint: (x, y, z, nx, _ny, nz) => ((nx * x + nz * (z - mid)) / (hypot(x, z - mid) || 1) < -0.15 ? mixed(lining, deep, 0.6 * soft(y, top + 0.4 * long, top + long)) : mixed(main, dark, 0.75 * soft(y, top, top + long))),
          gives: (_x, y) => clamp((y - top) / long, 0, 1) ** 1.25,
        },
        stuff: { ...GLAZE, gloss: 0.2 }, root: [0, top, neck.back - 1.5], loose: [1.5, 0.15],
      },
      cord: {
        form: {
          // Its clasp lies on a chest that may be further out than its neck: the room has to hold that too.
          solid: join(0.6, neck.band(1.1, 0.8, 0.8), ball(clasp, 2.6)), under: neck.under,
          ...((room) => ({ from: room.from, to: [room.to[0], max(room.to[1], clasp[1] + 5), max(room.to[2], clasp[2] + 5)] as V3 }))(about(neck, 9)), fine: 1.35,
          paint: () => gold,
        },
        stuff: METAL,
      },
    };
  });
}

function cape(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number): void {
  const { g } = p;
  const it = capeOn(f);
  const bone = atNeck(shown, f, p, on, BACK);
  const going = g.still ? 0 : abs(g.pace) * min(1.7, g.haste);
  shown.bit(it.cord, bone, fade);
  // It goes out behind it when it goes, and up when it comes down.
  shown.bit(it.cloth, bone, fade, undefined, [0.62 * going + 0.8 * max(0, -g.lag) + 0.5 * g.aloft, 0, 0.3 * sway], "cape");
}

// ── The backpack ────────────────────────────────────────────────────────────

/** Half as wide as it is, half as high, and half as deep: its middle at 0, 0, 0, its back to the front. */
const PACK = { w: 12.5, h: 13, d: 5.6 } as const;
const packBody = block([0, 0, 0], PACK.w, PACK.h, PACK.d, 3.6);
const pocket = block([0, 5, -PACK.d - 0.6], 8.2, 5, 1.9, 1.7);
const pack: Bit = {
  form: {
    solid: join(0.8, packBody, pocket), from: [-PACK.w - 3.5, -PACK.h - 3.5, -PACK.d - 4.5], to: [PACK.w + 3.5, PACK.h + 3.5, PACK.d + 3.5], fine: 2.1,
    paint: (() => {
      const C = COLOURS.backpack;
      const [main, dark, flap] = [rgb(C.main), rgb(C.dark), rgb(C.flap)];
      return (x, y, z) => {
        if (pocket(x, y, z) < 0.6) return mixed(flap, dark, 0.2 * soft(y, 2, 10));
        // Its lid: over its upper third, down to a bow.
        return y < -3.4 + 0.02 * x * x ? mixed(dark, main, 0.35) : mixed(main, dark, 0.5 * soft(y, -4, PACK.h));
      };
    })(),
  },
  stuff: { ...VINYL, gloss: 0.22 },
};
/** A blanket rolled up on top of it, a strap round each of its ends: so long to either side that it shows past the neck it is behind. */
function rollOf(half: number): Bit {
  const [wool, cream, web] = [rgb(COLOURS.backpack.flap), rgb("#FFF3DC"), rgb(COLOURS.backpack.strap)];
  return {
    form: {
      solid: limb([-half, 0, 0], [half, 0, 0], 3.5), from: [-half - 5.5, -5.5, -5.5], to: [half + 5.5, 5.5, 5.5], fine: 1.75,
      paint: (x) => (abs(abs(x) - PACK.w + 2.6) < 1.1 ? web : mixed(wool, cream, 0.6 * (0.5 + 0.5 * cos(1.7 * x)) ** 4)),
    },
    stuff: WOOL,
  };
}
/** What hangs at its side and swings: a tin cup on a loop. */
const cup: Bit = {
  form: {
    solid: join(0.5, limb([0, 0, 0], [0, 3.4, 0], 0.55), cut(0.4, limb([0, 4, 0], [0, 8.6, 0], 2.9, 2.5), limb([0, 6, 0], [0, 10.4, 0], 2, 1.9)), ring([2.9, 6.2, 0], 1.7, 0.55, "z")),
    from: [-5.5, -2.5, -5.5], to: [7.5, 12.4, 5.5], fine: 0.95, paint: (() => { const [light, deep] = [rgb("#E8EDF6"), rgb("#8C98B4")]; return (_x, y) => mixed(light, deep, soft(y, 3, 10)); })(),
    gives: (_x, y) => clamp(y / 4, 0, 1),
  },
  stuff: METAL, root: [0, 0, 0], loose: [2.8, 0.1],
};

/** Half as wide as its webbing is, and how far that stands off what it lies on. */
const [WEB, LIES] = [2.3, 0.55] as const;

/** How far a place on the flat is from a line through places. */
function lineOn(pts: readonly (readonly [number, number])[]): (x: number, y: number) => number {
  // Asked of every place in the room a strap is cast in: numbers in a row, and nothing made on the way.
  const n = pts.length - 1;
  const seg = new Float64Array(5 * n);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i]!;
    const [dx, dy] = [pts[i + 1]![0] - ax, pts[i + 1]![1] - ay];
    seg.set([ax, ay, dx, dy, 1 / (dx * dx + dy * dy)], 5 * i);
  }
  return (x, y) => {
    let best = Infinity;
    for (let i = 0; i < 5 * n; i += 5) {
      const [px, py] = [x - seg[i]!, y - seg[i + 1]!];
      const t = max(0, min(1, (px * seg[i + 2]! + py * seg[i + 3]!) * seg[i + 4]!));
      const [ex, ey] = [px - t * seg[i + 2]!, py - t * seg[i + 3]!];
      best = min(best, ex * ex + ey * ey);
    }
    return Math.sqrt(best);
  };
}

/**
 * A solid as it is in a room, asked once at every `step` and read off between those places afterwards: a body that is
 * made of many parts is asked a hundred thousand times as a strap is cast on it. Outside that room it is far away.
 * It is asked when the first one wants to know, which is as the thing is cast and not in the frame that shows it.
 */
function sampled(of: Solid, from: V3, to: V3, step: number): Solid {
  const n = [0, 1, 2].map((i) => Math.max(2, Math.ceil((to[i]! - from[i]!) / step) + 1)) as [number, number, number];
  let d: Float32Array | null = null;
  const [sx, sy] = [n[0], n[0] * n[1]];
  return (x, y, z) => {
    if (!d) {
      d = new Float32Array(n[0] * n[1] * n[2]);
      for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) d[i + n[0] * (j + n[1] * k)] = of(from[0] + i * step, from[1] + j * step, from[2] + k * step);
    }
    const [u, v, w] = [(x - from[0]) / step, (y - from[1]) / step, (z - from[2]) / step];
    if (u < 0 || v < 0 || w < 0 || u > n[0] - 1 || v > n[1] - 1 || w > n[2] - 1) return 99;
    const [i, j, k] = [min(n[0] - 2, u | 0), min(n[1] - 2, v | 0), min(n[2] - 2, w | 0)];
    const [a, b, c] = [u - i, v - j, w - k];
    const at = i + sx * j + sy * k;
    const low = (d[at]! * (1 - a) + d[at + 1]! * a) * (1 - b) + (d[at + sx]! * (1 - a) + d[at + sx + 1]! * a) * b;
    const high = (d[at + sy]! * (1 - a) + d[at + sy + 1]! * a) * (1 - b) + (d[at + sy + sx]! * (1 - a) + d[at + sy + sx + 1]! * a) * b;
    return low * (1 - c) + high * c;
  };
}

/**
 * Where it sits on a back, how large it is there and how long its blanket, and its straps. Those are webbing that lies
 * on the body it is made to: over each shoulder, down its chest and away under its arm, with one across its chest; on
 * one that is all head, where a chest would be its face, a single one round it.
 */
function packOn(f: Figure): { at: V3; size: number; roll: Bit; straps: Bit } {
  return once(f, "backpack", () => {
    const neck = neckOf(f, BACK);
    const trunk = neck.under ?? solidOf(f, "body") ?? f.head;
    // What its straps lie on: the body its neck is part of, or all there is of one that has a ring for a neck, a ruff and a rail too.
    const body = solidOf(f, "body");
    const skin = neck.under ?? body ?? trunk;
    const k = clamp(neck.half / 27, 0.62, 1.04);
    const y = neck.y + 1.5 + PACK.h * k;
    const back = (x: number, h: number): number => { const z = rear(trunk, x, h); return Number.isNaN(z) ? neck.back : min(z, neck.back); };
    const z = min(back(0, y - 6), back(0, y), back(0, y + 6)) - PACK.d * k - 0.4;
    const mid = (neck.front + neck.back) / 2;
    const [low, across] = [neck.y + 15 * k, neck.y + 7 * k];
    const out = clamp(0.5 * neck.half, 5.5, 13);
    // A chest to wear them on: a body under its face, which is still there where they end.
    const has = (h: number): boolean => !Number.isNaN(front(skin, out, h, 70, Number.NaN));
    const chest = body !== null && f.eye.y < neck.y - 2 && has(low) && has((neck.y + low) / 2);
    const [from, to]: [V3, V3] = [[-neck.half - 9, neck.y - (chest ? 26 : 8), z], [neck.half + 9, low + 9, neck.front + 14]];
    const near = chest ? sampled(skin, [from[0] - 3, from[1] - 3, from[2] - 3], [to[0] + 3, to[1] + 3, to[2] + 3], 2.4) : skin;
    const lies: Solid = (a, b, c) => abs(near(a, b, c) - LIES) - 1.25;
    // Over its shoulders, where its neck is part of its body; from a ring of its own, where what is above that is none.
    // And no further round its sides than the room they are cast in: what is wider there has them end under its arms.
    const top = neck.under ? neck.y - 22 : neck.y - 5;
    const side = neck.half + 9 - WEB - 2;
    const fore = lineOn([[out, top], [out, low - 5.5], [out + 2.2, low - 1.6], [min(side, out + 7), low + 1.2], [max(out + 7.5, side), low + 1.2 + 0.165 * (max(out + 7.5, side) - out - 7)]]);
    const aft = lineOn([[out, top], [out, y + 3 * k]]);
    const buckle: V3 = chest ? [0, across, front(skin, 0, across, 70, neck.front) + LIES + 0.5] : ((on) => [on[0], on[1], on[2] + 0.4] as V3)(neck.at(0, LIES + 0.6));
    const webbing: Solid = chest
      ? (a, b, c) => {
          const on = min((c > mid ? fore(abs(a), b) : aft(abs(a), b)) - WEB, max(abs(b - across) - 1.15, abs(a) - out));
          // Away from where they run its body is not asked: that is most of the room they are cast in.
          return on > 3 ? on : max(lies(a, b, c), on);
        }
      : neck.band(LIES, 1.25, WEB);
    const [web, edge, metal] = [rgb(COLOURS.backpack.strap), rgb(COLOURS.backpack.main), rgb("#F2C25E")];
    return {
      at: [0, y, z], size: k, roll: rollOf(max(PACK.w + 1.5, (neck.half + 6) / k)),
      straps: {
        form: {
          solid: join(0.4, webbing, block(buckle, 2.5, 1.9, 1, 0.8)),
          under: (a, b, c) => min(near(a, b, c), chest ? f.head(a, b, c) : 9) + 0.3,
          from, to, fine: 1.6,
          paint: (a, b, c) => {
            if (abs(a) < 3 && abs(b - buckle[1]) < 2.4 && c > buckle[2] - 1.4) return metal;
            // Sewn along both its edges; and a slide on each, where its length is set.
            if (!chest) return abs(abs(b - neck.y - 0.15 * c) - WEB) < 0.9 ? edge : web;
            if (abs(abs(a) - out) < WEB + 0.6 && abs(b - across + 5) < 1.1 && c > mid) return metal;
            return abs(abs(abs(a) - out) - WEB) < 0.8 && b < low - 5.5 ? edge : web;
          },
        },
        stuff: { ...VINYL, gloss: 0.18 },
      },
    };
  });
}

function backpack(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number): void {
  const { g } = p;
  const it = packOn(f);
  const bone = atNeck(shown, f, p, on, BACK);
  shown.bit(it.straps, bone, fade);
  // It goes on a little after every step and every landing.
  const k = it.size;
  const sits = chain(bone, at(it.at[0], it.at[1] + (g.still ? 0 : 2.2 * g.lag), it.at[2]), turned([0.05 + 0.1 * (g.still ? 0 : g.lag), 0, 0.2 * sway]), size(k, k, k));
  shown.bit(pack, sits, fade);
  shown.bit(it.roll, chain(sits, at(0, -PACK.h - 2.4, 0.6)), fade);
  shown.bit(cup, chain(sits, at(PACK.w + 0.6, 1.5, -1.5)), fade, undefined, [0, 0, 0.5 * sway], "cup");
}

// ── The pocket watch ────────────────────────────────────────────────────────

/** How far below where it hangs its middle is, and half as wide as it is. */
const [DROP, CASE] = [13.4, 5.7] as const;
const flatDisc = (r: number, deep: number, y: number, z = 0): Solid => (a, b, c) => {
  const [u, v] = [hypot(a, b - y) - r + 0.8, abs(c - z) - deep + 0.8];
  return hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - 0.8;
};
/** Its hands, at ten past ten, as a watch is shown. */
const HANDS: readonly (readonly [number, number])[] = [[-2.3, -1.45], [2.9, -2.2]];
const pendant: Bit = {
  form: {
    solid: join(0.4, rope([[0, 0, 0, 0.62], [0.5, 2.6, 0, 0.62], [-0.4, 5.2, 0, 0.62], [0, DROP - CASE - 1.6, 0, 0.62]], 0.3), ring([0, DROP - CASE - 1.5, 0], 1.5, 0.55, "z"), flatDisc(CASE, 1.7, DROP)),
    from: [-CASE - 3, -2.5, -4.5], to: [CASE + 3, DROP + CASE + 3, 4.5], fine: 0.95,
    paint: (() => {
      const C = COLOURS.watch;
      const [gold, dark, dial, ink] = [rgb(C.gold), rgb(C.dark), rgb(C.dial), rgb(C.ink)];
      return (x, y, z, _nx, _ny, nz) => {
        const far = hypot(x, y - DROP);
        if (nz < 0.5 || far > CASE - 1.3 || z < 0) return mixed(gold, dark, 0.5 * soft(y, DROP - CASE, DROP + CASE));
        // A hand is a line from the middle; and a dot for every quarter of an hour.
        const hand = HANDS.some(([hx, hy]) => { const u = clamp((x * hx + (y - DROP) * hy) / (hx * hx + hy * hy), 0, 1); return hypot(x - hx * u, y - DROP - hy * u) < 0.5; });
        const mark = far > CASE - 2.6 && min(abs(x), abs(y - DROP)) < 0.55;
        return hand || mark || far < 0.8 ? ink : dial;
      };
    })(),
    gives: (_x, y) => clamp(y / 3, 0, 1),
  },
  stuff: METAL, root: [0, 0, 0], loose: [1.45, 0.07],
};

/** The chain round its neck, and where the watch hangs from it. */
function watchOn(f: Figure): { chain: Bit; at: V3 } {
  return once(f, "watch", () => {
    const neck = neckOf(f);
    return {
      chain: { form: { solid: neck.band(1.1, 0.95, 0.95), under: neck.under, ...about(neck, 4.4), fine: 1.3, paint: () => rgb(COLOURS.watch.gold) }, stuff: METAL },
      at: neck.hang(max(0.3, neck.aside), 1.5, DROP + CASE),
    };
  });
}

function watch(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number): void {
  const it = watchOn(f);
  const bone = atNeck(shown, f, p, on);
  shown.bit(it.chain, bone, fade);
  // A weight on a chain: it goes on swinging long after everything else has come to rest.
  shown.bit(pendant, chain(bone, at(it.at[0], it.at[1] + 0.6, it.at[2] + 0.4), turned([-0.1, 0.16, 0])), fade, undefined, [0, 0, 0.7 * sway], "watch");
}

// ── Headphones round its neck ───────────────────────────────────────────────

/** One cup, its shell to the front and its cushion behind that: its middle at 0, 0, 0. */
const restCup: Bit = {
  form: {
    solid: join(0.9, flatDisc(6.3, 2, 0, 0.6), ring([0, 0, -2], 4.5, 2, "z")), from: [-9.5, -9.5, -5.5], to: [9.5, 9.5, 4.5], fine: 1.35,
    paint: (() => {
      const C = COLOURS.phones;
      const [light, deep, dark] = [rgb(C.cup), rgb(C.dark), rgb(C.band)];
      // A ring on its shell, as they all have.
      return (x, y, z) => (z < -0.9 ? dark : mixed(mixed(light, deep, soft(y, -5, 6)), dark, 1 - soft(abs(hypot(x, y) - 3.4), 0.5, 0.95)));
    })(),
  },
  stuff: { ...VINYL, gloss: 0.55 },
};

function phonesOn(f: Figure): { band: Bit; cups: readonly [V3, V3]; size: number } {
  return once(f, "phones", () => {
    const neck = neckOf(f);
    const dark = rgb(COLOURS.phones.band);
    const light = rgb(COLOURS.phones.cup);
    const mid = (neck.front + neck.back) / 2;
    // Its band lies round the back of the neck, and ends where the cups hang.
    const whole = neck.band(1.8, 1.5, 1.7);
    const solid: Solid = (x, y, z) => max(whole(x, y, z), (0.66 - abs(atan2(x, z - mid))) * hypot(x, z - mid));
    return {
      band: { form: { solid, under: neck.under, ...about(neck, 7.5), fine: 1.7, paint: (_x, _y, _z, _nx, ny) => mixed(dark, light, 0.8 * soft(-ny, 0.86, 0.98)) }, stuff: { ...VINYL, gloss: 0.5 } },
      cups: [neck.hang(-0.8, 2.2, 9), neck.hang(0.8, 2.2, 9)], size: clamp(neck.half / 23, 0.78, 1.12),
    };
  });
}

function phones(shown: Shown, f: Figure, p: Pose, { on }: Garbed, fade: number, music: number): void {
  const it = phonesOn(f);
  // With music they go up to its ears, where the ones it listens with come down.
  const up = clamp(music, 0, 1);
  const here = fade * (1 - clamp(1.7 * up, 0, 1));
  if (here < 0.01) return;
  const bone = chain(atNeck(shown, f, p, on), at(0, -16 * up, 0));
  const k = it.size;
  shown.bit(it.band, bone, here);
  it.cups.forEach((to, i) => shown.bit(restCup, chain(bone, at(to[0], to[1] + 4.6 * k, to[2] + 0.4), turned([-0.3, i ? 0.55 : -0.55, i ? -0.2 : 0.2]), size(k, k, k)), here));
}

// ── Knitted booties ─────────────────────────────────────────────────────────

/** How they are knitted: a ground colour, a row of diamonds round the foot, a turned cuff. `low` and `high`: where its sole is, and its cuff. */
function knit(low: number, high: number, round: (x: number, z: number) => number, cuff: (x: number, y: number, z: number) => boolean): Paint {
  const C = COLOURS.patik;
  const [main, dark, band, stitch] = [rgb(C.main), rgb(C.dark), rgb(C.band), rgb(C.stitch)];
  return (x, y, z) => {
    const u = (low - y) / (low - high);
    if (cuff(x, y, z)) return band;
    const k = ((round(x, z) * 9) % 1 + 1) % 1;
    const diamond = abs(k - 0.5) * 2 + abs(u - 0.46) * 5.2 < 1;
    return diamond ? stitch : mixed(main, dark, 0.45 * soft(u, 0.5, 0));
  };
}
/** A tuft of wool on its cuff, which goes on bobbing. */
const tuft: Bit = {
  form: { solid: join(0.8, ball([0, -2, 0], 2.3), ball([1, -1.2, 0.6], 1.5), ball([-0.9, -1.3, -0.5], 1.5)), from: [-4.5, -6, -4.5], to: [4.5, 1.5, 4.5], fine: 1.05, paint: () => rgb(COLOURS.patik.band), gives: () => 1 },
  stuff: FLUFF, root: [0, 0.6, 0], loose: [3.6, 0.2],
};

/** One made to a foot: as wide and as long as that is, round over its toes, with a cuff turned over at its ankle. And where its tuft sits. Null: it has no feet. */
function bootieOn(f: Figure): { sock: Bit; tuft: V3 } | null {
  return once(f, "patik", () => {
    const foot = f.parts.find((part) => part.on === "foot" && !part.stuff.clear);
    if (!foot) return null;
    // Where the foot is, a unit at a time: what is inside of it, below its ankle.
    const { solid, from, to } = foot.form;
    let [x0, x1, z0, z1] = [99, -99, 99, -99];
    for (let y = -7; y <= 0; y += 1) for (let x = from[0]; x <= to[0]; x += 1) for (let z = from[2]; z <= to[2]; z += 1) {
      if (solid(x, y, z) > 0) continue;
      [x0, x1, z0, z1] = [min(x0, x), max(x1, x), min(z0, z), max(z1, z)];
    }
    if (x1 < x0) return null;
    const [cx, cz, rx, rz] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 + 2, (z1 - z0) / 2 + 2];
    const high = -7.4;
    const egg = ball([cx, 0.6, cz], rx, -high + 0.8, rz);
    // Flat where it stands.
    const shoe: Solid = (x, y, z) => max(egg(x, y, z), y - 0.5);
    const ankle: V3 = [cx, high + 0.6, cz - 0.3 * rz];
    const cuff = ring(ankle, 0.5 * min(rx, rz) + 0.6, 1.7, "y", 1.5);
    return {
      sock: {
        form: { solid: join(1, shoe, cuff), from: [cx - rx - 3, high - 4, cz - rz - 3], to: [cx + rx + 3, 2.5, cz + rz + 3], fine: 1.55, paint: knit(0.5, high - 1, (x, z) => atan2(x - cx, z - cz) / (2 * PI), (x, y, z) => cuff(x, y, z) < 0.7) },
        stuff: WOOL,
      },
      tuft: [ankle[0], ankle[1] - 0.4, ankle[2] + 0.5 * min(rx, rz) + 1.6],
    };
  });
}

/** A small one by itself, for whoever has no feet: hanging by its cord from 0, 0, 0, a sock with its toe to the side. */
const LOW = 15;
const hung: Bit = {
  form: {
    solid: join(1.6, limb([0, 5.4, 0], [0, LOW - 3, 0], 3.1, 3.3), limb([0.4, LOW - 2.6, 0], [5.6, LOW - 2.2, 0], 3.3, 2.9), ring([0, 5.2, 0], 2.7, 1.5, "y", 1.6), limb([0, 0, 0], [0, 4.4, 0], 0.55)),
    from: [-6.5, -2, -5.5], to: [11, LOW + 3, 5.5], fine: 1.15, paint: knit(LOW + 0.6, 4, (x, z) => atan2(x, z) / (2 * PI), (_x, y) => y < 7.4),
    gives: (_x, y) => clamp(y / 4, 0, 1),
  },
  stuff: WOOL, root: [0, 0, 0],
};
const HUNG: readonly Bit[] = [{ ...hung, loose: [1.9, 0.12] }, { ...hung, loose: [2.3, 0.14] }];

/** The cord they hang by, round the neck of one that has no feet. */
function cordOn(f: Figure): { cord: Bit; at: readonly [V3, V3] } {
  return once(f, "patik-cord", () => {
    const neck = neckOf(f);
    return {
      cord: { form: { solid: neck.band(0.9, 0.6, 0.6), under: neck.under, ...about(neck, 4), fine: 1.3, paint: () => rgb(COLOURS.patik.band) }, stuff: WOOL },
      at: [neck.hang(-0.34 - neck.aside, 1.4, LOW + 2), neck.hang(0.22 + neck.aside, 1.4, LOW + 2)],
    };
  });
}

function patik(shown: Shown, f: Figure, p: Pose, { on, sway }: Garbed, fade: number): void {
  const { g } = p;
  const made = bootieOn(f);
  const { feet } = shown.bones;
  if (made && feet) {
    shown.bones.shade("foot");
    // Pulled on from below, each on its own foot.
    const k = g.still ? 1 : clamp(on, 0.4, 1.1);
    feet.forEach((foot, i) => {
      const bone = chain(foot, size(1, k, 1));
      shown.bit(made.sock, bone, fade);
      shown.bit(tuft, chain(bone, at(made.tuft[0], made.tuft[1], made.tuft[2])), fade, undefined, [0.4 * g.lag, 0, 0.3 * sway], `tuft${i}`);
    });
    return;
  }
  const it = cordOn(f);
  const bone = atNeck(shown, f, p, on);
  shown.bit(it.cord, bone, fade);
  // Toes out, each to its side.
  it.at.forEach((to, i) => shown.bit(HUNG[i], chain(bone, at(to[0], to[1], to[2]), turned([0, 0, i ? -0.1 : 0.14]), size(i ? 1 : -1, 1, 1)), fade, undefined, [0, 0, (i ? 0.8 : 0.6) * sway], `patik${i}`));
}

// ── Putting it on ───────────────────────────────────────────────────────────

/** How much of it shows on a mascot of this size: none where nobody could tell what it is. */
const seen = (p: Pose, on: number): number => clamp((100 / p.g.px - 22) / 2, 0, 1) * clamp(on * 1.6, 0, 1);

/**
 * What it has on its body, on the bones it has this frame. `music`: how far its headphones are on its ears; `accent`:
 * the session's colour, which a scarf and a bow tie take on.
 */
export function dressed(shown: Shown, f: Figure, p: Pose, worn: Garbed, music = 0, accent: string | null = null): void {
  // An egg wears no scarf: drawn in, it has put it away.
  const fade = seen(p, worn.on) * (1 - clamp(1.6 * (f.tucked?.(p) ?? 0), 0, 1));
  if (fade < 0.01) return;
  shown.bones.shade("body");
  const { piece } = worn;
  if (piece === "scarf") scarf(shown, f, p, worn, fade, accent);
  else if (piece === "bowtie") bowtie(shown, f, p, worn, fade, accent);
  else if (piece === "cape") cape(shown, f, p, worn, fade);
  else if (piece === "backpack") backpack(shown, f, p, worn, fade);
  else if (piece === "watch") watch(shown, f, p, worn, fade);
  else if (piece === "phones") phones(shown, f, p, worn, fade, music);
  else patik(shown, f, p, worn, fade);
}

/** Every piece there is on a figure, by its name: for a sheet of them, and for whoever counts their corners. */
export const closet = (f: Figure): Record<string, Bit[]> => ({
  scarf: [scarfOn(f).loop, LONG], bowtie: [TIE.wings, TIE.knot], cape: Object.values(capeOn(f)), backpack: [pack, packOn(f).roll, cup, packOn(f).straps],
  watch: [watchOn(f).chain, pendant], phones: [phonesOn(f).band, restCup], patik: ((it) => (it ? [it.sock, tuft] : [cordOn(f).cord, hung]))(bootieOn(f)),
});
