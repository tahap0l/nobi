// Small talk in the bubble: what is typed to the mascot itself and what it says to that (src/core/chat.ts), with
// everything the page knows of the moment. No question goes out for it, and nothing that was said here goes along
// with one later: it stays in the talk, and is forgotten with it.

import { Agenda, dayKey } from "../core/agenda";
import { listed } from "../core/agenda-said";
import { Bridge, IS_TAURI, onEvent } from "../core/bridge";
import { BORN, calledBy } from "../core/called";
import { Chat, hear, isForTheHead, luckFor, type Around, type Gesture, type How, type Memory, type Offer, type Reply } from "../core/chat";
import { LONG_MS } from "../core/long-day";
import { NO_FACTS, readFacts, type ChatFacts, type IslandFacts } from "../core/chat-facts";
import { linesOf, type Lines } from "../core/chat-lines";
import { comingNext } from "../core/coming";
import { Events } from "../core/events";
import { fallsNow } from "../core/forecast";
import { MASCOT_THEMES } from "../core/mascot-theme";
import { Me } from "../core/me";
import { natureOf } from "../core/character";
import type { Persona } from "../core/mind";
import { MOODS } from "../core/muse";
import type { Kind, Mention } from "../core/occasion";
import { prefersReducedMotion } from "../core/motion";
import { hatsBy } from "../core/pastime";
import { Weather } from "../core/readings";
import { State } from "../core/state";
import { countdown, Timers } from "../core/timers";
import { capital, spanName } from "../core/when-said";
import { mascot } from "../baykus/temper-link";
import { dense } from "../core/when";
import { dateFormat, getLang, ofPair, type Lang } from "../i18n/core";
import { k } from "../i18n/talk";
import { deg } from "../ui/cards/weather-parts";
import { h } from "../ui/dom";
import { button } from "./does";
import { playing } from "./song";

/** What it has said, over the days: a number for each line, so that nobody hears the same one again soon. No word of the user's. */
const KEY = "nobi.said";
function remembered(): Memory {
  try {
    const { said, met } = JSON.parse(localStorage.getItem(KEY) ?? "") as Partial<Memory>;
    return { said: Array.isArray(said) ? said.filter((n) => Number.isSafeInteger(n)) : [], met: typeof met === "string" ? met : "" };
  } catch {
    return { said: [], met: "" };
  }
}
const keep = (memory: Memory) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(memory));
  } catch {
    // Then it may say something twice.
  }
};

let chat = new Chat(remembered(), keep);
let lines: Lines | null = null;
let of: Lang | null = null;
/** The lines of the language that is spoken: they are there before anybody has typed a word. */
export async function learn(): Promise<void> {
  const lang = getLang();
  if (of === lang && lines) return;
  const mine = await linesOf(lang).catch(() => null);
  if (lang !== getLang()) return;
  [of, lines] = [lang, mine];
}

/** The talk is over and forgotten. */
export const forgetChat = () => { chat = new Chat(remembered(), keep); };

// ── How things stand ─────────────────────────────────────────────────────────

let island: IslandFacts = NO_FACTS;
/** The bubble opens: what goes on is asked of the island's page, which answers within some milliseconds. */
export function wonder(): void {
  void learn();
  if (IS_TAURI) void Bridge.chatFactsWanted();
}
export const hearFacts = () => onEvent<string>("chat-facts", (raw) => { island = readFacts(raw); });
/** The sessions that are at work, by their names, as the island said when the bubble opened. */
export const worksNow = (): readonly string[] => island.works;
/** All of that, for what is not small talk (night.ts). */
export const workNow = (): IslandFacts => island;
/** For a look at it without the app. */
export const pretendFacts = (facts: Partial<IslandFacts>) => { island = { ...NO_FACTS, ...facts }; };

function sky(): Pick<ChatFacts, "sky" | "degrees"> {
  // With its card put away it is nobody's business.
  const now = State.settings.islandHidden.includes("weather") ? null : Weather.now();
  if (!now) return { sky: null, degrees: "" };
  const wet = fallsNow(now);
  const is = wet === "snow" ? "snow" : wet ? "rain" : now.temperature >= 32 ? "hot" : now.temperature <= 1 ? "cold" : now.code <= 1 && now.isDay ? "clear" : null;
  return { sky: is, degrees: deg(now.temperature) };
}

