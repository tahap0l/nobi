// The day card: the week, the chosen day's notes, and one line to type in, in the
// user's own words (day-line.ts). A time makes a note a reminder. Two rows are seen
// without scrolling, and they are the next two: what waits for an answer comes first.
// Among the notes stand the events of the user's other calendars (day-event.ts).
// Opened large it has a month in the week's place (day-month.ts), and after the day
// what comes on the days that follow.

import { Agenda, dayAfterRollover, dayKey, parseDay } from "../../core/agenda";
import { comes, minutesOf, momentOf } from "../../core/agenda-rules";
import { ruleName, sinceName, spanTo, whenName } from "../../core/agenda-said";
import type { AgendaItem } from "../../core/bridge";
import { comingAhead, comingNext, following, inOrder, isEvent, type Entry } from "../../core/coming";
import { Events } from "../../core/events";
import { similar } from "../../core/note-line";
import { Focus } from "../../core/focus";
import { isSong } from "../../core/player";
import { capital, dayName, daysName, daysOff, momentName } from "../../core/when-said";
import { firstWeekday, weekCaption, weekDays, weeksTo } from "../../core/week";
import { dateFormat, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { eventRow } from "./day-event";
import { AGAIN, BELL, buildDayLine } from "./day-line";
import { buildMonth, dayCell, marksOf, weekdayNames } from "./day-month";
import { LINE_ICONS, put, step, type Card } from "./shared";

const STAR = "M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8z";
/** What came of the last thing done here can be taken back for so long. */
const UNDO_MS = 8_000;

/** What Rust said when it refused a change, in the island's language. */
function refusal(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
  if (raw === "agenda_full") return t("w.agenda.full");
  // Rust's own sentences already come in the app's language.
  return !raw || raw.startsWith("save_failed") ? t("w.agenda.saveFailed") : raw;
}

/** When a note is, on the day the list is about: a moment of today needs no day. */
const whenOf = (moment: string, now: Date) => (moment.startsWith(dayKey(now)) ? moment.slice(11) : momentName(moment.slice(0, 10), moment.slice(11) || null, now));

/** `addCalendar`: opens the settings where one is added. */
export function buildDay(addCalendar: () => void): Card {
  let day = dayKey(new Date());
  // The day last taken for today: Nobi runs for days, and the card goes on with the date.
  let seenToday = day;
  let offset = 0;

  // ── The week ──
  let direction = 0;
  let cursor = -1;
  let focusAfter = false;
  // A grid of one row: ARIA puts a grid's cells in a row.
  const week = h("div", { class: "cal-week", role: "row" });
  const goWeek = (by: number) => {
    offset += by;
    direction = by;
    drawWeek();
  };
  const strip = h("div", { class: "day-strip" },
    step(LINE_ICONS.previous, t("w.cal.prevWeek"), () => goWeek(-1)),
    h("div", { class: "cal-grid", role: "grid", "aria-label": t("w.cal.label") }, week),
    step(LINE_ICONS.next, t("w.cal.nextWeek"), () => goWeek(1)));

  let weekKey = "";
  function drawWeek() {
    const today = new Date();
    const firstDay = firstWeekday(getLang(), navigator.language);
    const days = weekDays(today, firstDay, offset);
    const marks = days.map(marksOf);
    const key = `${getLang()}/${today.toDateString()}/${offset}/${day}/${JSON.stringify(marks)}`;
    if (key === weekKey && !focusAfter) return;
    weekKey = key;
    // Chosen with a key: the keyboard stays on that day.
    const held = focusAfter || week.contains(document.activeElement);
    const names = weekdayNames(days);
    strip.title = weekCaption(days, getLang());
    const todayIndex = days.findIndex((date) => date.toDateString() === today.toDateString());
    const chosen = days.findIndex((date) => dayKey(date) === day);
    const tabStop = cursor >= 0 ? cursor : Math.max(chosen, todayIndex, 0);
    const buttons = days.map((date, i) => dayCell(date, marks[i], {
      today: i === todayIndex, chosen: i === chosen, stop: i === tabStop, weekday: names[i], style: `--i:${i}`, go: () => go(dayKey(date)),
    }));
    week.replaceChildren(...buttons);
    focusAfter = false;
    if (held) buttons[tabStop]?.focus();
    delete week.dataset.slide;
    if (direction) {
      // Restart the slide.
      void week.offsetWidth;
      week.dataset.slide = direction > 0 ? "next" : "prev";
      direction = 0;
    }
  }
  week.addEventListener("keydown", (event) => {
    const buttons = [...week.querySelectorAll<HTMLButtonElement>(".cal-day")];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: 6, PageUp: at - 7, PageDown: at + 7 }[event.key];
    if (at < 0 || to === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    // Past either end: the week before or after, on the matching day.
    cursor = (to + 7) % 7;
    if (to >= 0 && to <= 6) {
      buttons.forEach((b, i) => { b.tabIndex = i === to ? 0 : -1; });
      buttons[to].focus();
    } else {
      focusAfter = true;
      goWeek(to < 0 ? -1 : 1);
    }
  });

  // ── The line to type in ──
  /** A refusal, until something else is typed or some time has passed. */
  let trouble = "";
  let troubleTimer: number | undefined;
  /** What was just done to the note `id`, while it can be taken back; `more`: the notes that came with it. */
  let told: { text: string; id: string; more: string[] } | null = null;
  let toldTimer: number | undefined;

  const complain = (message: string) => {
    trouble = message;
    window.clearTimeout(troubleTimer);
    troubleTimer = window.setTimeout(() => { trouble = ""; draw(); }, 8_000);
    draw();
  };
  const refused = (err: unknown) => complain(refusal(err));
  const tell = (text: string, id: string, more: string[] = []) => {
    told = { text, id, more };
    window.clearTimeout(toldTimer);
    toldTimer = window.setTimeout(untell, UNDO_MS);
    draw();
  };
  /** Not under the pointer: the first note would move up to where it is about to press. */
  const untell = () => {
    if (head.matches(":hover")) toldTimer = window.setTimeout(untell, 1_000);
    else {
      told = null;
      draw();
    }
  };
  /** Does it; `then` says what came of it, if that isn't plain to see. */
  const attempt = (work: Promise<void>, id = "", then?: () => string) => {
    trouble = "";
    void work.then(() => { if (then) tell(then(), id); }, refused);
  };
  /** The note as it stands now, after Rust has done something to it. */
  const standing = (id: string) => Agenda.all().find((i) => i.id === id);
  const remindsAt = (id: string) => () => {
    const item = standing(id);
    return t("w.day.remind", { when: item ? whenOf(item.later ?? `${item.date} ${item.time ?? ""}`.trim(), new Date()) : "" });
  };

  const line = buildDayLine({
    day: () => day,
    changed: () => { trouble = ""; draw(); },
    complain,
    refused,
    go,
    saved([note, ...more]) {
      // Seen on the card, it needs no words.
      if (note.date === day && !note.repeat) return;
      tell(t(note.time && !note.seen ? "w.day.remind" : "w.day.saved", { when: whenName({ ...note, also: more }) }), note.id, more.map(({ id }) => id));
    },
  });

  // ── The day ──
  const says = h("span", { class: "day-says", role: "status" });
  const undo = h("button", { type: "button", class: "day-act", text: t("w.day.undo"), onclick: () => {
    const { id, more } = told!;
    told = null;
    attempt(more.reduce((work, other) => work.then(() => Agenda.remove(other)), Agenda.undo(id)));
  } });
  const move = h("button", { type: "button", class: "day-act", text: t("w.day.move"), onclick: () => {
    const [first] = Agenda.leftOver();
    if (first) attempt(Agenda.carryOver(), first.id, () => t("w.day.moved"));
  } });
  const back = h("button", { type: "button", class: "day-act", text: t("w.today"), onclick: () => go(dayKey(new Date())) });
  const head = h("div", { class: "day-head" }, line.pieces, says, undo, move, back);
  const list = h("ul", { class: "agenda-list" });
  const goesOn = () => list.classList.toggle("goes-on", list.scrollHeight - list.clientHeight - list.scrollTop > 4);
  list.addEventListener("scroll", goesOn, { passive: true });
  const top = h("div", { class: "day-top" }, strip, line.form);
  const el = h("div", { class: "day" }, top, head, list);

  // ── Opened large ──
  const month = buildMonth({ chosen: () => day, go });
  const legend = h("ul", { class: "month-legend" });
  const beside = h("div", { class: "day-beside" });
  const wideEl = h("div", { class: "day day-wide" }, h("div", { class: "day-side" }, month.el, legend,
    h("button", { type: "button", class: "day-act", text: t("w.cal.add"), onclick: addCalendar })), beside);
  let wide = false;
  /** There is one line, one head and one list: they stand in whichever of the two is open, with all that was typed. */
  function open(large: boolean) {
    if (wide === large) return;
    wide = large;
    if (wide) {
      month.show(day);
      beside.append(line.form, head, list);
    } else {
      top.append(line.form);
      el.append(head, list);
    }
    listKey = "";
  }

  function go(to: string) {
    day = to;
    offset = weeksTo(new Date(), parseDay(to), firstWeekday(getLang(), navigator.language));
    month.show(to);
    if (line.editing) line.clear();
    else draw();
  }

  /**
   * `on`: the day whose page it stands on. `next`: when it is due, if it is the next thing today. `found`: it stands
   * among notes of other days. Whatever is not of its page's day says which is its own.
   */
  function row(item: AgendaItem, now: Date, { on = day, next = "", found = false } = {}) {
    // One of the times a series will come: what can be ticked is the next.
    const later = !found && comes(item, on);
    const waits = !found && !later && Agenda.waiting(now).includes(item);
    const check = later ? h("span", { class: "agenda-comes" }, icon(AGAIN, 13)) : h("button", {
      type: "button", class: "agenda-check", role: "checkbox", "aria-checked": String(item.done),
      "aria-label": item.done ? t("w.agenda.undone") : t("w.agenda.done"),
      onclick: () => attempt(Agenda.tick(item, !item.done), item.id, item.repeat && !item.done ? () => {
        const on = standing(item.id);
        return on ? t("w.day.again", { when: momentName(on.date, on.time) }) : "";
      } : undefined),
    });
    const elsewhere = found || (item.date !== on && !later);
    const at = elsewhere ? capital(momentName(item.date, item.time, now)) : item.time;
    const tip = [item.text, item.repeat ? ruleName(item.repeat) : "", t("w.agenda.clickToEdit")].filter(Boolean).join("\n");
    const text = h("button", { type: "button", class: "agenda-text", "data-typing": "", title: tip, onclick: () => {
      if (found) go(item.date);
      trouble = "";
      line.edit(item);
    } }, at ? h("time", { class: "agenda-at", text: at }) : null, h("span", { class: "agenda-label", text: item.text }),
    item.repeat && !later ? icon(AGAIN, 11) : null,
    waits ? h("span", { class: "agenda-in", text: sinceName(item, now) })
      : next ? h("span", { class: "agenda-in", text: spanTo(`${dayKey(now)} ${next}`, now) })
      // Put off: its place among the others is that of its reminder.
      : !later && item.later && item.later > momentOf(now) ? h("span", { class: "agenda-in agenda-off" }, icon(BELL, 10), whenOf(item.later, now)) : null);
    const cls = ["agenda-item", item.done && "done", isSong(item.text) && "song", waits && "waits", line.editing?.id === item.id && "editing"].filter(Boolean).join(" ");
    return h("li", { class: cls }, check, text, ...(waits ? answers(item) : steps(item)));
  }

  /** What can be done with a reminder that waits, besides its tick. */
  function answers(item: AgendaItem): HTMLElement[] {
    const later = (text: string, when: number | "tomorrow", tip?: string) => h("button", {
      type: "button", class: "agenda-later", text, title: tip, onclick: () => attempt(Agenda.later(item, when), item.id, remindsAt(item.id)),
    });
    const [ten, hour] = [t("time.min", { n: 10 }), t("time.h", { n: 1 })];
    return [
      later(`+${ten}`, 10, t("w.day.in", { time: ten })), later(`+${hour}`, 60, t("w.day.in", { time: hour })), later(t("w.agenda.tomorrow"), "tomorrow"),
      step(LINE_ICONS.close, t("w.day.seen"), () => attempt(Agenda.seen(item)), 11),
    ];
  }

  function steps(item: AgendaItem): (HTMLElement | null)[] {
    const star = step(STAR, t("w.day.star"), () => attempt(Agenda.put({ ...item, star: !item.star })), 13);
    star.classList.add("agenda-star");
    star.setAttribute("aria-pressed", String(!!item.star));
    return [
      item.done ? null : star,
      item.done ? null : step(LINE_ICONS.timer, t("w.day.focus", { n: Focus.minutes() }), () => Focus.start(undefined, item.text), 13),
      step(LINE_ICONS.trash, t("w.agenda.delete"), () => attempt(Agenda.remove(item.id), item.id, () => t("w.day.deleted"))),
    ];
  }

  /** agenda.json was read but not whole: how much was left out and where the file as it was is kept, until dismissed. */
  function damaged(): HTMLElement | null {
    const damage = Agenda.notice();
    if (!damage) return null;
    const file = damage.copy?.split(/[\\/]/).pop() ?? "";
    const what = damage.leftOut == null ? t("agenda.damaged.whole") : t("agenda.damaged.items", { n: damage.leftOut });
    const where = damage.copy ? t("agenda.damaged.kept", { file }) : t("agenda.damaged.noCopy");
    return h("li", { class: "agenda-damaged" },
      h("span", { class: "agenda-damaged-text", title: damage.copy ?? "", text: `${what} ${where}` }),
      step(LINE_ICONS.close, t("agenda.damaged.dismiss"), () => Agenda.dismissNotice(), 10));
  }

  let listKey = "";
  function draw() {
    const now = new Date();
    const today = dayKey(now);
    if (today !== seenToday) {
      day = dayAfterRollover(day, seenToday, today, !!line.read());
      seenToday = today;
    }
    // The note was deleted elsewhere while it was being changed here.
    if (line.editing && !standing(line.editing.id)) return line.clear();
    if (wide) drawSide();
    else drawWeek();

    const typed = line.read();
    line.draw(typed);
    // What reminds a day ahead, or was put off over midnight, waits on today's page.
    const elsewhere = day === today ? Agenda.waiting(now).filter((i) => i.date !== day) : [];
    const items = [...Agenda.on(day), ...Agenda.comingOn(day), ...elsewhere];
    const events = Events.on(day);
    const rows = inOrder([...events, ...items], day, momentOf(now));
    // While somebody writes a note, those that say the same are shown: it may be there already.
    const alike = typed && !line.editing ? similar(Agenda.all(), typed.text, getLang()) : [];

    // One line above the notes: what went wrong, what was understood, what was just done, or what is to know of the day.
    const left = day === today ? Agenda.leftOver(today).length : 0;
    const open = items.filter((i) => !i.done).length;
    const said = trouble
      || (typed ? (alike.length ? t("w.day.similar") : "")
        : told ? told.text
        : left ? t("w.day.left", { n: left })
        // Opened large, each day has its name above it.
        : day === today || wide ? ""
        : [dateFormat({ weekday: "long", day: "numeric", month: "long" }, getLang()).format(parseDay(day)), items.length ? t("w.agenda.count", { open, done: items.length - open }) : ""].filter(Boolean).join(" · "));
    put(says, said);
    says.title = said;
    says.classList.toggle("error", !!trouble);
    says.classList.toggle("warn", !trouble && !typed && !told && left > 0);
    undo.hidden = !told || !!typed || !!trouble;
    move.hidden = !left || !!typed || !!told || !!trouble;
    back.hidden = (day === today && (wide ? month.isNow() : !offset)) || !!typed;
    // It stays while somebody types: the notes below would jump with every word that is understood.
    head.hidden = !said && !typed && back.hidden;
    head.classList.toggle("typing", !!typed);

    // agenda.json is there but cannot be read: not an empty day.
    const unreadable = Agenda.unreadable();
    const next = day === today ? comingNext(now) : undefined;
    // What is said of a row, and its place, go with the minute.
    const moves = day === today && (!!next || !!events.length || Agenda.waiting(now).length > 0);
    const first = !rows.length && day === today && !wide ? comingAhead(now) : undefined;
    const after = wide && !alike.length ? following(day, rows, now) : [];
    const key = JSON.stringify([getLang(), day, rows, after, alike, moves && momentOf(now), next, line.editing?.id, unreadable, first, Agenda.notice(), Focus.minutes(), Events.calendars()]);
    if (key === listKey) return;
    listKey = key;
    const notice = damaged();
    // Where the whole day is before one's eyes, only what is near says how near.
    const far = wide && next && minutesOf(`${today} ${next.time}`) - minutesOf(momentOf(now)) > 60;
    const coming = (id: string) => (id === next?.id && !far ? next.time : "");
    const draws = (on: string) => (one: Entry) => (isEvent(one)
      // In the narrower list a meeting's button needs the room.
      ? eventRow(one, on, now, coming(one.id) && !(wide && one.meet) ? spanTo(one.start, now) : "", () => complain(t("w.event.failed")))
      : row(one, now, { on, next: coming(one.id) }));
    list.replaceChildren(...(notice ? [notice] : []), ...(alike.length ? alike.map((item) => row(item, now, { found: true })) : [
      ...(wide ? [heading(day, now)] : []),
      ...(rows.length ? rows.map(draws(day)) : [h("li", { class: `agenda-empty${unreadable ? " agenda-unreadable" : ""}`, role: unreadable ? "alert" : undefined },
        h("span", { text: t(unreadable ? "w.agenda.unreadable" : "w.day.empty") }),
        first ? h("span", { class: "agenda-first", text: t("w.day.first", { what: `${momentName(first.date, first.time, now)} · ${first.text}` }) }) : null)]),
      ...after.flatMap((later) => [heading(later.day, now), ...later.entries.map(draws(later.day))]),
    ]));
    // Whole rows, two of them or three; what is below those shows as a fade.
    el.classList.toggle("three", !wide && rows.length > 2);
    window.requestAnimationFrame?.(goesOn);
  }

  /** A day's name above its rows, and how far off it is; today's and tomorrow's have the date there. */
  function heading(on: string, now: Date): HTMLElement {
    const off = daysOff(on, now);
    const far = Math.abs(off) > 1 ? daysName(off) : dateFormat({ weekday: "long", day: "numeric", month: "long" }, getLang()).format(parseDay(on));
    return h("li", { class: "agenda-day" }, h("h3", { text: capital(dayName(on, now)) }), h("span", { text: far }));
  }

  let sideKey = "";
  /** The month, and whose colours the bars and dots are. */
  function drawSide() {
    month.draw();
    const calendars = Events.calendars();
    const key = JSON.stringify(calendars);
    if (key === sideKey) return;
    sideKey = key;
    legend.replaceChildren(...calendars.map((c) => h("li", { title: c.name, style: `--cal: var(--cal-${c.color})` }, h("i", { class: "event" }), h("span", { text: c.name }))));
  }

  Agenda.load();
  Events.load();
  Agenda.subscribe(draw);
  Events.subscribe(draw);
  draw();
  const card = (large: boolean): Card => ({
    el: large ? wideEl : el,
    draw(shown) {
      open(large);
      if (!shown) line.rest();
      draw();
    },
    want() {
      // A file that could not be read is asked for again while the card shows.
      Agenda.recheck();
      Events.want();
    },
  });
  return { ...card(false), large: () => card(true) };
}

/** What the row under the sessions says of the day: what is about to begin or waits, the time of what comes next, else how many notes are open. */
export function dayInShort(): { text: string; tip: string; warn: boolean } {
  const now = new Date();
  const today = dayKey(now);
  const [begins] = Events.waiting(now);
  if (begins) return { text: begins.start.slice(11), tip: `${Events.title(begins)} · ${spanTo(begins.start, now)}`, warn: true };
  const [waits] = Agenda.waiting(now);
  if (waits) return { text: waits.time ?? "", tip: `${waits.text} · ${sinceName(waits, now)}`, warn: true };
  const next = comingNext(now);
  const open = Agenda.on(today).filter((i) => !i.done).length + Agenda.leftOver(today).length;
  if (next) return { text: next.time, tip: `${next.time} · ${next.text}`, warn: false };
  return { text: open ? t("w.day.open", { n: open }) : "", tip: "", warn: false };
}
