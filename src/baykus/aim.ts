// What the mascot is about for the next quarter or half hour: it keeps its user company, watches the agents work,
// has a look around, feels like playing, rests, or keeps to itself. One of these holds at a time (aim-link.ts).
// Somebody who glances at it is to see which: by where it is, whether it is awake and where its eyes are. Each
// begins with an act and ends with one.
//
// The rules here choose where nobody else does (a thought of its own may: src/core/muse.ts). Whatever is chosen
// stays within what the user allows: how lively the mascot is, quiet, a hand, a request and somebody's typing count
// as they always did.
//
// Nothing here draws, keeps time or stores anything: whoever asks says how things stand, so the same things at the
// same moment come to the same aim, in a test as in a window.

import { isNight, type Feeling, type Reading } from "./temper";

/** What it may be about. */
export const AIMS = ["company", "watch", "explore", "play", "rest", "own"] as const;
export type Aim = (typeof AIMS)[number];
export const isAim = (it: unknown): it is Aim => typeof it === "string" && (AIMS as readonly string[]).includes(it);

/** One small thing to begin with, where somebody chose one. */
export const ACTS = ["none", "look", "nod", "yawn", "stretch", "wave", "hop", "wiggle", "shrug", "sigh", "trick"] as const;
export type Act = (typeof ACTS)[number];
export const isAct = (it: unknown): it is Act => typeof it === "string" && (ACTS as readonly string[]).includes(it);

/** What rises over its head when it has made up its mind, or something came true; and what it dreams of. */
export const SIGNS = ["heart", "eye", "window", "spark", "moon", "note"] as const;
export type Sign = (typeof SIGNS)[number];
export const isSign = (it: unknown): it is Sign => typeof it === "string" && (SIGNS as readonly string[]).includes(it);
/** The sign of each aim. */
export const SIGN_OF: Record<Aim, Sign> = { company: "heart", watch: "eye", explore: "window", play: "spark", rest: "moon", own: "note" };

/** What was chosen: what it is about, for how many minutes, and the small thing it begins with ("none": the aim's own). */
export interface Chosen {
  aim: Aim;
  minutes: number;
  act: Act;
}

/** What it has become: the small thing it likes best, its hour of the day (0 to 24), and how playful and how close it is, 1 in the middle. */
export interface AimSelf {
  favourite: string | null;
  hour: number | null;
  play: 0 | 1 | 2;
  close: 0 | 1 | 2;
}
/** As it is before it has become anything. */
export const MIDDLE: AimSelf = { favourite: null, hour: null, play: 1, close: 1 };

const isStep = (it: unknown): it is 0 | 1 | 2 => it === 0 || it === 1 || it === 2;
/** Whether something that was kept is a self: what another window or an earlier run wrote is not believed blindly. */
export function isSelf(it: unknown): it is AimSelf {
  if (typeof it !== "object" || it === null) return false;
  const s = it as Record<string, unknown>;
  const favourite = s.favourite === null || (typeof s.favourite === "string" && s.favourite.length > 0 && s.favourite.length <= 32);
  const hour = s.hour === null || (typeof s.hour === "number" && s.hour >= 0 && s.hour < 24);
  return favourite && hour && isStep(s.play) && isStep(s.close);
}

/** What `choose` looks at. */
export interface AimSees {
  /** The moment (ms since 1970), and the hour of the day, 0 to 24. */
  now: number;
  hour: number;
  /** By how many hours its day is later than everybody's (`dayOf` in temper.ts). */
  day: number;
  /** How it is. */
  reading: Reading;
  /** Agents have been at work within the last minutes. */
  works: boolean;
  /** How far it may go (`Settings.buddyRoam`). */
  roam: "still" | "near" | "far";
  /** What it has been about of late, the oldest first and the one that held last at the end. */
  last: readonly { aim: Aim; from: number }[];
  self: AimSelf;
}

/** How long each lasts when the rules choose, in minutes: at least, and at most. */
export const MINUTES: Record<Aim, readonly [number, number]> = {
  company: [20, 40], watch: [10, 30], explore: [10, 20], play: [5, 10], rest: [20, 60], own: [15, 30],
};
/** Out of sorts it keeps to itself for so many minutes, and no longer: it holds nothing against anybody. */
const SORE_MINUTES = 10;
/** A look around and a game don't come again sooner than this after the last one began. */
const AGAIN_MS = 40 * 60_000;

