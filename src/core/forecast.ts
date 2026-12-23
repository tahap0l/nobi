// The forecast as Rust hands it over (widgets/weather.rs), eight days hour by hour in the place's own
// time, and what it says at one moment. It is cut here, so that the card goes on with the clock and
// through a night without a network. Pure: the tests read it.

/** What it is like from its time on: 18:00 is from six to seven. */
export interface WeatherHour {
  /** "2026-12-23T18:00" */
  at: string;
  temperature: number;
  feelsLike: number;
  /** WMO weather code. */
  code: number;
  /** The sun is up. */
  isDay: boolean;
  /** Millimetres, and the chance of any in percent. */
  rain: number;
  chance: number;
  /** km/h, as every wind here. */
  gust: number;
  uv: number;
}

export interface WeatherDay {
  /** "2026-12-24" */
  date: string;
  code: number;
  high: number;
  low: number;
  /** "08:24"; null where the sun doesn't come up, or doesn't go down. */
  sunrise: string | null;
  sunset: string | null;
  uv: number;
  rain: number;
  chance: number;
  /** Centimetres. */
  snow: number;
  gust: number;
}

export interface IslandForecast {
  /** When it came, in ms. */
  asOf: number;
  /** How far the place's clock is ahead of UTC, in seconds. */
  offset: number;
  now: { temperature: number; feelsLike: number; code: number; isDay: boolean; wind: number; gust: number | null; humidity: number | null };
  hours: WeatherHour[];
  days: WeatherDay[];
}

/** The forecast at one moment: what the card, the row, the pill and the bubble tell. */
export interface IslandWeather {
  /** When the numbers came, in ms. */
  asOf: number;
  /** The place's own clock: "2026-12-23T14:20". */
  clock: string;
  /** From when the numbers are, "09:40", once that is worth saying. */
  since: string | null;
  temperature: number;
  feelsLike: number;
  code: number;
  isDay: boolean;
  /** Told only while the numbers are new. */
  wind: number | null;
  gust: number | null;
  humidity: number | null;
  high: number | null;
  low: number | null;
  /** The hours from the running one on, and those before it. */
  ahead: WeatherHour[];
  past: WeatherHour[];
  /** From today on. */
  days: WeatherDay[];
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** Local time as a number that can be added to; which zone doesn't matter as long as all have the same. */
export const ticks = (at: string): number => Date.parse(`${at.slice(0, 16)}:00Z`);
/** And back: "2026-12-23T18:00". */
export const clockOf = (ms: number): string => new Date(ms).toISOString().slice(0, 16);
/** "18:00" */
export const timeOf = (at: string): string => at.slice(11, 16);

/** From so many percent on, rain is worth a word at all. */
export const MAYBE = 30;

/**
 * A day whose code tells of rain or snow that isn't worth a word, by its hours: a drizzle before dawn, or one
 * that hardly any run of the model has. It shows its commonest sky by daylight, or "stays dry" would stand
 * beside a picture of rain.
 */
function asSaid(day: WeatherDay, hours: readonly WeatherHour[]): WeatherDay {
  const its = hours.filter((hour) => hour.at.startsWith(day.date));
  if (!wetOf(day.code) || !its.length || its.some((hour) => fallsIn(hour) || hour.chance >= MAYBE)) return day;
  const skies = its.filter((hour) => hour.isDay && !wetOf(hour.code)).map((hour) => hour.code);
  const times = (code: number) => skies.filter((other) => other === code).length;
  return { ...day, code: skies.reduce((most, code) => (times(code) > times(most) ? code : most), skies[0] ?? 3) };
}

/** How long what was measured as it came is still "now"; then the running hour's numbers are. */
const STILL_NOW = 75 * MINUTE;
/** From here on it is said from when they are. */
const OLD = 2 * HOUR;

/** What `f` says at `now` (ms); null once it is over. */
export function weatherAt(f: IslandForecast, now: number): IslandWeather | null {
  const clock = clockOf(now + f.offset * 1000);
  const age = now - f.asOf;
  // The running hour is the last that has begun.
  let at = f.hours.length;
  while (at > 0 && f.hours[at - 1].at > clock) at--;
  const running = f.hours[at - 1];
  const known = !!running && ticks(clock) - ticks(running.at) < HOUR;
  const fresh = Math.abs(age) < STILL_NOW;
  if (!fresh && !known) return null;
  const days = f.days.filter((day) => day.date >= clock.slice(0, 10)).map((day) => asSaid(day, f.hours));
  const today = days[0]?.date === clock.slice(0, 10) ? days[0] : null;
  const { temperature, feelsLike, code, isDay } = fresh ? f.now : running;
  return {
    asOf: f.asOf,
    clock,
    since: age > OLD ? timeOf(clockOf(f.asOf + f.offset * 1000)) : null,
    temperature, feelsLike, code, isDay,
    wind: fresh ? f.now.wind : null,
    gust: fresh ? f.now.gust : running.gust,
    humidity: fresh ? f.now.humidity : null,
    high: today?.high ?? null,
    low: today?.low ?? null,
    ahead: known ? f.hours.slice(at - 1) : [],
    past: f.hours.slice(0, known ? at - 1 : at),
    days,
  };
}

export type Wet = "rain" | "snow" | "storm";

/** What falls at a WMO weather code; null while it is dry. */
export function wetOf(code: number): Wet | null {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return code >= 51 && code <= 82 ? "rain" : null;
}

/** What it is, if anything falls in that hour. */
export const kindOf = (hour: Pick<WeatherHour, "code" | "temperature">): Wet => wetOf(hour.code) ?? (hour.temperature <= 0.5 ? "snow" : "rain");

/**
 * What falls in an hour, as far as it is worth saying: likely, or much. A drizzle that hardly any of the
 * model's runs has isn't; rain that most of them have is, though the first of them stays dry.
 */
export function fallsIn(hour: Pick<WeatherHour, "code" | "rain" | "chance" | "temperature">): Wet | null {
  const kind = kindOf(hour);
  const falls = hour.rain >= 1 || (hour.rain >= 0.2 && hour.chance >= 40) || hour.chance >= (kind === "storm" ? 30 : 60);
  return falls ? kind : null;
}

/** What falls at the place this moment, or null: the mascot's umbrella goes by it. */
export const fallsNow = (w: Pick<IslandWeather, "code" | "since"> | null): Wet | null => (w && !w.since ? wetOf(w.code) : null);
