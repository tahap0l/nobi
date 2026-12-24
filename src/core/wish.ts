// What a line typed to the mascot asks for. What can be told without a doubt is done here, on
// the computer and at once: a sum, a reminder, a timer, the music, the weather, a program to
// open. The rest is a question for the user's own agent program (src/talk/). Whatever is
// understood is shown before Enter does it, with the other ways to take the line below it.
//
// Enter does the first of them, so a wish only comes first where it is likelier than a question:
// a line that asks something, or wants work for the head done, is no note because of a time in it.

import PHRASES from "../../ears/phrases.json";
import type { Lang } from "../i18n/core";
import { asksSomething, isForOneself, isWork } from "./asked";
import { COMPUTER_ASKS, COMPUTER_WORDS, type ComputerAsk } from "./computer-words";
import { ME_WORDS } from "./me-words";
import { workOut, type Worked } from "./sum";
import { videoIn, type Video } from "./video";
import { dense, fold, readWhen, type When } from "./when";
import { WISH_WORDS, type WishWords } from "./wish-words";

/** What the player and the computer are told in a word. */
const PLAYER_DEEDS = ["play", "pause", "next", "previous"] as const;
export const DEEDS = [
  ...PLAYER_DEEDS, "louder", "quieter", "mute", "micOff", "lock", "shot", "awake", "dark", "light",
] as const;
export type Deed = (typeof DEEDS)[number];
export type PlayerDeed = (typeof PLAYER_DEEDS)[number];
export const forPlayer = (deed: Deed): deed is PlayerDeed => (PLAYER_DEEDS as readonly string[]).includes(deed);

/**
 * The voice commands that may be typed as well: those about the mascot and what it shows. What
 * answers a request, or tells an agent or Nobi itself to stop, is none of the bubble's business.
 */
export const OWN = ["hide", "come", "dance", "trick", "quiet", "sound", "open", "waiting", "settings", "close"] as const;
export type Own = (typeof OWN)[number];

export type Wish =
  | { do: "sum"; worked: Worked }
  /** So long from now, to the second. */
  | { do: "timer"; ms: number; text: string }
  | { do: "note"; text: string; when: When | null }
  /** What the day (YYYY-MM-DD; null: today) has in store. */
  | { do: "day"; date: string | null }
  | { do: "weather"; date: string | null }
  | { do: "song" }
  /** Why the computer is slow, and what it has left. */
  | { do: "computer"; what: ComputerAsk }
  /** `ms`: awake for so long. */
  | { do: "deed"; deed: Deed; ms?: number }
  /** To so many percent. */
  | { do: "level"; of: "volume" | "brightness"; to: number }
  /** One of its own commands; `said` is how it is said, to show it. */
  | { do: "own"; what: Own; said: string }
  | { do: "look"; text: string }
  /** A video that plays in Nobi's own window, and its page. */
  | { do: "watch"; video: Video; url: string }
  | { do: "site"; url: string }
  | { do: "open"; name: string }
  /** What they say of themselves: what to call them, or their birthday ("05-29"). */
  | { do: "me"; what: "name" | "birthday"; value: string }
  | { do: "ask"; text: string }
  | { do: "search"; text: string };

/** What is done here, without anybody thinking about it. */
export type PlainWish = Exclude<Wish, { do: "ask" | "look" }>;

const SIGNS = /[\s.!…。！]+$/u;
/** A line this long isn't "the weather" any more, nor one that says so many words besides. */
const SHORT = 7;
const BESIDES = 4;
/** A program's name has so many words at most: "open questions about the design" opens none. */
const NAME = 3;

interface Shape {
  before: string;
  after: string;
}
interface Shapes {
  whole: Map<string, keyof WishWords>;
  own: Map<string, { what: Own; said: string }>;
  parts: Record<"open" | "remind" | "link" | "timer" | "note" | "volume" | "brightness" | "name" | "birthday", Shape[]>;
  weather: string[];
  /** `alone`: with nothing but a day beside it. */
  day: { phrase: string; alone: boolean }[];
  call: Set<string>;
  noName: Set<string>;
  /** The words for one of them, and the plainest. */
  things: { word: string; thing: string }[];
}
const shapes = new Map<Lang, Shapes>();

