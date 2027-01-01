// What the mascot carries for its user: the letter with what came of a long run (src-tauri/src/letter.rs), and the note it
// runs off with when it is sent for an agent (launch.rs). Rust says when; whether it may move just then is the page's to
// know (main.ts), and the engine draws what is in its hand (baykus/envelope.ts).

import type { OwlEngine } from "../baykus/owl";
import { Bridge } from "../core/bridge";
import { isSeal, type Seal } from "../core/letter";

/** What the page knows, and does for it. */
export interface Ways {
  /** Out of sight: nobody sees what it has. */
  gone(): boolean;
  /** In nobody's hand, in no throw, and not down under its window's edge. */
  atLarge(): boolean;
  /** This is a moment to set out for its user, whatever the agents do meanwhile (`maySetOut`). */
  mayComeOver(): boolean;
  /** Where it stands it is to stay, as its user or the system has it. */
  stays(): boolean;
  /** On its way, or something takes it along: `halt` is for the one it has just begun. */
  halt(): void;
  setsOut(how: "walk" | "run", way: { side: number; ms: number; flies: boolean; pace: number }): void;
  /** Down under its window's edge, for so many seconds. */
  ducks(seconds: number): void;
  /** From behind the edge of the screen it comes out for a moment. */
  showsItself(): void;
  wake(): void;
  /** `byHand`: its user has just pressed for it. */
  stir(byHand: boolean): void;
}

/** So long it looks at the note first (ms), and so long it is out of sight with it (s). */
const READS_IT_MS = 700;
const IS_AWAY_S = 3.5;
/** Enter was a key as well, and beside somebody who types nothing runs about: it asks again after so long, so often. */
const AGAIN_MS = 900;
const TRIES = 6;

export class Post {
  /** What the seal says of the letter in its hand; null: it has none. */
  private letter: Seal | null = null;

  constructor(private readonly owl: OwlEngine, private readonly ways: Ways) {}

  /** A press on it is for the letter. */
  get has(): boolean {
    return this.letter !== null;
  }

  /** Rust has found the moment for it: it takes the letter and comes over with it, as far as it may go. Another seal is the same letter, and null takes it away. */
  hasLetter(seal: string | null): void {
    const { owl, ways } = this;
    const comes = this.letter === null && isSeal(seal);
    this.letter = isSeal(seal) ? seal : null;
    owl.setLetter(this.letter);
    if (!comes) return ways.wake();
    // Out of its doze it gets up for it; one told to nap sleeps on.
    ways.showsItself();
    ways.stir(false);
    if (!ways.mayComeOver()) return;
    void Bridge.buddyStroll("walk", "you").then((way) => {
      if (!way) return;
      if (!ways.atLarge() || !this.has) return ways.halt();
      ways.setsOut("walk", way);
    });
  }

  /** Pressed: the letter is theirs. Where it has none after all, its bubble opens. */
  givesIt(): void {
    this.letter = null;
    this.owl.setLetter(null);
    this.owl.triggerEmote("happy");
    this.ways.showsItself();
    this.ways.stir(true);
    void Bridge.buddyLetter().then((is) => { if (is === false) void Bridge.talkToggle(); });
  }

  /** Its user has sent it off for an agent: it takes the note, runs off with it, and is back without. Where it is to keep to its place, the note goes by itself. */
  runsOff(): void {
    const { owl, ways } = this;
    if (ways.gone() || this.has) return;
    ways.stir(true);
    owl.setLetter("note");
    owl.attend(0.6, 0.5, 1, 0.9);
    window.setTimeout(() => {
      owl.triggerEmote("happy");
      if (ways.stays()) window.setTimeout(() => this.given(), READS_IT_MS);
      else this.runs(TRIES);
    }, READS_IT_MS);
  }

  /** The note isn't in its hand any more. A letter that has come meanwhile is. */
  private given(): void {
    if (!this.has) this.owl.setLetter(null);
  }

  private runs(left: number): void {
    const { ways } = this;
    if (this.has) return;
    if (!ways.atLarge()) return this.given();
    void Bridge.buddyStroll("run", "away").then((way) => {
      if (!way) return left > 0 ? void window.setTimeout(() => this.runs(left - 1), AGAIN_MS) : this.ducks();
      if (!ways.atLarge()) return ways.halt();
      ways.setsOut("run", way);
      window.setTimeout(() => this.ducks(), way.ms + 120);
    });
  }

  private ducks(): void {
    const { ways } = this;
    if (this.has) return;
    if (!ways.atLarge()) return this.given();
    void Bridge.buddyStroll("peek").then((may) => {
      if (!may || !ways.atLarge()) return this.given();
      ways.ducks(IS_AWAY_S);
      window.setTimeout(() => this.given(), (1000 * IS_AWAY_S) / 2);
    });
  }
}
