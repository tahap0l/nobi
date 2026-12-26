// What a line takes off the agenda or the timers (src/core/cancel.ts), as the bubble offers it: a row that names what was
// found, and once that is pressed each of them with a button of its own. Nothing goes before that button is pressed, and
// what went can be taken back. Where nothing matches, it says so, and the other ways to take the line stand below it.
//
// What the calendars kept elsewhere have is none of this: Nobi reads them and never writes them.

import { Agenda } from "../core/agenda";
import { whenName } from "../core/agenda-said";
import type { AgendaItem } from "../core/bridge";
import { meantBy } from "../core/cancel";
import { Timers, type Timer } from "../core/timers";
import { capital, spanName } from "../core/when-said";
import { cancelIn } from "../core/wish";
import { getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { acts, button, say, trouble } from "./does";
import { ICONS } from "./icons";

export interface Drop {
  icon: string;
  text: string;
  /** Before the other ways to take the line: it can mean nothing else, or what it names was found by its time. Else it is the second of them. */
  first: boolean;
  /** What the bubble shows once the row is pressed. */
  view(): HTMLElement;
}

/** "Çay · 5 dk", "Sayaç · 25 dk": a timer by what it is for and how long it was set. */
const timerName = (timer: Timer) => `${timer.text ? capital(timer.text) : t("w.timer.one")} · ${spanName(timer.length)}`;
/** "Yarın, 15:00: Toplantı": a note as the bubble names one. */
const noteName = (item: AgendaItem) => capital(k("k.do.noteAt", { when: whenName(item), text: item.text }));
const stops = (timer: Timer) => `${k("k.stop")} · ${timerName(timer)}`;
const deletes = (item: AgendaItem) => `${t("w.agenda.delete")} · ${noteName(item)}`;

/** One of them, as a button that says what it does. Pressed, it says in its place what came of it, with a way back. */
function entry(label: string, main: boolean, act: () => Promise<{ said: string; back: () => Promise<void> }>): HTMLElement {
  const box = h("div", { class: "offered" });
  const press = button(label, async () => {
    press.disabled = true;
    try {
      const { said, back } = await act();
      const undo = button(k("k.undo"), async () => {
        try {
          await back();
          box.replaceChildren(say(k("k.undone"), "answer dim"));
        } catch (err) {
          box.replaceChildren(trouble(err));
        }
      });
      box.replaceChildren(say(said, "answer dim"), acts(undo));
      box.classList.add("done");
    } catch (err) {
      box.replaceChildren(trouble(err));
    }
  }, main);
  box.append(press);
  return box;
}

const stopping = (timer: Timer, main: boolean) => entry(stops(timer), main, async () => {
  await Timers.stop(timer.id);
  return {
    said: k("k.timer.stopped"),
    // It runs on for what it had left.
    back: async () => {
      const left = timer.at - Date.now();
      if (left < 1000 || !(await Timers.set(timer.text, left))) throw new Error("");
    },
  };
});

const deleting = (item: AgendaItem, main: boolean) => entry(deletes(item), main, async () => {
  await Agenda.remove(item.id);
  return {
    said: t("w.day.deleted"),
    // As it was, whatever else has changed since.
    back: () => Agenda.put(item),
  };
});

/** What `line` takes off, if it says so and the bubble has something to show for it. */
export function dropOf(line: string, now: Date): Drop | null {
  const lang = getLang();
  const cancel = cancelIn(line, now, lang);
  if (!cancel) return null;
  const { timers, notes } = meantBy(cancel, Agenda.all(), Timers.all(), now, lang);
  const all = timers.length + notes.length;
  if (!all) {
    // A reminder to cancel something is one, as long as nothing here is meant.
    if (!cancel.sure) return null;
    const text = k(cancel.of === "timer" ? "k.drop.noTimer" : cancel.of === "thing" ? "k.drop.none" : "k.drop.noNote");
    return { icon: ICONS.close, text, first: true, view: () => say(text) };
  }
  const text = all > 1 ? k(notes.length ? "k.drop.which" : "k.drop.whichTimer") : timers.length ? stops(timers[0]) : deletes(notes[0]);
  return {
    icon: ICONS.close, text,
    first: cancel.sure || !!cancel.date || !!cancel.time || !!cancel.part || cancel.ms != null,
    // Enter is for the one button that stands out: where several were found, none does.
    view: () => h("div", { class: "turn-body" }, acts(...timers.map((timer) => stopping(timer, all === 1)), ...notes.map((item) => deleting(item, all === 1)))),
  };
}
