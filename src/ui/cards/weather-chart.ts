// The hours to come as a picture: how warm it is as a line, what falls as bars, the nights in shade and
// the user's own times on top. Whoever goes along it, by hand or by key, is told the hour under it.

import { smooth, turns, warmth } from "../../core/curve";
import { ticks, HOUR, timeOf, type WeatherHour } from "../../core/forecast";
import { wetOf } from "../../core/forecast";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { deg, wetness, wetText, weekday } from "./weather-parts";

const NS = "http://www.w3.org/2000/svg";
function make<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...children: (Node | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  el.append(...children);
  return el;
}

const WIDE = 466;
/** The hours under it, and the bars above them. */
const FOOT = 15;
const BARS = 26;
/** A day in which it hardly gets warmer is drawn as one. */
const LEAST_SPAN = 8;

/** One of the user's times, at the hour it begins. */
export interface Mark {
  at: string;
  icon: string;
}

let charts = 0;

/** `over`: the hour under the hand, or null when it is gone. */
export function weatherChart(over: (hour: WeatherHour | null) => void) {
  const warm = `wx-warm-${++charts}`;
  const svg = make("svg", { class: "wx-chart", "aria-hidden": "true" });
  const el = h("div", { class: "wx-graph", role: "slider", tabindex: 0, "aria-label": t("w.wx.hours") }, svg);
  const hair = make("line", { class: "wx-hair" });
  const dot = make("circle", { class: "wx-dot", r: 4 });
  let hours: readonly WeatherHour[] = [];
  let yOf = (_: number) => 0;
  let floor = 0;
  let on = -1;

  const point = (to: number) => {
    if (to === on) return;
    on = to;
    const hour = hours[on];
    el.classList.toggle("on", !!hour);
    if (hour) {
      const x = (on * WIDE) / hours.length;
      for (const [name, value] of Object.entries({ x1: x, x2: x, y1: yOf(hour.temperature), y2: floor })) hair.setAttribute(name, String(value));
      dot.setAttribute("cx", String(x));
      dot.setAttribute("cy", String(yOf(hour.temperature)));
      dot.setAttribute("fill", warmth(hour.temperature));
      el.setAttribute("aria-valuenow", String(on));
      el.setAttribute("aria-valuetext", [weekday(hour.at.slice(0, 10), "long"), timeOf(hour.at), deg(hour.temperature), wetText(hour)].filter(Boolean).join(" "));
    }
    over(hour ?? null);
  };
  el.addEventListener("pointermove", (e) => {
    const box = el.getBoundingClientRect();
    point(Math.max(0, Math.min(hours.length - 1, Math.floor(((e.clientX - box.left) / box.width) * hours.length))));
  });
  el.addEventListener("pointerleave", () => point(-1));
  el.addEventListener("blur", () => point(-1));
  el.addEventListener("keydown", (e) => {
    const last = hours.length - 1;
    const to = { ArrowLeft: on - 1, ArrowRight: on + 1, PageUp: on - 6, PageDown: on + 6, Home: 0, End: last }[e.key];
    if (e.key === "Escape" && on >= 0) point(-1);
    else if (to !== undefined) point(Math.max(0, Math.min(last, to)));
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  return {
    el,
    /** Lets go of the hour it tells. */
    leave: () => point(-1),
    /** `end`: the hour after the last, for the line's end. `every`: a time is written under each so many hours. */
    draw(next: readonly WeatherHour[], end: WeatherHour | undefined, marks: readonly Mark[], high: number, every = 6) {
      point(-1);
      hours = next;
      el.setAttribute("aria-valuemin", "0");
      el.setAttribute("aria-valuemax", String(Math.max(0, next.length - 1)));
      el.setAttribute("aria-valuenow", "0");
      const step = WIDE / Math.max(1, next.length);
      floor = high - FOOT;
      const temps = [...next, ...(end ? [end] : next.slice(-1))].map((hour) => hour.temperature);
      const [least, most] = [Math.min(...temps), Math.max(...temps)];
      const span = Math.max(LEAST_SPAN, most - least);
      const middle = (least + most) / 2;
      const top = marks.length ? 27 : 17;
      const bottom = floor - BARS - 6;
      yOf = (celsius) => bottom - ((celsius - middle) / span + 0.5) * (bottom - top);

      const shade: SVGElement[] = [];
      for (let i = 0; i < next.length; i++) {
        if (next[i].isDay) continue;
        const from = i;
        while (i + 1 < next.length && !next[i + 1].isDay) i++;
        shade.push(make("rect", { class: "wx-night", x: from * step, y: 0, width: (i + 1 - from) * step, height: floor }));
      }
      const bars = next.flatMap((hour, i) => {
        const much = wetness(hour);
        if (!much) return [];
        const tall = 3 + Math.min(1, hour.rain / 4) * (BARS - 3);
        const kind = wetOf(hour.code) === "snow" || (!wetOf(hour.code) && hour.temperature <= 0.5) ? "wx-bar wx-snow" : "wx-bar";
        return [make("rect", { class: kind, x: i * step + 0.75, y: floor - tall, width: step - 1.5, height: tall, rx: Math.min(2, step / 4), opacity: 0.3 + 0.7 * Math.max(much * 0.6, hour.chance / 100) })];
      });
      const line = smooth(temps.map((celsius, i) => [i * step, yOf(celsius)] as const));
      const stops = [0, 0.25, 0.5, 0.75, 1].map((part) => make("stop", { offset: part, "stop-color": warmth(middle + span * (0.5 - part)) }));
      const fade = `${warm}-fade`;
      const labels = turns(temps, Math.max(2, span / 4)).map(({ at, high: up }) => {
        const x = Math.max(9, Math.min(WIDE - 9, at * step));
        return make("text", { class: "wx-deg", x, y: yOf(temps[at]) + (up ? -6 : 14), "text-anchor": "middle" }, deg(temps[at]));
      });
      const foot = next.flatMap((hour, i) => {
        const time = timeOf(hour.at);
        if (Number(time.slice(0, 2)) % every || time.slice(3) !== next[0].at.slice(14, 16)) return [];
        const midnight = time.startsWith("00") && next.length > 24;
        const x = i * step;
        // Half a word would hang over an edge.
        if (x > WIDE - 12) return [];
        return [make("text", { class: midnight ? "wx-at wx-new" : "wx-at", x: Math.max(x, 7), y: high - 3, "text-anchor": "middle" }, midnight ? weekday(hour.at.slice(0, 10)) : time.slice(0, 2))];
      });
      const mine = marks.flatMap(({ at, icon }) => {
        const x = ((ticks(at) - ticks(next[0].at)) / HOUR) * step;
        if (x < 0 || x > WIDE - 6) return [];
        return [
          make("line", { class: "wx-mine", x1: x, x2: x, y1: 14, y2: floor }),
          make("path", { class: "wx-mark", d: icon, transform: `translate(${Math.max(0, x - 6)} 1) scale(0.5)` }),
        ];
      });
      svg.setAttribute("viewBox", `0 0 ${WIDE} ${high}`);
      svg.setAttribute("height", String(high));
      svg.replaceChildren(
        make("defs", {},
          make("linearGradient", { id: warm, gradientUnits: "userSpaceOnUse", x1: 0, x2: 0, y1: top, y2: bottom }, ...stops),
          make("linearGradient", { id: fade, x1: 0, x2: 0, y1: 0, y2: 1 },
            make("stop", { offset: 0, "stop-color": warmth(most), "stop-opacity": 0.2 }), make("stop", { offset: 1, "stop-color": warmth(least), "stop-opacity": 0 }))),
        ...shade, ...bars,
        make("path", { d: `${line}L${WIDE} ${floor}L0 ${floor}Z`, fill: `url(#${fade})` }),
        ...mine,
        make("path", { class: "wx-warm", d: line, stroke: `url(#${warm})` }),
        ...labels, ...foot, hair, dot);
    },
  };
}
