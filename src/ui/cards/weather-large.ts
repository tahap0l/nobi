// The weather with all the room there is (dock.ts): two days as a curve, the week, the user's own times,
// other places, the air. A day that is pressed takes the curve's place; the hour under the hand is told
// in the head.

import { airAt, type IslandAir } from "../../core/air";
import { Bridge, type IslandWeather } from "../../core/bridge";
import { warmth } from "../../core/curve";
import { clockOf, HOUR, ticks, type WeatherDay, type WeatherHour } from "../../core/forecast";
import { cityName, OWN_PLACE, type WeatherPlace } from "../../core/island-widgets";
import { bestTime, MOST, outingOn, outings, type Outing } from "../../core/outside";
import { placeId, Reading, Weather } from "../../core/readings";
import { State } from "../../core/state";
import { dayOutlook, headline } from "../../core/weather-words";
import { capital, dayName } from "../../core/when-said";
import { fmtPercent, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon, refocus, rovingIndex } from "../dom";
import { weatherIcon, weatherLabel } from "../weather-icon";
import { LINE_ICONS, type Card } from "./shared";
import { weatherChart, type Mark } from "./weather-chart";
import { awaits, deg, depth, said, speed, units, weatherHead, weatherSource, weekday } from "./weather-parts";
import { placeFinder } from "./weather-place";
import { copyOf, freshTime, isNews, keepTimes, OUTING_ICONS, roomForTimes, timeEditor, timeWords } from "./weather-times";

/** What stands beside the week: how high a time is there, how high a plain line, and all the room there is. */
const TIME = 27;
const LINE = 21;
const ROOM = 156;

/** The curve: so many hours from now, or the whole of one day. */
const TWO_DAYS = 48;
const TALL = 120;
const LOW = 92;

// Stroked 24×24 paths for `icon()`.
const FACTS = {
  wind: "M3 9.500h11a2.700 2.700 0 1 0-2.700-2.700M3 14.500h15a2.700 2.700 0 1 1-2.700 2.700M3 12h7",
  drop: "M12 3.500c3.600 4.300 5.500 7.200 5.500 10a5.500 5.500 0 0 1-11 0c0-2.800 1.900-5.700 5.500-10z",
  up: "M4 18h16M7 14.500a5 5 0 0 1 10 0M12 3.500v4.500M9.500 5.800 12 3.300l2.500 2.500",
  down: "M4 18h16M7 14.500a5 5 0 0 1 10 0M12 3.500v4.500M9.500 5.800 12 8.300l2.500-2.500",
  pin: "M12 21.500c-4.300-4.700-6.500-8-6.500-11a6.500 6.500 0 0 1 13 0c0 3-2.200 6.300-6.500 11zM12 7.500v6M9 10.500h6",
  falls: "M7 14a4 4 0 0 1 .4-8 5.500 5.500 0 0 1 10.500 1.500A3.300 3.300 0 0 1 17.500 14zM8.500 17.500l-1 3M12.500 17.500l-1 3M16.500 17.500l-1 3",
} as const;

/** The air, by where it is: the user's own place keeps its id when it is another one. */
const airs = new Map<string, Reading<IslandAir>>();
function airOf(id: string): Reading<IslandAir> {
  const { islandWeatherPlace: own } = State.settings;
  const where = id === OWN_PLACE && own ? placeId(own) : id;
  let there = airs.get(where);
  if (!there) airs.set(where, (there = new Reading(() => Bridge.weatherAir(id), 3_600_000, 60_000, () => State.notify())));
  return there;
}

/** The time the user pressed on the small card: the large one opens with it in hand. */
let wanted: Outing | null = null;
export function openTime(o: Outing) {
  wanted = o;
  State.cardLarge = true;
  State.notify();
}

