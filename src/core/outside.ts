// What the forecast means for the times somebody is outside: on the way home, on a run, with the dog.
// Pure, so a test can say why.

import { clockOf, fallsIn, HOUR, MAYBE, MINUTE, ticks, timeOf, type IslandWeather, type WeatherHour } from "./forecast";

/** What people go out for (widgets/weather.rs OUTINGS); the name of each is a text of its own. */
export const OUTINGS = ["work", "home", "school", "run", "walk", "dog", "bike"] as const;
export type OutingKind = (typeof OUTINGS)[number];

/** How many times, and how many other places, the card takes (widgets/weather.rs MOST). */
export const MOST = 4;

export interface Outing {
  kind: OutingKind;
  /** 1 Monday … 7 Sunday */
  days: number[];
  /** "18:00" */
  from: string;
  minutes: number;
}

export type Matter = "storm" | "snow" | "ice" | "rain" | "maybe" | "wind" | "hot" | "cold" | "sun" | "fine";
export interface Told {
  matter: Matter;
  /** What the text wants: a chance, a speed, degrees or the UV index. */
  n: number;
}

/** By bike a wind matters earlier. */
const GUST: Record<OutingKind, number> = { work: 65, home: 65, school: 65, run: 50, walk: 60, dog: 60, bike: 45 };

/** What it is like outside from `from` (`ticks`) for so many minutes; null where the forecast doesn't reach. */
export function outside(hours: readonly WeatherHour[], from: number, minutes: number, kind: OutingKind = "walk"): Told | null {
  const to = from + minutes * MINUTE;
  // Rain, wind and sun: every hour that ends after we go out and begins before we are back.
  const during = hours.filter((h) => ticks(h.at) + HOUR > from && ticks(h.at) < to);
  // Warm or cold: the full hour nearest to the middle of it.
  const middle = (from + to) / 2;
  const far = (h: WeatherHour) => Math.abs(ticks(h.at) - middle);
  const now = hours.reduce<WeatherHour | null>((best, h) => (!best || far(h) < far(best) ? h : best), null);
  if (!during.length || !now || far(now) > 1.5 * HOUR) return null;
  // The full hours on both sides of it: ice counts with the coldest.
  const around = [now, ...hours.filter((h) => ticks(h.at) >= from - 45 * MINUTE && ticks(h.at) <= to + 45 * MINUTE)];
  const most = (of: (h: WeatherHour) => number, all: readonly WeatherHour[] = during) => Math.max(...all.map(of));
  const coldest = -most((h) => -h.temperature, around);
  const chance = most((h) => h.chance);
  const told = (matter: Matter, n = 0): Told => ({ matter, n: Math.round(n) });
  const wet = during.map(fallsIn);
  if (wet.includes("storm")) return told("storm", chance);
  if (wet.includes("snow")) return told("snow", chance);
  // Freezing rain, or water from the last hours on ground that froze since.
  const before = hours.filter((h) => ticks(h.at) < from && ticks(h.at) >= from - 8 * HOUR);
  if ((wet.includes("rain") && coldest <= 0.5) || (coldest <= 0 && before.some((h) => h.rain >= 0.2))) return told("ice", coldest);
  if (wet.includes("rain")) return told("rain", chance);
  if (most((h) => h.gust) >= GUST[kind]) return told("wind", most((h) => h.gust));
  if (chance >= MAYBE) return told("maybe", chance);
  if (most((h) => h.feelsLike, around) >= 33) return told("hot", most((h) => h.feelsLike, around));
  if (-most((h) => -h.feelsLike, around) <= -5) return told("cold", -most((h) => -h.feelsLike, around));
  if (most((h) => h.uv) >= 6) return told("sun", most((h) => h.uv));
  return told("fine", now.temperature);
}

export interface Next extends Told {
  kind: OutingKind;
  /** "18:00" */
  time: string;
  /** Minutes from now; below 0 while one is on the way. */
  in: number;
}

/** The next turn of each of the user's times, until this time tomorrow, with what awaits them. */
export function outings(w: Pick<IslandWeather, "clock" | "ahead" | "past">, mine: readonly Outing[]): Next[] {
  if (!mine.length) return [];
  const now = ticks(w.clock);
  const hours = [...w.past, ...w.ahead];
  const next: Next[] = [];
  for (const { kind, days, from, minutes } of mine) {
    for (const day of [0, 1]) {
      const date = clockOf(now + day * 24 * HOUR).slice(0, 10);
      const at = ticks(`${date}T${from}`);
      // Until it is halfway over it still concerns whoever is late.
      if (at + (minutes / 2) * MINUTE < now || at >= now + 24 * HOUR || !days.includes(new Date(at).getUTCDay() || 7)) continue;
      const told = outside(hours, at, minutes, kind);
      if (told) next.push({ ...told, kind, time: from, in: Math.round((at - now) / MINUTE) });
      break;
    }
  }
  return next.sort((a, b) => a.in - b.in);
}

/** What awaits one of the user's times on that day ("2026-12-26"); null on a day it isn't for. */
export function outingOn(w: Pick<IslandWeather, "ahead" | "past">, { kind, days, from, minutes }: Outing, date: string): Told | null {
  const at = ticks(`${date}T${from}`);
  return days.includes(new Date(at).getUTCDay() || 7) ? outside([...w.past, ...w.ahead], at, minutes, kind) : null;
}

/** Degrees (°C) warmer than yesterday at this hour, or colder, below 0; 0 while it isn't worth a word. */
export function sinceYesterday(w: Pick<IslandWeather, "ahead" | "past">): number {
  const today = w.ahead[0];
  const yesterday = today && w.past.find((h) => ticks(h.at) === ticks(today.at) - 24 * HOUR);
  const by = yesterday ? Math.round(today.temperature - yesterday.temperature) : 0;
  return Math.abs(by) >= 6 ? by : 0;
}

/** When it is best to be outside for an hour on that day ("2026-12-23"), by daylight; null when no hour is good. */
export function bestTime(w: Pick<IslandWeather, "ahead">, date: string): string | null {
  let best: { at: string; cost: number } | null = null;
  for (const h of w.ahead) {
    if (!h.isDay || !h.at.startsWith(date)) continue;
    const told = outside(w.ahead, ticks(h.at), 60);
    if (!told || ["storm", "snow", "ice", "rain", "wind"].includes(told.matter)) continue;
    const over = (n: number, from: number) => Math.max(0, n - from);
    const cost = Math.abs(h.feelsLike - 17) + over(h.chance, 15) / 5 + over(h.gust, 20) / 10 + over(h.uv, 5) * 2;
    if (!best || cost < best.cost - 0.5) best = { at: timeOf(h.at), cost };
  }
  return best?.at ?? null;
}
