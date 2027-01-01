// What the mascot says by itself, and the buttons under it.

import { Agenda } from "../core/agenda";
import { momentOf, ownMoment } from "../core/agenda-rules";
import { sinceName, spanTo } from "../core/agenda-said";
import { Bridge, type AgendaItem, type CalendarEvent, type Nudge } from "../core/bridge";
import type { How } from "../core/chat";
import { isEvent, type Entry } from "../core/coming";
import { Events } from "../core/events";
import type { Letter } from "../core/letter";
import type { Facts } from "../core/nudge";
import { State } from "../core/state";
import { Timers, type Timer } from "../core/timers";
import type { Came } from "../core/until";
import { capital } from "../core/when-said";
import type { Wish } from "../core/wish";
import { dateFormat, getLang, quoted } from "../i18n/core";
import { t } from "../i18n/island";
import { k, kName } from "../i18n/talk";
import { lineOf, onTheDay, takesUp } from "./chat";
import { joinName } from "../ui/cards/day-event";
import { h, icon } from "../ui/dom";
import { acts, button, say, trouble } from "./does";
import { hasCome } from "./until";
import { ICONS } from "./icons";
import { letterView } from "./letter";

export interface Hands {
  close(): void;
  /** Does something as if the user had typed it. */
  ask(wish: Wish): void;
  /** There may be more to say to that: the line to type in stands there. */
  listens(): void;
  /** That was answered: away with it, and with the bubble if it has said nothing else. */
  over(el: HTMLElement): void;
  /** The mascot said that by itself, and the user closes it by hand. `within`: also with a talk it was said into. */
  onShut(el: HTMLElement, then: () => void, within?: boolean): void;
  /** The bubble goes. `read`: the user has pointed at it or pressed something, it didn't just run out. */
  onEnd(then: (read: boolean) => void): void;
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
    case "until": return Array.isArray(what) && what.length ? hasCome(what as Came[], hands.close) : null;
    case "note": return Array.isArray(what) && what.length ? allDue(what as Entry[], hands) : null;
    case "birthday": case "morning": case "back": case "waits": case "rain": case "hello": case "luck": case "went": return nudged(how, what as Facts, hands);
    case "letter": return letterView(what as Letter, hands);
    default: return null;
  }
}

/** Whether it asks, with the first morning, if it should do that every day. */
export const asksFirst = (how: string): boolean => how === "morning" && State.settings.saysMorning === "ask";

/** What is said to "how did it go?". */
const HOW = ["good", "okay", "bad"] as const satisfies readonly How[];

/** What it says of its own accord. One press, and it never does so again. */
function nudged(reason: Nudge, facts: Facts, hands: Hands): HTMLElement {
  const { name, rows, more, weather, session, minutes, theirs } = facts;
  const hello = { birthday: name ? kName("k.nudge.birthdayOf", name) : k("k.nudge.birthday"), morning: name ? kName("k.nudge.morning", name) : k("k.hi.morning") };
  // Answered or closed, it has been read; run out, it still stands there for whoever asks what it was.
  const settle = (on: boolean) => () => { void Bridge.nudgeSet(reason, on); hands.over(el); };
  const show = button(k("k.show"), () => { hands.over(el); void Bridge.buddyOpenIsland(); }, true);
  const never = button(k("k.nudge.never"), settle(false));
  // How it went is taken up, and then it is over; but whoever had a bad day may want to say more.
  const answered = (how: How) => {
    el.replaceChildren(say(takesUp(how), "answer big"));
    if (how === "bad") hands.listens();
  };
  // A morning with nothing in it is a hello, in its own words.
  const hi = reason === "hello" ? lineOf("self.hello") || k("k.hi.morning") : "";
  const isTheirs = reason === "luck" || reason === "went" ? theirs : null;
  const el: HTMLElement = h("div", { class: "turn-body" },
    isTheirs ? say([isTheirs.said && quoted(capital(isTheirs.said)), reason === "luck" ? isTheirs.time : ""].filter(Boolean).join(" · "), "note") : null,
    isTheirs ? say(onTheDay(reason === "luck" ? "luck" : "went", isTheirs.kind), "answer big") : null,
    reason === "birthday" || reason === "morning" ? say(hello[reason], "answer big") : null,
    hi ? say(hi, "answer big") : null,
    reason === "back" ? say(k("k.nudge.back"), "note") : null,
    reason === "waits" ? say(k("k.nudge.waits", { name: session, n: minutes })) : null,
    rows.length ? h("ul", { class: rows.some((row) => row.time) ? "rows" : "rows untimed" }, ...rows.map((row) => h("li", { class: "row" },
      row.time ? h("time", { text: row.time }) : null,
      row.bar ? h("i", { class: "event-bar", style: row.bar }) : row.time ? null : h("i", { class: "dot" }),
      h("span", { text: row.text }), row.is ? h("span", { class: "is", text: row.is }) : null))) : null,
    more ? say(`+${more}`, "note more") : null,
    weather ? h("div", { class: "sky-line" }, icon(ICONS.weather, 17), say(weather)) : null,
    asksFirst(reason)
      ? h("div", { class: "asks" }, say(k("k.nudge.every"), "note"), acts(button(k("k.yes"), settle(true), true), button(k("k.no"), settle(false))))
      : reason === "went" ? acts(...HOW.map((how) => button(k(`k.theirs.${how}`), () => answered(how))))
      : acts(...(reason === "birthday" ? [button(k("k.thanks"), () => hands.over(el), true)] : reason === "luck" ? [button(k("k.thanks"), () => hands.over(el), true), never] : reason === "waits" || rows.some((row) => row.is) ? [show, never] : [never])));
  hands.onShut(el, () => hands.over(el));
  hands.onEnd((read) => void Bridge.nudgeHeard(reason, read));
  return el;
}