function shapesOf(lang: Lang): Shapes {
  const known = shapes.get(lang);
  if (known) return known;
  const words = WISH_WORDS[lang];
  const f = (text: string) => fold(text, lang);
  const all = (name: keyof WishWords) => words[name].split("|").map(f);
  const whole = new Map<string, keyof WishWords>();
  for (const name of [...DEEDS, "song", "look", "hello"] as const) for (const phrase of all(name)) whole.set(phrase, name);
  const own: Shapes["own"] = new Map();
  for (const what of OWN) for (const phrase of PHRASES[lang][what]) own.set(f(phrase), { what, said: phrase });
  const mine = ME_WORDS[lang];
  const parts = (name: keyof Shapes["parts"]) =>
    (name === "name" || name === "birthday" ? mine[name].split("|").map(f) : all(name)).map((p) => {
      const [before, after = ""] = p.split("…");
      return { before, after };
      // The longest first: "remind me to …" before "remind me …".
    }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length);
  const made: Shapes = {
    whole, own,
    parts: {
      open: parts("open"), remind: parts("remind"), link: parts("link"), timer: parts("timer"), note: parts("note"),
      volume: parts("volume"), brightness: parts("brightness"), name: parts("name"), birthday: parts("birthday"),
    },
    weather: all("weather"),
    day: all("day").map((p) => ({ phrase: p.replace("…", "").trim(), alone: p.includes("…") })),
    call: new Set(all("call")),
    noName: new Set(mine.noName.split("|").map(f)),
    // "E-mails" before "e-mail": the longer one says it all.
    things: mine.things.split("; ").flatMap((all) => all.split("|").map((word, _, [thing]) => ({ word: f(word), thing }))).sort((a, b) => b.word.length - a.word.length),
  };
  shapes.set(lang, made);
  return made;
}

/** What stands in the place of "…", as it was typed; null when the line isn't of that shape. */
function inside(line: string, all: Shape[], lang: Lang): string | null {
  const folded = fold(line, lang);
  const loose = dense(lang) || lang === "ko";
  for (const { before, after } of all) {
    const [a, b] = [before.trimEnd(), after.trimStart()];
    if (!folded.startsWith(a) || !folded.endsWith(b) || folded.length <= a.length + b.length) continue;
    // "記一下：買牛奶": the colon belongs to neither.
    const middle = line.slice(a.length, line.length - b.length);
    // "openly" doesn't open anything: a word ends where the rest begins. "'i aç" sticks to it.
    if (a && !loose && /[\p{L}\p{N}]$/u.test(a) && /^[\p{L}\p{N}]/u.test(middle)) continue;
    if (b && !loose && /^[\p{L}\p{N}]/u.test(b) && /[\p{L}\p{N}]$/u.test(middle)) continue;
    const said = middle.replace(/^[\s:：,，]+|[\s,，]+$/gu, "");
    if (said) return said;
  }
  return null;
}