function facts(now: Date): ChatFacts {
  const next = comingNext(now);
  const timer = Timers.all()[0];
  const today = dayKey(now);
  const track = State.settings.islandMedia ? playing() : null;
  const long = island.longMs >= LONG_MS ? island.longMs : null;
  return {
    ...island, longMs: long, longText: long ? spanName(Math.round(long / 600_000) * 600_000) : "",
    waitsText: island.waits ? spanName(Math.max(1, Math.round(island.waits.ms / 60_000)) * 60_000) : "",
    song: track?.playing && track.title ? track.title : null,
    timer: timer ? { text: timer.text, left: timer.at - now.getTime() > 86_400_000 ? spanName(timer.at - now.getTime()) : countdown(Math.max(0, timer.at - now.getTime())) } : null,
    next: next?.time ? { what: capital(next.text), when: next.time } : null,
    hasDay: Agenda.on(today).some((i) => !i.done) || Events.on(today).length > 0,
    ...sky(), hats: State.settings.knitted ? hatsBy(State.settings.knitted, now) : 0,
  };
}

/** So long something it did, or that was done to it, is a moment ago. */
const LATELY_S = 10 * 60;
const JUST_S = 90;

function around(asks: boolean, now = new Date()): Around | null {
  if (!lines) return null;
  const is = mascot().read();
  const felt = is.lately.find(({ what, ago }) => ago < (what === "stroke" ? LATELY_S : JUST_S) && ["stroke", "throw", "drop", "shake"].includes(what))?.what;
  const clock = dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, getLang()).format(now);
  return {
    lang: getLang(), lines, theme: State.settings.mascotTheme, at: now, mood: is.mood, name: Me.known().name, called: State.settings.mascotName, asks, clock,
    day: dateFormat({ weekday: "long", day: "numeric", month: "long" }, getLang()).format(now),
    did: is.did && is.did.ago < LATELY_S ? is.did.what : null,
    felt: felt === "stroke" ? "stroked" : felt ? "thrown" : null,
    facts: facts(now),
    listed: (names, more) => listed(more > 0 ? [...names, k("k.chat.more", { n: more })] : names),
  };
}

/** Somebody is having a bad time: what they write goes to nobody. */
export const isLow = (): boolean => chat.isLow(Date.now());

/** What it may be called in any line: its own name, the one it was born with, and what it is. */
export const names = (): string[] => {
  const { tr, en } = MASCOT_THEMES[State.settings.mascotTheme] ?? MASCOT_THEMES.owl;
  return [...new Set([calledBy(State.settings.mascotName), BORN]), ofPair([tr, en]), en];
};

// ── What is said ─────────────────────────────────────────────────────────────

/** Whether the mascot itself is meant, and nobody else is to be asked ("mine"), or may be ("maybe"). */
export const takes = (line: string, asks: boolean): "mine" | "maybe" | null => (lines ? chat.takes(line, getLang(), names(), Date.now(), asks) : null);

/** What the bubble does for it. */
export interface Hands {
  /** As if the user had typed that. */
  say(line: string): void;
  offer(what: Exclude<Offer, { do: "say" }>, line: string): HTMLElement | null;
}

/** So fast it speaks, and so long at least it thinks about it. */
const WORD_MS = 55;
const THINKS_MS = [320, 620] as const;
export const pause = () => new Promise<void>((done) => window.setTimeout(done, prefersReducedMotion() ? 0 : THINKS_MS[0] + Math.random() * (THINKS_MS[1] - THINKS_MS[0])));

/** So long a line takes to say, in seconds. */
export const lasts = (text: string): number => Math.min(7, Math.max(1.1, text.length / 15));

/** The words come one after the other, as they are said; what is laid out doesn't move by it. */
export function spoken(text: string, cls = "answer", from = 0): { el: HTMLElement; words: number } {
  if (prefersReducedMotion()) return { el: h("div", { class: cls, text }), words: 0 };
  // Where nothing stands between the words, a few signs at a time.
  const words = /\s/.test(text) ? text.match(/\s*\S+\s?|\s+/g) ?? [] : text.match(/.{1,3}/gsu) ?? [];
  const el = h("div", { class: `${cls} spoken`, "aria-label": text }, ...words.map((word, i) => {
    const span = h("span", { text: word, "aria-hidden": "true" });
    span.style.animationDelay = `${(from + i) * WORD_MS}ms`;
    return span;
  }));
  return { el, words: from + words.length };
}

/** It says it, and its body goes along. */
export function gestures(gesture: Gesture, text: string): void {
  mascot().say(gesture, lasts(text));
}

export interface Said {
  reply: Reply;
  el: HTMLElement;
}

