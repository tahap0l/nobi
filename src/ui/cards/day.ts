// The day card: the week, the chosen day's notes, and one line to type in. A time
// typed with a note makes it a reminder; what an earlier day left undone is said first.

import { Agenda, dayAfterRollover, dayKey, parseDay } from "../../core/agenda";
import type { AgendaItem } from "../../core/bridge";
import { readClockTime } from "../../core/clock-time";
import { Focus } from "../../core/focus";
import { leadingTime, readNote } from "../../core/quick-note";
import { State } from "../../core/state";
import { firstWeekday, weekCaption, weekDays } from "../../core/week";
import { dateFormat, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { LINE_ICONS, put, step, type Card } from "./shared";

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** What Rust said when it refused a change, in the island's language. */
function refusal(err: unknown): string {
  const raw = (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim();
  if (raw === "agenda_full") return t("w.agenda.full");
  // Rust's own sentences already come in the app's language.
  return !raw || raw.startsWith("save_failed") ? t("w.agenda.saveFailed") : raw;
}

/** "in 25 min", for the note that comes next. */
function ahead(time: string, now: Date): string {
  const [hours, minutes] = time.split(":").map(Number);
  const m = hours * 60 + minutes - now.getHours() * 60 - now.getMinutes();
  const span = m < 60 ? t("time.min", { n: m }) : m % 60 ? t("time.hmin", { h: Math.floor(m / 60), m: m % 60 }) : t("time.h", { n: m / 60 });
  return t("w.day.in", { time: span });
}

export function buildDay(): Card {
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
    const notes = days.map((date) => Agenda.on(dayKey(date)));
    const key = `${getLang()}/${today.toDateString()}/${offset}/${day}/${notes.map((n) => n.map((i) => (i.done ? "x" : "o")).join("")).join()}`;
    if (key === weekKey && !focusAfter) return;
    weekKey = key;
    const weekday = dateFormat({ weekday: "short" }, getLang());
    const full = dateFormat({ dateStyle: "full" }, getLang());
    strip.title = weekCaption(days, getLang());
    const todayIndex = days.findIndex((date) => date.toDateString() === today.toDateString());
    const chosen = days.findIndex((date) => dayKey(date) === day);
    const tabStop = cursor >= 0 ? cursor : Math.max(chosen, todayIndex, 0);
    const buttons = days.map((date, i) => {
      const k = dayKey(date);
      const open = notes[i].filter((x) => !x.done).length;
      const label = `${full.format(date)}${notes[i].length ? t("w.cal.open", { open }) : ""}`;
      const cls = [i === todayIndex && "today", i === chosen && "chosen", date.getDay() % 6 === 0 && "weekend"].filter(Boolean).join(" ");
      // One day in the Tab order; the arrow keys move between them.
      return h("button", {
        type: "button", role: "gridcell", class: `cal-day ${cls}`.trim(), style: `--i:${i}`, title: label, "aria-label": label,
        "aria-current": i === todayIndex ? "date" : undefined, "aria-selected": String(i === chosen), tabindex: i === tabStop ? 0 : -1,
        onclick: () => go(k),
      }, h("span", { class: "cal-weekday", text: weekday.format(date) }), h("strong", { text: String(date.getDate()) }),
      h("span", { class: "cal-dots", "aria-hidden": "true" }, ...notes[i].slice(0, 3).map((x) => h("i", { class: x.done ? "done" : "" }))));
    });
    week.replaceChildren(...buttons);
    if (focusAfter) {
      focusAfter = false;
      buttons[tabStop]?.focus();
    }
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
  /** The note being changed; null while a new one is typed. */
  let editing: AgendaItem | null = null;
  let time: string | null = null;
  let busy = false;
  /** A refusal, until something else is typed or some time has passed. */
  let trouble = "";
  let troubleTimer: number | undefined;
  const chipText = h("span");
  const chip = h("button", { type: "button", class: "day-chip", hidden: true, "data-typing": "", title: t("w.day.noTime"), "aria-label": t("w.day.noTime"), onclick: () => {
    time = null;
    input.focus();
    draw();
  } }, chipText, icon(LINE_ICONS.close, 9));
  const input = h("input", {
    type: "text", class: "day-input", maxlength: 200, "data-typing": "", enterkeyhint: "done", autocomplete: "off",
    placeholder: t("w.day.type"), "aria-label": t("w.agenda.placeholder"),
  });
  const save = h("button", { type: "submit", class: "day-save", title: t("w.agenda.saveTitle"), text: "Enter", "data-typing": "" });
  const form = h("form", { class: "day-form", "data-typing": "" }, chip, input, save);

  const complain = (message: string) => {
    trouble = message;
    window.clearTimeout(troubleTimer);
    troubleTimer = window.setTimeout(() => { trouble = ""; draw(); }, 8_000);
    draw();
  };
  const settle = (keep = false) => {
    if (!keep || editing) {
      input.value = "";
      time = null;
    }
    editing = null;
    trouble = "";
    draw();
  };
  input.addEventListener("input", (event) => {
    trouble = "";
    // "16:00 " at the start becomes a chip, and the caret stays where it was in the words.
    const lead = (event as InputEvent).isComposing || time ? null : leadingTime(input.value);
    if (lead) {
      const caret = Math.max(0, (input.selectionStart ?? input.value.length) - (input.value.length - lead.rest.length));
      time = lead.time;
      input.value = lead.rest;
      input.setSelectionRange(caret, caret);
    }
    draw();
  });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Backspace" && time && !input.selectionStart && !input.selectionEnd) {
      event.preventDefault();
      time = null;
      draw();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      settle(!editing);
      input.blur();
    } else if (event.key !== "Tab") {
      // The letters are the field's, not the row's below.
      event.stopPropagation();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void submit();
  });
  async function submit() {
    if (busy) return;
    const note = time ? { text: input.value.replace(/\s+/g, " ").trim(), time } : readNote(input.value);
    // "14:30" and nothing else is a time without a note.
    if (!note.text || readClockTime(note.text)) return complain(t("w.agenda.typeFirst"));
    busy = true;
    form.setAttribute("aria-busy", "true");
    try {
      await Agenda.put(editing
        ? { ...editing, text: note.text, time: note.time }
        : { id: Agenda.newId(), text: note.text, date: day, time: note.time, done: false });
      settle();
    } catch (err) {
      // Nothing is lost: what was typed stays.
      complain(refusal(err));
    } finally {
      busy = false;
      form.removeAttribute("aria-busy");
    }
  }

  // ── The day ──
  const says = h("span", { class: "day-says", role: "status" });
  const move = h("button", { type: "button", class: "day-act", text: t("w.day.move"), onclick: () => {
    void Agenda.carryOver().catch((err: unknown) => complain(refusal(err)));
  } });
  const back = h("button", { type: "button", class: "day-act", text: t("w.today"), onclick: () => go(dayKey(new Date())) });
  const head = h("div", { class: "day-head" }, says, move, back);
  const list = h("ul", { class: "agenda-list" });
  const el = h("div", { class: "day" }, h("div", { class: "day-top" }, strip, form), head, list);

  function go(to: string) {
    day = to;
    editing = null;
    if (to === dayKey(new Date())) offset = 0;
    draw();
  }

  function row(item: AgendaItem, next: boolean, now: Date) {
    const attempt = (what: Promise<void>) => void what.catch((err: unknown) => complain(refusal(err)));
    const check = h("button", {
      type: "button", class: "agenda-check", role: "checkbox", "aria-checked": String(item.done),
      "aria-label": item.done ? t("w.agenda.undone") : t("w.agenda.done"), onclick: () => attempt(Agenda.put({ ...item, done: !item.done })),
    });
    const text = h("button", { type: "button", class: "agenda-text", "data-typing": "", title: `${item.text}\n${t("w.agenda.clickToEdit")}`, onclick: () => {
      editing = item;
      time = item.time;
      input.value = item.text;
      trouble = "";
      draw();
      // The press may still hand the focus to what was pressed; the field gets it last.
      const take = () => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); };
      take();
      window.setTimeout(() => { if (editing === item && document.activeElement !== input) take(); }, 90);
    } }, item.time ? h("time", { class: "agenda-at", text: item.time }) : null, h("span", { class: "agenda-label", text: item.text }),
    next && item.time ? h("span", { class: "agenda-in", text: ahead(item.time, now) }) : null);
    return h("li", { class: `agenda-item${item.done ? " done" : ""}${editing?.id === item.id ? " editing" : ""}` }, check, text,
      item.done ? null : step(LINE_ICONS.timer, t("w.day.focus", { n: Focus.minutes() }), () => Focus.start(undefined, item.text), 13),
      step(LINE_ICONS.trash, t("w.agenda.delete"), () => attempt(Agenda.remove(item.id))));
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
      day = dayAfterRollover(day, seenToday, today, !!editing || !!input.value);
      seenToday = today;
    }
    // What is still to be done first.
    const items = [...Agenda.on(day)].sort((a, b) => Number(a.done) - Number(b.done));
    // The note was deleted elsewhere while it was being changed here.
    if (editing && !Agenda.all().some((i) => i.id === editing!.id)) {
      editing = null;
      input.value = "";
      time = null;
    }
    drawWeek();

    chip.hidden = !time;
    put(chipText, time ?? "");
    const typed = !!input.value.trim() || !!time;
    save.hidden = !typed;
    form.classList.toggle("editing", !!editing);

    // One line above the notes: what went wrong, what comes of what is typed, or what is to know of the day.
    const at = time ?? (typed ? readNote(input.value).time : null);
    const left = day === today ? Agenda.leftOver(today).length : 0;
    const past = !!at && (day < today || (day === today && at < hhmm(now)));
    const open = items.filter((i) => !i.done).length;
    const line = trouble
      || (typed ? (!at ? "" : `${at} · ${t(past ? "w.agenda.past" : State.settings.toastEnabled === false ? "w.agenda.noToasts" : "w.agenda.willRemind")}`)
        : left ? t("w.day.left", { n: left })
        : day === today ? ""
        : [dateFormat({ weekday: "long", day: "numeric", month: "long" }, getLang()).format(parseDay(day)), items.length ? t("w.agenda.count", { open, done: items.length - open }) : ""].filter(Boolean).join(" · "));
    put(says, line);
    says.title = line;
    says.classList.toggle("error", !!trouble);
    says.classList.toggle("warn", !trouble && (typed ? past : left > 0));
    move.hidden = !left || typed || !!trouble;
    back.hidden = day === today && !offset;
    head.hidden = !line && back.hidden;

    // agenda.json is there but cannot be read: not an empty day.
    const unreadable = Agenda.unreadable();
    const next = day === today ? Agenda.next(now)?.id : undefined;
    const key = JSON.stringify([getLang(), day, items, next && hhmm(now), next, editing?.id, unreadable, Agenda.notice(), Focus.minutes()]);
    if (key === listKey) return;
    listKey = key;
    const notice = damaged();
    list.replaceChildren(...(notice ? [notice] : []), ...(items.length
      ? items.map((item) => row(item, item.id === next, now))
      : [h("li", { class: `agenda-empty${unreadable ? " agenda-unreadable" : ""}`, role: unreadable ? "alert" : undefined, text: t(unreadable ? "w.agenda.unreadable" : "w.day.empty") })]));
  }

  Agenda.load();
  Agenda.subscribe(draw);
  draw();
  return {
    el,
    draw,
    // A file that could not be read is asked for again while the card shows.
    want: () => Agenda.recheck(),
  };
}

/** What the row under the sessions says of the day: the next note's time, else how many are open. */
export function dayInShort(): { text: string; tip: string; warn: boolean } {
  const now = new Date();
  const today = dayKey(now);
  const next = Agenda.next(now);
  const open = Agenda.on(today).filter((i) => !i.done).length + Agenda.leftOver(today).length;
  if (next) return { text: next.time!, tip: `${next.time} · ${next.text}`, warn: false };
  return { text: open ? t("w.day.open", { n: open }) : "", tip: "", warn: false };
}