const ROUGH: readonly Feeling[] = ["throw", "drop", "shake"];
/** A hand or a word that was kind, and is still felt. */
const KIND: readonly Feeling[] = ["stroke", "tickle", "catch", "kind", "praise", "laugh", "thanks", "greeting", "talk", "name", "fed", "setdown", "seat"];
const feels = (r: Reading, whats: readonly Feeling[]): boolean => r.lately.some(({ what }) => whats.includes(what));
const worn = (r: Reading): boolean => r.mood === "sleepy" || r.mood === "tired";
const sore = (r: Reading): boolean => r.mood === "sulky" || r.mood === "shaken";
/** Night for everybody and for it: an owl is up at two in the morning, and nobody is sent to bed at two in the afternoon. */
const night = (sees: AimSees): boolean => isNight(sees.hour) && isNight(sees.hour - sees.day);

/** Whether it may be about that as things stand: for the rules, and for what a thought is offered. */
export function mayAim(aim: Aim, sees: AimSees): boolean {
  const { reading: r, roam } = sees;
  const fresh = roam !== "still" && !night(sees) && !worn(r) && !sore(r) && !feels(r, ROUGH);
  switch (aim) {
    case "watch": return sees.works;
    case "explore": return fresh && r.energy >= 0.5;
    // A game is played with somebody: only after a hand or a word that was kind.
    case "play": return fresh && sees.self.play > 0 && r.energy >= 0.6 && feels(r, KIND);
    default: return true;
  }
}

/**
 * What it is about next, where nobody else chose: by how it is, what goes on and what it has become. Never what
 * it was about the last two times, and what may not be is never chosen. `rnd`: numbers from 0 to 1.
 */
export function choose(sees: AimSees, rnd: () => number): Chosen {
  const { reading: r, self, last, now } = sees;
  const w: Record<Aim, number> = { company: 0, watch: 0, explore: 0, play: 0, rest: 0, own: 0 };
  if (sore(r)) {
    [w.own, w.rest] = [0.6, 0.4];
  } else if (worn(r) || night(sees)) {
    [w.rest, w.company] = [0.7, 0.3];
  } else {
    if (r.mood === "lonely") {
      // Nobody has been there for long: it rests, and doesn't pine.
      [w.rest, w.company, w.own] = [0.5, 0.3, 0.2];
    } else {
      [w.company, w.own, w.explore] = [0.6 + 0.15 * (self.close - 1), 0.25 - 0.1 * (self.close - 1), 0.15];
      if (r.mood === "bored" || r.mood === "curious") w.explore += 0.5;
      if (r.mood === "playful") w.play = 0.5;
      if (self.play === 2) w.play += 0.25;
    }
    // Half the time, while there is work to look at, also for one nobody has had a hand for since it began; one that
    // keeps its distance looks on from where it is.
    if (sees.works && self.close >= 1) w.watch = w.company + w.own + w.explore + w.play + w.rest;
  }
  for (const aim of AIMS) if (!mayAim(aim, sees)) w[aim] = 0;
  const [before, lately] = last.slice(-2);
  if (lately !== undefined && before.aim === lately.aim) w[lately.aim] = 0;
  for (const aim of ["play", "explore"] as const) if (last.some((was) => was.aim === aim && now - was.from < AGAIN_MS)) w[aim] = 0;
  // Company, rest and its own things may always be, and at most one of them was taken away.
  if (!AIMS.some((aim) => w[aim] > 0)) w[lately?.aim === "company" ? "own" : "company"] = 1;
  let at = rnd() * AIMS.reduce((sum, aim) => sum + w[aim], 0);
  const aim = AIMS.find((one) => (at -= w[one]) < 0) ?? AIMS.filter((one) => w[one] > 0).pop()!;
  const [least, most] = MINUTES[aim];
  return { aim, minutes: sore(r) ? SORE_MINUTES : Math.round(least + rnd() * (most - least)), act: "none" };
}

// ── What each of them does to the body ───────────────────────────────────────