/** What it says to `line`, which may have a day of theirs in it; null while its words are not there. */
export function says(line: string, asks: boolean, hands: Hands, day: Mention | null = null): Said | null {
  const now = around(asks);
  if (!now) return null;
  if (day?.over) chat.wonders();
  const reply = day?.ahead ? chat.mention(day.ahead.kind, day.ahead.date === dayKey(now.at), now)
    : day?.gone.length && !day.over ? chat.calledOff(now)
    : chat.answer(line, now, names());
  // Where words stand without a space, so do sentences.
  const text = reply.parts.join(dense(getLang()) ? "" : " ");
  if (reply.felt) mascot().feel(reply.felt);
  gestures(reply.gesture, text);
  let from = 0;
  // Several things that go on are told one below the other, and so is what somebody has to take in slowly.
  const apart = reply.crisis || reply.parts.length > 2;
  const said = (apart ? reply.parts : text ? [text] : []).map((part) => {
    const { el, words } = spoken(part, "answer", from);
    from = words;
    return el;
  });
  const offers = reply.offers.map((offer) => (offer.do === "say" ? button(capital(offer.line), () => hands.say(offer.line)) : hands.offer(offer, line))).filter((el) => el !== null);
  const el = h("div", { class: "turn-body chat" }, ...said, offers.length ? h("div", { class: "acts" }, ...offers) : null);
  return { reply, el };
}

/** Who answers `line`, for somebody who is asked in the mascot's place. `goes`: it goes on with small talk. */
export function persona(line: string, goesOn: boolean): Persona {
  const heard = lines ? hear(line, getLang(), names()) : null;
  const small = !!heard || (goesOn && line.length < 80 && !isForTheHead(line, getLang()));
  return { is: natureOf(State.settings.mascotTheme), mood: MOODS[mascot().read().mood], small };
}

/** One line of a pool, said of its own accord or over something else; "" where there is none. */
export function lineOf(pool: string): string {
  const now = around(false);
  return (now && chat.line(pool, now)) || "";
}

/** What it says to a name of its own; "" gives that back. */
export function takesName(name: string): HTMLElement | null {
  const now = around(false);
  const reply = now && chat.named(name, now);
  const text = reply?.parts.join(" ");
  if (!text) return null;
  if (reply?.felt) mascot().feel(reply.felt);
  gestures(reply!.gesture, text);
  return spoken(text).el;
}

/** What it says to a day of theirs that came up in a line for somebody else. */
export function saysOfDay({ ahead, gone, over }: Mention): HTMLElement | null {
  const now = around(false);
  if (!now || over || !(ahead || gone.length)) return null;
  const reply = ahead ? chat.mention(ahead.kind, ahead.date === dayKey(now.at), now) : chat.calledOff(now);
  const text = reply.parts.join(" ");
  if (!text) return null;
  gestures(reply.gesture, text);
  return spoken(text).el;
}

/** What it says to a day of theirs that has come, and when it asks how that went: then what is typed next may be the answer. */
export function onTheDay(reason: "luck" | "went", kind: Kind): string {
  if (reason === "luck") return lineOf(luckFor(kind)) || k("k.theirs.luck");
  chat.wonders();
  return lineOf("day.went") || k("k.theirs.went");
}

/** And what it says to how it went. */
export function takesUp(how: How): string {
  const now = around(false);
  const reply = now && chat.went(how, now);
  const text = reply?.parts.join(" ") || k("k.thanks");
  gestures(reply?.gesture ?? "yes", text);
  return text;
}

/** Who has said who it is, by the name of its kind. */
const MET = "nobi.met";
/** Who it is and what it is here for: each of them says it once, the first time that its bubble is opened. */
export function introduction(): HTMLElement | null {
  const now = around(false);
  if (!now) return null;
  let met: string[] = [];
  try {
    met = (localStorage.getItem(MET) ?? "").split(" ").filter(Boolean);
    if (met.includes(now.theme)) return null;
    localStorage.setItem(MET, [...met, now.theme].join(" "));
  } catch {
    // Where nothing can be kept it would say so every time.
    return null;
  }
  const line = chat.line("intro", now);
  return line ? spoken(line, "intro").el : null;
}

/** "Be quiet": it says so, and asks nothing more. */
export function hush(): string {
  chat.hush();
  mascot().feel("shush");
  mascot().say("yes", 1.2);
  return lineOf("shush");
}

/** Somebody types, or the bubble goes: it stops in the middle. */
export const stops = () => mascot().hush();
export const company = (there: boolean) => mascot().feel(there ? "talk" : "left");
