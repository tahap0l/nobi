// The weather card: the one line worth a look, the next twelve hours and what falls in them, and what
// awaits the user the next time they go out. Opened large it has the days and the rest (weather-large.ts).

import { cityName } from "../../core/island-widgets";
import type { WeatherHour } from "../../core/forecast";
import { outings } from "../../core/outside";
import { Weather } from "../../core/readings";
import { State } from "../../core/state";
import { getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import type { Card } from "./shared";
import { buildLargeWeather, openTime } from "./weather-large";
import { hourBox, units, weatherHead, weatherSentence, weatherSource } from "./weather-parts";
import { firstOffer } from "./weather-place";
import { isNews, timeWords } from "./weather-times";

export { units, weatherSentence, weatherSource } from "./weather-parts";

const HOURS = 12;

/** Which place it is, in the user's words. */
const placeName = () => cityName(Weather.city, State.settings.islandWeatherPlace);

/** No city yet: the one of the computer's clock is a press away, any other one in the settings. */
function buildSetup(openSettings: () => void, putAway: () => void): HTMLElement {
  const asks = h("span", { text: t("w.wx.which") });
  return h("div", { class: "wx-setup" }, asks,
    h("div", { class: "wx-ways" },
      firstOffer("dash-btn dash-key", { failed: () => { asks.textContent = t("w.wx.failed"); } }),
      h("button", { type: "button", class: "dash-btn", text: t("w.wx.elsewhere"), onclick: openSettings }),
      h("button", { type: "button", class: "dash-btn dash-quiet", text: t("w.hideCard"), onclick: putAway })));
}

export function buildWeather(openSettings: () => void, putAway: () => void): Card {
  const head = weatherHead();
  const hours = h("div", { class: "wx-hours" });
  const times = h("div", { class: "wx-times", hidden: true });
  const data = h("div", { class: "wx", hidden: true }, head.el, hours, times, weatherSource());
  const setup = buildSetup(openSettings, putAway);
  const el = h("div", { class: "island-weather" }, data, setup);
  let key = "";
  /** The hour the hand is on: the head tells of it. */
  let on: WeatherHour | null = null;

  function drawHead() {
    const w = Weather.now();
    if (!w) head.empty(!Weather.city ? "" : t(Weather.failed ? "w.wx.failed" : "w.wx.loading"), placeName());
    else if (on) head.hour(on, w.clock.slice(0, 10));
    else head.now(w, placeName(), weatherSentence(w));
  }
  const over = (hour: WeatherHour | null) => {
    if (on?.at === hour?.at) return;
    on = hour;
    drawHead();
  };
  hours.addEventListener("pointerleave", () => over(null));

  return {
    el,
    want: () => Weather.want(),
    large: () => buildLargeWeather(),
    draw(shown) {
      const w = Weather.now();
      const { weatherTimes } = State.settings;
      setup.hidden = !!Weather.city;
      data.hidden = !Weather.city;
      if (!shown) on = null;
      drawHead();
      const next = w ? outings(w, weatherTimes) : [];
      const now = [units(), getLang(), Weather.city, w?.asOf, w?.ahead[0]?.at, JSON.stringify(next)].join("|");
      if (now === key) return;
      key = now;
      hours.replaceChildren(...(w?.ahead ?? []).slice(0, HOURS).map((hour) => hourBox(hour, over)));
      const chips = next.map((o) => h("button", { type: "button", class: `wx-time${isNews(o) ? " news" : ""}`, onclick: () => {
        const mine = weatherTimes.find((m) => m.kind === o.kind && m.from === o.time);
        if (mine) openTime(mine);
      } }, ...timeWords({ kind: o.kind, from: o.time }, o)));
      times.replaceChildren(...chips);
      times.hidden = !next.length;
      // One row of them: what falls into a second one isn't there, for the keys neither.
      const second = chips.filter((chip) => chip.offsetTop > chips[0].offsetTop);
      for (const chip of second) chip.hidden = true;
      // The frame is the row's (dock.ts): it grows with the times.
      el.closest(".card")?.classList.toggle("wx-tall", next.length > 0);
    },
  };
}