/** How it may set out (`OUTINGS` in src/buddy/outings.ts). */
export type Going = "walk" | "run" | "hop" | "sneak" | "peek";
/** Where an outing heads: to its user's side, half of that way, there and off again as in a game, to where the agents work, away from the pointer, or home (`TO` in stroll.rs). */
export type Heads = "you" | "halfway" | "about" | "work" | "away" | "home";

/** What an aim makes of its outings: how many times as long it waits before one (Infinity: it stays), how many times as often each kind comes, and where they head. */
export interface Tilt {
  wait: number;
  outings: Readonly<Partial<Record<Going, number>>>;
  to: Heads | null;
}

/** Where its eyes rest between two looks: on its user, on where the agents work, off to the side its user is not on. */
export type Rests = "you" | "work" | "away";

/** What it makes of how the mascot stands there (owl.ts). */
export interface Lean {
  /** Added to how much its eyes want to know (gaze.ts). */
  keen: number;
  /** So much at least it keeps its eyes off the pointer, 0 to 1. */
  shy: number;
  /** How many times as often a small thing comes, by its name; "own" for those only its kind has. */
  small: Readonly<Record<string, number>>;
  /** How many times as often what suits sleepy hours comes, and what suits lively ones. */
  sleepy: number;
  lively: number;
  /** How many times as long it rests between two numbers; Infinity: it does none. */
  rests: number;
  /**
   * How it carries itself: how many times as far open its eyes are (less than 1: heavy lids), how far its head hangs
   * (in hundredths of its width; less than none: it holds it up), and how far up its ears are (added, of −1 to 1).
   */
  lids: number;
  head: number;
  ears: number;
  /** Where its eyes rest; null: ahead, as ever. */
  looks: Rests | null;
}

/**
 * What it makes of its sleep: how many times the calm minutes before it nods off, as long a nap, and as long up after
 * one. After two calm minutes it sleeps, whatever it is about (the page keeps to that): an aim only has it nod off
 * sooner, never later.
 */
export interface Sleeps {
  doze: number;
  nap: number;
  up: number;
}

/** One beat of an act: a look somewhere, a small thing or a number by its name ("own": the first that only its kind has, "trick": its number), a joy, or setting out. */
export type Beat = { look: Rests } | { act: string } | { emote: "happy" } | { go: Heads };

/** All an aim does to the body, and the acts it begins and ends with. */
export interface Body {
  tilt: Tilt;
  lean: Lean;
  sleeps: Sleeps;
  first: readonly Beat[];
  last: readonly Beat[];
}

const PLAIN: Lean = { keen: 0, shy: 0, small: {}, sleepy: 1, lively: 1, rests: 1, lids: 1, head: 0, ears: 0, looks: null };
const AS_EVER: Sleeps = { doze: 1, nap: 1, up: 1 };