const clock = (at: number) => dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, getLang()).format(at);

function timerOver(timer: Timer, hands: Hands): HTMLElement {
  const late = Date.now() - timer.at > LATE_MS;
  const heard = () => Timers.over(timer.id);
  const el = h("div", { class: "turn-body" },
    say(timer.text ? k("k.timer.overFor", { text: capital(timer.text) }) : k("k.timer.over"), "answer big"),
    late ? say(k("k.timer.late", { time: clock(timer.at) }), "note") : null,
    h("div", { class: "acts" },
      button(k("k.thanks"), () => { heard(); hands.close(); }, true),
      button(k("k.timer.more"), async () => { heard(); await Timers.set(timer.text, 5 * 60_000).catch(() => null); hands.close(); })));
  hands.onShut(el, heard, true);
  return el;
}

/** Notes whose time has come, and what is about to begin. Each stays until it is answered, here or anywhere else. */
export const allDue = (entries: Entry[], hands: Hands): HTMLElement =>
  h("div", { class: "dues" }, ...entries.map((entry) => (isEvent(entry) ? eventDue(entry, hands) : noteDue(entry, hands))));

interface Due {
  /** What stands over its words: its time, and how long that is ago. */
  when(): string;
  words: string;
  /** What it is answered with; `over` ends it. */
  buttons(answer: (does: () => Promise<unknown>) => () => Promise<void>): HTMLElement[];
  waits(): boolean;
  subscribe(fn: () => void): () => void;
  /** Closed by hand, it has been read. */
  read(): void;
}

function due(one: Due, hands: Hands): HTMLElement {
  const when = say("", "note");
  const sayWhen = () => {
    when.textContent = one.when();
    when.hidden = !when.textContent;
  };
  sayWhen();
  const answer = (does: () => Promise<unknown>) => async () => {
    try {
      await does();
      over();
    } catch (err) {
      el.append(trouble(err));
    }
  };
  const el = h("div", { class: "turn-body due" }, when, say(one.words, "answer big"), h("div", { class: "acts" }, ...one.buttons(answer)));
  // Answered on the island or by the notification, it has nothing to ask here any more.
  const stop = one.subscribe(() => {
    if (!el.isConnected || !one.waits()) over();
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
  hands.onShut(el, one.read);
  return el;
}

function noteDue(item: AgendaItem, hands: Hands): HTMLElement {
  const later = (minutes: number | "tomorrow") => () => Agenda.later(item, minutes);
  return due({
    // On the minute its time says it all.
    when: () => [item.time, ownMoment(item) === momentOf(new Date()) ? "" : sinceName(item)].filter(Boolean).join(" · "),
    words: capital(item.text),
    buttons: (answer) => [
      button(k("k.note.done"), answer(() => Agenda.tick(item)), true),
      button(`+${t("time.min", { n: 10 })}`, answer(later(10))), button(`+${t("time.h", { n: 1 })}`, answer(later(60))), button(k("k.tomorrow"), answer(later("tomorrow"))),
    ],
    waits: () => Agenda.waiting().some((i) => i.id === item.id),
    subscribe: Agenda.subscribe,
    read: () => void Agenda.seen(item).catch(() => {}),
  }, hands);
}

function eventDue(event: CalendarEvent, hands: Hands): HTMLElement {
  const join = async () => {
    if (!(await Events.join(event))) throw new Error(t("w.event.failed"));
  };
  return due({
    when: () => [event.start.slice(11), spanTo(event.start), event.meet?.includes(".") ? "" : event.meet ?? event.place].filter(Boolean).join(" · "),
    words: Events.title(event),
    buttons: (answer) => [event.meet ? button(joinName(event), answer(join), true) : button(k("k.thanks"), answer(async () => Events.over(event)), true)],
    waits: () => Events.waiting().some((e) => e.id === event.id),
    subscribe: Events.subscribe,
    read: () => Events.over(event),
  }, hands);
}
