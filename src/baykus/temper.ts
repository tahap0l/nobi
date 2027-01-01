// How the mascot is, over minutes: how much energy it has, how curious it is, how close it feels to its user, and
// what happened to it of late. Touch, words and the day write to it; the body reads it (owl.ts: how it stands, how
// fast it is, what it chooses), and so do its words ("I am sleepy").
//
// Time alone never takes it further from its user than the middle: nobody is punished for having been away.
//
// Nothing here draws, keeps a clock or stores anything: whoever calls says what time it is, so the same things
// at the same times always come to the same temper, in a test as in a window. `temper-link.ts` keeps one temper
// the same in every window.

import type { MascotTheme } from "../core/mascot-theme";

/** Everything that can happen to it. */
export const FEELINGS = [
  // Touch; "seat": its user has put it on a window.
  "stroke", "tickle", "poke", "lift", "hold", "setdown", "seat", "drop", "throw", "catch", "shake",
  // Company: the pointer came by, its bubble was opened and somebody typed or spoke, and they went.
  "near", "talk", "left",
  // Words; "shush": be quiet, not now. An order, and no unkindness.
  "kind", "harsh", "thanks", "greeting", "farewell", "laugh", "asked", "praise", "name", "shush",
  // The day: a minute of the agents' work, a task that ended, an error, a dangerous request, an answer to one, a new song, a file it was given.
  "work", "done", "error", "danger", "approved", "denied", "song", "fed",
  // Itself.
  "sleep", "wake", "play", "walk", "yawn", "startle",
] as const;
export type Feeling = (typeof FEELINGS)[number];

/** The one word for how it is. They are tried in this order: one that was just thrown is shaken however fresh it is. */
export const MOODS = ["shaken", "sulky", "sleepy", "tired", "fond", "lonely", "bored", "playful", "curious", "content", "calm"] as const;
export type Mood = (typeof MOODS)[number];

export type Want = "sleep" | "play" | "company" | "quiet";

/** Something that happened to it: what, when (ms), and how strongly (0 to 2). */
export interface Felt {
  what: Feeling;
  at: number;
  much: number;
}

/** What is kept of it, and passed from one window to another: numbers and times, no words. */
export interface TemperState {
  v: 1;
  /** When the three numbers were last brought up to date (ms since 1970). */
  at: number;
  energy: number;
  curiosity: number;
  closeness: number;
  /** What it sulks about, 0 to 1: it goes by itself in minutes, and at once with a stroke or a kind word. */
  hurt: number;
  /** It sleeps, and since when it does, or is awake. */
  asleep: boolean;
  since: number;
  /** When anybody was last there (touch, a word, the pointer near), and when anything at all last happened. */
  met: number;
  stirred: number;
  /** The last things that happened to it, oldest first. */
  felt: Felt[];
  /** What it last did of its own accord, and when. */
  did: [what: string, at: number] | null;
  /** By how many hours its day is later than everybody's (`DAY_OF`): an owl's begins in the evening. */
  day?: number;
}

export interface Reading {
  /** 0 worn out to 1 fresh; 0 keeps to itself to 1 wants to know; 0 distant to 1 close. */
  energy: number;
  curiosity: number;
  closeness: number;
  mood: Mood;
  wants: Want | null;
  /** What happened to it of late and is still felt, newest first. */
  lately: readonly { what: Feeling; ago: number; felt: number }[];
  /** What it last did of its own accord, by its name in `OwlEngine.repertoire`, and how many seconds ago. */
  did: { what: string; ago: number } | null;
  /** Seconds since anybody touched it, spoke to it or came near. */
  alone: number;
  /** It sleeps; and for how many seconds it has been asleep, or awake. */
  asleep: boolean;
  since: number;
}

/** What a feeling adds to energy, curiosity and closeness, what it adds to (or takes from) what it sulks about, and for how many seconds it is remembered. */
type Effect = readonly [energy: number, curiosity: number, closeness: number, hurt: number, kept: number];

