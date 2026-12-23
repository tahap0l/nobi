// What is worth saying about the weather in one line, out of the hours to come and the user's own times:
// "Rain at 18:00, take an umbrella", "Snow until 21:00", "6° colder than yesterday". Pure, so a test can
// say why.

import { clockOf, fallsIn, HOUR, ticks, timeOf, wetOf, type IslandWeather, type Wet, type WeatherHour } from "./forecast";
import { outings, sinceYesterday, type Matter, type Outing } from "./outside";

type Loud = "storm" | "snow" | "ice" | "rain" | "wind" | "hot";
/** A line: its text's key, after "w.wx.", and what stands in it. */
export interface Says {
  key: `${"soon" | "from" | "until" | "on" | "is" | "tomorrow"}.${Wet}` | `at.${Loud}` | "colder" | "warmer" | "frost" | "dry";
  time?: string;
  /** Until then; `time` is when it begins. */
  to?: string;
  /** Percent. */
  chance?: number;
  /** °C, and a difference of so many. */
  degrees?: number;
  by?: number;
  /** Worth a line where there is little room; that it stays dry is not. */
  news: boolean;
}

/** The running hour and the twelve after it. */
const HALF_DAY = 13;

const kindOf = (h: WeatherHour): Wet => wetOf(h.code) ?? (h.temperature <= 0.5 ? "snow" : "rain");
const likeliest = (hours: readonly WeatherHour[]) => hours.reduce((most, h) => (h.chance > most.chance ? h : most));

/** Dry, or not quite: how likely it is all the same, from three in ten on. */
function dryIn(hours: readonly WeatherHour[]): Says {
  const most = likeliest(hours);
  return most.chance >= 30 ? { key: `is.${kindOf(most)}`, chance: most.chance, news: false } : { key: "dry", news: false };
}

/** What is to come in the next half day, or null when the forecast doesn't say. */
export function outlook(w: Pick<IslandWeather, "code" | "temperature" | "ahead">): Says | null {
  const [running, ...ahead] = w.ahead.slice(0, HALF_DAY);
  if (!running) return null;
  const now = wetOf(w.code);
  if (now) {
    // One dry hour in the rain is no end of it.
    const end = ahead.findIndex((hour, i) => !fallsIn(hour) && !(ahead[i + 1] && fallsIn(ahead[i + 1])));
    return end < 0 ? { key: `on.${now}`, news: true } : { key: `until.${now}`, time: timeOf(ahead[end].at), news: true };
  }
  // Dry still, and wet before the hour is out.
  const soon = fallsIn(running);
  if (soon) return { key: `soon.${soon}`, news: true };
  const start = ahead.find((hour) => fallsIn(hour));
  if (start) return { key: `from.${fallsIn(start)!}`, time: timeOf(start.at), news: true };
  const cold = w.temperature > 0 ? ahead.find((hour) => hour.temperature <= 0) : undefined;
  if (cold) return { key: "frost", time: timeOf(cold.at), news: true };
  return dryIn([running, ...ahead]);
}

/** What of a time of the user's own is loud enough for the headline; the first four come before all else. */
const LOUD: readonly Matter[] = ["storm", "snow", "ice", "rain", "wind", "hot"];
export const isLoud = (matter: Matter): matter is Loud => LOUD.includes(matter);
const isFirst = (matter: Matter) => LOUD.indexOf(matter) >= 0 && LOUD.indexOf(matter) < 4;
/** A time of one's own is what matters most when it is this near, and no headline beyond that, in minutes. */
const NEAR = 5 * 60;
const FAR = 16 * 60;

/** The one thing to know now: about the next time the user is outside, or else about the hours to come. */
export function headline(w: IslandWeather, mine: readonly Outing[] = []): Says | null {
  const says = outlook(w);
  const falls = !!says?.news && says.key !== "frost";
  const next = outings(w, mine).filter((o) => o.in <= FAR);
  const own = next.find((o) => o.in <= NEAR && isFirst(o.matter)) ?? (falls ? undefined : next.find((o) => isLoud(o.matter)));
  if (own && isLoud(own.matter)) {
    return { key: `at.${own.matter}`, time: own.time, ...(own.matter === "hot" ? { degrees: own.n } : {}), news: true };
  }
  if (falls) return says;
  const by = sinceYesterday(w);
  if (by) return { key: by < 0 ? "colder" : "warmer", by: Math.abs(by), news: true };
  if (says?.news) return says;
  const [, tomorrow] = w.days;
  const wet = tomorrow && w.clock.slice(11) >= "17:00" ? fallsIn({ ...tomorrow, temperature: tomorrow.high }) : null;
  return wet ? { key: `tomorrow.${wet}`, news: true } : says;
}

/** What falls on one of the days, and from when to when; null for a day the forecast doesn't reach. */
export function dayOutlook(w: Pick<IslandWeather, "ahead" | "days">, date: string): Says | null {
  const day = w.days.find((d) => d.date === date);
  const hours = w.ahead.filter((h) => h.at.startsWith(date));
  if (!day || !hours.length) return null;
  /** Each rain from its first hour to its last; a dry hour in between doesn't part it. */
  const falls: { from: number; to: number; much: number; kinds: Wet[] }[] = [];
  hours.forEach((h, i) => {
    const wet = fallsIn(h);
    if (!wet) return;
    const last = falls[falls.length - 1];
    if (last && i - last.to <= 2) Object.assign(last, { to: i, much: last.much + h.rain, kinds: [...last.kinds, wet] });
    else falls.push({ from: i, to: i, much: h.rain, kinds: [wet] });
  });
  // What falls while everybody sleeps is told only when nothing falls by day.
  const byDay = falls.filter((f) => hours[f.to].at.slice(11) >= "06:00");
  const most = (byDay.length ? byDay : falls).reduce<(typeof falls)[number] | null>((best, f) => (!best || f.much > best.much ? f : best), null);
  if (!most) return dryIn(hours);
  const key = `is.${(["storm", "snow", "rain"] as const).find((wet) => most.kinds.includes(wet)) ?? "rain"}` as const;
  // Through most of the day: how likely it is says more than from when to when.
  if (most.to - most.from + 1 > hours.length / 2) return { key, chance: likeliest(hours).chance, news: true };
  return { key, time: timeOf(hours[most.from].at), to: timeOf(clockOf(ticks(hours[most.to].at) + HOUR)), news: true };
}

export type Units = "metric" | "imperial";

/**
 * What to tell the weather in. Left to itself it goes by the region, and by the
 * clock as well: "en-US" is what many a system says that has never been there.
 */
export function unitsFor(choice: string, language: string, zone: string): Units {
  if (choice === "metric" || choice === "imperial") return choice;
  const region = /[-_]([A-Z]{2})\b/.exec(language)?.[1];
  return region === "US" && /^(America|US|Pacific\/Honolulu)\b/.test(zone) ? "imperial" : "metric";
}

export const degrees = (celsius: number, units: Units) => Math.round(units === "imperial" ? (celsius * 9) / 5 + 32 : celsius);
/** So many degrees more or less. */
export const degreesBy = (celsius: number, units: Units) => Math.round(units === "imperial" ? (celsius * 9) / 5 : celsius);
/** Kilometres per hour as they came, or miles. */
export const windSpeed = (kmh: number, units: Units) => Math.round(units === "imperial" ? kmh * 0.621371 : kmh);
