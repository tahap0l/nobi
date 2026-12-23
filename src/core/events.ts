// What the calendars the user keeps elsewhere have on. Rust reads them (src-tauri/src/agenda/calendars.rs) and
// never writes them; this holds the days that are shown. Others wrote what stands there, so it is shown as
// text and is none of the user's notes.

import { getLang } from "../i18n/core";
import { addDays, dayKey } from "./agenda";
import { minutesOf, momentOf } from "./agenda-rules";
import { Bridge, IS_TAURI, onEvent, type CalendarDays, type CalendarEvent, type CalendarLook } from "./bridge";

/** From its reminder on it is on the pill as news, and for so many minutes after it began, unless it is over sooner. */
const STANDS = 10;
/** From so many minutes before, a pill that has nothing else to say speaks of it. */
const NEARLY = 10;

/** The days at hand; Rust has a few more of them. */
const BEFORE = 7;
const AFTER = 60;
/** A page that shows a day asks again after so long. */
const LOOK_MS = 5 * 60_000;

interface Held extends CalendarDays {
  /** The first day, and the one after the last. */
  from: string;
  to: string;
}

let near: Held | null = null;
/** Days far from today, where somebody has gone to look. */
let far: Held | null = null;
/** Those that are on their way, and those nobody has asked for yet. */
let asked: Pick<Held, "from" | "to"> | null = null;
let missing: string[] = [];
let loaded = false;
let lookedAt = 0;
const listeners = new Set<() => void>();
const tell = () => {
  for (const fn of listeners) fn();
};

/** It is one to be reminded of, and nobody has joined it or put it away. */
const rings = (event: Rings) => event.early !== null && !event.allDay && !event.free && !event.over;
type Rings = Pick<CalendarEvent, "start" | "end" | "allDay" | "free" | "early" | "over">;

/** An event is about to begin, or has just begun. The same rule stands in Rust. */
export function waits(event: Rings, now: string): boolean {
  if (!rings(event)) return false;
  const [at, start, end] = [minutesOf(now), minutesOf(event.start), minutesOf(event.end)];
  const until = start + STANDS;
  return at >= start - event.early! && at < (end > start ? Math.min(end, until) : until);
}

/** It is on at some time of that day. */
export const isOn = (event: CalendarEvent, day: string): boolean =>
  event.start < `${addDays(day, 1)} 00:00` && (event.end > `${day} 00:00` || event.start.startsWith(day));

const demo = () => (IS_TAURI ? null : new URLSearchParams(location.search).get("calendar"));

async function days(from: string, to: string): Promise<Held | null> {
  const got = demo() ? demoDays(demo()!, from, to) : await Bridge.calendarDays(from, to);
  return got && { ...got, from, to };
}

async function fetchNear(): Promise<void> {
  lookedAt = Date.now();
  const today = dayKey(new Date());
  const got = await days(addDays(today, -BEFORE), addDays(today, AFTER));
  if (!got) return;
  near = got;
  tell();
  watch();
}

/** A page of a week or a month misses many days at once: they are asked for together, with some round them. */
function lacks(day: string): void {
  if (asked && day >= asked.from && day < asked.to) return;
  if (!missing.length) queueMicrotask(() => void fetchFar());
  missing.push(day);
}

async function fetchFar(): Promise<void> {
  const [first, last] = [missing.reduce((a, b) => (a < b ? a : b)), missing.reduce((a, b) => (a > b ? a : b))];
  missing = [];
  const span = (asked = { from: addDays(first, -14), to: addDays(last, 45) });
  const got = await days(span.from, span.to);
  if (asked !== span || !got) return;
  far = got;
  tell();
}

let waiting = "";
let turn: number | undefined;
/** What is about to begin changes by the minute: whoever shows it hears of that, for as long as there is any. */
function watch(): void {
  window.clearTimeout(turn);
  const now = Events.waiting().map((event) => event.id).join();
  if (now !== waiting) {
    waiting = now;
    tell();
  }
  // The next minute begins, give or take a frame.
  if (now) turn = window.setTimeout(watch, 60_050 - (Date.now() % 60_000));
}

