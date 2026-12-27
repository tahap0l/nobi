// What the mascot on the desktop is about, and what its body makes of that: when it makes up its mind, the act it
// begins with and the one it ends with, where it goes for it, where its eyes rest, and how soon it nods off. The
// six things it may be about, and what each does to a body, are in src/baykus/aim.ts; which one holds is the same
// in every window (aim-link.ts). Only this window lets the rules choose, and only this one acts.
//
// It makes up its mind soon after it has come up, when it gets up from a nap, when the agents set to work, and when
// what it was about is over. A thought of its own (src/core/muse.ts) may begin something at any time, and so may its
// user's word.
//
// Nothing here asks Rust, draws or keeps time: main.ts does, through `World`, and this can be tried without a
// window. What a hand, a request, the bubble, somebody's typing and quiet forbid, they forbid here as everywhere:
// nothing is begun unless the page says that it is free for it.

import {
  bodyOf, choose, firstOf, lastOf, mayAim, NO_BODY, SIGN_OF, type Aim, type AimSees, type Beat, type Body, type Heads, type Rests, type Sign,
} from "../baykus/aim";
import type { AimNow, Aims } from "../baykus/aim-link";

/** What the page knows and can do. No deed is asked for while it isn't `free`. */
export interface World {
  /** The page's clock, ms. */
  now(): number;
  /** Awake, idle, in nobody's hand, with no request, no bubble and nobody typing: it may do something of its own. */
  free(): boolean;
  /** It is awake. */
  awake(): boolean;
  /** Something it began is still on: a small thing, a number, a stroll. */
  busy(): boolean;
  /** The rules may choose for it: it is free to move about (not set to keep to its place, and not keeping still). */
  rules(): boolean;
  /** How things stand, for the rules. */
  sees(): AimSees;
  /** What it is about has changed: how it stands, strolls and sleeps from now on. */
  wears(body: Body, aim: Aim | null): void;
  /** It turns its eyes there for a moment. */
  look(where: Rests): void;
  /** One of the things it does of its own accord, by its name (`OwlEngine.act`); whether it has begun. */
  act(name: string): boolean;
  /** A joy that comes over it. */
  cheer(): void;
  /** It sets out for there; `then` hears whether it went. */
  go(to: Heads, then: (went: boolean) => void): void;
  /** A sign of what it has in mind stands over its head for a moment. */
  sign(sign: Sign): void;
}

/** A beat waits so long (ms) for a moment in which it is free, and is let go of then: never over a request. */
export const PATIENCE_MS = 8_000;
/** Between two beats. */
const GAP_MS = 380;
/** A look lasts so long before the next beat, and a joy so long. */
const LOOKS_MS = 820;
const CHEERS_MS = 1_300;
/** However long what it began takes, the next beat doesn't wait longer than this. */
const LONGEST_MS = 9_000;

/** The beats of an act, one after another: each begins when it is free for it, and the next when that one is over. */
export class Beats {
  private queue: Beat[] = [];
  private from = 0;
  private until = 0;
  private state: "waits" | "asked" | "on" = "waits";
  private since = 0;
  private lasts = GAP_MS;
  /** Raised with every new act: an answer to a question of the last one is nobody's. */
  private turn = 0;

  /** Whether there is something left to do. */
  get on(): boolean {
    return this.queue.length > 0;
  }

  /** These beats, `in_` ms from `now`; whatever was left of the last act is let go of. */
  begin(beats: readonly Beat[], now: number, in_ = 0): void {
    this.turn++;
    this.queue = [...beats];
    this.arm(now + in_);
  }

  /** Nothing of it any more: something else has come up. */
  drop(): void {
    this.turn++;
    this.queue = [];
    this.state = "waits";
  }

  private arm(at: number): void {
    this.from = at;
    this.until = at + PATIENCE_MS;
    this.state = "waits";
  }

  private begun(now: number, lasts: number): void {
    this.state = "on";
    this.since = now;
    this.lasts = lasts;
  }

  private next(now: number): void {
    this.queue.shift();
    this.arm(now + GAP_MS);
  }

  step(w: World): void {
    const beat = this.queue[0];
    if (beat === undefined || this.state === "asked") return;
    const now = w.now();
    if (this.state === "on") {
      const lasted = now - this.since;
      if (lasted < this.lasts || (w.busy() && lasted < LONGEST_MS)) return;
      return this.next(now);
    }
    if (now < this.from) return;
    // It was not free for it in all that time: this one is let go of.
    if (now > this.until) return this.next(now);
    if (!w.free()) return;
    if ("look" in beat) {
      w.look(beat.look);
      this.begun(now, LOOKS_MS);
    } else if ("emote" in beat) {
      w.cheer();
      this.begun(now, CHEERS_MS);
    } else if ("act" in beat) {
      if (w.act(beat.act)) this.begun(now, GAP_MS);
    } else {
      const { turn } = this;
      this.state = "asked";
      w.go(beat.go, (went) => {
        if (turn !== this.turn) return;
        // Nowhere to go for that, or no moment for it: on with the next.
        if (went) this.begun(w.now(), GAP_MS);
        else this.next(w.now());
      });
    }
  }
}

