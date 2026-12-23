// The days of the day card as buttons, a number each and dots for what is on them: the week above the small card
// (day.ts), and here the month of the large one.

import { Agenda, addDays, dayKey, parseDay } from "../../core/agenda";
import { Events } from "../../core/events";
import { firstWeekday, monthDays } from "../../core/week";
import { capital } from "../../core/when-said";
import { dateFormat, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h } from "../dom";
import { colorOf } from "./day-event";
import { LINE_ICONS, put, step } from "./shared";

/** The names over seven days, short enough to stand side by side: "Mon", but "T2" where a short one is "Thứ 2". */
export function weekdayNames(days: readonly Date[]): string[] {
  const say = (weekday: "short" | "narrow") => days.map((date) => dateFormat({ weekday }, getLang()).format(date));
  const short = say("short").map((name) => name.replace(/\.$/, ""));
  return short.some((name) => name.length > 4) ? say("narrow") : short;
}

export interface Marks {
  /** A dot for each thing, those of the calendars first and in their colours. */
  dots: string[];
  /** The same in words, after the date in full. */
  label: string;
}

export function marksOf(date: Date): Marks {
  const day = dayKey(date);
  const notes = [...Agenda.on(day), ...Agenda.comingOn(day)];
  const events = Events.on(day);
  const open = notes.filter((note) => !note.done).length;
  const full = dateFormat({ dateStyle: "full" }, getLang()).format(date);
  return {
    dots: [...events.map(colorOf), ...notes.map((note) => (note.done ? "done" : ""))],
    label: `${full}${notes.length ? t("w.cal.open", { open }) : ""}${events.length ? t("w.cal.events", { n: events.length }) : ""}`,
  };
}

interface Cell {
  today: boolean;
  chosen: boolean;
  /** The one in the Tab order: the arrow keys go on to the others. */
  stop: boolean;
  go(): void;
  weekday?: string;
  /** Of the month before or after. */
  away?: boolean;
  style?: string;
}

export function dayCell(date: Date, marks: Marks, { today, chosen, stop, go, weekday, away, style }: Cell): HTMLButtonElement {
  const cls = ["cal-day", today && "today", chosen && "chosen", away && "away", date.getDay() % 6 === 0 && "weekend"].filter(Boolean).join(" ");
  return h("button", {
    type: "button", role: "gridcell", class: cls, style, title: marks.label, "aria-label": marks.label, "data-day": dayKey(date),
    "aria-current": today ? "date" : undefined, "aria-selected": String(chosen), tabindex: stop ? 0 : -1, onclick: go,
  }, weekday ? h("span", { class: "cal-weekday", text: weekday }) : null, h("strong", { text: String(date.getDate()) }),
  h("span", { class: "cal-dots", "aria-hidden": "true" }, ...marks.dots.slice(0, 3).map((dot) => (dot.startsWith("--") ? h("i", { class: "event", style: dot }) : h("i", { class: dot })))));
}

export interface Month {
  el: HTMLElement;
  /** Leafs to the month of that day. */
  show(day: string): void;
  /** The month of today is on the page. */
  isNow(): boolean;
  draw(): void;
}

export function buildMonth({ chosen, go }: { chosen(): string; go(day: string): void }): Month {
  /** The month on the page, by one of its days, and the day the keyboard is on. */
  let page = parseDay(chosen());
  let cursor = "";
  const name = h("strong", { class: "month-name", "aria-live": "polite" });
  const grid = h("div", { class: "month-grid", role: "grid" });
  const leaf = (by: number) => {
    page = new Date(page.getFullYear(), page.getMonth() + by, 1, 12);
    cursor = "";
    draw();
  };
  const el = h("div", { class: "month" }, h("div", { class: "month-head" },
    step(LINE_ICONS.previous, t("w.cal.prevMonth"), () => leaf(-1)), name, step(LINE_ICONS.next, t("w.cal.nextMonth"), () => leaf(1))), grid);

  let shown = "";
  function draw() {
    const today = dayKey(new Date());
    const days = monthDays(page, firstWeekday(getLang(), navigator.language));
    const marks = days.map(marksOf);
    const key = JSON.stringify([getLang(), today, chosen(), cursor, page.getMonth(), marks]);
    if (key === shown) return;
    shown = key;
    put(name, capital(dateFormat({ month: "long", year: "numeric" }, getLang()).format(page)));
    grid.setAttribute("aria-label", name.textContent!);
    const of = (date: Date) => date.getMonth() === page.getMonth();
    const keys = days.map(dayKey);
    const stop = [cursor, chosen(), today].find((day) => keys.includes(day) && of(parseDay(day))) ?? keys.find((_, i) => of(days[i]))!;
    const cells = days.map((date, i) => dayCell(date, marks[i], {
      today: keys[i] === today, chosen: keys[i] === chosen(), stop: keys[i] === stop, away: !of(date), go: () => go(keys[i]),
    }));
    const held = grid.contains(document.activeElement);
    grid.replaceChildren(h("div", { class: "month-row", role: "row" }, ...weekdayNames(days.slice(0, 7)).map((text) => h("span", { class: "cal-weekday", role: "columnheader", text }))),
      ...[0, 1, 2, 3, 4, 5].map((week) => h("div", { class: "month-row", role: "row" }, ...cells.slice(week * 7, week * 7 + 7))));
    if (held) cells[keys.indexOf(stop)].focus();
  }

  grid.addEventListener("keydown", (event) => {
    const day = (document.activeElement as HTMLElement | null)?.dataset.day;
    if (!day) return;
    const weekday = (parseDay(day).getDay() - (firstWeekday(getLang(), navigator.language) % 7) + 7) % 7;
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday, PageUp: "before", PageDown: "after" }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    cursor = typeof by === "number" ? addDays(day, by) : sameDay(day, by === "after" ? 1 : -1);
    page = parseDay(cursor);
    draw();
  });

  return {
    el,
    draw,
    show(day) {
      page = parseDay(day);
      cursor = "";
    },
    isNow: () => dayKey(page).slice(0, 7) === dayKey(new Date()).slice(0, 7),
  };
}

/** The same day a month on, or the last there is: the 31st goes to the 30th. */
function sameDay(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number);
  const last = new Date(year, month + months, 0, 12).getDate();
  return dayKey(new Date(year, month - 1 + months, Math.min(date, last), 12));
}
