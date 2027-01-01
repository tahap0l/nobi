// What there is to say when the mascot has a moment to say something by itself (src-tauri/src/nudge.rs): the day
// that begins, what ended while nobody was there, who waits, the rain, a day they have told it about. Nothing to
// tell: nothing is said.

import { Agenda, dayKey } from "../core/agenda";
import { momentOf } from "../core/agenda-rules";
import { asksYou } from "../core/attention";
import { Bridge, onEvent, type Nudge } from "../core/bridge";
import { Events } from "../core/events";
import { Focus } from "../core/focus";
import { Me } from "../core/me";
import type { FactRow, Facts } from "../core/nudge";
import { Weather } from "../core/readings";
import { State, type Session } from "../core/state";
import { capital } from "../core/when-said";
import { t } from "../i18n/island";
import { happens } from "./muse";
import { colorOf } from "../ui/cards/day-event";
import { weatherSentence } from "../ui/cards/weather-parts";
import { inLetter, joinsLetter } from "./letters";
import { plansOfTheNight, plansThatAsk } from "./planned";
import { hasOutcome, outcomeOf } from "./phone-line";

/** So many lines are read in passing. */
const MOST = 3;

const facts = (rows: FactRow[], more: Partial<Facts> = {}): Facts =>
  ({ name: Me.known().name, rows: rows.slice(0, MOST), more: Math.max(0, rows.length - MOST), weather: "", session: "", minutes: 0, ...more });

/** What of today is still ahead, in its order; what lasts all day comes first. */
function ahead(now: Date): FactRow[] {
  const at = momentOf(now);
  const today = dayKey(now);
  const events = Events.on(today).filter((e) => e.allDay || e.start >= at)
    .map((e): FactRow => ({ time: e.allDay ? "" : e.start.slice(11), text: Events.title(e), bar: colorOf(e) }));
  const notes = [...Agenda.on(today), ...Agenda.comingOn(today)].filter((i) => !i.done && (!i.time || `${today} ${i.time}` >= at))
    .map((i): FactRow => ({ time: i.time ?? "", text: capital(i.text) }));
  return [...events, ...notes].sort((a, b) => a.time.localeCompare(b.time));
}

/** The weather, where it is worth a word. With its card put away it is nobody's business. */
function weather(): string {
  const now = State.settings.islandHidden.includes("weather") ? null : Weather.now();
  return now ? weatherSentence(now, true) : "";
}

/** `but`: what is said of it in other words already. `night`: what there is to say before it. */
function day(now: Date, but = "", night: FactRow[] = []): Facts | null {
  const flat = (text: string) => text.toLocaleLowerCase();
  const said = facts([...night, ...ahead(now).filter((row) => flat(row.text) !== flat(but))], { weather: weather() });
  return said.rows.length || said.weather ? said : null;
}

/** What ended since then, and nobody has looked at it. */
const endedSince = (since: number): Session[] =>
  State.sessions.filter((s) => s.fresh && s.stateSince >= since && (s.state === "finished" || s.state === "error" || asksYou(s)));

/** The same in words: what couldn't begin comes first, then what failed, then what asks something. What the mascot has in a letter it tells there. */
function ended(since: number): Facts | null {
  const first = (s: Session) => (s.state === "error" ? 0 : asksYou(s) ? 1 : 2);
  const news = endedSince(since).filter((s) => !inLetter(s))
    .sort((a, b) => first(a) - first(b) || b.stateSince - a.stateSince);
  // What came of it, where that was looked at; a turn that broke off is no result.
  const how = (s: Session) => (asksYou(s) && t("state.asks")) || (s.state === "finished" && hasOutcome(s) && outcomeOf(s)) || t(`state.${s.state}`);
  const rows = [...plansThatAsk(), ...news.map((s) => ({ time: "", text: s.name, is: how(s), bar: `--cal: ${s.accent}` }))];
  return rows.length ? facts(rows) : null;
}

/**
 * Who has been waiting for the user since when, the longest first. `chain`: its processes, where it asks in its own window.
 * What a turn ended with waits until it has been read.
 */
