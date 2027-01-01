// The letter a mascot brings when a long run has ended, in the round (src/baykus/envelope.ts has it drawn): an envelope
// of thick paper with its flap folded down and a seal of wax on it, in the colour and with the sign of the result. And
// the note it runs off with: a sheet with a few lines and a corner turned down. Both are at the end of its right hand,
// turn a little as they are held, and throw their own shadow.

import type { Seal } from "../../core/letter";
import { HALF, WAX } from "../../baykus/envelope";
import { mixed, rgb, soft } from "../cast";
import { at, chain, size, turned, type Figure, type Pose } from "../figure";
import { ball, block, join, limb, rope, type Solid, type V3 } from "../solids";
import { handIn } from "./hands";
import { GLAZE, MATT, tintOf, type Bit, type Shown } from "./kit";

const { sin, abs, min, max, hypot, PI } = Math;
const [A, B] = HALF;
/** The seal's half width, as the drawn one's. */
const SEAL = 7.4;

/** How far a place is below the flap's edge: the flap comes down from both upper corners to a point under the middle. */
const underFlap = (x: number, y: number): number => y - (1.9 - ((1.9 + B) * abs(x)) / A);
const paper: Bit = {
  form: {
    // The flap lies on it: a little proud of the rest, so that its edge is a fold one can see.
    solid: ((): Solid => {
      const sheet = block([0, 0, 0], A, B, 1.5, 1.4);
      const flap = block([0, 0, 0.9], A - 0.6, B - 0.5, 1.5, 1.2);
      return (x, y, z) => min(sheet(x, y, z), max(flap(x, y, z), underFlap(x, y) * 0.75));
    })(),
    from: [-A - 3, -B - 3, -4.2], to: [A + 3, B + 3, 5.4], fine: 1.15,
    paint: (() => {
      const [top, low, fold, flapTop, flapLow] = [rgb("#FFFDF6"), rgb("#EADFC8"), rgb("#CDBE9F"), rgb("#FFF9EA"), rgb("#F0E4CA")];
      return (x, y, z) => {
        const under = underFlap(x, y);
        if (under < 0 && z > 0) return mixed(mixed(flapTop, flapLow, soft(y, -B, 3)), fold, 0.8 * soft(under, -1.3, -0.2));
        // The two folds below, from the lower corners to the middle.
        const line = z > 0 && y > 1 ? 1 - soft(abs(abs(x) - 3.4 - ((A - 4.8) * (y - 1.6)) / (B - 2.8)), 0.3, 1) : 0;
        return mixed(mixed(top, low, soft(y, -B, B)), fold, 0.8 * line);
      };
    })(),
  },
  stuff: MATT,
};
/** The wax: white, and takes the colour of its seal; darker round its edge, as wax is that has run. */
const wax: Bit = {
  form: {
    solid: join(1, ball([0, 0, 0], SEAL, SEAL, 2.3), ball([0, 0, 0.6], SEAL - 2, SEAL - 2, 2.2)), from: [-SEAL - 2.5, -SEAL - 2.5, -4], to: [SEAL + 2.5, SEAL + 2.5, 4.6], fine: 1,
    paint: (x, y) => { const k = 1 - 0.42 * soft(hypot(x + 1.2, y + 1.4), 2.5, SEAL); return [k, k, k]; },
  },
  stuff: { ...GLAZE, gloss: 0.7 },
};
const stroke = (...pts: readonly (readonly [number, number])[]): Solid => rope(pts.map(([x, y]) => [x, y, 0, 0.95] as const), 0.5);
const mark = (solid: Solid): Bit => ({ form: { solid, from: [-5.5, -6, -2.4], to: [5.5, 6, 2.4], fine: 0.5, paint: () => [1, 1, 1] }, stuff: MATT });
/** The sign in the wax, for whoever can't tell the colours apart: as the drawn one has them. */
const SIGNS: Record<Seal, Bit> = (() => {
  const tick = mark(stroke([-3.1, 0.3], [-0.8, 2.7], [3.3, -2.3]));
  return {
    verified: tick, partly: tick,
    untested: mark(stroke([-3, 0], [3, 0])),
    asks: mark(join(0, stroke([-1.9, -1.9], [-1.4, -3.5], [0.2, -3.9], [1.8, -3.2], [2.1, -1.6], [1.2, -0.5], [0.2, 0.3], [0.1, 1.5]), ball([0.1, 3.65, 0], 1.05))),
    failed: mark(join(0, stroke([-2.4, -2.4], [2.4, 2.4]), stroke([2.4, -2.4], [-2.4, 2.4]))),
    said: mark(stroke(...Array.from({ length: 13 }, (_, i): [number, number] => [2.6 * Math.cos((i / 12) * 2 * PI), 2.6 * sin((i / 12) * 2 * PI)]))),
  };
})();

