// The one thing worth knowing about the weather, out of the hours to come: "Rain
// from 15:00", "Snow until 18:00", "Frost from 02:00". Pure, so a test can say why.

import type { IslandWeather } from "./bridge";

export type Wet = "rain" | "snow" | "storm";

/** What falls at a WMO weather code; null while it is dry. */
export function wetOf(code: number): Wet | null {
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  return code >= 51 && code <= 82 ? "rain" : null;
}

export interface Outlook {
  /** The text's key, after "w.wx.". */
  key: `${"soon" | "from" | "until" | "on"}.${Wet}` | "frost" | "dry";
  time?: string;
  /** Worth a line where there is little room; that it stays dry is not. */
  news: boolean;
}

/** What is to come, or null when the forecast doesn't say. */
export function outlook(w: Pick<IslandWeather, "code" | "temperature" | "ahead">): Outlook | null {
  const [running, ...ahead] = w.ahead ?? [];
  if (!running) return null;
  const now = wetOf(w.code);
  if (now) {
    // One dry hour in the rain is no end of it.
    const end = ahead.findIndex((hour, i) => !wetOf(hour.code) && !(ahead[i + 1] && wetOf(ahead[i + 1].code)));
    return end < 0 ? { key: `on.${now}`, news: true } : { key: `until.${now}`, time: ahead[end].time, news: true };
  }
  // Dry still, and wet before the hour is out.
  const soon = wetOf(running.code);
  if (soon) return { key: `soon.${soon}`, news: true };
  const start = ahead.find((hour) => wetOf(hour.code));
  if (start) return { key: `from.${wetOf(start.code)!}`, time: start.time, news: true };
  const cold = w.temperature > 0 ? ahead.find((hour) => hour.temperature <= 0) : undefined;
  if (cold) return { key: "frost", time: cold.time, news: true };
  return { key: "dry", news: false };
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
/** Kilometres per hour as they came, or miles. */
export const windSpeed = (kmh: number, units: Units) => Math.round(units === "imperial" ? kmh * 0.621371 : kmh);
