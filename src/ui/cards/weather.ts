// The weather card: one sentence worth a look, then the numbers, the hours to come
// and tomorrow.

import { Bridge, type IslandWeather } from "../../core/bridge";
import { cityName } from "../../core/island-widgets";
import { Weather } from "../../core/readings";
import { State } from "../../core/state";
import { degrees, outlook, unitsFor, windSpeed, type Units } from "../../core/weather-words";
import { dateFormat, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { weatherIcon, weatherLabel } from "../weather-icon";
import { put, type Card } from "./shared";

/** What it is told in, by the setting or by where the computer stands. */
export const units = (): Units =>
  unitsFor(State.settings.weatherUnits, navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone ?? "");

/** The sentence, or "" when there is nothing to say. `newsOnly`: that it stays dry is no news. */
export function weatherSentence(w: IslandWeather, newsOnly = false): string {
  const to = outlook(w);
  return !to || (newsOnly && !to.news) ? "" : t(`w.wx.${to.key}`, { time: to.time ?? "" });
}

/** Whose forecast it is: a link, as its licence asks for. */
export const weatherSource = () =>
  h("button", { type: "button", class: "wx-source", text: "Open-Meteo", title: "open-meteo.com", onclick: () => void Bridge.weatherSource() });

export function buildWeather(openSettings: () => void, putAway: () => void): Card {
  const art = h("div", { class: "wx-art" });
  const temp = h("strong", { class: "wx-temp" });
  const says = h("strong", { class: "wx-says" });
  const place = h("span", { class: "wx-line" });
  const extra = h("span", { class: "wx-line wx-extra" });
  const hours = h("div", { class: "wx-hours" });
  const next = h("div", { class: "wx-hour wx-tomorrow" });
  const data = h("div", { class: "wx", hidden: true },
    art,
    h("div", { class: "wx-main" }, h("div", { class: "wx-head" }, temp, says), place, extra),
    h("div", { class: "wx-ahead" }, hours, next),
    weatherSource());
  const setup = h("div", { class: "island-weather-setup" },
    h("span", { text: t("w.wx.pick") }),
    h("div", { class: "media-ways" },
      h("button", { type: "button", class: "dash-btn", text: t("w.wx.pickButton"), onclick: openSettings }),
      h("button", { type: "button", class: "dash-btn dash-quiet", text: t("w.hideCard"), onclick: putAway })));
  const el = h("div", { class: "island-weather" }, data, setup);
  let key = "";

  return {
    el,
    want: () => Weather.want(),
    draw() {
      const { city } = Weather;
      const w = Weather.now();
      const unit = units();
      const now = `${city}|${unit}|${getLang()}|${Weather.failed}|${w ? JSON.stringify(w) : ""}`;
      if (now === key) return;
      key = now;
      setup.hidden = !!city;
      data.hidden = !city;
      if (!w) {
        put(temp, "—");
        put(says, !city ? "" : t(Weather.failed ? "w.wx.failed" : "w.wx.loading"));
        put(place, cityName(city, State.settings.islandWeatherPlace));
        extra.replaceChildren();
        for (const box of [art, hours, next]) box.replaceChildren();
        next.hidden = true;
        return;
      }
      const deg = (celsius: number) => `${degrees(celsius, unit)}°`;
      art.replaceChildren(weatherIcon(w.code, w.isDay ?? true, 60));
      put(temp, deg(w.temperature));
      temp.title = unit === "imperial" ? "°F" : "°C";
      put(says, weatherSentence(w) || weatherLabel(w.code));
      says.title = weatherLabel(w.code);
      put(place, [cityName(city, State.settings.islandWeatherPlace), w.high != null && w.low != null ? `↑${deg(w.high)} ↓${deg(w.low)}` : ""].filter(Boolean).join(" · "));
      // Two short texts, side by side where there is room: many a language has none.
      extra.replaceChildren(...[
        w.feelsLike != null ? t("w.wx.feels", { deg: degrees(w.feelsLike, unit) }) : "",
        w.wind != null ? t(unit === "imperial" ? "w.wx.windMph" : "w.wx.wind", { speed: windSpeed(w.wind, unit) }) : "",
      ].filter(Boolean).map((text) => h("span", { text })));
      hours.replaceChildren(...(w.hours ?? []).map((hour, i) => h("div", { class: "wx-hour", style: `--i:${i}`, title: weatherLabel(hour.code) },
        h("span", { text: hour.time }),
        // The city's own daylight; a guess only for an answer that doesn't say.
        weatherIcon(hour.code, hour.isDay ?? (Number(hour.time.slice(0, 2)) >= 6 && Number(hour.time.slice(0, 2)) < 19), 24),
        h("strong", { text: deg(hour.temperature) }))));
      const { tomorrow } = w;
      next.hidden = !tomorrow;
      if (tomorrow) {
        const [year, month, day] = tomorrow.date.split("-").map(Number);
        next.title = `${t("w.agenda.tomorrow")}: ${weatherLabel(tomorrow.code)}`;
        next.replaceChildren(
          h("span", { text: dateFormat({ weekday: "short" }, getLang()).format(new Date(year, month - 1, day)) }),
          weatherIcon(tomorrow.code, true, 24),
          h("strong", {}, deg(tomorrow.high), h("i", { text: ` ${deg(tomorrow.low)}` })));
      }
    },
  };
}
