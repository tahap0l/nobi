// What the mascot says by itself, and the buttons under it.

import { Agenda, dayKey } from "../core/agenda";
import type { AgendaItem } from "../core/bridge";
import { Timers, type Timer } from "../core/timers";
import { capital } from "../core/when-said";
import type { Wish } from "../core/wish";
import { dateFormat, getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { button, say } from "./does";

interface Hands {
  close(): void;
  /** Does something as if the user had typed it. */
  ask(wish: Wish): void;
}

/** One that ran out so long ago was missed: Nobi was closed, or the computer slept. */
const LATE_MS = 90_000;

/** The words for what Rust says is to be said (`Wish` in talk.rs); null for what it doesn't know. */
export function sayingOf(how: string, about: string, hands: Hands): HTMLElement | null {
  let what: unknown;
  try {
    what = JSON.parse(about);
  } catch {
    return null;
  }
  switch (how) {
    case "timer": return timerOver(what as Timer, hands);
    case "note": return noteDue(what as AgendaItem, hands);
    default: return null;
  }
}

const clock = (at: number) => dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, getLang()).format(at);

function timerOver(timer: Timer, hands: Hands): HTMLElement {
  const late = Date.now() - timer.at > LATE_MS;
  return h("div", { class: "turn-body" },
    say(timer.text ? k("k.timer.overFor", { text: capital(timer.text) }) : k("k.timer.over"), "answer big"),
    late ? say(k("k.timer.late", { time: clock(timer.at) }), "note") : null,
    h("div", { class: "acts" },
      button(k("k.thanks"), hands.close, true),
      button(k("k.timer.more"), async () => { await Timers.set(timer.text, 5 * 60_000).catch(() => null); hands.close(); })));
}

function noteDue(item: AgendaItem, hands: Hands): HTMLElement {
  const later = async () => {
    const then = new Date(Date.now() + 10 * 60_000);
    const time = `${String(then.getHours()).padStart(2, "0")}:${String(then.getMinutes()).padStart(2, "0")}`;
    await Agenda.put({ ...item, date: dayKey(then), time }).catch(() => {});
    hands.close();
  };
  return h("div", { class: "turn-body" },
    item.time ? say(item.time, "note") : null,
    say(capital(item.text), "answer big"),
    h("div", { class: "acts" },
      button(k("k.note.done"), async () => { await Agenda.put({ ...item, done: true }).catch(() => {}); hands.close(); }, true),
      button(k("k.note.later"), later)));
}
