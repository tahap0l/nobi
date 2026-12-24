// The island's agenda, shared by the agenda card, the calendar's dots, the pill
// and the mascot's bubble. Rust keeps the file; this keeps a copy and listens
// for changes. Outside the app (the browser demo) it lives in memory.
//
// What comes again is one entry whose `date` is the next time. Whoever answers a
// note says so with `tick`, `later` or `seen`, never by putting it back with
// another date or a tick of its own: that would move or end a whole series.

import { getLang } from "../i18n/core";
import { answered, carried, dueAt, fresh, minutesOf, momentOf, rings, waits, type Answer } from "./agenda-rules";
import { Bridge, IS_TAURI, onEvent, type AgendaItem, type AgendaNotice } from "./bridge";
import { fallsOn } from "./repeat";

let items: AgendaItem[] = [];
/** The list as it was before the last change: the browser demo's undo. */
let before: AgendaItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();
/**
 * agenda.json is there but Nobi cannot read it: the card says so
 * rather than show an empty day, and Rust saves nothing over the file.
 */
let unreadable = false;
/** agenda.json was read but not whole: what was left out and where the file as it was is kept. */
let notice: AgendaNotice | null = null;
let askedAt = 0;
/** How often a card on screen asks again whether the file can be read now. */
const RECHECK_MS = 10_000;

function set(next: AgendaItem[] | null) {
  if (!next) return;
  unreadable = false;
  before = items;
  items = [...next].sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
  still = null;
  for (const fn of listeners) fn();
}

/** What waits for an answer, in the minute it was looked up for: the pill asks at every turn of its own. */
let still: { now: string; items: AgendaItem[] } | null = null;
/** The minute each of them was first found waiting: what rang while Nobi was closed is as new as any. */
let since = new Map<string, number>();
const call = (item: AgendaItem) => `${item.id} ${rings(item)}`;
/** For so many minutes a reminder nobody answers is news; then it steps back, and goes on waiting. */
const CALLS = 60;

/** Rust does it to the file, or this to the demo's list. */
async function change(ask: () => Promise<AgendaItem[]>, demo: () => AgendaItem[]) {
  if (IS_TAURI) return set(await ask());
  if (unreadable) throw new Error(demoRefusal());
  set(demo());
}

/** Asks Rust whether the file was read but not whole (at start, and after it changed outside Nobi). */
function fetchNotice() {
  void Bridge.agendaNotice().then((next) => {
    if (JSON.stringify(next) === JSON.stringify(notice)) return;
    notice = next;
    for (const fn of listeners) fn();
  });
}

/** Asks Rust for the list; `agenda_unreadable` is not an empty day. */
function fetchList() {
  askedAt = Date.now();
  void Bridge.agendaList().then(set, (err: unknown) => {
    const code = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
    if (code !== "agenda_unreadable" || unreadable) return;
    unreadable = true;
    items = [];
    for (const fn of listeners) fn();
  });
}

/** "YYYY-MM-DD" for a local date. */
export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

/**
 * The day the agenda card shows once the date moved on from `seen` to `today`
 * (Nobi runs for days): a card on the old today moves on with it, a day the
 * user went to stays, and an open editor keeps the day its note was started for.
 */
export function dayAfterRollover(shown: string, seen: string, today: string, editing: boolean): string {
  return shown === seen && !editing ? today : shown;
}

