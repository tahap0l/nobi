// A made-up forecast for the demo pages (demo.ts, talk/main.ts): a cold week with rain on the way home, ice in
// the morning and snow for the weekend. Its clock stands at twenty past two, so a picture is the same at any hour.
//
//   &weather=<WMO code>[&night]   what it is like now; from 80 on a hot summer's day all the week
//   &times[=<how many>]           times of one's own to go out
//   &places                       two other places
//   &air                          the air and its pollen, on the large card
//   &old                          the numbers are of this morning

import type { IslandAir } from "./core/air";
import { Bridge } from "./core/bridge";
import { clockOf, HOUR, ticks, type IslandForecast, type WeatherDay, type WeatherHour } from "./core/forecast";
import type { Outing } from "./core/outside";
import { State } from "./core/state";

/** Low and high, the code, and from when to when it falls, for each day from yesterday on. */
type Made = readonly [low: number, high: number, code: number, falls?: readonly [from: number, to: number, code: number, much: number]];
const WINTER: readonly Made[] = [
  [8, 13.8, 3], [4.6, 7.8, 61, [18, 21, 61, 1.4]], [-1.2, 4.1, 61, [2, 5, 61, 0.6]], [-1.6, 3.2, 3], [-2.4, 1.4, 73, [9, 17, 73, 1.1]], [-3.1, 2.2, 2], [0.4, 6.8, 1], [3.2, 9.6, 80, [13, 16, 80, 2.2]],
];
const SUMMER: readonly Made[] = [
  [21, 31, 1], [23.4, 34.6, 0], [24, 35.8, 1], [23.1, 33.9, 95, [17, 19, 95, 6]], [20.2, 28.4, 2], [19.8, 29.1, 1], [20.6, 31.2, 0], [22, 33, 0],
];

function week(made: readonly Made[], today: string, summer: boolean): Pick<IslandForecast, "hours" | "days"> {
  const first = ticks(`${today}T00:00`) - 24 * HOUR;
  const [up, down] = [summer ? 6 : 9, summer ? 21 : 17];
  const hours = made.flatMap(([low, high, code, falls], day) => Array.from({ length: 24 }, (_, hour): WeatherHour => {
    // Coldest as the sun comes up, warmest at three, and down through the night.
    const rise = summer ? 6 : 8;
    const swing = (from: number, to: number, part: number) => from + ((to - from) * (1 - Math.cos(Math.PI * part))) / 2;
    const night = 24 - 15 + rise;
    const warm = hour <= rise ? swing(made[Math.max(0, day - 1)][1], low, (hour + 9) / night)
      : hour <= 15 ? swing(low, high, (hour - rise) / (15 - rise))
      : swing(high, made[Math.min(made.length - 1, day + 1)][0], (hour - 15) / night);
    const [from, to, wet, much] = falls ?? [25, 25, 0, 0];
    const inIt = hour >= from && hour < to;
    const near = Math.min(Math.abs(hour - from), Math.abs(hour - to + 1));
    return {
      at: clockOf(first + (day * 24 + hour) * HOUR), temperature: warm, feelsLike: warm + (summer ? 2 : -3.8), isDay: hour >= up && hour <= down,
      code: inIt ? wet : code >= 51 ? 3 : code, rain: inIt ? much * (near === 0 ? 0.5 : 1) : 0, chance: inIt ? (near === 0 ? 70 : 85) : falls ? Math.max(0, 45 - near * 12) : 5,
      gust: 26 + ((hour * 7 + day * 5) % 14) + (inIt ? 12 : 0), uv: hour >= up && hour <= down ? (summer ? 7.4 : 1.4) * Math.sin((Math.PI * (hour - up + 0.5)) / (down - up + 1)) : 0,
    };
  }));
  const days = made.map(([low, high, code, falls], day): WeatherDay => ({
    date: clockOf(first + day * 24 * HOUR).slice(0, 10), code, high, low, sunrise: summer ? "05:32" : "08:24", sunset: summer ? "20:39" : "17:39", uv: summer ? 7.4 : 1.4,
    rain: falls ? falls[3] * (falls[1] - falls[0] - 1) : 0, chance: falls ? 85 : 5, snow: falls && falls[2] === 73 ? 6 : 0, gust: 48 - day * 3,
  }));
  return { hours, days };
}

