// The day card's line: a note in the user's own words. What was understood of them (core/note-line.ts)
// stands below the field in pieces; a press on one gives its words back.

import { Agenda } from "../../core/agenda";
import { earlyName, ruleName, timesName } from "../../core/agenda-said";
import { momentOf } from "../../core/agenda-rules";
import type { AgendaItem } from "../../core/bridge";
import { notesOf, readLine, stillThere, wordsRead, type NoteLine } from "../../core/note-line";
import type { Rule } from "../../core/repeat";
import { capital, dayName } from "../../core/when-said";
import { getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { dictateButton } from "../dictate";
import { h, icon } from "../dom";
import { LINE_ICONS } from "./shared";

export const BELL = "M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 2H4.4zM10 21.3h4";
/** It comes again. */
export const AGAIN = "M4 11a8 8 0 0 1 14.2-4.2L20 9M20 4v5h-5M20 13a8 8 0 0 1-14.2 4.2L4 15M4 20v-5h5";
/** How many minutes early a note can remind: a press goes on to the next one. */
const EARLY = [0, 5, 10, 30, 60, 1_440];

export interface LineHooks {
  /** The day the card shows. */
  day(): string;
  /** Something is understood differently now. */
  changed(): void;
  complain(why: string): void;
  /** Rust refused it: what was typed stays. */
  refused(err: unknown): void;
  /** One note, or one for each time of the line; the first is the one that was changed, if one was. */
  saved(notes: AgendaItem[]): void;
  /** A day was typed and nothing else. */
  go(day: string): void;
}

export interface DayLine {
  form: HTMLFormElement;
  /** What was understood, for the line below the field. */
  pieces: HTMLElement;
  /** What is typed, understood; null while nothing is. */
  read(): NoteLine | null;
  readonly editing: AgendaItem | null;
  edit(item: AgendaItem): void;
  clear(): void;
  /** Nobody sees it any more: a note that was opened and not changed is let go. What was typed stays. */
  rest(): void;
  draw(line: NoteLine | null): void;
}

export function buildDayLine(hooks: LineHooks): DayLine {
  /** The note being changed; null while a new one is typed. */
  let editing: AgendaItem | null = null;
  // What holds where the words say nothing else: the time and the rule of the note being changed, until they are taken off.
  let time: string | null = null;
  let repeat: Rule | null = null;
  let early = 0;
  /** Words that were given back. */
  let kept: string[] = [];
  /** The day on the card is meant, though the time has gone by there. */
  let here = false;
  let busy = false;

  const input = h("input", {
    type: "text", class: "day-input", maxlength: 200, "data-typing": "", enterkeyhint: "done", autocomplete: "off",
    placeholder: t("w.day.type"), "aria-label": t("w.agenda.placeholder"),
  });
  const save = h("button", { type: "submit", class: "day-save", title: t("w.agenda.saveTitle"), text: "Enter", "data-typing": "" });
  // A note can be said instead of typed: it stands in the line until Enter keeps it.
  const speaks = dictateButton(input, "note");
  const form = h("form", { class: "day-form", "data-typing": "" }, input, speaks.el, save);
  const pieces = h("div", { class: "day-pieces", hidden: true });

  function read(): NoteLine | null {
    if (!editing && !input.value.trim()) return null;
    kept = stillThere(input.value, kept, getLang());
    return readLine(input.value, { date: editing?.date ?? hooks.day(), time, repeat }, new Date(), getLang(), kept, here);
  }

  function clear() {
    editing = null;
    input.value = "";
    time = repeat = null;
    early = 0;
    kept = [];
    here = false;
    hooks.changed();
  }

  function rest() {
    const was = editing;
    if (was && input.value === was.text && time === was.time && early === (was.early ?? 0) && repeat === (was.repeat ?? null)) clear();
  }

  /** One thing that was understood. `press`: what taking it off does. */
  function piece(text: string, press: () => void, path = ""): HTMLElement {
    const label = `${t("w.day.takeOff")}: ${text}`;
    return h("button", { type: "button", class: "day-chip", "data-typing": "", title: label, "aria-label": label, onclick: () => {
      press();
      input.focus();
      hooks.changed();
    } }, path ? icon(path, 11) : null, h("span", { text }), icon(LINE_ICONS.close, 9));
  }

  let shown = "";
  function draw(line: NoteLine | null) {
    // Where somebody can listen is known only once Nobi has started.
    speaks.place();
    save.hidden = !line;
    form.classList.toggle("editing", !!editing);
    const key = line ? JSON.stringify([getLang(), hooks.day(), { ...line, text: "" }, early, momentOf(new Date())]) : "";
    if (key === shown) return;
    shown = key;
    const all: HTMLElement[] = [];
    if (line) {
      const { said } = line;
      const back = (words: string[], otherwise: () => void = () => {}) => () => (words.length ? void kept.push(...words) : otherwise());
      if (line.repeat) all.push(piece(ruleName(line.repeat), back(said.repeat, () => { repeat = null; }), AGAIN));
      // Where the note goes, when that is another day than the one on the card.
      if (said.day.length || (line.date !== hooks.day() && !line.repeat)) {
        all.push(piece(capital(dayName(line.date)), line.moved ? () => { here = true; } : back(said.day.length ? said.day : said.time)));
      }
      if (line.time) {
        // "This evening" names both a day and a time.
        const words = said.time.length ? said.time : line.time === time ? [] : said.day;
        all.push(piece(timesName(line.time, line.also)!, back(words, () => { time = null; })));
        if (`${line.date} ${line.time}` > momentOf(new Date())) all.push(bell());
      }
    }
    pieces.hidden = !all.length;
    pieces.replaceChildren(...all);
  }

  /** How early it reminds: on time, unless somebody presses it. */
  function bell(): HTMLElement {
    return h("button", { type: "button", class: "day-chip day-early", "data-typing": "", title: t("w.day.howEarly"), onclick: () => {
      early = EARLY[(EARLY.indexOf(early) + 1) % EARLY.length];
      input.focus();
      hooks.changed();
    } }, icon(BELL, 11), h("span", { text: earlyName(early) }));
  }

  async function submit() {
    const line = read();
    if (busy) return;
    if (!line?.text) {
      // "Friday" and nothing else: that is the day somebody wants to see.
      if (!editing && line?.said.day.length && !line.time && !line.repeat) {
        const { date } = line;
        clear();
        return hooks.go(date);
      }
      return hooks.complain(t("w.agenda.typeFirst"));
    }
    busy = true;
    form.setAttribute("aria-busy", "true");
    const [first, ...more] = notesOf(line, early, editing, Agenda.newId, new Date());
    const kept: AgendaItem[] = [];
    try {
      // The first of them last: it may be one that was changed, and only the last change can be taken back.
      for (const note of [...more, first]) {
        await Agenda.put(note);
        kept.push(note);
      }
      clear();
      hooks.saved([first, ...more]);
    } catch (err) {
      // All of them or none: what was typed stays, and Enter would make the first ones again.
      for (const note of kept) await Agenda.remove(note.id).catch(() => {});
      hooks.refused(err);
    } finally {
      busy = false;
      form.removeAttribute("aria-busy");
    }
  }

  input.addEventListener("input", () => {
    if (!input.value.trim() && !editing) {
      kept = [];
      here = false;
      early = 0;
    }
    hooks.changed();
  });
  // The words of this language are gathered before the first letter comes (core/when.ts).
  input.addEventListener("focus", () => void wordsRead("1", new Date(), getLang()));
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      // A note that was being changed is left as it was; what was typed for a new one stays.
      if (editing) clear();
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

  return {
    form,
    pieces,
    read,
    get editing() {
      return editing;
    },
    edit(item) {
      editing = item;
      time = item.time;
      repeat = item.repeat ?? null;
      early = item.early ?? 0;
      here = false;
      input.value = item.text;
      // "Friday's report" was a note before: its words are no appointment now.
      kept = wordsRead(item.text, new Date(), getLang());
      hooks.changed();
      // The press may still hand the focus to what was pressed; the field gets it last.
      const take = () => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); };
      take();
      window.setTimeout(() => { if (editing === item && document.activeElement !== input) take(); }, 90);
    },
    clear,
    rest,
    draw,
  };
}
