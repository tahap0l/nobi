// The user's own times to be outside: what awaits them at the next one, and the few buttons that set a
// time. Whatever is changed is seen at once in what it means.

import { Bridge } from "../../core/bridge";
import { MOST, OUTINGS, type Outing, type OutingKind, type Told } from "../../core/outside";
import { State } from "../../core/state";
import { isLoud } from "../../core/weather-words";
import { firstWeekday } from "../../core/week";
import { spanName } from "../../core/when-said";
import { dateFormat, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { awaits } from "./weather-parts";

// Stroked 24×24 paths for `icon()`.
export const OUTING_ICONS: Record<OutingKind, string> = {
  work: "M4 8h16v11H4zM9 8V5.5h6V8M4 13h16",
  home: "M4 11.5 12 5l8 6.5M6.5 10v9h11v-9M10.5 19v-5h3v5",
  school: "M2.5 10 12 5.5l9.5 4.5-9.5 4.5zM6.5 12.2V16.5c3 2.2 8 2.2 11 0v-4.3M21.5 10v5.5",
  run: "M3.5 8.5v8h15.8a2 2 0 0 0 1.9-2.7c-.5-1.3-1.8-1.9-3.4-2.3L13 10.2 11 6.5 8.7 8.3 6 7.2zM12.5 12l1.5-1.6M15 12.8l1.3-1.6",
  walk: "M13 5.2a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2zM12.3 8 10.8 13.5l3.2 2.7L15 22M10.8 13.5 10 18l-2.8 4M12.3 8 8.5 10l-1 3.5M12.3 8l2.6 3.3 3.1.9",
  dog: "M12 12.8c-2.7 0-4.8 2.2-4.8 4.4 0 1.7 1.3 2.8 2.8 2.8.8 0 1.4-.4 2-.4s1.200.4 2 .4c1.500 0 2.800-1.100 2.800-2.800 0-2.200-2.100-4.400-4.800-4.400zM5.200 13.200a1.500 1.900 0 1 0 0-3.800 1.500 1.900 0 0 0 0 3.800zM18.800 13.200a1.500 1.900 0 1 0 0-3.800 1.500 1.900 0 0 0 0 3.800zM9 8.800a1.500 2 0 1 0 0-4 1.500 2 0 0 0 0 4zM15 8.800a1.500 2 0 1 0 0-4 1.500 2 0 0 0 0 4z",
  bike: "M6 18.500a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400zM18 18.500a3.700 3.700 0 1 0 0-7.400 3.700 3.700 0 0 0 0 7.400zM6 14.800 9.500 8.500h5.700L18 14.800M9.500 8.500l3 6.300M7.800 8.500h3M15.200 8.500 14.300 6h2.400",
};

/** "Home 18:00", and what awaits one there; `next` is null while its day isn't near. */
export function timeWords(o: Pick<Outing, "kind" | "from">, next: Told | null) {
  return [
    h("span", { class: "wx-go" }, icon(OUTING_ICONS[o.kind], 14), h("b", { text: `${t(`w.wx.go.${o.kind}`)} ${o.from}` })),
    h("span", { class: "wx-awaits", text: next ? awaits(next) : "" }),
  ];
}
export const isNews = (next: Told | null) => !!next && isLoud(next.matter);

/** What a first, a second … time begins with: the ones most people have. */
const FIRST: readonly Outing[] = [
  { kind: "home", from: "18:00", minutes: 40, days: [1, 2, 3, 4, 5] },
  { kind: "work", from: "08:15", minutes: 40, days: [1, 2, 3, 4, 5] },
  { kind: "dog", from: "07:00", minutes: 20, days: [1, 2, 3, 4, 5, 6, 7] },
  { kind: "run", from: "19:00", minutes: 60, days: [2, 4, 6] },
];
export const freshTime = (): Outing => {
  const kinds = State.settings.weatherTimes.map((o) => o.kind);
  return copyOf(FIRST.find((o) => !kinds.includes(o.kind)) ?? FIRST[0]);
};
export const copyOf = (o: Outing): Outing => ({ ...o, days: [...o.days] });
export const roomForTimes = () => State.settings.weatherTimes.length < MOST;

export function keepTimes(times: Outing[]) {
  State.settings.weatherTimes = times;
  void Bridge.weatherKeep({ times });
  State.notify();
}

const QUARTER = 15;
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const timeAt = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const HOW_LONG = [20, 40, 60, 120] as const;

/**
 * The buttons that set one time. `changed`: something was pressed, and `o` is another; `done`: it is as it
 * should be. `drop` where there is one to take away.
 */
export function timeEditor(o: Outing, changed: () => void, done: () => void, drop?: () => void): HTMLElement {
  const lang = getLang();
  /** Pills of which one is chosen, or several. */
  const pills = <T,>(cls: string, label: string, all: readonly T[], of: (one: T) => (Node | string)[], name: (one: T) => string, on: (one: T) => boolean, press: (one: T) => void) => {
    const buttons = all.map((one) => h("button", { type: "button", class: "wx-pill", title: name(one), "aria-pressed": String(on(one)), onclick: () => {
      press(one);
      all.forEach((other, i) => buttons[i].setAttribute("aria-pressed", String(on(other))));
      changed();
    } }, ...of(one)));
    return h("div", { class: `wx-pills ${cls}`, role: "group", "aria-label": label }, ...buttons);
  };

  const kinds = pills("wx-kinds", t("w.wx.when"), OUTINGS, (kind) => [icon(OUTING_ICONS[kind], 14), h("span", { text: t(`w.wx.go.${kind}`) })],
    (kind) => t(`w.wx.go.${kind}`), (kind) => o.kind === kind, (kind) => { o.kind = kind; });

  const marks = [6, 12, 18].map((hour) => ({ hour, el: h("i", { style: `left:${(hour / 24) * 100}%`, text: String(hour).padStart(2, "0") }) }));
  const fill = h("span", { class: "wx-fill" });
  const shown = h("strong", { class: "wx-from" });
  const range = h("input", { type: "range", min: 0, max: 24 * 60 - QUARTER, step: QUARTER, value: minutesOf(o.from), "aria-label": t("w.wx.when") });
  const show = () => {
    const at = minutesOf(o.from);
    fill.style.left = `${(at / (24 * 60)) * 100}%`;
    fill.style.width = `${(Math.min(o.minutes, 24 * 60 - at) / (24 * 60)) * 100}%`;
    shown.textContent = o.from;
    range.setAttribute("aria-valuetext", o.from);
    // A number under the bar would look out from it.
    for (const { el, hour } of marks) el.classList.toggle("under", at < hour * 60 + 75 && at + o.minutes > hour * 60);
  };
  range.addEventListener("input", () => {
    o.from = timeAt(Number(range.value));
    show();
    changed();
  });
  show();
  const day = h("div", { class: "wx-day-long" }, ...marks.map(({ el }) => el), fill, range);

  const long = pills("wx-long", t("w.wx.howLong"), HOW_LONG, (minutes) => [spanName(minutes * 60_000)], (minutes) => spanName(minutes * 60_000),
    (minutes) => o.minutes === minutes, (minutes) => { o.minutes = minutes; show(); });

  // The week as this language begins it; 2024-01-01 was a Monday.
  const first = firstWeekday(lang, navigator.language);
  const week = [...Array(7).keys()].map((i) => ((first + 6 + i) % 7) + 1);
  const nameOf = (day: number, weekday: "short" | "long") => dateFormat({ weekday }, lang).format(new Date(2024, 0, day));
  const days = pills("wx-week", t("w.wx.onDays"), week, (one) => [nameOf(one, "short")], (one) => nameOf(one, "long"), (one) => o.days.includes(one), (one) => {
    const next = o.days.includes(one) ? o.days.filter((day) => day !== one) : [...o.days, one].sort();
    // A time on no day is none: the last one stays.
    if (next.length) o.days = next;
  });

  return h("div", { class: "wx-edit" }, kinds, h("div", { class: "wx-row" }, shown, day), h("div", { class: "wx-row" }, long),
    h("div", { class: "wx-row" }, days, h("span", { class: "grow" }),
      drop ? h("button", { type: "button", class: "dash-btn dash-quiet", text: t("w.agenda.delete"), onclick: drop }) : null,
      h("button", { type: "button", class: "dash-btn dash-key", text: t("circle.seen"), onclick: done })));
}