export const Events = {
  load() {
    if (loaded) return;
    loaded = true;
    void fetchNear();
    void onEvent("calendars-changed", () => {
      far = asked = null;
      void fetchNear();
    });
    // Rust's minute has come round, and something begins.
    void onEvent("agenda-due", watch);
  },
  /** A card on screen: what was read a while ago is to be read again. */
  want() {
    if (near?.calendars.length && Date.now() - lookedAt > LOOK_MS) void fetchNear();
  },
  /** What is on that day, in order. Days nobody has asked for yet come in a moment. */
  on(day: string): CalendarEvent[] {
    if (!near?.calendars.length) return [];
    const held = [near, far].find((h) => h && day >= h.from && day < h.to);
    if (held) return held.events.filter((event) => isOn(event, day));
    lacks(day);
    return [];
  },
  /** All the days at hand have, in order. */
  all: (): CalendarEvent[] => near?.events ?? [],
  /** What is about to begin or has just begun: the one that is nearest to its beginning first. */
  waiting(now = new Date()): CalendarEvent[] {
    const at = momentOf(now);
    const off = (event: CalendarEvent) => Math.abs(minutesOf(event.start) - minutesOf(at));
    return Events.all().filter((event) => waits(event, at)).sort((a, b) => off(a) - off(b));
  },
  /** What begins in a few minutes, and is no news yet. */
  nearly(now = new Date()): CalendarEvent | undefined {
    const to = (event: CalendarEvent) => minutesOf(event.start) - minutesOf(momentOf(now));
    return Events.all().find((event) => rings(event) && to(event) > event.early! && to(event) <= NEARLY);
  },
  /** The calendars themselves: a name and a colour each. */
  calendars: (): readonly CalendarLook[] => near?.calendars ?? [],
  look: (event: CalendarEvent): CalendarLook | undefined => near?.calendars.find((c) => c.id === event.calendar),
  /** Some calendars publish when somebody is busy, and no more. */
  title: (event: CalendarEvent): string => event.title || (Events.look(event)?.name ?? ""),
  /** Opens its meeting. It is said no more then, but can be joined again from its row. */
  async join(event: CalendarEvent): Promise<boolean> {
    if (IS_TAURI) return !!(await Bridge.eventJoin(event.id));
    Events.over(event);
    return true;
  },
  /** Its reminder was read. */
  over(event: CalendarEvent) {
    for (const held of [near, far]) if (held) held.events = held.events.map((e) => (e.id === event.id ? { ...e, over: true } : e));
    watch();
    if (IS_TAURI) void Bridge.eventOver(event.id);
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/**
 * `?calendar=` in the browser preview: "soon" (a meeting in four minutes), "own" (the same on a firm's own server),
 * "on" (one that began three minutes ago), "nearly" (in eight), "day" (an ordinary day), "full" (a crowded one).
 */
function demoDays(how: string, from: string, to: string): CalendarDays {
  const now = new Date();
  const tr = (new URLSearchParams(location.search).get("lang") ?? getLang()) === "tr";
  const L = (turkish: string, english: string) => (tr ? turkish : english);
  const calendars = [{ id: "work", name: L("İş", "Work"), color: 0 }, { id: "home", name: L("Ev", "Home"), color: 3 }];
  const at = (minutes: number) => momentOf(new Date(now.getTime() + minutes * 60_000));
  const event = (calendar: string, title: string, start: string, end: string, more: Partial<CalendarEvent> = {}): CalendarEvent =>
    ({ id: `${title}${start}`, calendar, title, start, end, allDay: false, place: "", meet: null, free: false, early: 5, over: false, ...more });
  const plan = (minutes: number, meet: string | null) => event("work", L("Haftalık plan", "Weekly plan"), at(minutes), at(minutes + 60), { meet });
  const today = dayKey(now);
  const all = [
    event("home", L("Diş hekimi", "Dentist"), `${addDays(today, 1)} 09:30`, `${addDays(today, 1)} 10:00`, { place: "Kadıköy" }),
    event("home", L("Ada'nın doğum günü", "Ada's birthday"), `${addDays(today, 2)} 00:00`, `${addDays(today, 3)} 00:00`, { allDay: true, free: true }),
    event("work", L("Müşteri görüşmesi", "Customer call"), `${addDays(today, 5)} 14:00`, `${addDays(today, 5)} 15:00`, { meet: "Teams" }),
  ];
  if (how === "soon") all.push(plan(4, "Zoom"));
  if (how === "own") all.push(plan(4, "meet.example.org"));
  if (how === "on") all.push(plan(-3, "Google Meet"));
  if (how === "nearly") all.push(plan(8, "Zoom"));
  if (how === "day" || how === "full") {
    all.push(event("work", L("Haftalık plan", "Weekly plan"), `${today} 15:00`, `${today} 16:00`, { meet: "Zoom" }));
    all.push(event("home", L("Yılbaşı tatili", "New Year's holiday"), `${today} 00:00`, `${addDays(today, 2)} 00:00`, { allDay: true, free: true }));
  }
  if (how === "full") {
    ["09:00", "11:30", "13:00", "16:00", "17:30"].forEach((time, i) =>
      all.push(event("work", L(`Görüşme ${i + 1}`, `Interview ${i + 1}`), `${today} ${time}`, `${today} ${time.slice(0, 3)}45`, { meet: i % 2 ? "Teams" : null })));
  }
  const within = all.filter((e) => e.start < `${to} 00:00` && e.end > `${from} 00:00`);
  return { calendars, events: within.sort((a, b) => a.start.localeCompare(b.start)) };
}
