// The same request, another answer. What a hand or a word asks of the mascot more than once is not answered twice
// running by the same move: poked again it does not frown again, lifted again it does not start again, and asked
// for its trick again it does not set about it the way it did. What it answers with has to do with how it is
// (temper.ts) and what it is about (aim.ts): asked for its trick while it rests, it yawns first.
//
// Nothing here draws, keeps time or waits for anybody: whoever asks says how things stand, and has the answer at
// once. The engine asks for what a hand does to it (owl.ts), the mascot's window for what it is told (src/buddy/).

import type { Aim } from "./aim";
import type { Mood } from "./temper";

/**
 * Every way it has of answering what may be asked of it more than once; the first of each is how it always
 * answered. A poke: it frowns, starts, giggles or calls out. Lifted: it starts, enjoys the ride, or lets it happen.
 * Set down: it is glad, settles its feathers, or looks up at the hand. Caught in the air: it cheers, is all hearts,
 * or is only relieved. A hello (the double click): it waves, nods or hops. Its trick and a dance: at once, after a
 * yawn, after a look back at what it was watching, at once and glad of it, after a nod, or after a shrug. Called
 * when it is there already: it cheers, nods or waves.
 */
export const ANSWERS = {
  poke: ["frown", "start", "giggle", "hoot"],
  lift: ["start", "ride", "limp"],
  setdown: ["glad", "settle", "look"],
  catch: ["cheer", "love", "phew"],
  hello: ["wave", "nod", "hop"],
  trick: ["now", "yawn", "look", "glad", "nod", "shrug"],
  dance: ["now", "yawn", "look", "glad", "nod", "shrug"],
  come: ["cheer", "nod", "wave"],
} as const;

export type Asked = keyof typeof ANSWERS;
export const ASKED = Object.keys(ANSWERS) as Asked[];
export type Answer<A extends Asked = Asked> = (typeof ANSWERS)[A][number];

/** How things stand when it is asked: what it is about, and how it is; null where nobody knows. */
export interface Stands {
  aim?: Aim | null;
  mood?: Mood | null;
}

const worn = (mood: Mood | null | undefined): boolean => mood === "sleepy" || mood === "tired";
const sore = (mood: Mood | null | undefined): boolean => mood === "sulky" || mood === "shaken";
const merry = (mood: Mood | null | undefined): boolean => mood === "playful" || mood === "fond";

/** How it sets about a number it was asked for, by what it is about: the likeliest first. */
const SETS_ABOUT: Record<Aim, readonly Answer<"trick">[]> = {
  company: ["now", "nod"],
  watch: ["look", "nod"],
  explore: ["now", "shrug"],
  play: ["glad", "now"],
  rest: ["yawn", "shrug"],
  own: ["shrug", "now"],
};

/**
 * What it may answer `asked` with as things stand, the likeliest first: always two ways at least, and none that
 * does not suit how it is (nobody giggles who sulks).
 */
export function waysOf<A extends Asked>(asked: A, { aim = null, mood = null }: Stands = {}): readonly Answer<A>[] {
  const ways = ((): readonly Answer[] => {
    switch (asked as Asked) {
      case "poke":
        if (sore(mood)) return ["frown", "start"];
        if (worn(mood)) return ["frown", "hoot"];
        return merry(mood) || aim === "play" ? ["giggle", "start", "hoot"] : ["frown", "start", "hoot", "giggle"];
      case "lift":
        return sore(mood) || worn(mood) ? ["start", "limp"] : ["start", "ride", "limp"];
      case "setdown":
        return sore(mood) ? ["glad", "settle"] : ["glad", "settle", "look"];
      case "catch":
        return mood === "shaken" ? ["phew", "cheer"] : ["cheer", "love", "phew"];
      case "hello":
        return worn(mood) || sore(mood) ? ["wave", "nod"] : ["wave", "nod", "hop"];
      case "trick":
      case "dance":
        // Worn out it yawns first, whatever it is about.
        if (worn(mood) && aim !== "rest") return ["yawn", "now"];
        return aim === null ? ["now", "nod"] : SETS_ABOUT[aim];
      default:
        return sore(mood) || worn(mood) ? ["nod", "wave"] : ["cheer", "nod", "wave"];
    }
  })();
  return ways as readonly Answer<A>[];
}

/** So many times as likely as each of the others the first way is, where there are more than two. */
const FIRST = 2;

/** What it has answered of late: one for the engine of each mascot that is drawn, one for its window. */
export class Answers {
  private readonly rnd: () => number;
  private readonly last = new Map<Asked, string>();

  /** `rnd`: numbers from 0 to 1. */
  constructor(rnd: () => number) {
    this.rnd = rnd;
  }

  /**
   * What it answers `asked` with this time. The first time that is what it always answered; after that never what
   * it answered the last time it was asked the same, whatever else has happened since.
   */
  to<A extends Asked>(asked: A, stands: Stands = {}): Answer<A> {
    const ways = waysOf(asked, stands);
    const last = this.last.get(asked);
    const open = ways.filter((way) => way !== last);
    let way = open[0] ?? ways[0];
    if (last !== undefined && open.length > 1) {
      let at = this.rnd() * (open.length - 1 + FIRST);
      way = open.find((_, i) => (at -= i === 0 ? FIRST : 1) < 0) ?? open[open.length - 1];
    }
    this.last.set(asked, way);
    return way;
  }

  /** What it answered `asked` with the last time; null: it has not been asked that yet. */
  was(asked: Asked): string | null {
    return this.last.get(asked) ?? null;
  }
}