const ADDRESS = /^(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/iu;
/** Not a site: a file's ending. */
const FILE = /\.(?:txt|md|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|zip|csv|json|js|ts|py|rs|html?|css|exe|dmg|sh|log)$/i;
/** Opens the page; one with a video in it can be watched here, which comes first. */
function site(address: string): Wish[] {
  const url = /^https?:/i.test(address) ? address : `https://${address}`;
  const video = videoIn(url);
  return [...(video ? [{ do: "watch", video, url } as const] : []), { do: "site", url }];
}

/** The endings a word takes on where a language bends it: "havası", "ajandamda", but no "havale" and no "havalimanı". */
const BENDS: Partial<Record<Lang, RegExp>> = {
  tr: /^(?:l[ae]r)?(?:[iu]?m|[iu]n|s?[iu])?(?:y?[ae]|y?[iu]|n?[iu]n|n?[dt][ae]n?|l[iu])?$/,
  ru: /^(?!ть|ти)\p{L}{0,2}$/u,
  uk: /^(?!ти|ть)\p{L}{0,2}$/u,
  pl: /^\p{L}{0,2}$/u,
};

/** What `text` says besides `phrase`; null when that doesn't stand in it. */
function besides(text: string, phrase: string, lang: Lang): string | null {
  const at = text.indexOf(phrase);
  if (at < 0) return null;
  const [before, after] = [text.slice(0, at), text.slice(at + phrase.length)];
  if (dense(lang) || lang === "ko") return `${before} ${after}`.trim();
  const end = /^[\p{L}\p{N}]*/u.exec(after)![0];
  if (/[\p{L}\p{N}]$/u.test(before) || (end && !BENDS[lang]?.test(end))) return null;
  return `${before} ${after.slice(end.length)}`.trim();
}

/** What the line asks about the computer itself, when it says nothing else (computer-words.ts). */
function aboutComputer(line: string, folded: string, lang: Lang): ComputerAsk | undefined {
  const words = COMPUTER_WORDS[lang];
  if (!words) return undefined;
  const beside = words.beside.split("|").map((word) => fold(word, lang));
  /** Nothing but what may stand beside it. */
  const bare = (rest: string | null) =>
    rest != null && fold(rest, lang).split(/\s+/).filter(Boolean).every((word) => beside.some((may) => word.startsWith(may) && besides(word, may, lang) === ""));
  /** The line, and without what stands behind it: "… so slow today", "… so slow right now". */
  const lines = [line];
  for (let at = line.lastIndexOf(" "); at > 0 && lines.length < 5 && bare(line.slice(at)); at = line.lastIndexOf(" ", at - 1)) lines.push(line.slice(0, at));
  const says = (phrase: string) => {
    const [before, after] = phrase.split("…");
    if (after == null) return bare(besides(folded, fold(phrase, lang), lang));
    return lines.some((line) => bare(inside(line, [{ before: fold(before, lang), after: fold(after, lang) }], lang)));
  };
  return COMPUTER_ASKS.find((what) => words[what].split("|").some(says));
}

const lineOf = (raw: string) => raw.replace(/\s+/g, " ").trim().replace(SIGNS, "");
/** English is typed in every language: "volume 40", "remind me at 3 to …". */
const said = (raw: string, line: string, now: Date, lang: Lang) =>
  byWords(raw.trim(), line, now, lang) ?? (lang === "en" ? null : byWords(raw.trim(), line, now, "en"));

/** What `raw` asks for by its words, and not only because there is a time in it: that much is certain. Null: nothing, or something for the head. */
export function plainWish(raw: string, now: Date, lang: Lang): PlainWish | null {
  const wish = said(raw, lineOf(raw), now, lang)?.[0];
  return wish && wish.do !== "ask" && wish.do !== "look" ? wish : null;
}

/** Everything `raw` may ask for, what it most likely means first. Never empty for a line with something in it. */
export function understand(raw: string, now: Date, lang: Lang): Wish[] {
  const line = lineOf(raw);
  if (!line) return [];
  const found = said(raw, line, now, lang) ?? byTime(raw.trim(), line, now, lang);
  // The other ways to take it, each once.
  const rest: Wish[] = [{ do: "ask", text: raw.trim() }, { do: "note", text: line, when: null }, { do: "search", text: line }];
  return [...found, ...rest.filter((w) => !found.some((f) => f.do === w.do))];
}

/** Without the marks of a question or a call, which Spanish also has in front. */
const unasked = (line: string) => line.replace(/^[¿¡\s]+|[?？!！\s]+$/g, "");

/** What `line` asks for by the words of that language, the likeliest first; null when there are none in it. */
function byWords(raw: string, line: string, now: Date, lang: Lang): Wish[] | null {
  const plain = unasked(line);
  const folded = fold(plain, lang);
  const ask: Wish = { do: "ask", text: raw };
  const { whole, own, parts, weather, day, call } = shapesOf(lang);

  // As it stands first: "3!" is a sum with its mark.
  const worked = workOut(line, lang) ?? workOut(plain, lang);
  if (worked) return [{ do: "sum", worked }];
  if (ADDRESS.test(plain) && !(FILE.test(plain) && !/^https?:/i.test(plain))) return site(plain);
  const named = whole.get(folded);
  if (named === "hello") return [{ do: "day", date: null }];
  if (named === "song") return [{ do: "song" }];
  if (named === "look") return [{ do: "look", text: raw }];
  if (named) return [{ do: "deed", deed: named as Deed }];
  for (const level of ["volume", "brightness"] as const) {
    const to = /^%?\s*(\d{1,3})\s*%?$/.exec(inside(plain, parts[level], lang) ?? "");
    if (to) return [{ do: "level", of: level, to: Math.min(100, Number(to[1])) }];
  }
  const command = own.get(folded);
  if (command) return [{ do: "own", ...command }];
  const me = aboutMe(plain, now, lang);
  if (me) return [me];
  const computer = aboutComputer(plain, folded, lang);
  if (computer) return [{ do: "computer", what: computer }];

  const when = readWhen(plain, now, lang);
  // "Stay awake for two hours": the words of a deed, and how long.
  if (when?.from != null && whole.get(fold(when.text, lang)) === "awake") return [{ do: "deed", deed: "awake", ms: when.from }];
  /** Something to be told, at its time if it has one. */
  const told = (text: string, at = readWhen(text, now, lang), rest = at?.text ?? text): Wish => {
    // "in 20 minutes to check the oven", "yarın bana bankayı aramayı"
    for (let less: string | null = rest; less; less = inside(less, parts.link, lang)) rest = less;
    if (at?.from != null) return { do: "timer", ms: at.from, text: rest };
    return { do: "note", text: rest || plain, when: at };
  };
  const remind = inside(plain, parts.remind, lang);
  // "Remind me what a monad is" wants to know it, not a bell; "… to ask who comes" wants one.
  if (remind) return asksSomething(remind, lang) && !readWhen(remind, now, lang) ? [ask, told(remind)] : [told(remind)];
  // "In 10 minutes remind me to call", "20分钟后提醒我看烤箱": the time stands in front.
  const later = when?.text ? inside(when.text, parts.remind, lang) : null;
  if (later) return [told(later, when, later)];
  // "In 45 min let me know", "10 dk sayaç kur": that is all of it.
  if (when?.text && call.has(fold(when.text, lang))) {
    if (when.from != null) return [{ do: "timer", ms: when.from, text: "" }];
    if (when.time) return [{ do: "note", text: when.text, when }];
  }

  const timer = inside(plain, parts.timer, lang);
  if (timer) {
    // "alarm at 7" names a time of day by a word that belongs to the shape; "timer 10" is ten minutes.
    const bare = readWhen(timer, now, lang);
    if (bare?.from) return [told(timer, bare)];
    if (when?.from) return [{ do: "timer", ms: when.from, text: "" }];
    const at = bare?.time ? bare : when?.time ? when : null;
    if (at) return [{ do: "note", text: bare?.text || when?.text || plain, when: at }];
    if (/^\d{1,3}$/.test(timer)) return [{ do: "timer", ms: Number(timer) * 60_000, text: "" }];
  }
  const work = isWork(line, lang);
  const note = inside(plain, parts.note, lang);
  // "Note: write to Sam" says itself what it is.
  if (note && (!work || /^[^:：]{1,20}[:：]/.test(plain))) return [told(note)];

  const size = dense(lang) ? Math.ceil(plain.length / 2) : plain.split(" ").length;
  // "Rain at 3", with a time of day, is something to be told of, unless it is asked.
  if (size <= SHORT && !(when?.time && !/[?？]$/.test(line))) {
    const date = when?.date ?? null;
    const left = when ? fold(when.text, lang) : folded;
    const few = (rest: string | null) => rest != null && !/[,;，、]/.test(rest) && (dense(lang) ? rest.length <= 2 * BESIDES : rest.split(/\s+/).filter(Boolean).length <= BESIDES);
    if (!work && weather.some((word) => few(besides(left, word, lang)))) return [{ do: "weather", date }];
    /** Nothing or a day: "what's on", "what's on Friday", "was steht am Freitag an". */
    const bare = (rest: string | null) => rest === "" || (rest != null && readWhen(rest, now, lang)?.text === "");
    const about = day.map(({ phrase, alone }) => ({ alone, rest: besides(left, phrase, lang), whole: besides(folded, phrase, lang) }))
      .filter(({ alone, rest, whole }) => (alone ? rest === "" || bare(whole) : rest != null));
    // "Plan my day" is for the agent, and the notes go along with it (`aboutTheDay` in src/talk/).
    if (about.length) return !work && about.some(({ alone, rest }) => alone || few(rest)) ? [{ do: "day", date }] : [ask, { do: "day", date }];
  }

  const open = inside(plain, parts.open, lang);
  if (open && !work && !asksSomething(line, lang)) {
    if (ADDRESS.test(open)) return site(open);
    if (open.split(" ").length <= NAME) return [{ do: "open", name: open }];
  }
  return null;
}

/** A name has three words at most, and letters. */
const NAMES = /^\p{L}[\p{L}\p{M}'’.-]*(?: \p{L}[\p{L}\p{M}'’.-]*){0,2}$/u;
/** "5 May 1990", "5 de mayo de 1990", "1990年5月5日": the year is nobody's business. */
const YEAR = /(?:,|\s+del?)?\s*(?:19|20)\d\d\s*(?:年|년|года|року|г\.?)?/u;

