// Where a figure has its neck, for what is tied, hung and laid round it. Most have a body, and the neck is where the
// band in a session's colour lies on that (`Figure.collar`); what is all head, or of glass, says where its ring is
// (`collar.r`, `Figure.throat`). Worked out once for each figure, as it is at rest.

import type { Figure, Pose, Move } from "../figure";
import { solidOf } from "../reach";
import { ring, type Solid, type V3 } from "../solids";
import { crownOf, rear } from "./seat";

const { abs, sin, cos, hypot, max, min, PI } = Math;

export interface Neck {
  /** How high it is in its middle. */
  y: number;
  /** A band round it: its middle line `out` outside of what it lies on, `thick` strong, and `tall` high to either side of that line. */
  band(out: number, thick: number, tall: number): Solid;
  /** What it lies on, which hides the inside of such a band; none for a ring of its own. */
  under?: Solid;
  /** The place on it so far round (rad: 0 is its front, a quarter turn its left side, which is your right), `out` outside of it. */
  at(turn: number, out?: number): V3;
  /** How high its line is so far to the front: for whoever asks that of every corner of a thing, where `at` would be a search each time. */
  high(z: number): number;
  /** How far from its middle line it reaches to the side, to the front and to the back. */
  half: number;
  front: number;
  back: number;
  /** What it goes with where that is the head (`Figure.throat.rides`): as `Figure.crown`. */
  rides?: (p: Pose) => Move;
  /**
   * Where something hangs that is tied to it so far round: on its line, or as far out as clears what is below it there
   * over the next `down` units, a chest or a back that is wider than the neck.
   */
  hang(turn: number, out?: number, down?: number): V3;
  /** So far round from its front (rad) what hangs from it has to hang, so as not to hang before a face that is below the neck: a glass has its waist above its eyes. */
  aside: number;
}

/** A band lies lower in front than behind, as all of them hang: so much for each unit. */
const HANGS = 0.15;

const necks = new WeakMap<Figure, Neck>();
const backs = new WeakMap<Figure, Neck>();

/** A ring of its own, so wide and so deep for that, its middle `z` to the front. */
function ringed(y: number, r: number, deep: number, z: number): Omit<Neck, "rides" | "hang" | "aside"> {
  return {
    y,
    band: (out, thick, tall) => {
      const own = ring([0, 0, 0], r + out, thick, "y", tall);
      return (a, b, d) => own(a, b - y - HANGS * (d - z), (d - z) / deep) * min(1, deep);
    },
    at: (turn, out = 0) => [(r + out) * sin(turn), y + HANGS * deep * (r + out) * cos(turn), z + deep * (r + out) * cos(turn)],
    high: (d) => y + HANGS * (d - z),
    half: r, front: z + deep * r, back: z - deep * r,
  };
}

/** The neck of one that has a body: on the body's own surface at that height. */
function onBody(torso: Solid, y: number, mid: number): Omit<Neck, "rides" | "hang" | "aside"> {
  /** How far out the body reaches that way, at the height a band has there. */
  const far = (turn: number): V3 => {
    const [dx, dz] = [sin(turn), cos(turn)];
    let [r, h] = [70, y];
    for (let i = 0; i < 3; i++) {
      for (r = 70; r > 1 && torso(r * dx, h, mid + r * dz) > 0; r -= 0.5);
      h = y + HANGS * (mid + r * dz);
    }
    return [r * dx, h, mid + r * dz];
  };
  const [side, fore, aft] = [far(PI / 2), far(0), far(PI)];
  return {
    y,
    band: (out, thick, tall) => {
      const round = 0.85 * min(thick, tall);
      return (a, b, d) => {
        const [u, v] = [abs(torso(a, b, d) - out) - thick + round, abs(b - y - HANGS * d) - tall + round];
        return hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0) - round;
      };
    },
    under: torso,
    at: (turn, out = 0) => { const p = far(turn); return [p[0] + out * sin(turn), p[1], p[2] + out * cos(turn)]; },
    high: (d) => y + HANGS * d,
    half: side[0], front: fore[2], back: aft[2],
  };
}

/**
 * A figure's neck. `high`: for what hangs down its back from there and needs room for that, a cape, a pack: on its body
 * and never on a head that goes its own way, and no lower than `high`, but then above a face that would be in the way.
 */
export function neckOf(f: Figure, high?: number): Neck {
  const known = high === undefined ? necks : backs;
  let neck = known.get(f);
  if (neck) return neck;
  const rides = high === undefined ? f.throat?.rides : undefined;
  let own = high !== undefined && f.throat?.rides ? f.collar : f.throat ?? f.collar;
  // Its body: what hangs on that and swings has a root, and so has a body that wobbles all of itself, where it is the only one.
  const trunks = f.parts.filter((part) => part.on === "body" && !part.both && !part.stuff.clear);
  const torso = (trunks.find((part) => !part.root) ?? trunks.find((part) => !part.shows))?.form.solid;
  const crown = crownOf(f.head);
  // All head and no word of its own: round the head, a little above its lower end.
  let y = own?.y ?? (torso ? crown.bottom + 1.6 : crown.bottom - 0.16 * (crown.bottom - crown.top));
  if (high !== undefined && y > high) {
    // Higher up on what it is: and where its face is there, over that.
    const [brow, chin] = [f.eye.y - 1.3 * f.eye.r * (f.eye.tall ?? 1) - 2, (f.mouth?.y ?? f.eye.y + f.eye.r) + 6];
    y = torso || (high > chin && high < crown.bottom - 4) ? high : Math.max(crown.top + 6, brow - 4);
    own = undefined;
  }
  let line: Omit<Neck, "rides" | "hang" | "aside">;
  if (own?.r !== undefined) line = ringed(y, own.r, own.deep ?? 0.9, own.z ?? 0);
  else if (torso) line = onBody(torso, y, f.bodyBall[2]);
  else line = onBody(f.head, y, Number.isNaN(rear(f.head, 0, y)) ? 0 : crown.middle(y));
  // What is about a neck that goes with the body: all of that, and the head that hangs over it.
  const body = solidOf(f, "body");
  const about: Solid | null = rides ? null : body ? (a, b, d) => min(body(a, b, d), f.head(a, b, d)) : f.head;
  const mid = (line.front + line.back) / 2;
  neck = {
    ...line, rides, aside: f.eye.y > line.y + 4 ? 1.2 : 0,
    hang: (turn, out = 0, down = 12) => {
      const on = line.at(turn, out);
      if (!about) return on;
      const [dx, dz] = [sin(turn), cos(turn)];
      let far = hypot(on[0], on[2] - mid);
      // From a little above it, where a chin may be, to as far down as the thing hangs.
      for (let h = on[1] - 3; h <= on[1] + down; h += 1.5) {
        // In long steps from far out, and the last of them over again in short ones.
        let r = 70;
        for (; r > far && about(r * dx, h, mid + r * dz) > 0; r -= 2);
        if (r <= far) continue;
        for (r = Math.min(70, r + 2); r > far && about(r * dx, h, mid + r * dz) > 0; r -= 0.5);
        if (r > far) far = r + out;
      }
      return [far * dx, on[1], mid + far * dz];
    },
  };
  known.set(f, neck);
  return neck;
}