const BODIES: Record<Aim, Body> = {
  // Turned to its user, and on its user's side of where it lives.
  company: {
    tilt: { wait: 1.6, outings: { sneak: 1.3, hop: 0.3, run: 0, peek: 0.3 }, to: "you" },
    lean: { ...PLAIN, keen: 0.2, small: { nod: 2, glance: 1.5 }, rests: 1.5, ears: 0.12, looks: "you" },
    sleeps: { ...AS_EVER, up: 1.5 },
    first: [{ look: "you" }, { act: "nod" }],
    last: [],
  },
  // Where the agents work, and its eyes on that: it goes there once and stays.
  watch: {
    tilt: { wait: Infinity, outings: {}, to: "work" },
    lean: { ...PLAIN, keen: 0.3, small: { glance: 2, tilt: 2, ear: 2 }, lively: 0.3, rests: Infinity, head: -1, ears: 0.3, looks: "work" },
    sleeps: AS_EVER,
    first: [{ look: "work" }, { go: "work" }],
    last: [{ act: "stretch" }, { go: "home" }],
  },
  // On its way, more often than not.
  explore: {
    tilt: { wait: 0.6, outings: { sneak: 1.5, peek: 2, run: 0.6 }, to: null },
    lean: { ...PLAIN, keen: 0.3, small: { around: 3, twice: 2 }, head: -0.6, ears: 0.2 },
    sleeps: AS_EVER,
    first: [{ act: "around" }],
    last: [{ go: "home" }, { act: "sigh" }],
  },
  // Up and about, beside its user.
  play: {
    tilt: { wait: 0.7, outings: { hop: 3, run: 2, walk: 0.6 }, to: "about" },
    lean: { ...PLAIN, small: { hop: 2, wiggle: 2 }, lively: 1.5, rests: 0.6, head: -1.2, ears: 0.4, looks: "you" },
    sleeps: AS_EVER,
    first: [{ act: "hop" }, { emote: "happy" }],
    last: [{ act: "settle" }],
  },
  // At home, and asleep before long.
  rest: {
    tilt: { wait: Infinity, outings: {}, to: "home" },
    lean: { ...PLAIN, small: { yawn: 2, sigh: 2 }, sleepy: 3, lively: 0.2, rests: Infinity, lids: 0.74, head: 2, ears: -0.3 },
    sleeps: { doze: 1 / 3, nap: 2, up: 0.5 },
    first: [{ go: "home" }, { act: "yawn" }],
    last: [{ act: "stretch" }],
  },
  // A step away, its eyes on its own things.
  own: {
    tilt: { wait: 1.3, outings: { hop: 0.5, run: 0.3 }, to: "away" },
    lean: { ...PLAIN, shy: 0.6, small: { own: 2, glance: 0.5 }, lids: 0.93, head: 0.8, ears: -0.1, looks: "away" },
    sleeps: AS_EVER,
    first: [{ look: "away" }, { act: "own" }],
    last: [{ look: "you" }],
  },
};

/** No aim at all: the mascot as it was before it was about anything. */
export const NO_BODY: Body = { tilt: { wait: 1, outings: {}, to: null }, lean: PLAIN, sleeps: AS_EVER, first: [], last: [] };

/** Between two numbers it never rests less than this, in seconds, whatever it is about (`RESTS` in src/core/lively.ts). */
export const RESTS_LEAST = 12;

/**
 * What `aim` does to the body of one that has become `self`: its favourite comes three times as often, one that
 * keeps its distance stays where it lives and one that is close goes all the way, and how playful it is shows in
 * what suits lively hours.
 */
export function bodyOf(aim: Aim, self: AimSelf = MIDDLE): Body {
  const body = BODIES[aim];
  const small = { ...body.lean.small };
  if (self.favourite !== null) small[self.favourite] = 3 * (small[self.favourite] ?? 1);
  const lively = body.lean.lively * (aim === "rest" ? 1 : [0.7, 1, 1.3][self.play]);
  const near = body.tilt.to === "you" && aim === "company";
  const to = near ? ([null, "halfway", "you"] as const)[self.close] : body.tilt.to;
  return { ...body, tilt: { ...body.tilt, to }, lean: { ...body.lean, small, lively } };
}

/** Whether `act` fits `aim` where it may go as far as `roam`: nothing that hops about where it is to be calm, or about to sleep. */
export function mayAct(act: Act, aim: Aim, roam: AimSees["roam"]): boolean {
  if (act === "hop" || act === "wiggle" || act === "trick") return roam !== "still" && (aim === "play" || aim === "explore" || aim === "company");
  return true;
}

/**
 * The beats `chosen` begins with: the aim's own, with the small thing that was chosen in place of its own. Where
 * the mascot is to be calm (`roam` still) it only looks.
 */
export function firstOf(chosen: Chosen, self: AimSelf, roam: AimSees["roam"]): Beat[] {
  const beats = [...bodyOf(chosen.aim, self).first];
  if (chosen.act !== "none" && mayAct(chosen.act, chosen.aim, roam)) {
    const beat: Beat = chosen.act === "look" ? { look: "you" } : { act: chosen.act };
    const own = beats.findIndex((one) => "act" in one || "emote" in one);
    if (own >= 0) beats.splice(own, beats.length - own, beat);
    else beats.push(beat);
  }
  return roam === "still" ? beats.filter((beat) => "look" in beat) : beats;
}

/** The beats it ends `aim` with. */
export function lastOf(aim: Aim, self: AimSelf, roam: AimSees["roam"]): Beat[] {
  const beats = [...bodyOf(aim, self).last];
  return roam === "still" ? beats.filter((beat) => "look" in beat) : beats;
}