/** "Call me Taha", "my birthday is 5 May". */
function aboutMe(plain: string, now: Date, lang: Lang): Wish | null {
  const { parts, noName } = shapesOf(lang);
  const name = inside(plain, parts.name, lang)?.replace(/["“”„«»「」]/g, "").trim();
  // "Call me back", "call me at five": that is a call, and no name.
  if (name && NAMES.test(name) && !noName.has(fold(name.split(" ")[0], lang)) && !readWhen(name, now, lang)) return { do: "me", what: "name", value: name };
  const day = inside(plain, parts.birthday, lang)?.replace(YEAR, " ").replace(/\s+/g, " ").trim();
  const when = day ? readWhen(day, now, lang) : null;
  const isDay = when && !when.text && !when.time && when.from == null && !when.repeat;
  return isDay ? { do: "me", what: "birthday", value: when.date.slice(5) } : null;
}

/** What everybody has a program for, by its plainest word, if `name` says nothing else: "maillerimi", "postamı" are the "mail". */
export function thingOf(name: string, lang: Lang): string | null {
  const folded = fold(name, lang);
  return shapesOf(lang).things.find(({ word }) => besides(folded, word, lang) === "")?.thing ?? null;
}

/** What a time in `line` makes of it. */
function byTime(raw: string, line: string, now: Date, lang: Lang): Wish[] {
  const when = readWhen(unasked(line), now, lang);
  if (!when) return [];
  // A day and nothing else: what is on it.
  if (!when.text && when.from == null && !when.time && !when.repeat) return [{ do: "day", date: when.date }];
  const wish: Wish = when.from != null ? { do: "timer", ms: when.from, text: when.text } : { do: "note", text: when.text, when };
  // A question, or work for the head: the time in it is a part of it.
  const thinks = asksSomething(line, lang) || (isWork(line, lang) && !isForOneself(line, when.text, lang));
  return when.text && thinks ? [{ do: "ask", text: raw }, wish] : [wish];
}
