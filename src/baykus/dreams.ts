// It dreams of its day. Asleep, now and then a small cloud stands where its z's are, with one sign in it of
// something that happened to it since it got up: a heart for a hand that was kind, a window for one it sat on, a
// note for a song, an eye for work it looked on at, a spark for a game, a moon for a good rest. What it remembers
// is shown, in no language.
//
// What is kept for that is a number for each of the six signs and the day they belong to: nothing of what was said
// or done, and nothing about anybody. Its day begins at five in the morning: what it dreams of at two is the evening.
//
// Nothing here draws, keeps time or stores anything: whoever asks says what time it is and brings the dice.

import { SIGNS, SIGN_OF, type Aim, type Sign } from "./aim";
import type { Feeling, Felt } from "./temper";

/** A day of it: which one (20261227), the last moment (ms) of what its temper told that is in it, and how much of each sign there is, in the order of `SIGNS`. */
export interface Days {
  v: 1;
  day: number;
  at: number;
  seen: number[];
}

/** What a thing that happened to it leaves behind, and how much of it. */
const LEAVES: Partial<Record<Feeling, readonly [Sign, number]>> = {
  stroke: ["heart", 1], kind: ["heart", 1.5], praise: ["heart", 1.5], thanks: ["heart", 1], fed: ["heart", 1], greeting: ["heart", 0.5],
  tickle: ["spark", 1], laugh: ["spark", 1], catch: ["spark", 1.5], seat: ["window", 3], song: ["note", 2], done: ["eye", 0.5],
};
/** What it was about leaves its sign once it has held for so many minutes, and no more of it than this however long it held. */
const HELD_MIN = 5;
const MOST_OF_ONE = 3;
/** No sign counts for more than this: one thing that happened all day doesn't fill every dream. */
const MOST = 12;
/** Its day begins so many hours after midnight. */
const BEGINS_H = 5;

/** The day `now` belongs to, as a number that grows: 20261227. */
export function dreamDay(now: number): number {
  const d = new Date(now - BEGINS_H * 3_600_000);
  return d.getFullYear() * 10_000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** A day on which nothing has happened yet. */
export function fresh(now: number): Days {
  return { v: 1, day: dreamDay(now), at: now, seen: SIGNS.map(() => 0) };
}

/** Whether something that was kept is such a day: what an earlier run wrote is not believed blindly. */
export function isDays(it: unknown): it is Days {
  if (typeof it !== "object" || it === null) return false;
  const d = it as Partial<Days>;
  return d.v === 1 && Number.isInteger(d.day) && Number.isFinite(d.at) && Array.isArray(d.seen) && d.seen.length === SIGNS.length &&
    d.seen.every((much) => Number.isFinite(much) && much >= 0 && much <= MOST);
}

/** The day as it is at `now`: the same one, or a new one with nothing in it. */
function today(days: Days, now: number): Days {
  return days.day === dreamDay(now) ? days : fresh(now);
}

function with_(days: Days, sign: Sign, much: number): Days {
  const seen = days.seen.map((was, i) => (SIGNS[i] === sign ? Math.min(MOST, was + much) : was));
  return { ...days, seen };
}

/** Takes in what has happened to it since it last looked: `felt` is what its temper has kept, the oldest first. */
export function remembers(days: Days, felt: readonly Felt[], now: number): Days {
  let next = today(days, now);
  for (const { what, at, much } of felt) {
    const leaves = LEAVES[what];
    if (at <= next.at || at > now) continue;
    next = { ...(leaves ? with_(next, leaves[0], leaves[1] * Math.min(1.5, Math.max(0, much))) : next), at };
  }
  return next;
}

/** It was about `aim` for so many `minutes`: that leaves its sign, if it was for long enough to be worth a dream. */
export function was(days: Days, aim: Aim, minutes: number, now: number): Days {
  const next = today(days, now);
  return minutes >= HELD_MIN ? with_(next, SIGN_OF[aim], Math.min(MOST_OF_ONE, minutes / 10)) : next;
}

/** Something happened that leaves `sign` in its day: it sat on a window, a song began. */
export function saw(days: Days, sign: Sign, much: number, now: number): Days {
  return with_(today(days, now), sign, Math.max(0, much));
}

/**
 * What it dreams of at `now`: one of the signs of its day, more often what there was more of, and not what it
 * dreamt of last where there is anything else. Null: nothing has happened to it today. `rnd`: numbers from 0 to 1.
 */
export function dreamOf(days: Days, now: number, rnd: () => number, last: Sign | null = null): Sign | null {
  const { seen } = today(days, now);
  let open = SIGNS.filter((sign, i) => seen[i] >= 0.5 && sign !== last);
  if (!open.length) open = SIGNS.filter((_, i) => seen[i] >= 0.5);
  if (!open.length) return null;
  // The root of it: a day of nothing but strokes still has room for the one window.
  const weigh = (sign: Sign): number => Math.sqrt(seen[SIGNS.indexOf(sign)]);
  let at = rnd() * open.reduce((sum, sign) => sum + weigh(sign), 0);
  return open.find((sign) => (at -= weigh(sign)) < 0) ?? open[open.length - 1];
}
