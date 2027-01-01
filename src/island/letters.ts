// Which runs the mascot is to bring a letter about: the long ones, and those it was sent off for (core/send-off.ts), that
// ended by themselves while nobody had them before their eyes, for as long as nobody looks. When it comes is Rust's to say (src-tauri/src/letter.rs). It is the mascot's word
// on a long run; the notice, the row and the pill say what they say anyway.

import { asksYou } from "../core/attention";
import { Bridge, onEvent } from "../core/bridge";
import { Focus } from "../core/focus";
import { LONG_TURN_MS, letterOf, oneSentence, sealOf, sealOfAll, type LetterRow } from "../core/letter";
import { verdictOf } from "../core/result";
import { isFrom, type Sent } from "../core/send-off";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";
import { wasSent } from "../ui/launcher";
import { hasOutcome, outcomeOf } from "./phone-line";

/** The sessions whose end has yet to be told, and when that was. */
const due = new Map<string, number>();

/** Its user wants letters, and has a mascot to bring them. */
const isWanted = (): boolean => State.settings.buddy && State.settings.saysBack && State.settings.talkLevel !== "silent";

/** Those the mascot was sent off for, and those that were planned, and when: what comes of them it brings back, however long that took. */
let sent: { to: Sent; at: number }[] = [];

export function comesBack(to: Sent, at: number): void {
  sent = [{ to, at }, ...sent].slice(0, 20);
}

export function sentOff(to: Sent, at = Date.now()): void {
  comesBack(to, at);
  wasSent(to.agent, to.home, to.tree !== null);
}

/** A turn has ended by itself, after `ms`, and the session says how. */
export function runOver(s: Session, ms: number): void {
  const its = sent.find(({ to, at }) => isFrom(to, at, s));
  // With a question it isn't back yet: what it does with the answer is part of it.
  if (its && asksYou(s) === null) sent = sent.filter((one) => one !== its);
  if ((its || ms >= LONG_TURN_MS) && s.fresh && !s.inView && isWanted()) due.set(s.id, s.stateSince);
}

/** It is still as it ended, and nobody has looked at it. */
const isNews = (s: Session | undefined): s is Session => !!s && s.fresh && due.get(s.id) === s.stateSince;

/** So much of what it says fits a letter: what an agent asks may be a page long, and the page is in the island. */
const MOST = 400;
const cut = (text: string): string => {
  const signs = Array.from(text);
  return signs.length > MOST ? `${signs.slice(0, MOST - 1).join("").trimEnd()}…` : text;
};

/** How its last turn ended. */
export function rowOf(s: Session): LetterRow {
  const asks = asksYou(s);
  const failed = s.state === "error" || s.state === "ratelimit";
  return {
    session: s.id,
    name: s.name,
    seal: sealOf(asks !== null, failed, hasOutcome(s) ? verdictOf(s.result!) : null),
    says: cut((failed ? s.failure : asks ?? (s.answer && oneSentence(s.answer.line))) ?? ""),
    is: failed ? t("state.error") : asks !== null ? t("state.asks") : hasOutcome(s) ? outcomeOf(s) : "",
  };
}

/** Those a letter is about now, the last one first. */
function newsNow(): Session[] {
  // Whoever has the list open has just read how they ended.
  if (!isWanted() || (State.mode === "expanded" && State.view === "overview")) due.clear();
  for (const id of due.keys()) if (!isNews(State.session(id))) due.delete(id);
  // Paused or in a focus it has nothing in its hand; what ended comes after that.
  return State.paused || Focus.hushes ? [] : State.sessions.filter(isNews).sort((a, b) => b.stateSince - a.stateSince);
}

/** This one is in a letter that is on its way, or in the mascot's hand. */
export const inLetter = (s: Session): boolean => isNews(s);

/** Somebody is back after a while, and a letter is waiting: what else ended meanwhile comes with it, and not in a word of its own. */
export function joinsLetter(ended: readonly Session[]): boolean {
  if (!newsNow().length) return false;
  for (const s of ended) due.set(s.id, s.stateSince);
  tellLetter();
  return true;
}

let told = "null";
/** Tells Rust, when it is another one than before. */
export function tellLetter(): void {
  const news = newsNow();
  const rows = news.map(rowOf);
  const letter = news.length
    ? { seal: sealOfAll(rows.map(({ seal }) => seal)), sessions: news.slice(0, 64).map((s) => s.id), since: news[0].stateSince, about: JSON.stringify(letterOf(rows)) }
    : null;
  const next = JSON.stringify(letter);
  if (next === told) return;
  told = next;
  void Bridge.letterHas(letter);
}

/** It has been opened, or the mascot has gone to that one's window: of these there is nothing left to tell. */
export function letterRead(sessions: readonly string[]): void {
  for (const id of sessions) due.delete(id);
  tellLetter();
}

export function hearLetters(): void {
  // What the mascot had in its hand when this page was loaded anew is about sessions it doesn't know any more.
  void Bridge.letterHas(null);
  State.subscribe(tellLetter);
  void onEvent<string[]>("letter-read", letterRead);
  void onEvent<Sent>("sent-off", (to) => sentOff(to));
}