/** It looks so often (ms) whether what it is about may still be, and whether the agents have set to work. */
const LOOKS_EVERY_MS = 5_000;
/** So long (ms) after what it was about is over it makes up its mind again: its last act comes first. */
const AFTER_MS = [5_000, 4_000] as const;
/** It has come up on the desktop: it looks round for so long before it makes up its mind. */
const COMES_MS = [22_000, 16_000] as const;
/** So long after it has got up: it yawns and stretches first. */
const UP_MS = 4_200;
/** The agents set to work: it looks up so long after. */
const HEARS_MS = 1_500;
/** One that could not go where it is about to be tries again after so long (ms), and each time after twice as long. */
const AGAIN_MS = 20_000;
/** Around its hour (in hours) it comes over, once a day. */
const ITS_HOUR = 0.3;
/** Called to its user's side it keeps them company for so long, at its hour for so long, and told to nap it rests for so long, in minutes. */
export const CALLED_MIN = 25;
export const HOUR_MIN = 30;
export const NAP_MIN = 40;
/** What takes it from where it lives: after it, something that begins without a way of its own goes home first. */
const LEAVES_HOME: readonly Aim[] = ["watch", "explore"];

/**
 * What it is about, as its body has it. `link`: the record every window shares; `rnd`: numbers from 0 to 1.
 * Whoever makes one calls `step` while the mascot is awake, and tells it what only the page hears of: `cameUp`, `gotUp`,
 * `woken`, `works`, `called`, `napped`, `interrupted`.
 */
export class About {
  /** What it is about does this to its body; `NO_BODY`: nothing. */
  body: Body = NO_BODY;

  private readonly link: Aims;
  private readonly w: World;
  /** The same, for the beats of an act: a way it takes to where it is about to be settles that. */
  private readonly acting: World;
  private readonly rnd: () => number;
  private readonly beats = new Beats();
  private held: AimNow | null = null;
  /** When it next makes up its mind by itself; Infinity: not before something happens. */
  private choosesAt = Infinity;
  /** A rest that a hand has ended is over at this moment. */
  private restedAt = Infinity;
  /** It ends what it is about by itself: its last act is done in full before the next begins. */
  private leaves = false;
  private lookedAt = -Infinity;
  /** The place it is about to be while it has not gone there, when it next tries, and how long it waits after that. */
  private errand: Heads | null = null;
  private errandAt = 0;
  private errandIn = AGAIN_MS;
  private asking = false;
  /** The day on which it last came over at its hour. */
  private cameOn = "";
  private worked = false;
  private readonly off: () => void;

  constructor(link: Aims, w: World, rnd: () => number = Math.random) {
    this.link = link;
    this.w = w;
    this.rnd = rnd;
    this.acting = { ...w, go: (to, then) => this.goes(to, then) };
    // What an earlier run left, or another window began before this one was there: it goes on with it, without an act.
    const kept = link.now();
    if (kept) this.takeUp(kept, []);
    this.off = link.watch((now) => this.changed(now));
  }

  /** Nobody is told of anything any more. */
  end(): void {
    this.off();
    this.beats.drop();
  }

  /** What it is about; null: nothing. */
  get aim(): Aim | null {
    return this.held?.aim ?? null;
  }

  /** It is in the middle of an act of its own. */
  get acts(): boolean {
    return this.beats.on || this.asking;
  }

  private goes(to: Heads, then: (went: boolean) => void): void {
    this.w.go(to, (went) => {
      if (went && to === this.errand) this.errand = null;
      then(went);
    });
  }

  private takeUp(now: AimNow, first: readonly Beat[]): void {
    this.held = now;
    this.body = bodyOf(now.aim, this.link.self());
    [this.choosesAt, this.restedAt] = [Infinity, Infinity];
    // Where it stays for what it is about, it means to be: now if its first act goes there, and later if that comes to nothing.
    const { tilt } = this.body;
    this.errand = tilt.wait === Infinity ? tilt.to : null;
    [this.errandAt, this.errandIn] = [this.w.now() + AGAIN_MS, AGAIN_MS];
    this.w.wears(this.body, now.aim);
    if (first.length) this.beats.begin(first, this.w.now(), 250);
  }