export function waiting(): { session: string; since: number; chain: number[] }[] {
  const waits = (s: Session) => s.state === "elsewhere" || (s.state === "question" && (s.fresh || !asksYou(s)));
  return [
    ...State.approvals.map((a) => ({ session: State.session(a.sessionId)?.name ?? "", since: a.receivedAt, chain: [] })),
    ...State.sessions.filter(waits).map((s) => ({ session: s.name, since: s.stateSince, chain: s.parents })),
  ].filter(({ session }) => session).sort((a, b) => a.since - b.since);
}

/** So long before it is worth a word. */
const WAITED_MS = 3 * 60_000;
let told = false;
/** Tells Rust when somebody has waited for so long, and when nobody does any more. */
export function lookWhoWaits(now = Date.now()): void {
  const [first] = waiting();
  const waits = !!first && now - first.since >= WAITED_MS;
  if (waits === told) return;
  told = waits;
  void Bridge.nudgeWaits(waits ? first.chain : null);
}

/** The longest, unless the user has the island open before them. */
function whoWaits(now: number): Facts | null {
  const [first] = State.mode === "expanded" ? [] : waiting();
  return first ? facts([], { session: first.session, minutes: Math.max(1, Math.round((now - first.since) / 60_000)) }) : null;
}

/** A morning ends at that hour (nudge.rs `MORNINGS`). */
const NOON = 12;

/** A day of theirs that has come, or that is over. Who hears the day every morning hears it with that: one good morning is enough. */
function theirs(reason: Nudge, about: number | undefined, now: Date): Facts | null {
  const one = Me.ahead().find(({ id }) => id === about);
  if (!one) return null;
  const { kind, said, time } = one;
  const told = { theirs: { kind, said, time } };
  const has = reason === "luck" && State.settings.saysMorning === "on" && now.getHours() < NOON ? day(now, said) : null;
  return has ? { ...has, ...told } : facts([], told);
}

/** What the bubble is to say; null: nothing. `since`: when the user went away. `about`: which day of theirs it is about. */
export function factsFor(reason: Nudge, since: number, now = new Date(), about?: number): Facts | null {
  // Whoever waits is told of even now: who focuses, or has sent Nobi to sleep, wants to hear of nothing else.
  if (State.paused || (Focus.hushes && reason !== "waits")) return null;
  switch (reason) {
    case "birthday": return (State.settings.saysMorning === "on" && day(now, "", plansOfTheNight(since, now))) || facts([]);
    // An empty day, but not an empty night.
    case "morning": return day(now, "", plansOfTheNight(since, now)) ?? ended(since);
    case "back": return ended(since);
    case "waits": return whoWaits(now.getTime());
    case "luck": case "went": return theirs(reason, about, now);
    // Rust never asks for that: a morning with nothing in it becomes one (`hearNudges`).
    case "hello": return null;
    case "rain": {
      const says = weather();
      return says ? facts([], { weather: says }) : null;
    }
  }
}

/** Gone for so long, somebody is welcomed back. */
const AWAY_MS = 40 * 60_000;

/** Rust has found a moment for one of them. */
export function hearNudges(): void {
  Me.load();
  // Whoever waited when this page was loaded anew is looked at anew.
  void Bridge.nudgeWaits(null);
  window.setInterval(() => lookWhoWaits(), 30_000);
  void onEvent<{ reason: Nudge; since: number; about?: number }>("nudge", ({ reason, since, about }) => {
    if (reason === "morning" || reason === "birthday") happens("newday");
    else if (reason === "back") happens("back");
    if (reason === "back" && joinsLetter(endedSince(since))) return;
    const said = factsFor(reason, since, new Date(), about);
    if (said) return void Bridge.nudgeSay(reason, JSON.stringify(said));
    // Nothing to tell is no reason to say nothing to somebody who comes in: a hello, or a word beside it (chat.rs has the
    // last word on both). Whoever focuses hears neither.
    if (State.paused || Focus.hushes) return;
    if (reason === "morning") void Bridge.nudgeSay("hello", JSON.stringify(facts([])));
    else if (reason === "back" && Date.now() - since >= AWAY_MS) void Bridge.chatThought("back");
  });
}