const EFFECTS: Record<Feeling, Effect> = {
  stroke: [0.005, 0, 0.05, -0.5, 240],
  tickle: [0.03, 0.03, 0.04, -0.25, 120],
  poke: [0, 0.02, -0.03, 0.12, 60],
  lift: [0.02, 0.04, 0, 0, 60],
  hold: [0, 0.01, 0.02, -0.05, 90],
  setdown: [0, 0, 0.04, -0.2, 180],
  seat: [0.01, 0.05, 0.05, -0.2, 300],
  drop: [-0.02, 0, -0.06, 0.4, 240],
  throw: [-0.05, 0.02, -0.1, 0.55, 300],
  catch: [0.02, 0.03, 0.05, -0.3, 120],
  shake: [-0.04, 0, -0.08, 0.45, 240],
  near: [0, 0.03, 0.004, 0, 30],
  talk: [0.02, 0.06, 0.03, -0.1, 120],
  left: [0, -0.02, 0, 0, 30],
  kind: [0.02, 0, 0.1, -0.7, 600],
  harsh: [-0.03, -0.03, -0.12, 0.6, 600],
  thanks: [0.01, 0, 0.06, -0.4, 300],
  greeting: [0.03, 0.03, 0.04, -0.2, 120],
  farewell: [0, -0.02, 0.01, 0, 120],
  laugh: [0.04, 0.03, 0.05, -0.3, 180],
  asked: [0.01, 0.06, 0.02, 0, 120],
  praise: [0.03, 0, 0.09, -0.6, 600],
  name: [0.01, 0.03, 0.04, -0.2, 120],
  shush: [0, -0.2, 0, 0, 600],
  work: [-0.003, 0, 0, 0, 0],
  done: [0.03, 0.03, 0, 0, 120],
  error: [-0.01, 0.02, 0, 0, 120],
  danger: [0.04, 0.05, 0, 0, 120],
  approved: [0.01, 0, 0.01, 0, 60],
  denied: [0, 0, 0, 0, 60],
  song: [0.04, 0.05, 0, 0, 120],
  fed: [0.03, 0.05, 0.06, -0.3, 300],
  sleep: [0, 0, 0, 0, 0],
  wake: [0, 0.02, 0, 0, 0],
  play: [-0.03, -0.02, 0, 0, 60],
  walk: [-0.01, 0.01, 0, 0, 0],
  yawn: [0, 0, 0, 0, 30],
  startle: [0.05, 0.04, -0.01, 0, 45],
};

/** Somebody was there: a hand, a word, the pointer. */
const COMPANY: ReadonlySet<Feeling> = new Set<Feeling>([
  "stroke", "tickle", "poke", "lift", "hold", "setdown", "seat", "drop", "throw", "catch", "shake", "near", "talk",
  "kind", "harsh", "thanks", "greeting", "laugh", "asked", "praise", "name", "shush", "fed",
]);
/** What leaves it shaken for a moment, and what it is fond after. */
const ROUGH: readonly Feeling[] = ["throw", "drop", "shake"];
const GENTLE: readonly Feeling[] = ["stroke", "kind", "praise", "thanks", "tickle", "catch", "setdown", "seat", "fed"];
const FUN: readonly Feeling[] = ["tickle", "laugh", "catch", "song"];

/** So many of the last things that happened are kept. */
const KEPT = 8;
/** The same thing twice within this long (ms) is one thing: two windows may both say it. */
const ONCE_MS = 900;
/** Shaken for so long after it was thrown as hard as usual (s). */
const SHAKEN_S = 40;
/** It sulks while what hurt is more than this. */
const SULKS = 0.35;
/** Seconds in which each number goes most of the way back to where it rests: awake and asleep for energy. */
const BACK = { energy: 50 * 60, asleep: 20 * 60, curiosity: 6 * 60, closeness: 70 * 60, hurt: 150 } as const;
/** Nothing has happened for so long (s) that it begins to look for something, and so long that it is bored; nobody for so long that it is lonely. */
const QUIET_S = 180;
const BORED_S = 360;
const LONELY_S = 25 * 60;
/** Away for longer than this (s) it has slept through: nobody told it, the window was closed. */
const GONE_S = 20 * 60;

/** Whoever it lives with has sat there without a pause for so many minutes that it begins to show on it, and for so many that it can hardly stand. */
const SITS = [55, 150] as const;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** How fresh it is by itself at an hour of the day (0 to 24): up in the morning, a dip after noon, down late at night. */
export function dayEnergy(hour: number): number {
  const at: readonly (readonly [number, number])[] = [
    [0, 0.3], [3, 0.24], [6, 0.4], [8, 0.68], [10, 0.86], [12, 0.8], [14, 0.66], [16, 0.72], [19, 0.62], [21, 0.5], [23, 0.36], [24, 0.3],
  ];
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < at.length; i++) {
    if (h <= at[i][0]) {
      const [h0, e0] = at[i - 1];
      const [h1, e1] = at[i];
      return e0 + ((h - h0) / (h1 - h0)) * (e1 - e0);
    }
  }
  return 0.3;
}