  /** The record says something else now: another aim, or none any more. */
  private changed(now: AimNow | null): void {
    const was = this.held;
    if (now?.n === was?.n) return;
    const { roam } = this.w.sees();
    const self = this.link.self();
    const awake = this.w.awake();
    if (now === null) {
      // It has run out. Awake, it ends it with an act and then makes up its mind; asleep, it sleeps on.
      this.held = null;
      this.body = NO_BODY;
      this.errand = null;
      this.restedAt = Infinity;
      this.w.wears(NO_BODY, null);
      if (was !== null && awake) this.beats.begin(lastOf(was.aim, self, roam), this.w.now());
      this.choosesAt = awake ? this.w.now() + AFTER_MS[0] + AFTER_MS[1] * this.rnd() : Infinity;
      return;
    }
    // Something new. What it leaves by itself it ends in full; what a thought or a word cut short only takes it home.
    const first = awake ? firstOf(now, self, roam) : [];
    let before: Beat[] = [];
    if (was !== null && awake) {
      if (this.leaves) before = lastOf(was.aim, self, roam);
      else if (LEAVES_HOME.includes(was.aim) && roam !== "still" && !first.some((beat) => "go" in beat)) before = [{ go: "home" }];
    }
    // One that sleeps is not woken for it: it is about that when it gets up.
    this.takeUp(now, [...before, ...first]);
    if (awake && now.by === "thought") this.w.sign(SIGN_OF[now.aim]);
  }

  /** The rules choose, now; `ends`: what it was about is ended by that, with its last act. */
  private chooses(ends = false): void {
    this.choosesAt = Infinity;
    if (!this.w.rules()) return;
    this.begins(choose(this.w.sees(), this.rnd), "rules", ends);
  }

  private begins(what: Parameters<Aims["begin"]>[0], by: AimNow["by"], ends: boolean): void {
    this.leaves = ends;
    this.link.begin(what, by);
    this.leaves = false;
  }

  /** It has just come up on the desktop. With nothing left of an earlier run to be about, it soon makes up its mind. */
  cameUp(): void {
    if (this.link.now() === null) this.choosesAt = this.w.now() + COMES_MS[0] + COMES_MS[1] * this.rnd();
  }

  /** It has got up from a nap, by itself. With nothing to be about, it makes up its mind. */
  gotUp(): void {
    this.beats.drop();
    if (this.link.now() === null && this.w.rules()) this.choosesAt = this.w.now() + UP_MS;
  }

  /** A hand has woken it. One that was resting has rested: what it is about next is for now to say. */
  woken(): void {
    this.gotUp();
    if (this.link.now()?.aim === "rest") this.restedAt = this.w.now() + UP_MS;
  }

  /** Its user has called it to their side: it keeps them company. */
  called(): void {
    this.begins({ aim: "company", minutes: CALLED_MIN, act: "none" }, "hand", false);
  }

  /** Its user has told it to nap: it rests. */
  napped(): void {
    this.begins({ aim: "rest", minutes: NAP_MIN, act: "none" }, "hand", false);
  }

  /** Something that waits for its user has come: whatever it was in the middle of is let go of. */
  interrupted(): void {
    this.beats.drop();
  }

  /** The agents have set to work. With nothing to be about, it makes up its mind. */
  works(): void {
    if (this.link.now() === null && this.choosesAt === Infinity && this.w.awake() && this.w.rules()) this.choosesAt = this.w.now() + HEARS_MS;
  }

  /** Once in a while, while it is awake; asleep it does nothing of all this. */
  step(): void {
    const { w } = this;
    this.beats.step(this.acting);
    if (!w.awake()) return;
    const now = w.now();
    const held = this.link.now();
    if (held === null) {
      if (this.held !== null) return this.changed(null);
      if (now >= this.choosesAt && w.free() && !this.acts) return this.chooses();
    } else {
      if (now >= this.restedAt) {
        this.restedAt = Infinity;
        // Where nobody chooses for it, whoever woke it has its company.
        if (held.aim === "rest" && w.rules()) return this.chooses(true);
        if (held.aim === "rest") return this.begins({ aim: "company", minutes: CALLED_MIN, act: "none" }, "hand", true);
      }
      // Where it is about to be, if it has not gone there.
      if (this.errand !== null && !this.acts && now >= this.errandAt && w.free()) {
        this.asking = true;
        [this.errandAt, this.errandIn] = [now + this.errandIn, 2 * this.errandIn];
        this.goes(this.errand, () => void (this.asking = false));
      }
    }
    if (now - this.lookedAt < LOOKS_EVERY_MS) return;
    this.lookedAt = now;
    const sees = w.sees();
    const began = sees.works && !this.worked;
    this.worked = sees.works;
    if (!w.rules()) return;
    if (held !== null) {
      // What it is about may not be any more: the work it watched is over, it was thrown in the middle of a game.
      if (!mayAim(held.aim, sees) && held.by !== "hand") return this.chooses(true);
      // What a thought, its hour or its user began, the rules leave alone.
      if (held.by !== "rules") return;
    }
    if (!w.free() || this.acts) return;
    // The agents have set to work: it looks up from what the rules had it be about, and may go to look on.
    if (held !== null && began && held.aim !== "watch") {
      const next = choose(sees, this.rnd);
      if (next.aim === "watch") this.begins(next, "rules", true);
      return;
    }
    // Its hour: free and awake, it comes over, once a day.
    const { hour } = sees.self;
    const day = new Date(sees.now).toDateString();
    if (hour === null || held?.aim === "company" || day === this.cameOn || ((((sees.hour - hour) % 24) + 24) % 24) >= ITS_HOUR) return;
    this.cameOn = day;
    this.begins({ aim: "company", minutes: HOUR_MIN, act: "none" }, "hour", true);
  }
}