export function buildLargeWeather(): Card {
  /** Another place than the city, by its id. */
  let place = "";
  /** The day on the curve; "" the next two days. */
  let day = "";
  /** What stands in the week's place: a time that is being set (`at`: which of them, or a new one), a search. */
  let sets: { o: Outing; at: number } | null = null;
  let seeks = false;
  let on: WeatherHour | null = null;
  let key = "";

  const head = weatherHead();
  const chart = weatherChart((hour) => {
    on = hour;
    drawHead();
  });
  const places = h("div", { class: "wx-pills wx-places" });
  /** To the first other place; beside one there is a + of its own. */
  const pin = h("button", { type: "button", class: "card-size wx-pin", onclick: () => seek() }, icon(FACTS.pin, 14));
  const facts = h("div", { class: "wx-facts" });
  const week = h("div", { class: "wx-days" });
  const side = h("div", { class: "wx-side" });
  const below = h("div", { class: "wx-below" }, week, side);
  const panel = h("div", { class: "wx-panel", hidden: true });
  const el = h("div", { class: "wx-large" }, head.el, weatherSource(), pin, places, chart.el, facts, below, panel);

  const others = () => State.settings.weatherPlaces;
  const shownPlace = (): WeatherPlace | undefined => others().find((p) => placeId(p) === place);
  const here = () => {
    const other = shownPlace();
    if (!other) place = "";
    return other ? { id: place, name: other.name, now: Weather.beside(other).now(), failed: Weather.beside(other).failed }
      : { id: Weather.city, name: cityName(Weather.city, State.settings.islandWeatherPlace), now: Weather.now(), failed: Weather.failed };
  };
  /** One's own times are where one lives, and with a time in hand as it would be. */
  const mine = (): Outing[] => {
    if (place) return [];
    const { weatherTimes } = State.settings;
    return sets ? (sets.at < weatherTimes.length ? weatherTimes.map((o, i) => (i === sets!.at ? sets!.o : o)) : [...weatherTimes, sets.o]) : weatherTimes;
  };

  const redraw = () => {
    key = "";
    draw(true);
  };
  function shut() {
    sets = null;
    seeks = false;
    panel.replaceChildren();
    redraw();
  }
  function setTime(at: number) {
    if (sets?.at === at) return shut();
    const { weatherTimes } = State.settings;
    const o = weatherTimes[at] ? copyOf(weatherTimes[at]) : freshTime();
    seeks = false;
    sets = { o, at };
    const keep = (times: Outing[]) => {
      sets = null;
      keepTimes(times);
      shut();
    };
    panel.replaceChildren(timeEditor(o, redraw, () => keep(mine()), weatherTimes[at] ? () => keep(weatherTimes.filter((_, i) => i !== at)) : undefined));
    redraw();
  }
  function seek() {
    if (seeks) return shut();
    sets = null;
    seeks = true;
    const finder = placeFinder((found) => {
      if (found) {
        place = placeId(found);
        if (!shownPlace() && others().length < MOST) keepPlaces([...others(), found]);
      }
      shut();
    });
    panel.replaceChildren(finder.el);
    redraw();
    finder.focus();
  }
  function keepPlaces(all: WeatherPlace[]) {
    State.settings.weatherPlaces = all;
    void Bridge.weatherKeep({ places: all });
  }
  function airOn(to: boolean) {
    State.settings.weatherAir = to;
    void Bridge.weatherKeep({ air: to });
    redraw();
  }

  // ── The head ──
  function drawHead() {
    const { now: w, name, failed } = here();
    if (!w) return head.empty(t(failed ? "w.wx.failed" : "w.wx.loading"), name);
    if (on) return head.hour(on, w.clock.slice(0, 10));
    const whole = w.days.find((d) => d.date === day);
    if (whole) {
      const says = dayOutlook(w, day);
      return head.day(whole.code, whole.high, says ? said(says) : weatherLabel(whole.code), [
        capital(dayName(day, new Date(`${w.clock.slice(0, 10)}T12:00`))), name, `↑${deg(whole.high)} ↓${deg(whole.low)}`,
      ].join(" · "));
    }
    const says = headline(w, mine());
    head.now(w, name, says ? said(says) : "");
  }

  // ── Places ──
  function drawPlaces() {
    const all = others();
    places.hidden = !all.length;
    pin.hidden = !!all.length;
    pin.title = t("w.wx.addPlace");
    pin.setAttribute("aria-label", pin.title);
    pin.setAttribute("aria-expanded", String(seeks));
    const pill = (id: string, name: string, w: IslandWeather | null) => {
      const chosen = id === place;
      const button = h("button", { type: "button", class: "wx-pill", "aria-pressed": String(chosen), onclick: () => {
        place = id;
        on = null;
        shut();
      } }, h("span", { text: name }), w ? h("b", { text: deg(w.temperature) }) : null);
      if (!id || !chosen) return button;
      return h("span", { class: "wx-kept" }, button, h("button", { type: "button", class: "dash-step", title: t("w.wx.dropPlace", { name }), "aria-label": t("w.wx.dropPlace", { name }), onclick: () => {
        place = "";
        keepPlaces(all.filter((p) => placeId(p) !== id));
        shut();
      } }, icon(LINE_ICONS.close, 11)));
    };
    places.replaceChildren(
      pill("", cityName(Weather.city, State.settings.islandWeatherPlace), Weather.now()),
      ...all.map((p) => pill(placeId(p), p.name, Weather.beside(p).now())),
      ...(all.length < MOST ? [plus(t("w.wx.addPlace"), seeks, seek)] : []));
  }
  const plus = (label: string, open: boolean, press: () => void) =>
    h("button", { type: "button", class: "wx-pill wx-plus", title: label, "aria-label": label, "aria-expanded": String(open), onclick: press }, icon(LINE_ICONS.plus, 13));

  // ── The curve ──
  function drawChart(w: IslandWeather) {
    const all = [...w.past, ...w.ahead];
    const from = day ? all.findIndex((hour) => hour.at.startsWith(day)) : w.past.length;
    const hours = day ? all.filter((hour) => hour.at.startsWith(day)) : w.ahead.slice(0, TWO_DAYS);
    const marks: Mark[] = [];
    for (const { kind, from: time, days } of mine()) {
      for (let at = ticks(`${hours[0]?.at.slice(0, 10)}T${time}`); hours.length && at < ticks(hours[hours.length - 1].at) + HOUR; at += 24 * HOUR) {
        if (days.includes(new Date(at).getUTCDay() || 7)) marks.push({ at: clockOf(at), icon: OUTING_ICONS[kind] });
      }
    }
    chart.el.hidden = !hours.length;
    if (hours.length) chart.draw(hours, all[from + hours.length], marks, places.hidden ? TALL : LOW, day ? 3 : 6);
  }

  // ── The numbers in one line ──
  function drawFacts(w: IslandWeather) {
    const whole = w.days.find((d) => d.date === (day || w.clock.slice(0, 10)));
    const gust = day ? whole?.gust ?? null : w.gust;
    const fact = (path: string, name: string, value: string) => h("span", { class: "wx-fact", title: `${name}: ${value}` }, icon(path, 14), h("b", { text: value }));
    const wind = [!day && w.wind != null ? speed(w.wind) : "", gust != null && (day || gust >= (w.wind ?? 0) + 10) ? t("w.wx.gusts", { speed: speed(gust) }) : ""].filter(Boolean).join(", ");
    facts.replaceChildren(...[
      wind ? fact(FACTS.wind, t("w.wx.windName"), wind) : null,
      day && whole && (whole.rain >= 0.1 || whole.snow >= 0.1) ? fact(FACTS.falls, t("w.wx.falls"), depth(whole.rain)) : null,
      !day && w.humidity != null ? fact(FACTS.drop, t("w.wx.humidity"), fmtPercent(w.humidity)) : null,
      whole?.sunrise ? fact(FACTS.up, t("w.wx.sun"), whole.sunrise) : null,
      whole?.sunset ? fact(FACTS.down, t("w.wx.sun"), whole.sunset) : null,
      whole ? h("span", { class: "wx-fact", title: `UV: ${Math.round(whole.uv)}` }, h("span", { text: "UV" }), h("b", { text: String(Math.round(whole.uv)) })) : null,
    ].filter((one): one is HTMLElement => !!one));
  }

  // ── The week ──
  function drawWeek(w: IslandWeather) {
    const [least, most] = [Math.min(...w.days.map((d) => d.low)), Math.max(...w.days.map((d) => d.high))];
    const part = (celsius: number) => ((celsius - least) / Math.max(1, most - least)) * 100;
    const row = (d: WeatherDay, i: number) => {
      const name = d.date === w.clock.slice(0, 10) ? t("w.today") : capital(weekday(d.date));
      return h("button", { type: "button", class: "wx-day", "aria-pressed": String(d.date === day), "data-key": d.date, tabindex: (day ? d.date === day : !i) ? 0 : -1, title: weatherLabel(d.code), onclick: () => {
        day = d.date === day ? "" : d.date;
        on = null;
        redraw();
      } },
      h("b", { text: name }), weatherIcon(d.code, true, 20),
      h("span", { class: "wx-chance", text: d.chance >= 20 ? fmtPercent(d.chance) : "" }),
      h("span", { class: "wx-low", text: deg(d.low) }),
      h("span", { class: "wx-span" }, h("i", { style: `left:${part(d.low).toFixed(1)}%;right:${(100 - part(d.high)).toFixed(1)}%;background:linear-gradient(90deg,${warmth(d.low)},${warmth(d.high)})` })),
      h("span", { class: "wx-high", text: deg(d.high) }));
    };
    refocus(week, w.days.map(row));
  }

  // ── The user's own times, the best one, the air ──
  function drawSide(w: IslandWeather) {
    const times = mine();
    const next = outings(w, times);
    const rows: HTMLElement[] = times.map((o, i) => {
      const its = day ? outingOn(w, o, day) : next.find((n) => n.kind === o.kind && n.time === o.from) ?? null;
      return h("button", { type: "button", class: `wx-time${isNews(its) ? " news" : ""}`, title: its ? awaits(its) : "", "data-key": `time${i}`, onclick: () => setTime(i) }, ...timeWords(o, its));
    });
    if (!place && roomForTimes() && !sets) {
      rows.push(h("button", { type: "button", class: "wx-time wx-ask", onclick: () => setTime(times.length) }, icon(LINE_ICONS.plus, 13), h("span", { text: t("w.wx.when") })));
    }
    const air = day ? [] : airLines();
    const best = bestTime(w, day || w.clock.slice(0, 10));
    // With all four times and the air there is no room for it.
    if (best && rows.length * TIME + (air.length + 1) * LINE <= ROOM) rows.push(line([t("w.wx.best")], !day && w.ahead[0].at.endsWith(best) ? t("w.wx.now") : best));
    refocus(side, [...rows, ...air]);
  }
  const line = (name: (Node | string)[], ...value: (Node | string)[]) => h("div", { class: "wx-side-line" }, h("span", {}, ...name), h("b", {}, ...value));
  function airLines(): HTMLElement[] {
    if (!State.settings.weatherAir) {
      return [line([t("w.wx.airAndPollen")], h("button", { type: "button", class: "wx-show", "data-key": "air", text: t("start.show"), onclick: () => airOn(true) }))];
    }
    const away = `${t("w.wx.airAndPollen")}: ${t("hdr.close")}`;
    const name = [t("w.wx.air"), h("button", { type: "button", class: "wx-away", "data-key": "air", title: away, "aria-label": away, onclick: () => airOn(false) }, icon(LINE_ICONS.close, 10))];
    const reading = airOf(here().id);
    const air = reading.value && airAt(reading.value, Date.now(), units() === "imperial");
    const steps = (n: number) => h("i", { class: `wx-steps s${n}`, "aria-hidden": "true" });
    if (!air) return [line(name, t(reading.failed ? "w.wx.failed" : "w.wx.loading"))];
    return [
      line(name, ...(air.index == null ? ["—"] : [h("i", { class: `wx-air a${air.step}`, "aria-hidden": "true" }), String(air.index)])),
      ...(air.pollen ? [line([t("w.wx.pollen")], ...(air.pollen.length ? air.pollen.slice(0, 2).flatMap(({ plant, step }) => [t(`w.wx.plant.${plant}`), steps(step)]) : [t("w.wx.noPollen")]))] : []),
    ];
  }

  function draw(shown: boolean) {
    if (!shown) {
      // Folded or put away: the next time it opens as it always does.
      if (!sets && !seeks && !day && !place && !on) return;
      [place, day, on] = ["", "", null];
      sets = null;
      seeks = false;
      panel.replaceChildren();
      key = "";
      return;
    }
    if (wanted) {
      const at = State.settings.weatherTimes.indexOf(wanted);
      wanted = null;
      if (at >= 0) return setTime(at);
    }
    const { id, now: w, failed } = here();
    if (w && day && !w.days.some((d) => d.date === day)) day = "";
    const air = State.settings.weatherAir ? airOf(id) : null;
    const next = [units(), getLang(), id, w?.asOf, w?.ahead[0]?.at, failed, day, JSON.stringify(mine()), sets?.at, seeks, State.settings.weatherAir, air?.value?.hours[0]?.at, air?.failed,
      others().map((p) => `${p.name}${Math.round(Weather.beside(p).now()?.temperature ?? 99)}`).join()].join("|");
    if (!on) drawHead();
    if (next === key) return;
    key = next;
    drawPlaces();
    const busy = !!sets || seeks;
    panel.hidden = !busy;
    below.hidden = busy || !w;
    for (const part of [chart.el, facts]) part.hidden = !w;
    if (!w) return;
    drawChart(w);
    drawFacts(w);
    // A time that is dragged draws only what is seen of it.
    if (busy) return;
    drawWeek(w);
    drawSide(w);
  }

  // One stop for Tab in the week; the arrow keys go along it.
  week.addEventListener("keydown", (e) => {
    const days = [...week.children] as HTMLElement[];
    const to = rovingIndex(e.key, days.indexOf(document.activeElement as HTMLElement), days.length);
    if (to < 0) return;
    e.preventDefault();
    days.forEach((d, i) => { d.tabIndex = i === to ? 0 : -1; });
    days[to].focus();
  });

  el.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !(sets || seeks || day)) return;
    e.preventDefault();
    e.stopPropagation();
    day = sets || seeks ? day : "";
    shut();
  });

  return {
    el,
    want() {
      Weather.want();
      others().forEach((p) => Weather.beside(p).want());
      if (State.settings.weatherAir && here().id) airOf(here().id).want();
    },
    draw,
  };
}