export const isNight = (hour: number): boolean => {
  const h = ((hour % 24) + 24) % 24;
  return h >= 23 || h < 6;
};

/**
 * By how many hours each one's day is later than everybody's: the owl, the ghost and the lantern are of the night,
 * the canary is up before anybody. Whoever is not here keeps the hours people keep.
 */
export const DAY_OF: Partial<Record<MascotTheme, number>> = {
  owl: 11, ghost: 12, lantern: 10, cloud: 9, octopus: 9, wolf: 8, fox: 6, dragon: 5, mushroom: 5, vancat: 4, lion: 2, panda: 1,
  canary: -3, kangal: -2, hawk: -1, eagle: -1,
  // Those who came last: the stag is about at dawn, the stork is up with the sun, the tortoise needs the day to get warm, embers glow late.
  stag: -1, stork: -2, squirrel: -2, tortoise: 1, phoenix: 4,
  // The lokum comes out with the coffee after dinner.
  lokum: 2,
  // The balloon is filled in the dark and flies at first light.
  balloon: -3,
  // The simit has been on the cart since four in the morning.
  simit: -3,
  // The hedgehog is up when the garden is dark.
  hedgehog: 9,
  // The seal sleeps late in its cove.
  seal: 2,
  // The bee is out with the first sun.
  bee: -2,
};

export const dayOf = (theme: MascotTheme): number => DAY_OF[theme] ?? 0;

/**
 * How fresh one whose day is `later` by so many hours is at `hour`. Its own hours are added to everybody's, not
 * taken from them: an owl is fresh at night, and by day it is up as well, a little less than the others.
 */
export function energyAt(hour: number, later = 0): number {
  return later === 0 ? dayEnergy(hour) : Math.max(dayEnergy(hour - later), 0.8 * dayEnergy(hour));
}

/** A temper as it is before anything has happened. */
export function fresh(now: number, hour: number): TemperState {
  return { v: 1, at: now, energy: dayEnergy(hour), curiosity: 0.5, closeness: 0.5, hurt: 0, asleep: false, since: now, met: now, stirred: now, felt: [], did: null };
}

/** Whether something that was kept is a temper: what another window or an earlier run wrote is not believed blindly. */
export function isTemper(it: unknown): it is TemperState {
  if (typeof it !== "object" || it === null) return false;
  const s = it as Record<string, unknown>;
  const numbers = ["at", "energy", "curiosity", "closeness", "hurt", "since", "met", "stirred"].every((k) => Number.isFinite(s[k]));
  if (s.v !== 1 || !numbers || typeof s.asleep !== "boolean" || !Array.isArray(s.felt) || s.felt.length > KEPT) return false;
  const known = (s.felt as unknown[]).every((f) => {
    const felt = f as Partial<Felt> | null;
    return !!felt && FEELINGS.includes(felt.what as Feeling) && Number.isFinite(felt.at) && Number.isFinite(felt.much);
  });
  const did = s.did;
  const done = did === null || (Array.isArray(did) && did.length === 2 && typeof did[0] === "string" && did[0].length <= 32 && Number.isFinite(did[1]));
  return known && done && (s.day === undefined || Number.isFinite(s.day));
}

export class Temper {
  private s: TemperState;
  private readonly watchers = new Set<(r: Reading) => void>();
  private told = "";
  /** How tired it is with somebody who has not got up for long, 0 to 1. Every window is told that by itself: it is not kept. */
  private sore = 0;
  /** Called with what it is after something has changed it here: for whoever keeps it. */
  onChange: ((state: TemperState) => void) | null = null;

  constructor(now: number = Date.now(), hour: number = new Date(now).getHours()) {
    this.s = fresh(now, hour);
  }

  /** What is to be kept of it. */
  get state(): TemperState {
    return { ...this.s, felt: this.s.felt.map((f) => ({ ...f })), did: this.s.did ? [this.s.did[0], this.s.did[1]] : null };
  }

  /** Takes on what another window, or an earlier run, has kept; whatever is no temper is passed over. */
  adopt(state: unknown): boolean {
    if (!isTemper(state)) return false;
    this.s = {
      v: 1, at: state.at, energy: clamp01(state.energy), curiosity: clamp01(state.curiosity), closeness: clamp01(state.closeness),
      hurt: clamp01(state.hurt), asleep: state.asleep, since: state.since, met: state.met, stirred: state.stirred,
      felt: state.felt.map((f) => ({ what: f.what, at: f.at, much: Math.max(0, Math.min(2, f.much)) })),
      did: state.did ? [state.did[0], state.did[1]] : null,
      day: Number.isFinite(state.day) ? Math.max(-12, Math.min(12, state.day as number)) : this.s.day,
    };
    return true;
  }