/** A sign waits so long (ms) to hear whether somebody speaks where it would stand, when nobody is known to. */
export const LISTENS_MS = 700;
/** What stood there has gone: the sign rises so long after (ms). */
export const CLEAR_MS = 300;
/** A sign that has found no room for so long (ms) is let go of: what it was for is over. */
export const SIGN_WAITS_MS = 15_000;

/**
 * The sign that is to stand over its head, until there is room for it. Its bubble, and the two or three words it
 * says to a hand, stand exactly there, and such a word comes a moment after what it is for: a sign that rose at
 * once would be covered before anybody saw it. So it waits a moment to hear whether somebody speaks, rises when
 * that has gone, and is let go of when that takes too long. The latest one wins. Whoever keeps one says when
 * nothing of its own may stand there at all (`drop`): a request, danger, sleep.
 */
export class Signs {
  private it: { sign: Sign; since: number; clearAt: number } | null = null;

  /** One waits. */
  get on(): boolean {
    return this.it !== null;
  }

  /** `sign` is to stand over its head; whatever waited before it is forgotten. */
  ask(sign: Sign, now: number): void {
    this.it = { sign, since: now, clearAt: now + LISTENS_MS };
  }

  /** Nothing is to stand there any more. */
  drop(): void {
    this.it = null;
  }

  /**
   * The sign that rises now; null while it waits, and when nothing does. `taken`: something stands where it would,
   * or is about to, or there is no room for it just now.
   */
  step(now: number, taken: boolean): Sign | null {
    const { it } = this;
    if (it === null) return null;
    if (now - it.since > SIGN_WAITS_MS) {
      this.it = null;
      return null;
    }
    if (taken) {
      it.clearAt = Infinity;
      return null;
    }
    // Room again: a moment after what stood there has gone.
    if (it.clearAt === Infinity) it.clearAt = now + CLEAR_MS;
    if (now < it.clearAt) return null;
    this.it = null;
    return it.sign;
  }
}

/** So far to the side, and so far up or down, its eyes rest on something that is there. */
const TURNS = 0.55;
const RISES = 0.32;
/** A pointer nearer to straight ahead than this (of the −1 to 1 it is told in) is on neither side; to change sides it has to be this far over. */
const AHEAD = 0.22;
const OVER = 0.4;

/**
 * Where its eyes rest between two looks, from its face (−1 to 1; right and up are +). `pointer`: where its user's
 * pointer is, as its eyes are told (`OwlEngine.lookX`); `work`: on which side the agents work (−1, 1, or 0: where
 * it is), null where nobody knows; `was`: where they rested until now. It turns to a side, not after the pointer:
 * only one that has crossed well over moves them. Null: ahead.
 */
export function regardOf(
  looks: Rests | null, pointer: readonly [number, number] | null, work: number | null, was: readonly [number, number] | null,
): readonly [number, number] | null {
  if (looks === null) return null;
  // It sits on what it watches, or stands under it: its eyes are down on it.
  if (looks === "work") return work === null ? null : work === 0 ? [0, -0.5] : [TURNS * Math.sign(work), 0.12];
  if (pointer === null) return was;
  const [x, y] = pointer;
  const way = looks === "you" ? 1 : -1;
  // The side its user was taken to be on: it takes a pointer well over on the other one to change that.
  const side = was === null ? 0 : Math.sign(was[0]) * way;
  const is = Math.abs(x) >= (side === 0 ? AHEAD : OVER) ? Math.sign(x) : side;
  // To its user it looks up or down as they are; away from them a little down, at its own things.
  const up = looks === "you" ? (Math.abs(y) < OVER ? 0 : Math.sign(y) * RISES) : -0.18;
  const to = TURNS * is * way;
  return was !== null && was[0] === to && was[1] === up ? was : [to, up];
}

/** How many of the calm minutes before it nods off are left to one that is about this: all of them at most, whatever it is about. */
export const dozes = (body: Body): number => Math.min(1, Math.max(0.1, body.sleeps.doze));