export const Agenda = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) {
      // `?agenda=unreadable` in the browser preview: the card as it looks when
      // agenda.json cannot be read.
      const demo = new URLSearchParams(location.search).get("agenda");
      if (demo === "unreadable") {
        unreadable = true;
        return;
      }
      // `?agenda=damaged`: the card after an agenda.json that was read but not whole.
      if (demo === "damaged") notice = { leftOut: 2, copy: "C:\\Users\\dev\\AppData\\Roaming\\Nobi\\agenda.json.unreadable-20261204-091500" };
      set(demoItems(demo));
      return;
    }
    fetchList();
    fetchNotice();
    void onEvent<AgendaItem[]>("agenda-changed", (next) => {
      set(next);
      fetchNotice();
    });
  },
  /** agenda.json was read but not whole, until the user dismisses it. */
  notice: () => notice,
  dismissNotice() {
    notice = null;
    for (const fn of listeners) fn();
    if (IS_TAURI) void Bridge.agendaNoticeDismiss();
  },
  /** agenda.json is there but cannot be read. */
  unreadable: () => unreadable,
  /**
   * While the file cannot be read, a card on screen asks again now and then:
   * a lock let go, a permission fixed, and the agenda is back.
   */
  recheck() {
    if (unreadable && IS_TAURI && Date.now() - askedAt > RECHECK_MS) fetchList();
  },
  all: () => items,
  on: (day: string) => items.filter((i) => i.date === day),
  /** What comes again and will fall on that day, besides the next time each has. */
  comingOn: (day: string) => items.filter((i) => i.repeat && !i.done && i.date < day && fallsOn(i.repeat, day)),
  /** What an earlier day left undone, the oldest first. */
  leftOver: (today = dayKey(new Date())) => items.filter((i) => i.date < today && !i.done),
  /** Moves all of it to today. A time that has gone by means nothing there; one still ahead does. */
  carryOver: (now = new Date()) => change(() => Bridge.agendaCarry(), () => carried(items, momentOf(now))),
  /** What has reminded and still waits for an answer, the latest first. */
  waiting(now = new Date()): AgendaItem[] {
    const at = momentOf(now);
    if (still?.now !== at) {
      still = { now: at, items: items.filter((i) => waits(i, at)).sort((a, b) => rings(b)!.localeCompare(rings(a)!)) };
      since = new Map(still.items.map((i) => [call(i), since.get(call(i)) ?? minutesOf(at)]));
    }
    return still.items;
  },
  /** Those of them that are news still. */
  calling(now = new Date()): AgendaItem[] {
    const at = minutesOf(momentOf(now));
    return Agenda.waiting(now).filter((i) => at - since.get(call(i))! < CALLS);
  },
  /** The next unfinished thing today that has a time still ahead, and that time: its own, or the one it was put off to. */
  next(now = new Date()): (AgendaItem & { time: string }) | undefined {
    const at = momentOf(now);
    const ahead = items.flatMap((i) => {
      const due = i.done ? null : dueAt(i, at);
      return due && due >= at && due.startsWith(at.slice(0, 10)) ? [{ ...i, time: due.slice(11) }] : [];
    });
    return ahead.sort((a, b) => a.time.localeCompare(b.time))[0];
  },
  /** The first thing on one of the `days` after today. */
  ahead(now = new Date(), days = 14): AgendaItem | undefined {
    const today = dayKey(now);
    const last = addDays(today, days);
    return items.find((i) => i.date > today && i.date <= last && !i.done);
  },
  put: (item: AgendaItem) => change(() => Bridge.agendaPut(item), () => [...items.filter((i) => i.id !== item.id), item]),
  remove: (id: string) => change(() => Bridge.agendaDelete(id), () => items.filter((i) => i.id !== id)),
  /** Done, or not after all. One that comes again leaves a tick on its day and goes on to the next. */
  tick: (item: AgendaItem, done = true) => answer(item.id, done ? "done" : "open"),
  /** Reminds again in so many minutes; "tomorrow" moves the note there. A series keeps its rule. */
  later: (item: AgendaItem, when: number | "tomorrow") => answer(item.id, when),
  /** Read, and no more than that: it stays in its day, and off the pill. */
  seen: (item: AgendaItem) => answer(item.id, "seen"),
  /** Takes the last change back, if it was about that note. */
  undo: (id: string) => change(() => Bridge.agendaUndo(id), () => before),
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  newId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
};

const answer = (id: string, what: Answer) =>
  change(() => Bridge.agendaAnswer(id, String(what)), () => answered(items, id, what, momentOf(new Date())));

/** What Rust answers a change while agenda.json cannot be read (agenda.rs), for the browser preview. */
function demoRefusal(): string {
  return getLang() === "tr"
    ? "Nobi agenda.json dosyasını okuyamadı, bu yüzden üzerine kaydetmiyor. Dosyayı kontrol edip yeniden dene."
    : "Nobi couldn't read agenda.json, so it doesn't save over it. Check the file, then try again.";
}

/**
 * `?agenda=` in the browser preview: "waiting" (a reminder nobody has answered), "many" (three of them),
 * "empty" (a day without anything), "full", "few" (as many as the small card holds); and see `load`.
 */
function demoItems(how: string | null): AgendaItem[] {
  const now = new Date();
  const today = dayKey(now);
  const tr = (new URLSearchParams(location.search).get("lang") ?? getLang()) === "tr";
  const L = (turkish: string, english: string) => (tr ? turkish : english);
  const monday = addDays(today, ((8 - now.getDay()) % 7) || 7);
  const sync = L("Haftalık ekip toplantısı", "Weekly team sync");
  const note = (id: string, text: string, date: string, time: string | null, more: Partial<AgendaItem> = {}): AgendaItem => ({ id, text, date, time, done: false, ...more });
  const later = [
    note("d5", L("Sunum provası", "Rehearse the talk"), addDays(today, 3), "11:00"),
    note("d7", sync, monday, "10:00", { early: 10, repeat: { every: "week", on: [1], since: "2026-11-02" } }),
  ];
  if (how === "empty") return later;
  const ago = (minutes: number) => momentOf(new Date(now.getTime() - minutes * 60_000));
  const missed = (id: string, text: string, minutes: number) => note(id, text, ago(minutes).slice(0, 10), ago(minutes).slice(11));
  const waiting = how === "waiting" || how === "many" ? [missed("w1", L("Bankayı ara", "Call the bank"), 20)] : [];
  if (how === "many") waiting.push(missed("w2", L("Çamaşırı as", "Hang up the laundry"), 65), missed("w3", L("Vitamin al", "Take the vitamins"), 190));
  const full = how === "full" ? ["12:15", "13:00", "16:00", "16:30", "17:45", "21:00"].map((time, i) => note(`f${i}`, L(`Görüşme ${i + 1}`, `Interview ${i + 1}`), today, time)) : [];
  return [
    ...(how === "few" ? [] : [note("d1", sync, today, "10:00", { done: true, of: "d7" })]),
    note("d2", L("PR #27'yi incele", "Review PR #27"), today, "14:30"),
    note("d3", L("Spor salonu", "Gym"), today, "19:00"),
    note("d4", L("Annemi ara", "Call mum"), addDays(today, 1), null),
    note("d6", L("Faturayı gönder", "Send the invoice"), addDays(today, -1), null),
    ...full, ...later,
    // What was due earlier today was seen then.
  ].map((item) => (item.done ? item : fresh(item, momentOf(now)))).concat(waiting);
}