  /** Whose temper it is: by how many hours its day is later than everybody's (`dayOf`). */
  lives(later: number): void {
    if (!Number.isFinite(later) || (this.s.day ?? 0) === later) return;
    this.s.day = later;
    this.onChange?.(this.state);
  }

  /** Lets the time until `now` act on it. */
  private advance(now: number, hour: number): void {
    const s = this.s;
    const dt = (now - s.at) / 1000;
    if (!(dt > 0)) return;
    // Nobody said that it went to sleep, and it was away for long: it has slept.
    const slept = s.asleep || dt > GONE_S;
    const to = (tau: number) => 1 - Math.exp(-dt / tau);
    const awake = s.asleep ? 0 : (now - s.since) / 3_600_000;
    const rest = slept ? 0.95 : energyAt(hour, s.day ?? 0) - Math.min(0.25, 0.05 * awake) - 0.55 * this.sore;
    s.energy = clamp01(s.energy + (rest - s.energy) * to(slept ? BACK.asleep : BACK.energy));
    // Nothing happens: it begins to look for something, the more the fresher it is.
    const quiet = (now - s.stirred) / 1000;
    const seeks = slept ? 0 : 0.3 * clamp01((quiet - QUIET_S) / 600) * clamp01(s.energy * 1.6);
    s.curiosity = clamp01(s.curiosity + (0.5 + seeks - s.curiosity) * to(BACK.curiosity));
    // Back to the middle, from either side, and never past it: being away costs nothing.
    s.closeness = clamp01(s.closeness + (0.5 - s.closeness) * to(BACK.closeness));
    s.hurt = clamp01(s.hurt * Math.exp(-dt / BACK.hurt));
    if (!s.asleep && dt > GONE_S) {
      // It is up again as the window is: with a new day, as far as it knows.
      s.since = s.met = s.stirred = now;
    }
    s.at = now;
  }

  /** Something happens to it; `much`: how strongly, 0 to 2. */
  feel(what: Feeling, much = 1, now: number = Date.now(), hour: number = new Date(now).getHours()): void {
    const effect = EFFECTS[what];
    if (!effect || !(much > 0)) return;
    much = Math.min(2, much);
    const s = this.s;
    const last = s.felt.length ? s.felt[s.felt.length - 1] : null;
    // Said twice: once, as strongly as the stronger of the two.
    if (last && last.what === what && now - last.at < ONCE_MS && what !== "work") {
      if (much <= last.much) return;
      much -= last.much;
      last.much += much;
    } else if (effect[4] > 0) {
      s.felt.push({ what, at: now, much });
      if (s.felt.length > KEPT) s.felt.shift();
    }
    this.advance(now, hour);
    if (what === "sleep" || what === "wake") {
      const asleep = what === "sleep";
      if (asleep !== s.asleep) [s.asleep, s.since] = [asleep, now];
    } else if (s.asleep && COMPANY.has(what)) {
      // A hand or a word wakes it.
      [s.asleep, s.since] = [false, now];
    }
    const [energy, curiosity, closeness, hurt] = effect;
    s.energy = clamp01(s.energy + energy * much);
    s.curiosity = clamp01(s.curiosity + curiosity * much);
    s.closeness = clamp01(s.closeness + closeness * much);
    // What is gentle makes up for what hurt; what is rough hurts the more the closer it was.
    s.hurt = clamp01(s.hurt + (hurt > 0 ? hurt * much * (0.7 + 0.6 * s.closeness) : hurt * much));
    if (COMPANY.has(what)) s.met = now;
    if (what !== "work" && what !== "sleep") s.stirred = now;
    this.changed(now, hour);
  }

  /** Somebody has been at it for so many minutes without a pause: it gets tired with them, and is fresh when they come back from one. */
  sits(minutes: number, now: number = Date.now(), hour: number = new Date(now).getHours()): void {
    const was = this.sore;
    this.advance(now, hour);
    this.sore = clamp01((minutes - SITS[0]) / (SITS[1] - SITS[0]));
    if (this.sore > 0 || was < 0.15) return;
    // As fresh as the hour has it, and no fresher when two windows say so.
    this.s.energy = Math.max(this.s.energy, energyAt(hour, this.s.day ?? 0));
    this.s.since = this.s.stirred = now;
    this.changed(now, hour);
  }

