// What every showing of the weather shares: the units, the sentence, the picture with its two lines, and
// whose forecast it is.

import { Bridge, type IslandWeather } from "../../core/bridge";
import { kindOf, timeOf, wetOf, type WeatherHour } from "../../core/forecast";
import type { Told } from "../../core/outside";
import { State } from "../../core/state";
import { degrees, degreesBy, headline, unitsFor, windSpeed, type Says, type Units } from "../../core/weather-words";
import { dateFormat, fmtPercent, getLang, numberFormat } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { weatherIcon, weatherLabel } from "../weather-icon";
import { put } from "./shared";

/** What it is told in, by the setting or by where the computer stands. */
export const units = (): Units =>
  unitsFor(State.settings.weatherUnits, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");

export const deg = (celsius: number) => `${degrees(celsius, units())}°`;

const measure = (n: number, unit: string, digits = 0) =>
  numberFormat({ style: "unit", unit, unitDisplay: "short", maximumFractionDigits: digits }).format(n);
/** "21 km/h", "13 mph" */
export const speed = (kmh: number) => measure(windSpeed(kmh, units()), units() === "imperial" ? "mile-per-hour" : "kilometer-per-hour");
/** What falls: "1.4 mm", "0.06 in". */
export const depth = (mm: number) => (units() === "imperial" ? measure(mm / 25.4, "inch", 2) : measure(mm, "millimeter", mm < 10 ? 1 : 0));

/** "Wed", "Wednesday", from "2026-12-23". */
export function weekday(date: string, length: "short" | "long" = "short"): string {
  const [year, month, day] = date.split("-").map(Number);
  return dateFormat({ weekday: length }, getLang()).format(new Date(year, month - 1, day));
}

/** A line of weather-words.ts as text. `short`: where there is little room. */
export function said({ key, time = "", to = "", chance, by, degrees: celsius }: Says, short = false): string {
  return t(key === "at.rain" && !short ? "w.wx.at.rainTake" : `w.wx.${key}`, {
    time,
    x: chance != null ? fmtPercent(chance) : `${time}–${to}`,
    deg: by != null ? degreesBy(by, units()) : celsius != null ? degrees(celsius, units()) : "",
  });
}

/** The sentence, or "" when there is nothing to say. `newsOnly`: that it stays dry is no news. */
export function weatherSentence(w: IslandWeather, newsOnly = false, short = false): string {
  const says = headline(w, State.settings.weatherTimes);
  return !says || (newsOnly && !says.news) ? "" : said(says, short);
}

/** What awaits somebody outside, as short as it goes. */
export function awaits({ matter, n }: Told): string {
  switch (matter) {
    case "storm": return t("w.wx.is.storm", { x: fmtPercent(n) });
    case "snow": return t("w.wx.is.snow", { x: fmtPercent(n) });
    case "rain":
    case "maybe": return t("w.wx.is.rain", { x: fmtPercent(n) });
    case "ice": return t("w.wx.ice");
    case "wind": return t("w.wx.wind", { speed: speed(n) });
    case "hot":
    case "cold": return t("w.wx.feels", { deg: degrees(n, units()) });
    case "sun": return `UV ${n}`;
    case "fine": return t("w.wx.fine", { deg: degrees(n, units()) });
  }
}

/** "Rain 60% · 0.8 mm", or "" where nothing is expected. */
export const wetText = (hour: WeatherHour): string =>
  hour.chance < 20 && hour.rain < 0.1 ? "" : [t(`w.wx.is.${kindOf(hour)}`, { x: fmtPercent(hour.chance) }), hour.rain >= 0.1 ? depth(hour.rain) : ""].filter(Boolean).join(" · ");
/** The sky, and what may fall out of it; where it does, that says it all. */
const skyText = (hour: WeatherHour): string => [wetOf(hour.code) && wetText(hour) ? "" : weatherLabel(hour.code), wetText(hour)].filter(Boolean).join(" · ");

/** Whose forecast it is: a link, as its licence asks for. */
export const weatherSource = () =>
  h("button", { type: "button", class: "wx-source", text: "Open-Meteo", title: "open-meteo.com", onclick: () => void Bridge.weatherSource() });

/** The picture, the temperature, the line that matters and a quieter one below. */
export function weatherHead() {
  const art = h("div", { class: "wx-art" });
  const temp = h("strong", { class: "wx-temp" });
  const says = h("strong", { class: "wx-says" });
  const more = h("span", { class: "wx-line" });
  let sky = "";
  const el = h("div", { class: "wx-head" }, art, temp, h("div", { class: "wx-words" }, says, more));
  // Each part for itself: what doesn't fit any more is left out as a whole (weather.css), the last one first.
  const quieter = (line: string) => {
    if (more.textContent !== line) more.replaceChildren(...line.split(" · ").map((part, i) => h("span", { text: i ? ` · ${part}` : part })));
  };
  const show = (code: number, isDay: boolean, warm: string, text: string, line: string) => {
    if (sky !== `${code}/${isDay}`) {
      sky = `${code}/${isDay}`;
      art.replaceChildren(weatherIcon(code, isDay, 46));
    }
    put(temp, warm);
    temp.title = units() === "imperial" ? "°F" : "°C";
    put(says, text);
    quieter(line);
    more.title = line;
  };
  return {
    el,
    /** Nothing is known yet, or nobody answers. */
    empty(text: string, line = "") {
      sky = "";
      art.replaceChildren();
      put(temp, "—");
      put(says, text);
      quieter(line);
    },
    /** As it is now, at the place of that name. */
    now(w: IslandWeather, place: string, text: string) {
      show(w.code, w.isDay, deg(w.temperature), text || weatherLabel(w.code), [
        place,
        w.since ? t("w.wx.since", { time: w.since }) : "",
        w.high != null && w.low != null ? `↑${deg(w.high)} ↓${deg(w.low)}` : "",
        Math.abs(w.feelsLike - w.temperature) >= 2 ? t("w.wx.feels", { deg: degrees(w.feelsLike, units()) }) : "",
        w.wind != null ? t("w.wx.wind", { speed: speed(w.wind) }) : "",
      ].filter(Boolean).join(" · "));
      says.title = weatherLabel(w.code);
    },
    /** As it will be in the hour the hand is on. */
    hour(hour: WeatherHour, today: string) {
      const date = hour.at.slice(0, 10);
      show(hour.code, hour.isDay, deg(hour.temperature), [date === today ? "" : weekday(date, "long"), timeOf(hour.at)].filter(Boolean).join(" "), [
        skyText(hour),
        t("w.wx.feels", { deg: degrees(hour.feelsLike, units()) }),
        hour.gust >= 40 ? t("w.wx.gusts", { speed: speed(hour.gust) }) : "",
      ].filter(Boolean).join(" · "));
      says.title = "";
    },
    /** One of the days as a whole. */
    day: (code: number, high: number, text: string, line: string) => show(code, true, deg(high), text, line),
  };
}

/** How much falls in an hour, 0 to 1, for a colour. */
export const wetness = (hour: Pick<WeatherHour, "rain" | "chance">): number =>
  hour.chance < 30 && hour.rain < 0.1 ? 0 : Math.min(1, 0.25 + 0.75 * Math.max((hour.chance / 100) * 0.5, Math.min(1, hour.rain / 3)));

/** One of the hours in a row: when, the sky, how warm, and a line under it for what falls. */
export function hourBox(hour: WeatherHour, over?: (hour: WeatherHour) => void): HTMLElement {
  const much = wetness(hour);
  const box = h("div", { class: "wx-hour", title: skyText(hour) },
    h("span", { text: timeOf(hour.at).replace(/:00$/, "") }), weatherIcon(hour.code, hour.isDay, 22), h("strong", { text: deg(hour.temperature) }),
    h("i", { class: "wx-falls" }, much ? h("i", { style: `opacity:${much.toFixed(2)}` }) : null));
  if (over) box.addEventListener("pointerenter", () => over(hour));
  return box;
}
