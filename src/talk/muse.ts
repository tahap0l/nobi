// The mascot's own mind in a talk (src/core/muse.ts): while it has one, and somebody answers, "how are you" and "tell me
// something" are answered out of what it is like, what it was at and what it remembers, and not from written lines.
// Hello, thanks and goodbye, the games, the hour and the news stay what they are, at once and on this computer; and so
// does everything that sounds like somebody who isn't well.

import { aims } from "../baykus/aim-link";
import { mascot } from "../baykus/temper-link";
import { Bridge, onEvent, type Answerer, type MuseBook } from "../core/bridge";
import { hear, howIs, isForTheHead } from "../core/chat";
import { wordsIn, type Intent } from "../core/chat-words";
import { Me } from "../core/me";
import { makerOf } from "../core/mind";
import { quoted, readSpoken, remembered, type Kept, type Leanings, type Minded, type Spoken, type Thinker } from "../core/muse";
import { isBecame } from "../core/muse-self";
import { State } from "../core/state";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { capital } from "../core/when-said";
import { h, icon } from "../ui/dom";
import { gestures } from "./chat";
import { ICONS } from "./icons";

/** What it has something of its own to say to. */
const ITS_OWN: ReadonlySet<Intent> = new Set<Intent>([
  "how", "doing", "who", "real", "knowme", "love", "loveme", "miss", "friend", "marry", "praise", "enjoy", "bored", "tired", "late", "hungry", "drink", "glad", "busy", "rest",
  "monday", "friday", "joke", "tell", "sing", "secret", "age", "home", "eat", "fav", "afraid", "sleeps", "boredq",
]);
/** How somebody is, without being unhappy. */
const IS_WELL: ReadonlySet<Intent> = new Set<Intent>(["tired", "bored", "late", "busy", "hungry"]);
/** What goes on with whatever was said last. */
const GOES_ON: ReadonlySet<Intent> = new Set<Intent>(["yes", "no", "ok", "again", "laugh"]);
/** As much of it as goes along with one line. */
const MOST = 6;
/** A line longer than this is rather something to be thought about. */
const SHORT = 160;

let book: MuseBook = { kept: [], pages: [], lines: [] };
const read = () => void Bridge.museRead().then((it) => { if (it) book = it; });
/** The bubble opens: what it remembers is there before the first word. */
export function minds(): void {
  if (State.settings.muse) read();
}
export const hearMind = () => onEvent("muse-changed", minds);
/** For a look at it without the app. */
export const pretendBook = (kept: Kept[]) => { book = { ...book, kept }; };

/** Whether it answers `line` for itself. `goesOn`: the last thing said was out of its own mind. `names`: what it is called. */
export function isItsOwn(line: string, goesOn: boolean, names: readonly string[]): boolean {
  // While nobody can tell what is said in this language, nothing goes to anybody: it could be somebody in need.
  if (line.length > SHORT || line.includes("\n") || !wordsIn(getLang())) return false;
  const heard = hear(line, getLang(), names);
  if (heard?.what === "crisis") return false;
  // "Nicht gut" may be a no, and may be how somebody is: then it stays here. "Tired" is no bad news.
  if (howIs(line, getLang())?.how === "bad" && !(heard && IS_WELL.has(heard.what))) return false;
  if (heard) return ITS_OWN.has(heard.what) || (goesOn && GOES_ON.has(heard.what));
  return !isForTheHead(line, getLang());
}

const thinker = (who: Pick<Answerer, "who" | "stays">): Thinker => ({ here: who.stays === "here", by: who.stays || makerOf(who.who) });

function leanings(): Leanings {
  try {
    const it: unknown = JSON.parse(localStorage.getItem("nobi.became") ?? "null");
    if (isBecame(it)) return it.leans;
  } catch {
    // As it was born.
  }
  return { talk: 1, play: 1, close: 1 };
}
function wish(): Minded["wish"] {
  try {
    const it: unknown = JSON.parse(localStorage.getItem("nobi.became") ?? "null");
    return isBecame(it) && !it.cameTrue ? it.wish : null;
  } catch {
    return null;
  }
}

/** What whoever answers `line` is told of it. `keeps`: something of the line may be remembered. */
export function minded(line: string, who: Pick<Answerer, "who" | "stays">, keeps: boolean): Minded {
  const { museKeeps } = State.settings;
  return {
    aim: aims().now()?.aim ?? null, leans: leanings(), wish: wish(), keeps: keeps && museKeeps, named: !!Me.known().name,
    kept: museKeeps ? remembered(book.kept, thinker(who), Date.now(), getLang(), MOST, line) : [],
  };
}

/** It has heard that: an ear turns and it looks up before anybody can have an answer; and a moment later it thinks. */
export function listens(): () => void {
  mascot().feel("asked");
  const later = window.setTimeout(() => gestures("think", "…".repeat(60)), 300);
  return () => window.clearTimeout(later);
}

/** As much of an answer as there is, read out of its mind: how it says it, and the words. */
export const spokenOf = (text: string, coming: boolean): Spoken => readSpoken(text, coming, Me.known().name);

/**
 * It is said. What it brought up has come up, and what it would like to keep is kept, if it is the user's own words:
 * `line`, as it was sent. What is kept has a button beside it that takes it back.
 */
export async function said({ text, keep }: Spoken, line: string, who: Pick<Answerer, "who" | "stays">, told: readonly Kept[]): Promise<HTMLElement | null> {
  const flat = (words: string) => words.toLocaleLowerCase(getLang());
  const brought = told.filter((one) => one.kind === "said" && one.text.split(/\s+/).filter((word) => word.length > 3 && flat(text).includes(flat(word).slice(0, 5))).length >= 2);
  if (brought.length) void Bridge.museUsed(brought.map((one) => one.id), true);
  const words = keep && State.settings.museKeeps ? quoted(keep, line) : null;
  if (!words || !(await Bridge.museKeep("said", words, thinker(who).by))) return null;
  const forget = () => {
    el.remove();
    void Bridge.museUnkeep(words);
  };
  const el = h("div", { class: "kept" }, h("span", { text: k("k.muse.kept") }), h("button", { type: "button", title: k("k.muse.unkeep"), "aria-label": k("k.muse.unkeep"), onClick: forget }, icon(ICONS.close, 11)));
  return el;
}

/** A line of its own, as Rust sends it: its name for the user is put in here. */
export function musing(text: string): string {
  const said = readSpoken(text, false, Me.known().name).text;
  return capital(said);
}