  /** It has done something of its own accord: a small thing or a number, by its name; or a stroll, by its way. */
  did(what: string, now: number = Date.now(), hour: number = new Date(now).getHours()): void {
    if (!what || what.length > 32) return;
    this.advance(now, hour);
    this.s.did = [what, now];
    this.changed(now, hour);
  }

  /** How strongly something of `whats` is still felt, 0 to 1. */
  recalls(whats: Feeling | readonly Feeling[], now: number = Date.now()): number {
    const these = typeof whats === "string" ? [whats] : whats;
    let most = 0;
    for (const f of this.s.felt) if (these.includes(f.what)) most = Math.max(most, feltNow(f, now));
    return most;
  }

  /** How it is at `now`. */
  read(now: number = Date.now(), hour: number = new Date(now).getHours()): Reading {
    this.advance(now, hour);
    const s = this.s;
    const lately = s.felt
      .map((f) => ({ what: f.what, ago: Math.max(0, (now - f.at) / 1000), felt: feltNow(f, now) }))
      .filter((f) => f.felt > 0.05)
      .reverse();
    const mood = moodOf(s, now, hour - (s.day ?? 0));
    return {
      energy: s.energy, curiosity: s.curiosity, closeness: s.closeness, mood, wants: wantOf(mood), lately,
      did: s.did ? { what: s.did[0], ago: Math.max(0, (now - s.did[1]) / 1000) } : null,
      alone: Math.max(0, (now - s.met) / 1000), asleep: s.asleep, since: Math.max(0, (now - s.since) / 1000),
    };
  }

  /** Calls `then` whenever its mood or what it wants becomes another word. What it returns ends that. */
  watch(then: (r: Reading) => void): () => void {
    this.watchers.add(then);
    return () => void this.watchers.delete(then);
  }

  /** Looks whether its mood has become another by the time alone, and says so to whoever watches. */
  look(now: number = Date.now(), hour: number = new Date(now).getHours()): void {
    if (!this.watchers.size) return;
    const r = this.read(now, hour);
    const word = `${r.mood}/${r.wants ?? ""}`;
    if (word === this.told) return;
    this.told = word;
    for (const then of this.watchers) then(r);
  }

  private changed(now: number, hour: number): void {
    this.onChange?.(this.state);
    this.look(now, hour);
  }
}

/** How much of something that happened is still felt, 0 to 1: nearly nothing once it has been kept for as long as it is. */
function feltNow(f: Felt, now: number): number {
  const kept = EFFECTS[f.what][4];
  const age = (now - f.at) / 1000;
  if (kept <= 0 || age < 0) return 0;
  return clamp01(Math.min(1, f.much) * Math.exp((-3 * age) / kept));
}

function moodOf(s: TemperState, now: number, hour: number): Mood {
  const recalls = (whats: readonly Feeling[]): number => s.felt.reduce((most, f) => (whats.includes(f.what) ? Math.max(most, feltNow(f, now)) : most), 0);
  const rough = s.felt.some((f) => (ROUGH.includes(f.what) || f.what === "startle") && now - f.at < 1000 * SHAKEN_S * Math.min(1.5, f.much) * (f.what === "startle" ? 0.2 : 1));
  if (rough) return "shaken";
  if (s.hurt > SULKS) return "sulky";
  if (s.asleep || s.energy < 0.22 || (isNight(hour) && s.energy < 0.4)) return "sleepy";
  if (s.energy < 0.38) return "tired";
  if (s.closeness > 0.6 && recalls(GENTLE) > 0.35) return "fond";
  const awake = (now - s.since) / 1000;
  if (now - s.met > 1000 * LONELY_S && awake > LONELY_S) return "lonely";
  if (s.energy > 0.5 && now - s.stirred > 1000 * BORED_S) return "bored";
  if (s.energy > 0.7 && (s.curiosity > 0.58 || recalls(FUN) > 0.3)) return "playful";
  if (s.curiosity > 0.66) return "curious";
  if (s.closeness > 0.56) return "content";
  return "calm";
}

function wantOf(mood: Mood): Want | null {
  if (mood === "sleepy") return "sleep";
  if (mood === "bored" || mood === "playful") return "play";
  if (mood === "lonely") return "company";
  if (mood === "shaken" || mood === "sulky") return "quiet";
  return null;
}
