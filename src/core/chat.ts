// The mascot's own mind for small talk: what somebody says to it, and what it says to that. No model, no network and
// no waiting: a table of what people say (chat-words.ts), lines written for each character (chat-lines.ts), and how
// things stand just now (chat-facts.ts). It knows what was said last in this talk and forgets it with the bubble.
//
// It never claims what it hasn't seen: a line with a slot is said only while there is something to put into it. Who
// is sad gets no joke and no question, and nothing of it is asked of anybody by itself; what sounds like somebody who
// doesn't want to live gets one text, the same for every character.

import type { Mood } from "../baykus/temper";
import type { Lang } from "../i18n/core";
import { asksSomething, isWork } from "./asked";
import { isBedtime } from "./bedtime";
import { asCalled } from "./called";
import { familyOf } from "./character";
import { factsWorth, varsOf, type ChatFacts } from "./chat-facts";
import { candidates, filled, type Lines, type PoolName, type Word } from "./chat-lines";
import { FEELS, INTENTS, wordsIn, type ChatWords, type Intent } from "./chat-words";
import type { MascotTheme } from "./mascot-theme";
import type { Kind } from "./occasion";
import { dense, fold } from "./when";

// ── What was said ────────────────────────────────────────────────────────────

/** `sure`: the whole line says that. Else one word of it does, and somebody who can think may know better. */
export interface Heard {
  what: Intent | "crisis";
  sure: boolean;
}
/** What is said to "and you?". */
export type How = "good" | "okay" | "bad";

type Pattern = readonly string[];
interface Read {
  intents: readonly { what: Intent; words: Pattern }[];
  how: readonly { what: How; words: Pattern }[];
  feels: readonly { what: Intent; words: Pattern }[];
  crisis: readonly Pattern[];
  crisisAlone: readonly Pattern[];
  figure: readonly Pattern[];
  /** With their marks, as they are typed. */
  typed: Pattern;
  unlike: Pattern;
  beside: ReadonlySet<string>;
  thanks: ReadonlySet<string>;
  not: Pattern;
  mine: Pattern;
  /** The phrases without what changes nothing, for "I feel really down": each stands for one thing, or isn't in here. */
  bare: ReadonlyMap<string, Intent | null>;
}

