// What the mascot says by itself, and the buttons under it.

import { Agenda } from "../core/agenda";
import { momentOf, ownMoment } from "../core/agenda-rules";
import { sinceName } from "../core/agenda-said";
import type { AgendaItem } from "../core/bridge";
import { Timers, type Timer } from "../core/timers";
import { capital } from "../core/when-said";
import type { Wish } from "../core/wish";
import { dateFormat, getLang } from "../i18n/core";
import { t } from "../i18n/island";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { button, say, trouble } from "./does";

export interface Hands {
  close(): void;
  /** Does something as if the user had typed it. */
  ask(wish: Wish): void;
  /** That was answered: away with it, and with the bubble if it has said nothing else. */
  over(el: HTMLElement): void;
  /** The mascot said that by itself, and the user closes it by hand. */
  onShut(el: HTMLElement, then: () => void): void;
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
    case "note": return Array.isArray(what) && what.length ? notesDue(what as AgendaItem[], hands) : null;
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

/** Notes whose time has come. Each stays until it is answered, here or anywhere else. */
export const notesDue = (items: AgendaItem[], hands: Hands): HTMLElement => h("div", { class: "dues" }, ...items.map((item) => noteDue(item, hands)));

function noteDue(item: AgendaItem, hands: Hands): HTMLElement {
  const when = say("", "note");
  const sayWhen = () => {
    // On the minute its time says it all.
    const since = ownMoment(item) === momentOf(new Date()) ? "" : sinceName(item);
    when.textContent = [item.time, since].filter(Boolean).join(" · ");
    when.hidden = !when.textContent;
  };
  sayWhen();
  const answer = (does: () => Promise<void>) => async () => {
    try {
      await does();
      over();
    } catch (err) {
      el.append(trouble(err));
    }
  };
  const later = (text: string, minutes: number | "tomorrow") => button(text, answer(() => Agenda.later(item, minutes)));
  const el = h("div", { class: "turn-body due" }, when, say(capital(item.text), "answer big"), h("div", { class: "acts" },
    button(k("k.note.done"), answer(() => Agenda.tick(item)), true),
    later(`+${t("time.min", { n: 10 })}`, 10), later(`+${t("time.h", { n: 1 })}`, 60), later(k("k.tomorrow"), "tomorrow")));

  // Answered on the island or by the notification, it has nothing to ask here any more.
  const stop = Agenda.subscribe(() => {
    if (!el.isConnected || !Agenda.waiting().some((i) => i.id === item.id)) over();
  });
  const minutes = window.setInterval(() => (el.isConnected ? sayWhen() : over()), 30_000);
  let gone = false;
  function over() {
    if (gone) return;
    gone = true;
    stop();
    window.clearInterval(minutes);
    hands.over(el);
  }
  hands.onShut(el, () => void Agenda.seen(item).catch(() => {}));
  return el;
}
