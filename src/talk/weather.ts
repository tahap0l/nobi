// The weather in the bubble: as it is now, or on one of the days to come.

import { dayKey } from "../core/agenda";
import { Bridge } from "../core/bridge";
import { cityName } from "../core/island-widgets";
import { Weather } from "../core/readings";
import { State } from "../core/state";
import { dayOutlook } from "../core/weather-words";
import { capital, dayName } from "../core/when-said";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { deg, hourBox, said, weatherSentence, weatherSource } from "../ui/cards/weather-parts";
import { firstOffer } from "../ui/cards/weather-place";
import { h } from "../ui/dom";
import { weatherIcon, weatherLabel } from "../ui/weather-icon";
import { acts, button, say } from "./does";

/** Hours in a row. */
const HOURS = 8;

/** No city yet: the one of the computer's clock is a press away, and its weather stands here then. */
function whichCity(date: string | null): HTMLElement {
  const el = h("div", { class: "turn-body" });
  const asks = say(t("w.wx.which"));
  const first = firstOffer("act main", {
    chosen: () => void weatherView(date).then((view) => el.replaceWith(view)),
    failed: () => { asks.textContent = t("w.wx.failed"); },
  });
  el.append(asks, acts(first, button(t("w.wx.elsewhere"), () => void Bridge.openSettingsWindow("kartlar/islandWeatherCity"))));
  return el;
}

export async function weatherView(date: string | null): Promise<HTMLElement> {
  if (!Weather.city) return whichCity(date);
  const w = await within(() => Weather.now(), () => Weather.want());
  if (!w) return say(t("w.wx.failed"), "answer failed");
  const place = cityName(Weather.city, State.settings.islandWeatherPlace);
  const view = (code: number, isDay: boolean, warm: string, says: string, note: string[], hours: HTMLElement[]) => h("div", { class: "turn-body" },
    h("div", { class: "wx-now" }, weatherIcon(code, isDay, 46), h("div", {}, h("div", { class: "answer big", text: warm }), say(says),
      h("div", { class: "note" }, note.filter(Boolean).join(" · "), weatherSource()))),
    hours.length ? h("div", { class: "wx-hours" }, ...hours) : null);
  const range = (high: number | null, low: number | null) => (high != null && low != null ? `↑${deg(high)} ↓${deg(low)}` : "");
  if (!date || date === dayKey(new Date())) {
    return view(w.code, w.isDay, deg(w.temperature), weatherSentence(w) || weatherLabel(w.code), [place, w.since ? t("w.wx.since", { time: w.since }) : "", range(w.high, w.low)], w.ahead.slice(0, HOURS).map((hour) => hourBox(hour)));
  }
  const day = w.days.find((d) => d.date === date);
  if (!day) return say(k("k.weather.far"));
  const says = dayOutlook(w, date);
  // Every other hour from seven in the morning on.
  const hours = w.ahead.filter((hour) => hour.at.startsWith(date) && Number(hour.at.slice(11, 13)) >= 7 && Number(hour.at.slice(11, 13)) % 2);
  return view(day.code, true, `${deg(day.low)} – ${deg(day.high)}`, says ? said(says) : weatherLabel(day.code), [capital(dayName(date)), place], hours.slice(0, HOURS).map((hour) => hourBox(hour)));
}

/** Waits for something that is asked for and comes by itself; null when it doesn't in time. */
async function within<T>(read: () => T | null, ask: () => void, ms = 9_000): Promise<T | null> {
  const until = Date.now() + ms;
  for (;;) {
    ask();
    const value = read();
    if (value != null || Date.now() > until) return value;
    await new Promise((done) => window.setTimeout(done, 120));
  }
}