/** "I'm" is typed without its mark as often as with it, and "heyyyy" with any number of them. */
const flat = (text: string, lang: Lang, run: number) => fold(text, lang).replace(/['’]/g, "").replace(/(\p{L})\1{2,}/gu, (_, c: string) => c.repeat(run));
/** Its words; where nothing stands between those, its signs. "…" and "~" are the tables' own. */
const wordsOf = (text: string, lang: Lang, run = 1): string[] =>
  dense(lang) ? Array.from(flat(text, lang, run).replace(/[^\p{L}\p{N}…~]+/gu, "")) : flat(text, lang, run).split(/[^\p{L}\p{M}\p{N}…~]+/u).filter(Boolean);

const reads = new Map<Lang, Read>();
function readOf(lang: Lang): Read | null {
  const known = reads.get(lang);
  if (known) return known;
  const table: ChatWords | undefined = wordsIn(lang);
  const list = (text: string) => text.split("|").filter(Boolean).map((phrase) => wordsOf(phrase, lang));
  const beside = new Set(!table ? [] : dense(lang) ? table.beside.split("|").map((word) => wordsOf(word, lang).join("")) : list(table.beside).flat());
  const bare = new Map<string, Intent | null>();
  if (table && !dense(lang)) {
    for (const what of INTENTS) {
      for (const phrase of list(table[what])) {
        const left = phrase.filter((word) => !beside.has(word));
        if (left.join("").length < 4 || left.length < phrase.length - 1 || phrase.some((word) => /[…~]/.test(word))) continue;
        const key = left.join(" ");
        bare.set(key, bare.has(key) && bare.get(key) !== what ? null : what);
      }
    }
  }
  const made = table ? {
    intents: INTENTS.flatMap((what) => list(table[what]).map((words) => ({ what, words }))),
    how: (["good", "okay", "bad"] as const).flatMap((what) => list(table[what]).map((words) => ({ what, words }))),
    feels: FEELS.flatMap((what) => list(table.feels[what]).map((words) => ({ what, words }))),
    crisis: list(table.crisis), crisisAlone: list(table.crisisAlone), figure: list(table.figure),
    typed: (table.crisisTyped ?? "").split("|").filter(Boolean), unlike: (table.crisisUnlike ?? "").split("|").filter(Boolean),
    beside, bare,
    thanks: new Set(dense(lang) ? table.thanks.split("|").map((word) => wordsOf(word, lang).join("")) : list(table.thanks).flat()),
    not: list(table.not).flat(), mine: list(table.mine).flat(),
  } : null;
  // Its file may not have been read yet.
  if (made) reads.set(lang, made);
  return made;
}

const isWord = (said: string, word: string) => (word.endsWith("~") ? said.startsWith(word.slice(0, -1)) : said === word);

/** What `said` says besides `phrase`: the words before it and those behind it; null where it isn't in there. */
function around(said: readonly string[], phrase: Pattern): string[] | null {
  for (let at = 0; at + phrase.length <= said.length; at++) {
    let i = at;
    let ok = true;
    for (let p = 0; p < phrase.length && ok; p++) {
      if (phrase[p] === "…") {
        // Any one word or more, up to where the rest of the phrase goes on.
        const next = phrase[p + 1];
        let to = i + 1;
        if (next === undefined) to = said.length;
        else while (to < said.length && !isWord(said[to], next)) to++;
        ok = to > i && to <= said.length && (next === undefined || to < said.length);
        i = to;
      } else ok = i < said.length && isWord(said[i++], phrase[p]);
    }
    if (ok) return [...said.slice(0, at), ...said.slice(i)];
  }
  return null;
}

/** Whether nothing is left of it but words that change nothing. */
function isBare(rest: readonly string[], lang: Lang, may: ReadonlySet<string>, name: ReadonlySet<string>): boolean {
  if (!dense(lang)) return rest.every((word) => may.has(word) || name.has(word));
  let left = rest.join("");
  if (!left) return true;
  // What is longer goes first: a short one may be a part of it.
  for (const word of [...may, ...name].filter((word) => word && left.includes(word)).sort((a, b) => b.length - a.length)) left = left.split(word).join("");
  return !left;
}

/** Laughing is typed in a hundred ways. */
const LAUGHS = /^(?:(?:a*(?:h+(?:a+|e+|i+|o+|u+)){2,}h*)|(?:s*k*s*(?:sj|jk|kj|sk|ks){2,}\w*)|l+o+l+(?:o+l*)*|lmf?a+o+|rofl|x+d+|(?:k+e+){2,}k*|w{3,}|(?:хах?|ха|ах){2,}|ах[ах]+|[ㅋㅎ]{2,}|[哈呵嘿嘻]{2,}|笑+|草+|5{3,})$/u;
const FACES: readonly [RegExp, Intent][] = [
  [/💔|😢|😭|😞|😔|🙁|☹|😟|😥|🥺|😿|:-?\(|:'\(|;-?\(/u, "sad"],
  [/😡|😠|🤬|😤/u, "angry"],
  [/❤|🧡|💛|💚|💙|💜|🖤|🤍|💕|💖|😍|🥰|😘|💗|💞|<3/u, "love"],
  [/😂|🤣|😆|😄|😁|😅|😹|(?:^|\s)[:=;x]-?d+(?:\s|$)/iu, "laugh"],
  [/😴|🥱|💤/u, "tired"], [/🎉|🥳|🎊|🙌/u, "glad"], [/👋/u, "hi"], [/🙏/u, "thanks"], [/👍|👌|✅/u, "ok"], [/🤒|🤕|🤧/u, "ill"],
  [/🙂|😊|☺|😀|😃|(?:^|\s)[:=;]-?\)+(?:\s|$)/u, "laugh"],
];
const SIGNS = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu;
const SMILE = /(?:^|\s)(?:[:;=x]-?[()dpo3]+|<3)(?=\s|$)/giu;

/** A line that is longer is a story. */
const SHORT = 7;

/**
 * What somebody says to the mascot, by the words of `lang` and the English ones; null: nothing it knows, or a question
 * for somebody who can think. `names`: what the mascot is called, its own name first, which may stand in any line.
 */
export function hear(raw: string, lang: Lang, names: readonly string[] = []): Heard | null {
  const line = raw.replace(/\s+/g, " ").trim();
  if (!line) return null;
  const words = line.replace(SMILE, " ").replace(SIGNS, " ").trim();
  const tongues: Lang[] = lang === "en" ? ["en"] : [lang, "en"];
  for (const tongue of tongues) if (isCrisis(words, tongue)) return { what: "crisis", sure: true };
  const face = FACES.find(([sign]) => sign.test(line))?.[1];
  if (!/[\p{L}\p{N}]/u.test(words)) return face ? { what: face, sure: true } : null;
  for (const tongue of tongues) {
    const what = whole(words, tongue, names);
    if (what) return { what, sure: true };
  }
  // Called by its name and nothing else: it is there. What it is ("owl") may be anything.
  if (names[0] && wordsOf(words, lang).join(" ") === wordsOf(names[0], lang).join(" ")) return { what: "there", sure: true };
  // After the words of the language: "hoi hoi" is a hello.
  const laughs = fold(words, lang).replace(/[\s.!…]+/g, "");
  if (LAUGHS.test(laughs) || (lang === "es" && /^a*(?:j+(?:a+|e+|i+|o+|u+)){2,}j*$/.test(laughs))) return { what: "laugh", sure: true };
  for (const tongue of tongues) {
    const what = feels(words, tongue);
    if (what) return { what, sure: false };
  }
  return null;
}

function whole(line: string, lang: Lang, names: readonly string[]): Intent | null {
  const read = readOf(lang);
  if (!read) return null;
  const called = new Set(names.flatMap((name) => (dense(lang) ? [wordsOf(name, lang).join("")] : wordsOf(name, lang))));
  // "Coool" may be "cool", and "heyyy" is "hey".
  for (const run of [1, 2]) {
    const said = wordsOf(line, lang, run);
    const there = new Set(said);
    // Only words that change nothing: what else is there to go by?
    let best: { what: Intent; length: number } | null = null;
    for (const { what, words } of read.intents) {
      if (words.length > said.length || (best && words.length <= best.length)) continue;
      // Nearly all of the hundreds there are end here.
      if (!there.has(words[0]) && !/[…~]$/.test(words[0])) continue;
      const rest = around(said, words);
      if (rest && isBare(rest, lang, read.beside, called)) best = { what, length: words.length };
    }
    if (best) return best.what;
  }
  if (dense(lang)) return null;
  const left = wordsOf(line, lang).filter((word) => !read.beside.has(word) && !called.has(word));
  return read.bare.get(left.join(" ")) ?? null;
}

const size = (said: readonly string[], lang: Lang) => (dense(lang) ? Math.ceil(said.length / 2) : said.length);
/** Whether somebody wants to know something, or to have something done. */
export const isForTheHead = (line: string, lang: Lang): boolean =>
  /[?？]\s*$/.test(line) || asksSomething(line, lang) || isWork(line, lang) || (lang !== "en" && (asksSomething(line, "en") || isWork(line, "en")));

function feels(line: string, lang: Lang): Intent | null {
  const read = readOf(lang);
  if (!read) return null;
  const said = wordsOf(line, lang);
  if (size(said, lang) > SHORT || /\d/.test(line) || isForTheHead(line, lang)) return null;
  if (read.mine.length && !said.some((word) => read.mine.includes(word))) return null;
  if (dense(lang) ? read.not.some((word) => said.includes(word)) : said.some((word) => read.not.some((not) => isWord(word, not)))) return null;
  return read.feels.find(({ words }) => around(said, words))?.what ?? null;
}

function isCrisis(line: string, lang: Lang): boolean {
  const read = readOf(lang);
  if (!read) return false;
  const typed = line.normalize("NFC").toLowerCase();
  // Something stands in its place: what was before it and behind it doesn't become one phrase.
  const said = wordsOf(read.unlike.reduce((left, word) => left.replaceAll(word, " ø "), read.unlike.length ? typed : line), lang);
  const names = (all: readonly Pattern[]) => all.some((words) => around(said, words));
  if (read.typed.some((word) => typed.includes(word))) return !names(read.figure);
  if (read.crisisAlone.some((words) => words.length === said.length && around(said, words))) return true;
  return names(read.crisis) && !names(read.figure);
}

/** How somebody is, said to "and you?"; `asks`: and asks back. */
export function howIs(raw: string, lang: Lang): { how: How; asks: boolean } | null {
  for (const tongue of lang === "en" ? (["en"] as const) : ([lang, "en"] as const)) {
    const read = readOf(tongue);
    if (!read) continue;
    const said = wordsOf(raw.replace(SIGNS, " "), tongue);
    const back = read.intents.filter(({ what }) => what === "how").map(({ words }) => words);
    // "Fine, keeping busy" is fine; "not" is never passed over.
    const more = read.how.filter(({ what }) => what === "okay").flatMap(({ words }) => words).filter((word) => !read.not.some((not) => isWord(word, not)));
    const may = new Set([...read.beside, ...read.thanks, ...more]);
    let best: { how: How; length: number; asks: boolean } | null = null;
    for (const { what, words } of read.how) {
      if (best && words.length <= best.length) continue;
      const rest = around(said, words);
      if (!rest) continue;
      if (isBare(rest, tongue, may, new Set())) best = { how: what, length: words.length, asks: /[?？]\s*$/.test(raw) };
      else {
        const asked = back.map((words) => around(rest, words)).find((left) => left && isBare(left, tongue, may, new Set()));
        if (asked) best = { how: what, length: words.length, asks: true };
      }
    }
    if (best) return { how: best.how, asks: best.asks };
  }
  return null;
}

/** How something went, in a line that may say more than that: "the exam was awful, really". Null: it doesn't say. */
export function howWent(raw: string, lang: Lang): How | null {
  const whole = howIs(raw, lang);
  if (whole) return whole.how;
  if (isForTheHead(raw, lang)) return null;
  let best: { how: How; length: number } | null = null;
  for (const tongue of lang === "en" ? (["en"] as const) : ([lang, "en"] as const)) {
    const read = readOf(tongue);
    if (!read) continue;
    const said = wordsOf(raw.replace(SIGNS, " "), tongue);
    // The longest says it: "didn't go well" has a "well" in it.
    for (const { what, words } of read.how) if (words.length > (best?.length ?? 0) && around(said, words)) best = { how: what, length: words.length };
  }
  if (best) return best.how;
  const felt = hear(raw, lang)?.what;
  return felt === "glad" ? "good" : felt === "sad" || felt === "angry" ? "bad" : felt === "tired" ? "okay" : null;
}

// ── What is said to it ───────────────────────────────────────────────────────

/** How the body goes along: a word of `Saying` in src/baykus/saying.ts, and of `Feeling` in temper.ts. */
export type Gesture = "tell" | "greeting" | "farewell" | "question" | "joke" | "doubt" | "think" | "yes" | "no" | "thanks" | "sorry" | "wow" | "cheer" | "shrug" | "whisper" | "list" | "soft";
export type Felt = "kind" | "harsh" | "thanks" | "greeting" | "farewell" | "laugh" | "asked" | "praise" | "name" | "talk" | "shush";

/** What stands under it, to press. `say`: as if the user had typed that. */
export type Offer =
  | { do: "say"; line: string; as?: Word }
  | { do: "trick" | "show" | "helpline" | "knows" | "chatty" | "note" | "search" | "who" }
  | { do: "try"; which: "sum" | "timer" | "day" }
  | { do: "timer"; minutes: number };

export interface Reply {
  /** What it says, a sentence or two each. */
  parts: string[];
  gesture: Gesture;
  felt: Felt | null;
  offers: Offer[];
  /** What it does, too. */
  does?: "trick" | "day" | "less" | "chatty" | "night";
  /** Something of the user's own is in it: it goes nowhere with the next question. */
  own: boolean;
  /** Nothing of it is to be said any other way: the one text for somebody in danger. */
  crisis?: boolean;
}

/** How things stand as it answers. */
export interface Around {
  lang: Lang;
  lines: Lines;
  theme: MascotTheme;
  at: Date;
  mood: Mood;
  /** The last thing it did of its own accord, if that was a moment ago. */
  did: string | null;
  /** What was done to it a moment ago. */
  felt: "thrown" | "stroked" | null;
  /** What to call the user, or "". */
  name: string;
  /** What the mascot itself is called, where that isn't Nobi (called.ts). */
  called?: string;
  /** "4:05", "Saturday, 26 December". */
  clock: string;
  day: string;
  facts: ChatFacts;
  /** "shop-web and nobi", "shop-web, nobi and 2 more". */
  listed(names: readonly string[], more: number): string;
  /** Somebody who can think has been chosen and may be asked. */
  asks: boolean;
}

const GESTURES: Partial<Record<Intent | PoolName, Gesture>> = {
  hi: "greeting", back: "greeting", wishes: "greeting", bye: "farewell", night: "farewell", love: "thanks", miss: "thanks", praise: "thanks", friend: "thanks", enjoy: "thanks",
  thanks: "yes", sorry: "yes", insult: "shrug", laugh: "joke", joke: "joke", glad: "cheer", luck: "cheer", sad: "soft", more: "soft", lonely: "soft", ill: "soft",
  can: "list", secret: "whisper", real: "think", knowme: "think", marry: "wow", afraid: "doubt", less: "yes", talkative: "yes", ok: "yes", wellyes: "yes", wellno: "yes",
  "coin.won": "cheer", "rps.won": "cheer", "number.right": "cheer", "coin.lost": "shrug", "rps.lost": "joke", listen: "yes", needs: "think", bad: "soft", tired: "soft", angry: "soft",
};
const FELT: Partial<Record<Intent, Felt>> = {
  hi: "greeting", back: "greeting", wishes: "greeting", bye: "farewell", night: "farewell", love: "kind", miss: "kind", friend: "kind", sorry: "kind", enjoy: "kind",
  praise: "praise", thanks: "thanks", insult: "harsh", laugh: "laugh", less: "shush",
};
/** After these there may be something to ask back, or something to tell. */
const GOES_ON: ReadonlySet<Intent> = new Set<Intent>(["hi", "back", "how", "doing", "there", "glad", "rest", "monday", "friday", "boredq", "sleeps", "home", "eat", "fav", "age"]);
/** "Another one" means one of these. */
const AGAIN: ReadonlySet<Intent> = new Set<Intent>(["joke", "tell", "secret", "coin", "dice", "rps", "number", "luck", "sing"]);
const LOW: ReadonlySet<Intent> = new Set<Intent>(["sad", "lonely"]);
/** Whoever was sad is sad for so long, unless they sound otherwise. */
const LOW_MS = 30 * 60_000;
const TRIES: Offer[] = [{ do: "try", which: "sum" }, { do: "try", which: "timer" }, { do: "try", which: "day" }];
const SIDES = ["heads", "tails"] as const;
const THROWS = ["rock", "paper", "scissors"] as const;

type Expects =
  | { of: "how" | "day" | "what" | "game" | "coin" | "rps" | "trick" | "chatty" | "yes" | "more" | "went" }
  /** Its trick or a game, whichever it has spoken of. */
  | { of: "pastime"; game: boolean }
  | { of: "number"; is: number };

/** How long ago each line was said, over the days: a list of numbers, the last one last (`Kept`). */
export interface Memory {
  said: readonly number[];
  /** The day it was last greeted on. */
  met: string;
}
const KEEPS = 400;
/** A number for a line. It says nothing of what the user said, and nothing about who was sad is kept at all. */
export function mark(line: string): number {
  let n = 2166136261;
  for (let i = 0; i < line.length; i++) n = Math.imul(n ^ line.charCodeAt(i), 16777619);
  return n >>> 0;
}

/** What it says on the day itself: nobody needs luck for somebody else's birthday. */
const ON_THE_DAY: Partial<Record<Kind, PoolName>> = { trip: "day.trip", birthday: "day.birthday", party: "day.party", move: "day.move" };
export const luckFor = (kind: Kind): PoolName => ON_THE_DAY[kind] ?? "day.luck";

/** One talk, from the bubble's opening until it is forgotten. */
export class Chat {
  private expects: Expects | null = null;
  private last: Intent | null = null;
  private low = 0;
  private was: "tired" | "sad" | undefined;
  private hushed = false;
  /** So many of its answers ago it asked something of its own. */
  private asked = 9;
  private readonly told = new Map<string, number>();
  private readonly counts = new Map<Intent, number>();
  private said: number[];
  private met: string;
  private readonly rnd: () => number;
  private readonly keep: (memory: Memory) => void;

  constructor(memory: Memory = { said: [], met: "" }, keep: (memory: Memory) => void = () => {}, rnd: () => number = Math.random) {
    this.said = [...memory.said];
    this.met = memory.met;
    this.keep = keep;
    this.rnd = rnd;
  }

  /** Whether `line` is for the mascot itself: as the only one who should answer it, as one who may, or not at all. */
  takes(line: string, lang: Lang, names: readonly string[], now: number, asks: boolean): "mine" | "maybe" | null {
    if (this.isAwaited(line, lang, asks)) return "mine";
    const heard = hear(line, lang, names);
    // "I'm fine" says how somebody is, asked or not.
    if (!heard && howIs(line, lang)) return "mine";
    if (heard) return heard.sure || LOW.has(heard.what as Intent) || !asks ? "mine" : "maybe";
    // Who is having a bad time and writes on is not handed over to anybody.
    return now < this.low && !isForTheHead(line, lang) ? "mine" : null;
  }

  /** Whether it waits for something that `line` says. */
  private isAwaited(line: string, lang: Lang, asks: boolean): boolean {
    const { expects } = this;
    if (!expects) return false;
    const digits = /^\s*\d{1,2}\s*[.!]?\s*$/.test(line);
    switch (expects.of) {
      case "number": return digits;
      case "coin": case "rps": case "game": case "trick": case "chatty": case "pastime": case "yes": return false;
      case "more": return !isForTheHead(line, lang);
      case "how": case "day": return !!howIs(line, lang);
      case "went": return !!howWent(line, lang);
      // Whatever they are at: it is wished well. Somebody who can think has more to say to it.
      case "what": return !asks && !isForTheHead(line, lang);
    }
  }

  /** Somebody is having a bad time: what they write stays here. */
  isLow(now: number): boolean {
    return now < this.low;
  }

  /** "Be quiet" was said: nothing more is asked in this talk. */
  hush(): void {
    this.hushed = true;
    this.expects = null;
  }

  /** One line of `pool`; null where there is none. `keep`: false for what nobody is to find out. */
  line(pool: string, a: Around, extra: Readonly<Record<string, unknown>> = {}, more: { first?: boolean; again?: boolean; keep?: boolean } = {}): string | null {
    const vars = { ...varsOf(pool, a), ...extra };
    const all = candidates(a.lines, a.theme, familyOf(a.theme), pool, { hour: a.at.getHours(), mood: a.mood, was: this.was, first: more.first, again: more.again }, vars);
    if (!all.length) return null;
    // What was said longest ago, or never, is left; enough of it that nobody could say what comes next.
    const ago = (line: string) => this.said.lastIndexOf(mark(line));
    const order = [...new Set(all.map(({ line }) => ago(line)))].sort((x, y) => x - y);
    const lines = new Set(all.map(({ line }) => line)).size;
    const most = Math.max(1, Math.ceil(lines / 2));
    let open = all;
    for (const until of order) {
      open = all.filter(({ line }) => ago(line) <= until);
      if (new Set(open.map(({ line }) => line)).size >= most) break;
    }
    let at = this.rnd() * open.reduce((sum, { weight }) => sum + weight, 0);
    const { line } = open.find(({ weight }) => (at -= weight) < 0) ?? open[open.length - 1];
    if (more.keep !== false) {
      this.said = [...this.said.filter((n) => n !== mark(line)), mark(line)].slice(-KEEPS);
      this.keep({ said: this.said, met: this.met });
    }
    return asCalled(filled(line, vars), a.called ?? "", a.lang);
  }

  /** What it says to `raw`; never null: what it doesn't understand it has heard all the same. */
  answer(raw: string, a: Around, names: readonly string[] = []): Reply {
    const now = a.at.getTime();
    const { expects } = this;
    this.expects = null;
    const heard = hear(raw, a.lang, names);
    if (heard?.what === "crisis") return this.crisis(now, a);
    // It has said how it is, or hello: how they are may well come unasked.
    const awaits = expects ?? (this.last === "how" || this.last === "hi" || this.last === "back" || !heard ? { of: "how" as const } : null);
    const reply = awaits && (expects || now >= this.low) ? this.awaited(awaits, raw, heard, a) : null;
    if (reply) return reply;
    if (heard) return this.to(heard.what as Intent, a, now);
    if (now < this.low) return this.reply(["more"], a, { gesture: "soft", keep: false, expects: { of: "more" } });
    return this.reply(["listen"], a, { offers: a.asks ? [] : [{ do: "note" }, { do: "search" }, { do: "who" }] });
  }

  /** They have mentioned a day of theirs: on that day it will have a word for them, and it has it at once if that is today. */
  mention(kind: Kind, isToday: boolean, a: Around): Reply {
    this.last = null;
    return this.reply([isToday ? luckFor(kind) : "day.told"], a, { gesture: isToday ? "cheer" : "yes", felt: "kind", offers: isToday ? [] : [{ do: "note" }] });
  }

  /** It has a name of its own now, or is Nobi again. */
  named(name: string, a: Around): Reply {
    this.last = null;
    return this.reply([name ? "called.new" : "called.off"], a, { gesture: name ? "wow" : "yes", felt: "name", vars: { mine: name } });
  }

  /** And that it is off. */
  calledOff(a: Around): Reply {
    this.last = null;
    return this.reply(["day.off"], a, { gesture: "yes" });
  }

  /** It has asked how a day of theirs went: what is said next may be the answer. */
  wonders(): void {
    this.expects = { of: "went" };
  }

  went(how: How, a: Around): Reply {
    this.last = null;
    if (how === "bad") [this.low, this.was] = [a.at.getTime() + LOW_MS, "sad"];
    return this.reply([`went.${how}`], a, how === "bad" ? { gesture: "soft", keep: false, expects: { of: "more" } } : { gesture: how === "good" ? "cheer" : "shrug" });
  }

  private crisis(now: number, a: Around): Reply {
    [this.low, this.was, this.expects, this.last] = [now + LOW_MS, "sad", { of: "more" }, null];
    return { parts: [...a.lines.crisis], gesture: "soft", felt: null, offers: [{ do: "helpline" }], own: false, crisis: true };
  }

  /** The answer to what it asked, if `raw` is one. */
  private awaited(expects: Expects, raw: string, heard: Heard | null, a: Around): Reply | null {
    const word = heard?.what;
    switch (expects.of) {
      case "how": case "day": {
        const is = howIs(raw, a.lang);
        if (!is) return null;
        if (is.how === "bad" && word !== "tired" && word !== "sad" && word !== "ill") this.low = a.at.getTime() + LOW_MS;
        if (word === "tired" || word === "sad" || word === "ill" || word === "bored") return this.to(word, a, a.at.getTime());
        // "Fine, and you?" to "hello, how are you?": then it says how it is, and leaves it at that.
        if (is.asks && this.last !== "how") return this.reply(["how"], a, { gesture: "tell" });
        // How it is has been said: whatever it asks next is about something else.
        this.last = null;
        return this.reply([is.how], a, is.how === "bad" ? { gesture: "soft", expects: { of: "more" } } : { goesOn: is.how === "good" });
      }
      case "what":
        return heard?.sure || isForTheHead(raw, a.lang) ? null : this.reply(["work"], a, { gesture: "yes" });
      case "went": {
        const how = howWent(raw, a.lang);
        return how && this.went(how, a);
      }
      case "more":
        if (word && !LOW.has(word as Intent) && !["yes", "no", "ok", "thanks"].includes(word)) return null;
        if (word === "thanks") return this.reply(["thanks"], a, { felt: "thanks", gesture: "soft" });
        if (!word && isForTheHead(raw, a.lang)) return null;
        return this.reply([LOW.has(word as Intent) ? "sad" : "more"], a, { gesture: "soft", again: true, keep: false, expects: { of: "more" } });
      case "chatty": return word === "yes" || word === "ok" ? this.reply(["wellyes"], a, { gesture: "yes", does: "chatty" }) : null;
      case "trick": case "pastime":
        if ((word === "yes" || word === "ok") && expects.of === "pastime" && expects.game) return this.to("play", a, a.at.getTime());
        if (word === "yes" || word === "ok") return this.reply(["wellyes"], a, { gesture: "yes", does: "trick" });
        return word === "no" ? this.reply(["wellno"], a) : null;
      case "yes":
        return word === "yes" || (word === "ok") ? this.reply(["wellyes"], a) : word === "no" ? this.reply(["wellno"], a) : null;
      case "game": return null;
      case "coin": case "rps": {
        const said = expects.of === "coin" ? this.wordIn(raw, a, SIDES) : this.wordIn(raw, a, THROWS);
        if (!said) {
          if (word === "no") return this.reply(["game.over"], a);
          // Whatever else is said is about something else, unless it is hardly anything.
          return heard?.sure || isForTheHead(raw, a.lang) ? null : this.game(expects.of, a);
        }
        return said === "heads" || said === "tails" ? this.toss(a, said) : this.throwsTo(a, said);
      }
      case "number": {
        const n = Number(/\d+/.exec(raw)?.[0] ?? NaN);
        if (!Number.isFinite(n)) return word === "no" ? this.reply(["game.over"], a) : null;
        if (n === expects.is) return this.reply(["number.right"], a, { vars: { n }, offers: this.once("number", a) });
        return this.reply([n > expects.is ? "number.lower" : "number.higher"], a, { gesture: "no", expects });
      }
    }
  }

  private wordIn<T extends Word>(raw: string, a: Around, among: readonly T[]): T | null {
    const said = wordsOf(raw, a.lang);
    return among.find((word) => around(said, wordsOf(a.lines.words[word], a.lang))) ?? (a.lang === "en" ? null : among.find((word) => around(said, [word])) ?? null);
  }

  /** What it says to that. */
  private to(what: Intent, a: Around, now: number): Reply {
    const times = this.counts.get(what) ?? 0;
    this.counts.set(what, times + 1);
    const again = times > 0;
    if (what === "again") return this.last && AGAIN.has(this.last) ? this.to(this.last, a, now) : this.reply(["wellyes"], a);
    if (LOW.has(what)) [this.low, this.was] = [now + LOW_MS, "sad"];
    else if (what === "tired" || what === "late") this.was ??= "tired";
    else if (["laugh", "joke", "glad", "play"].includes(what)) this.low = 0;
    this.last = what;
    const isLow = now < this.low;
    const base = { gesture: GESTURES[what] ?? ("tell" as const), felt: FELT[what] ?? ("asked" as const), again };
    const { facts } = a;
    switch (what) {
      case "sad": case "lonely":
        return this.reply([what], a, { ...base, felt: "talk", keep: false, expects: { of: "more" } });
      case "ill": return this.reply([what], a, { ...base, felt: "talk" });
      case "tired":
        return this.reply(facts.longMs ? [what, "fact.long"] : [what], a, { ...base, felt: "talk", offers: [{ do: "timer", minutes: 5 }] });
      case "bored": {
        const reply = this.reply([what], a, { ...base, offers: isLow ? [] : [{ do: "trick" }, ...this.once("play", a)] });
        this.expects = isLow ? null : { of: "pastime", game: this.namesGame(reply.parts.join(" "), a) };
        return reply;
      }
      case "hi": case "wishes": case "back": {
        const day = `${a.at.getFullYear()}-${a.at.getMonth()}-${a.at.getDate()}`;
        const first = this.met !== day;
        this.met = day;
        this.keep({ said: this.said, met: day });
        const morning = what === "hi" && first && a.at.getHours() >= 5 && a.at.getHours() < 12;
        // "I'm back": what came of the work meanwhile is what they want to know.
        const news = what === "back" ? factsWorth(facts, a, "news").slice(0, 1) : [];
        return this.reply([what, ...news], a, { ...base, first, goesOn: !morning && !news.length, does: morning && facts.hasDay ? "day" : undefined });
      }
      case "how": return this.reply([what], a, { ...base, gesture: "tell", goesOn: !again });
      case "doing": {
        if (a.did && candidates(a.lines, a.theme, familyOf(a.theme), `did.${a.did}`, { hour: 0, mood: a.mood }).length) return this.reply([`did.${a.did}`], a, base);
        if (a.felt === "thrown") return this.reply(["fact.thrown"], a, base);
        return this.reply(facts.song && !again ? ["fact.song"] : [what], a, base);
      }
      case "knowname": return this.reply([what], a, { ...base, wants: a.name ? "name" : undefined });
      case "knowme": return this.reply([what], a, { ...base, offers: [{ do: "knows" }] });
      case "can": return this.reply([what], a, { ...base, offers: TRIES });
      case "time": return this.reply([what], a, base);
      case "date": return this.reply([what], a, base);
      case "news": {
        const news = factsWorth(facts, a, "news").slice(0, 3);
        const shows = facts.done.length > 0 || !!facts.waits;
        return this.reply(news.length ? news : ["fact.calm"], a, { ...base, offers: shows ? [{ do: "show" }] : [] });
      }
      case "long": return this.reply([facts.longMs ? "fact.long" : facts.works.length ? (facts.works.length > 1 ? "fact.many" : "fact.works") : "fact.calm"], a, base);
      case "decided": return this.reply(facts.decided ? ["fact.decided"] : factsWorth(facts, a, "news").slice(0, 2).concat(facts.done.length || facts.works.length ? [] : ["fact.calm"]).slice(0, 2), a, base);
      case "play":
        return this.reply(["game.which"], a, { ...base, gesture: "question", expects: { of: "game" }, offers: this.games(a) });
      case "coin": case "rps": case "number": return this.game(what, a);
      case "dice": return this.reply(["dice"], a, { ...base, vars: { n: 1 + Math.floor(this.rnd() * 6) }, offers: this.once("dice", a) });
      case "joke": case "tell": return this.reply([what], a, base);
      case "less":
        this.hush();
        return this.reply([what], a, { ...base, does: "less" });
      case "talkative": return this.reply([what], a, { ...base, offers: [{ do: "chatty" }], expects: { of: "chatty" } });
      case "yes": return this.reply(["wellyes"], a, base);
      case "no": return this.reply(["wellno"], a, base);
      case "night": case "bye":
        this.asked = 0;
        // The day is over, and what it leaves comes along; but not to somebody who is having a bad time.
        return this.reply([what], a, { ...base, does: what === "night" && !isLow && isBedtime(a.at) ? "night" : undefined });
      default: return this.reply([what], a, { ...base, goesOn: GOES_ON.has(what) });
    }
  }

  private games(a: Around): Offer[] {
    const words = wordsIn(a.lang) ?? wordsIn("en")!;
    return (["coin", "rps", "number", "dice"] as const).map((what) => ({ do: "say", line: words[what].split("|")[0] }));
  }
  /** Whether it has spoken of a game: a yes means that then. */
  private namesGame(said: string, a: Around): boolean {
    const words = wordsIn(a.lang);
    const line = wordsOf(said, a.lang);
    return !!words && (["play", "coin", "dice", "rps", "number"] as const).some((what) => words[what].split("|").some((phrase) => around(line, wordsOf(phrase, a.lang))));
  }
  private once = (what: "play" | "coin" | "dice" | "rps" | "number", a: Around): Offer[] => [{ do: "say", line: (wordsIn(a.lang) ?? wordsIn("en")!)[what].split("|")[0] }];

  private game(what: "coin" | "rps" | "number", a: Around): Reply {
    const picks = (words: readonly Word[]): Offer[] => words.map((word) => ({ do: "say", line: a.lines.words[word], as: word }));
    if (what === "number") return this.reply(["number.ask"], a, { gesture: "question", expects: { of: "number", is: 1 + Math.floor(this.rnd() * 10) } });
    return this.reply([`${what}.ask`], a, { gesture: "question", expects: { of: what }, offers: picks(what === "coin" ? SIDES : THROWS) });
  }

  private toss(a: Around, called: "heads" | "tails"): Reply {
    const fell = this.rnd() < 0.5 ? "heads" : "tails";
    this.last = "coin";
    const pool = fell === called ? "coin.won" : "coin.lost";
    return this.reply([pool], a, { gesture: GESTURES[pool], vars: { side: a.lines.words[fell] }, offers: this.once("coin", a) });
  }

  private throwsTo(a: Around, yours: (typeof THROWS)[number]): Reply {
    const mine = THROWS[Math.floor(this.rnd() * 3)];
    this.last = "rps";
    const by = (THROWS.indexOf(yours) - THROWS.indexOf(mine) + 3) % 3;
    const pool = by === 0 ? "rps.draw" : by === 1 ? "rps.won" : "rps.lost";
    return this.reply([pool], a, { gesture: GESTURES[pool] ?? "wow", vars: { mine: a.lines.words[mine], yours: a.lines.words[yours] }, offers: this.once("rps", a) });
  }

  private reply(pools: readonly string[], a: Around, how: {
    gesture?: Gesture; felt?: Felt; offers?: Offer[]; expects?: Expects; vars?: Record<string, unknown>; does?: Reply["does"];
    first?: boolean; again?: boolean; keep?: boolean; goesOn?: boolean; wants?: "name";
  } = {}): Reply {
    const parts: string[] = [];
    let own = false;
    for (const [i, pool] of pools.entries()) {
      // Whether it knows a name is what is asked: then only a line with it will do.
      const lines = how.wants && a.name ? withSlot(a, pool, how.wants) : a;
      const line = this.line(pool, lines, how.vars, { first: how.first && !i, again: how.again && !i, keep: how.keep });
      if (!line) continue;
      parts.push(line);
      own ||= pool.startsWith("fact.") || (!!a.name && line.includes(a.name));
      if (pool.startsWith("fact.")) this.told.set(pool, a.at.getTime());
    }
    this.asked++;
    const asks = /[?？]\s*$/.test(parts[parts.length - 1] ?? "");
    this.expects = how.expects ?? (asks ? { of: this.last === "how" || this.last === "hi" || this.last === "back" ? "how" : "yes" } : null);
    if (asks) this.asked = 0;
    else if (how.goesOn && !how.expects) this.goOn(parts, a, (is) => (own ||= is));
    return { parts, gesture: asks && !how.gesture ? "question" : how.gesture ?? "tell", felt: how.felt ?? null, offers: how.offers ?? [], own, does: how.does };
  }

  /** Something that is so just now, or a question back: one of them, and not every time. */
  private goOn(parts: string[], a: Around, isOwn: (own: boolean) => void): void {
    const now = a.at.getTime();
    const lively = a.mood === "playful" || a.mood === "curious" || a.mood === "bored";
    const still = a.mood === "sleepy" || a.mood === "tired" || a.mood === "shaken" || a.mood === "sulky";
    if (now < this.low) return;
    const roll = this.rnd();
    const news = factsWorth(a.facts, a, "aside").filter((pool) => now - (this.told.get(pool) ?? -Infinity) > 3_600_000);
    if (news.length && roll < (still ? 0.2 : 0.45)) {
      const line = this.line(news[0], a);
      if (line) {
        this.told.set(news[0], now);
        isOwn(true);
        parts.push(line);
        return;
      }
    }
    // Never twice in a row, and nothing of the kind once it was told to be quiet.
    if (this.hushed || still || this.asked < 2 || roll > (lively ? 0.95 : 0.8)) return;
    const [pool, of] = this.last === "how" || this.last === "hi" || this.last === "back" ? (["ask.how", "how"] as const) : this.rnd() < 0.5 ? (["ask.what", "what"] as const) : (["ask.day", "day"] as const);
    const line = this.line(pool, a);
    if (!line) return;
    parts.push(line);
    this.asked = 0;
    this.expects = { of };
  }
}

/** Only the lines of `pool` that have `slot` in them. */
function withSlot(a: Around, pool: string, slot: string): Around {
  const only = (own: unknown) => Object.fromEntries(Object.entries(own as Record<string, string[]>).map(([key, all]) => [key, key.split("@")[0] === pool ? all.filter((line) => line.includes(`{${slot}}`)) : all]));
  const { words, crisis, ...speakers } = a.lines;
  return { ...a, lines: { words, crisis, ...Object.fromEntries(Object.entries(speakers).map(([who, own]) => [who, only(own)])) } as Lines };
}