/** The note: half as wide and as high as the drawn one, its upper right corner turned down. */
const [NA, NB, EAR] = [11, 13.5, 6];
const sheet: Bit = {
  form: {
    solid: ((): Solid => {
      const whole = block([0, 0, 0], NA, NB, 1.3, 1.1);
      // The corner is gone, and lies folded over on the sheet.
      const ear = limb([NA - EAR + 1.6, -NB + EAR - 1.6, 1.1], [NA - EAR + 1.7, -NB + EAR - 1.7, 1.1], 2.6);
      return (x, y, z) => min(max(whole(x, y, z), (x - y - (NA + NB - EAR)) * 0.7), max(ear(x, y, z), abs(z - 1.1) - 0.9));
    })(),
    from: [-NA - 3, -NB - 3, -3.8], to: [NA + 3, NB + 3, 4.4], fine: 0.95,
    paint: (() => {
      const [top, low, ear, ink] = [rgb("#FFFDF6"), rgb("#EFE6D2"), rgb("#D9CBAC"), rgb("#8C98B4")];
      const lines = [[-3.5, 14], [1, 14], [5.5, 8]] as const;
      return (x, y, z) => {
        if (z > 0.2 && x - y > NA + NB - 2 * EAR - 0.5) return ear;
        const line = z > 0 ? max(...lines.map(([ly, long]) => (x > -7.6 && x < -7 + long + 0.6 ? 1 - soft(abs(y - ly), 0.6, 1.2) : 0))) : 0;
        return mixed(mixed(top, low, soft(y, -NB, NB)), ink, line);
      };
    })(),
  },
  stuff: MATT,
};

/** So much larger than the drawn one: it is held out, and its seal is to be read. */
const LARGE = 1.2;
/** So far to the side there is room for it: the desktop's window ends there. */
const BESIDE = 59;

/** What it has in its hand: a letter with that seal or a note, so far out (0..1.1). */
export interface Letter { kind: Seal | "note"; w: number }

/** Held at the end of its right hand, a little before it; one without hands has it beside its body. */
export function lettered(shown: Shown, f: Figure, p: Pose, { kind, w }: Letter): void {
  const { g } = p;
  const fade = min(1, w * 1.7) * g.d1;
  if (fade < 0.01) return;
  const hand: V3 | null = handIn(shown.bones, f, p, 1);
  const k = LARGE * (0.4 + 0.6 * min(1, w));
  const sways = g.still ? 0 : sin(1.7 * g.t);
  const lean = kind === "note" ? 0.08 : -0.1;
  const turn: V3 = [0.1, -0.32 + 0.12 * sways, lean + 0.03 * sways];
  const x = hand ? min(hand[0] + 0.42 * A * k, BESIDE - A * k) : 0;
  const bone = hand
    // By a lower corner: the hand is on it, and the seal and the lines are seen beside the hand; no further out than the window goes.
    ? chain(at(x, hand[1] - 0.45 * B * k, hand[2] + 3.5 + 0.6 * max(0, hand[0] + 0.42 * A * k - x)), turned(turn), size(k, k, k))
    : chain(shown.bones.body, at(f.shoulder[0] + 12, f.shoulder[1] + 16, f.shoulder[2] + 8), turned(turn), size(k, k, k));
  shown.bones.shade("limb");
  if (kind === "note") return void shown.bit(sheet, bone, fade);
  shown.bit(paper, bone, fade);
  const [light, dark, sign] = WAX[kind];
  const on = chain(bone, at(0, 1.2, 2.2));
  // Between the two colours of the drawn one, which runs from the one to the other.
  const [r, g2, b] = mixed(rgb(light), rgb(dark), 0.45);
  shown.bit(wax, on, fade, [r, g2, b, 1]);
  shown.bit(SIGNS[kind], chain(on, at(0, 0, 2.5)), fade, tintOf(sign));
}

/** Its pieces, for whoever counts their corners. */
export const letterThings = (): Record<string, Bit[]> => ({ envelope: [paper, wax, SIGNS.asks], note: [sheet] });
