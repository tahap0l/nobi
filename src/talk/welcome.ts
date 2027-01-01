// What the bubble shows before anything is typed: how the day stands, at a glance. A tile does what it shows
// when it is pressed.

import { Agenda, dayKey, parseDay } from "../core/agenda";
import { comingAhead, comingNext, isEvent, type Entry } from "../core/coming";
import { Events } from "../core/events";
import { degrees } from "../core/weather-words";
import { Weather } from "../core/readings";
import { theOne } from "../core/one";
import { State } from "../core/state";
import { Timers, countdown, type Timer } from "../core/timers";
import { capital, dayName, spanName } from "../core/when-said";
import type { Wish } from "../core/wish";
import { k } from "../i18n/talk";
import { timerLine } from "../ui/cards/timers";
import { units, weatherSentence } from "../ui/cards/weather-parts";
import { h, icon, refocus } from "../ui/dom";
import { weatherIcon, weatherLabel } from "../ui/weather-icon";
import { introduction, lineOf } from "./chat";
import { ICONS } from "./icons";
import { oneRow } from "./one";
import * as song from "./song";
import { untilRows } from "./until";

type Does = (wish: Wish, asked: string) => void;
type Asks = (due: Entry[]) => void;

const HOURS = [5, 12, 18, 23] as const;
function hello(hour: number): string {
  if (hour < HOURS[0] || hour >= HOURS[3]) return k("k.hi.night");
  return k(hour < HOURS[1] ? "k.hi.morning" : hour < HOURS[2] ? "k.hi.day" : "k.hi.evening");
}

const SVG = "http://www.w3.org/2000/svg";
function svg(cls: string, box: string, ...parts: [string, Record<string, string>][]): SVGSVGElement {
  const el = document.createElementNS(SVG, "svg");
  el.setAttribute("class", cls);
  el.setAttribute("viewBox", box);
  el.setAttribute("aria-hidden", "true");
  for (const [name, attrs] of parts) {
    const part = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attrs)) part.setAttribute(key, value);
    el.append(part);
  }
  return el;
}

function tile(art: Node, value: string, label: string, press: () => void): HTMLButtonElement {
  const el = h("button", { type: "button", class: "tile" },
    h("span", { class: "tile-art" }, art),
    h("span", { class: "tile-words" }, h("strong", { text: value }), label ? h("span", { text: label }) : null));
  el.addEventListener("click", press);
  return el;
}
/** The tile with a line icon on the accent's tint. */
function glyph(path: string, value: string, label: string, press: () => void): HTMLButtonElement {
  const el = tile(icon(path, 18), value, label, press);
  el.firstElementChild!.classList.add("glyph");
  return el;
}

/** The day: what is about to begin, what has reminded and waits for an answer, else what comes next, today or tomorrow. */
function dayTile(does: Does, asks: Asks): HTMLElement {
  const now = new Date();
  const today = dayKey(now);
  const leaf = (day: string) => h("span", { class: "leaf" }, h("b", { text: String(parseDay(day).getDate()) }));
  const waiting: Entry[] = [...Events.waiting(now), ...Agenda.waiting(now)];
  if (waiting.length) {
    const [first, ...more] = waiting;
    const [time, text] = isEvent(first) ? [first.start.slice(11), Events.title(first)] : [first.time, capital(first.text)];
    const el = tile(leaf(today), time ?? capital(dayName(today, now)), text + (more.length ? ` +${more.length}` : ""), () => asks(waiting));
    el.classList.add("waits");
    return el;
  }
  // What the day is for stands over the tiles already.
  const one = theOne(now);
  const next = comingNext(now) ?? Agenda.on(today).find((i) => !i.done && !i.time && i.id !== one?.id);
  const ahead = next ? undefined : comingAhead(now, 1);
  const day = ahead?.date ?? today;
  const name = capital(dayName(day, now));
  const what = next ? capital(next.text) : ahead ? [ahead.time, capital(ahead.text)].filter(Boolean).join(" ") : k(one ? "k.tile.else" : "k.tile.free");
  return tile(leaf(day), next?.time ?? name, what, () => does({ do: "day", date: ahead?.date ?? null }, name));
}

function weatherTile(does: Does): HTMLElement | null {
  if (!Weather.city) return null;
  Weather.want();
  const w = Weather.now();
  if (!w) return null;
  const el = tile(weatherIcon(w.code, w.isDay, 36), `${degrees(w.temperature, units())}°`, weatherSentence(w, true, true) || weatherLabel(w.code),
    () => does({ do: "weather", date: null }, k("k.chip.weather")));
  el.classList.add("sky");
  return el;
}

const ROUND = 2 * Math.PI * 14;
function timerTile(timer: Timer | undefined, does: Does): HTMLElement {
  if (!timer) {
    const five = 5 * 60_000;
    return glyph(ICONS.timer, spanName(five), k("k.tile.timer"), () => does({ do: "timer", ms: five, text: "" }, k("k.do.timer", { time: spanName(five) })));
  }
  const circle = (cls: string, more = {}): [string, Record<string, string>] => ["circle", { class: cls, cx: "17", cy: "17", r: "14", ...more }];
  const ring = svg("ring", "0 0 34 34", circle("way"), circle("left", { "stroke-dasharray": String(ROUND) }));
  // Beside days there is no room for the seconds.
  const clock = (left: number) => (left > 86_400_000 ? timerLine(timer) : countdown(left));
  const el = tile(ring, clock(timer.at - Date.now()), timer.text ? capital(timer.text) : k("k.tile.runs"), () => void Timers.stop(timer.id));
  el.title = k("k.stop");
  const tick = () => {
    const left = timer.at - Date.now();
    if (left <= 0) return;
    el.querySelector("strong")!.textContent = clock(left);
    ring.lastElementChild!.setAttribute("stroke-dashoffset", String(ROUND * (1 - left / timer.length)));
    window.setTimeout(() => el.isConnected && tick(), 1000 - ((Date.now() - timer.at) % 1000 + 1000) % 1000 + 15);
  };
  // Not in the page yet: the first look is drawn now, the clock starts with the next second.
  tick();
  window.setTimeout(() => el.isConnected && tick(), 60);
  return el;
}

/**
 * Draws the welcome into `into`, and again when what it shows has changed, for as long as it stands there.
 * `asks`: what is about to begin or waits for an answer, to be shown with its buttons.
 */
export function welcome(into: HTMLElement, does: Does, asks: Asks): void {
  const tiles = h("div", { class: "tiles" });
  const waits = h("div", { class: "untils" });
  const one = h("div", { class: "the-one" });
  const draw = () => {
    if (tiles.parentElement !== into) return;
    const its = oneRow();
    one.replaceChildren(...(its ? [its] : []));
    one.hidden = !its;
    waits.replaceChildren(...untilRows());
    waits.hidden = !waits.childElementCount;
    const running = Timers.all();
    const all = [weatherTile(does), dayTile(does, asks), ...(running.length ? running.slice(0, 2).map((t) => timerTile(t, does)) : [timerTile(undefined, does)]), song.songTile(does)];
    refocus(tiles, all.filter((el): el is HTMLElement => !!el));
  };
  // In its own words, where the language has some.
  into.replaceChildren(h("div", { class: "hello", text: lineOf("welcome") || hello(new Date().getHours()) }), one, tiles, waits);
  const who = introduction();
  if (who) one.before(who);
  redraw = draw;
  draw();
  if (State.settings.islandMedia) void song.ask();
}
let redraw = () => {};

/** Something the welcome may show has changed. */
export const refresh = () => redraw();