/** The forecast as Rust would hand it over. */
export function demoForecast(code: number, night = false, now = Date.now()): IslandForecast {
  const summer = code >= 90;
  // The clock is put to 14:20, or to 21:20, of the day it is.
  const today = clockOf(now).slice(0, 10);
  const offset = (ticks(`${today}T${night ? "21:20" : "14:20"}`) - now) / 1000;
  const made = summer ? SUMMER : WINTER;
  const { hours, days } = week(made, today, summer);
  const running = hours[24 + (night ? 21 : 14)];
  return {
    asOf: now, offset,
    now: { temperature: running.temperature, feelsLike: running.feelsLike, code, isDay: running.isDay, wind: 22, gust: 41, humidity: summer ? 38 : 81 },
    hours, days,
  };
}

const TIMES: readonly Outing[] = [
  { kind: "home", from: "18:00", minutes: 40, days: [1, 2, 3, 4, 5, 6, 7] },
  { kind: "work", from: "08:15", minutes: 40, days: [1, 2, 3, 4, 5, 6, 7] },
  { kind: "dog", from: "07:00", minutes: 20, days: [1, 2, 3, 4, 5, 6, 7] },
  { kind: "run", from: "12:30", minutes: 60, days: [1, 2, 3, 4, 5, 6, 7] },
];

function demoAir(offset: number, now = Date.now()): IslandAir {
  const today = clockOf(now + offset * 1000).slice(0, 10);
  return { offset, hours: Array.from({ length: 24 }, (_, hour) => ({ at: `${today}T${String(hour).padStart(2, "0")}:00`, europe: 38 + (hour % 9), us: 71, pollen: [31, 2, 0, 0, 0, 0] })) };
}

export function pretendWeather(params: URLSearchParams): void {
  if (!params.has("weather")) return;
  State.settings.islandWeatherCity = "istanbul";
  const forecast = demoForecast(Number(params.get("weather")) || 0, params.has("night"));
  if (params.has("old")) forecast.asOf -= 5 * HOUR;
  if (params.has("times")) State.settings.weatherTimes = TIMES.slice(0, Number(params.get("times")) || 2).map((o) => ({ ...o, days: [...o.days] }));
  if (params.has("places")) State.settings.weatherPlaces = [{ name: "Ankara", latitude: 39.92, longitude: 32.85 }, { name: "Trondheim", latitude: 63.43, longitude: 10.4 }];
  if (params.has("air")) State.settings.weatherAir = true;
  const falling = (code: number, celsius: number) => (code >= 51 && celsius <= 0.5 ? 73 : code);
  const colder = (by: number): IslandForecast => ({
    ...forecast, now: { ...forecast.now, temperature: forecast.now.temperature - by, feelsLike: forecast.now.feelsLike - by, code: 2 },
    hours: forecast.hours.map((h) => ({ ...h, temperature: h.temperature - by, feelsLike: h.feelsLike - by, code: falling(h.code, h.temperature - by) })),
    days: forecast.days.map((d) => ({ ...d, high: d.high - by, low: d.low - by, code: falling(d.code, d.high - by) })),
  });
  const pretended: Partial<typeof Bridge> = {
    islandWeather: async (id) => (id === "istanbul" ? forecast : colder(id.startsWith("39") ? 6 : 13)),
    weatherAir: async () => demoAir(forecast.offset),
    weatherKeep: async () => {},
    weatherFind: async (name) => [
      { name, admin1: "Bavaria", country: "Germany", timezone: "Europe/Berlin", latitude: 48.14, longitude: 11.58 },
      { name, admin1: "North Dakota", country: "United States", timezone: "America/Chicago", latitude: 48.67, longitude: -98.83 },
    ],
  };
  Object.assign(Bridge, pretended);
}
