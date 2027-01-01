// A day of theirs that somebody mentions in passing: "I have an exam on Friday", "cuma günü sınavım var". The mascot
// keeps it, wishes them luck that morning and asks once how it went; then it is forgotten (src-tauri/src/occasion.rs
// has the times for that). Which words say so stands in `days` of src/i18n/hears/<lang>.json, the day is read by
// when.ts, and nothing is asked of anybody.
//
// Rather once too seldom than once too often: a task ("prepare the talk"), a question and work for the head are none,
// and a line with a word for an illness, a death, a court or a breakup in it is let be as a whole.

import type { Lang } from "../i18n/core";
import { asksSomething, beforeAsking, isTold, isWork } from "./asked";
import type { Occasion } from "./bridge";
import { hear } from "./chat";
import { wordsIn } from "./chat-words";
import { dense, fold, readWhen } from "./when";
import { plainWish } from "./wish";

/** What it may be (occasion.rs `KINDS`). */
export const KINDS = ["exam", "interview", "talk", "match", "trip", "move", "birthday", "party", "meeting", "appointment"] as const;
export type Kind = (typeof KINDS)[number];

/** A phrase is whole words side by side, where a language has any; "~" at the end of a word is any ending, and before it any beginning. */
export type DayWords = Record<Kind, string> & {
  /** Their own birthday: that is kept another way (me-words.ts). */
  own: string;
  /** Illness, doctors, funerals, courts, breakups: wherever it stands. */
  never: string;
  /** Beside it the day is that of a task: "*buy* a present for the birthday on Friday". */
  other: string;
  /** It is off, on another day, or over; and it isn't so. */
  off: string;
  moved: string;
  over: string;
  none: string;
  /** Between two halves of a line: "I have an exam tomorrow *and* I haven't slept". */
  joins: string;
  /** What only says that it is, before it or behind it: "*it's* my mom's birthday", "my exam *is*". */
  is: string;
  /** Those of `never` that only their marks tell from an everyday word: Turkish "öldü" (died) beside "oldu" (was). */
  neverTyped?: string;
};

/** What is kept of it. */
export interface Ahead {
  kind: Kind;
  /** Their own words, without the day: on the day itself "tomorrow" would be wrong. */
  said: string;
  date: string;
  time: string | null;
}

/** The day that a line names, and those of the kept ones that are off now, or moved to it. `over`: it tells how they went. */
export interface Mention {
  ahead: Ahead | null;
  gone: Occasion[];
  over: boolean;
}
const NOTHING: Mention = { ahead: null, gone: [], over: false };

/** Their words are as long as that at most, and it lies within a year (occasion.rs). */
export const LONGEST = 80;
const YEAR = 366;
/** A line that is longer is a story. */
const SHORT = 300;
/** Somebody who isn't well is not asked about an exam; but one that is off goes, and that may well be what they are sad about. */
const UNWELL = ["crisis", "ill", "sad", "lonely"];

// ── Words ────────────────────────────────────────────────────────────────────

type Phrase = readonly string[];
/** The words of a line; where nothing stands between those, one of them is the line as a whole. */
type Said = readonly string[];
interface Rules {
  read(text: string): Said;
  has: Record<Exclude<keyof DayWords, "neverTyped">, readonly Phrase[]>;
  /** `is`, at the beginning and at the end. */
  is: [RegExp, RegExp];
}

const ready = new Map<string, Rules>();

/** `marked`: compared with the marks of its letters, which make the word in Vietnamese ("thi" is an exam, "thì" is then). */
function rules(lang: Lang, marked: boolean): Rules | null {
  const known = ready.get(`${lang} ${marked}`);
  if (known) return known;
  const days = wordsIn(lang)?.days;
  // Its file may not have been read yet.
  if (!days) return null;
  const flat = (text: string) => (marked ? text.toLocaleLowerCase(lang).normalize("NFC") : fold(text, lang));
  const read = (text: string): Said => (dense(lang) ? [flat(text).replace(/[^\p{L}\p{N}]+/gu, "")] : flat(text).split(/[^\p{L}\p{M}\p{N}~]+/u).filter(Boolean));
  const phrases = (list: string) => list.split("|").map(read)
    // Without its marks a word alone is half of them: "thi" may be anything.
    .filter((phrase) => lang !== "vi" || marked || phrase.length > 1);
  const has = {} as Rules["has"];
  const { neverTyped: _, ...lists } = days;
  for (const what of Object.keys(lists) as (keyof Rules["has"])[]) has[what] = phrases(lists[what]);
  const is = days.is.split("|").filter(Boolean).sort((a, b) => b.length - a.length).join("|").replace(/'/g, "['’]") || "(?!)";
  // Nothing stands between it and the word where a language writes none, and in Korean it hangs on that.
  const gap = dense(lang) || lang === "ko" ? "" : "\\s+";
  const made: Rules = { read, has, is: [new RegExp(`^(?:${is})${gap}`, "iu"), new RegExp(`${gap}(?:${is})$`, "iu")] };
  ready.set(`${lang} ${marked}`, made);
  return made;
}

const isWord = (said: string, word: string) =>
  (word.endsWith("~") ? said.startsWith(word.slice(0, -1)) : word.startsWith("~") ? said.endsWith(word.slice(1)) : said === word);

/** How many letters of `said` the longest of `phrases` has; 0: none of them is in there. */
function length(said: Said, phrases: readonly Phrase[], lang: Lang): number {
  let most = 0;
  for (const phrase of phrases) {
    const letters = phrase.join("").length;
    if (letters <= most) continue;
    const isIn = dense(lang) ? said[0].includes(phrase[0]) : said.some((_, at) => at + phrase.length <= said.length && phrase.every((word, i) => isWord(said[at + i], word)));
    if (isIn) most = letters;
  }
  return most;
}

// ── A line ───────────────────────────────────────────────────────────────────

/** What `raw` says of a day of theirs, by the words of `lang` and the English ones. `kept`: what was mentioned before. */
export function mentioned(raw: string, now: Date, lang: Lang, kept: readonly Occasion[] = []): Mention {
  const line = raw.replace(/\s+/g, " ").trim();
  if (!line || line.length > SHORT || raw.trim().includes("\n")) return NOTHING;
  if (plainWish(line, now, lang)) return NOTHING;
  const isWell = !UNWELL.includes(hear(line, lang)?.what ?? "");
  for (const tongue of lang === "en" ? (["en"] as const) : ([lang, "en"] as const)) {
    const words = rules(tongue, tongue === "vi" && /[^\0-\x7f]/.test(line));
    if (!words) continue;
    const has = (what: keyof Rules["has"], text = line) => length(words.read(text), words.has[what], tongue) > 0;
    if (has("never") || isTyped(line, wordsIn(tongue)?.days.neverTyped, tongue)) return NOTHING;
    const meant = (one: Occasion) => isMeant(one, line, words, tongue);
    // Who has told how it went isn't asked.
    const over = has("over") ? kept.filter((one) => one.date <= dayOf(now) && meant(one)) : [];
    if (over.length) return { ahead: null, gone: over, over: true };
    const gone = has("off") || has("moved") ? kept.filter(meant) : [];
    if (has("off")) return { ...NOTHING, gone };
    for (const piece of isWell ? pieces(line, words, tongue) : []) {
      const ahead = dayIn(piece, now, tongue, words, has);
      if (!ahead) continue;
      // "Friday's exam is put off": that is the day it was on. On another one it is still what they called it.
      const was = gone.find(({ kind }) => kind === ahead.kind);
      return { ...NOTHING, ahead: gone.some((one) => one.date === ahead.date) ? null : { ...ahead, said: was?.said || ahead.said }, gone };
    }
    if (gone.length) return { ...NOTHING, gone };
  }
  return NOTHING;
}

/** Whether one of `list` stands in `line` with its marks as they are. */
function isTyped(line: string, list: string | undefined, lang: Lang): boolean {
  const said = line.toLocaleLowerCase(lang).normalize("NFC").split(/[^\p{L}\p{N}]+/u);
  return !!list?.split("|").some((word) => said.some((other) => isWord(other, word)));
}

/** Whether a line that says no day means this one: it is of the kind, or has a word of it. */
function isMeant(one: Occasion, line: string, words: Rules, lang: Lang): boolean {
  const said = words.read(line);
  if (length(said, words.has[one.kind], lang)) return true;
  // "Toplantı iptal": the meeting that was an important one.
  const stem = (word: string) => word.slice(0, 5);
  return !dense(lang) && words.read(one.said).some((word) => word.length > 4 && said.some((other) => stem(other) === stem(word)));
}

/** The parts of a line that may say it by themselves: what stands before "and I haven't slept" first, then more of it. */
function pieces(line: string, words: Rules, lang: Lang): string[] {
  const found: string[] = [];
  // The sign of a question stays with it.
  for (const [clause] of line.matchAll(/(?:[^;!?。！？、，；….,:\s-]|[.,:](?!\s|$)|\s(?![-–—]\s)|-)+[?？]?/gu)) {
    if (!/[\p{L}\p{N}]/u.test(clause)) continue;
    const parts = halves(clause, words.has.joins, words, lang);
    for (let to = 1; to < parts.length; to++) found.push(parts.slice(0, to).join(""));
    found.push(clause);
    for (let from = 1; from < parts.length; from++) found.push(parts.slice(from).join(""));
  }
  return [...new Set([...found, line].map((piece) => piece.trim()))];
}

/** `clause`, parted before every one of `phrases`, such as what joins two halves of it. */
function halves(clause: string, phrases: readonly Phrase[], words: Rules, lang: Lang): string[] {
  const at: number[] = [];
  if (dense(lang)) {
    const flat = fold(clause, lang);
    for (const [join] of phrases) for (let i = flat.indexOf(join); i > 0; i = flat.indexOf(join, i + 1)) at.push(i);
  } else {
    const all = [...clause.matchAll(/[\p{L}\p{M}\p{N}'’]+/gu)];
    for (const [i, word] of all.entries()) {
      const said = all.slice(i).map(([text]) => words.read(text).join(""));
      for (const phrase of phrases) {
        if (!phrase.every((join, n) => said[n] !== undefined && isWord(said[n], join))) continue;
        // An ending that joins stays with its word: "시험인데".
        at.push(phrase[0].startsWith("~") ? word.index + word[0].length : word.index);
      }
    }
  }
  const cuts = [...new Set(at)].filter((i) => i > 0 && i < clause.length).sort((a, b) => a - b);
  return [0, ...cuts].map((from, i) => clause.slice(from, cuts[i] ?? clause.length));
}

/** The day of theirs that a part of a line is about; null: it says none, or not surely. */
function dayIn(piece: string, now: Date, lang: Lang, words: Rules, has: (what: keyof Rules["has"], text?: string) => boolean): Ahead | null {
  let text = piece;
  if (asksSomething(piece, lang)) {
    // "Yarın görüşmem var ne giysem" says it, and asks something else. "Yarın sınavım var mı" only asks.
    const before = beforeAsking(piece, lang);
    const rest = piece.slice(before.length);
    if (!before || (dense(lang) ? rest.length < 3 : rest.trim().split(/\s+/).length < 2) || /^\s*m[ıiuü](?!\p{L})/iu.test(rest)) return null;
    text = before;
  }
  // "デートなんだ" ends like something that has been.
  if (has("other", text) || has("none", text) || isTold(text.replace(words.is[1], ""), lang) || isWork(text, lang)) return null;
  const when = readWhen(text, now, lang);
  if (!when || when.repeat) return null;
  const today = dayOf(now);
  // Where only the hour is said it is today's, or it is anybody's guess.
  if (when.date < today || when.date > dayOf(now, YEAR) || (when.date !== today && !when.said.some(({ kind }) => kind === "day") && when.from === null)) return null;
  if (when.date === today && when.time && when.time <= now.toTimeString().slice(0, 5)) return null;
  const kind = kindOf(when.text, words, lang);
  if (!kind || (kind === "birthday" && (has("own", text) || has("own", when.text)))) return null;
  return { kind, said: cut(asTold(when.text, text, words, lang)), date: when.date, time: when.time };
}

const dayOf = (now: Date, days = 0): string => {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};

/** What it is: the longest of the words that name one ("job interview" before "view"). */
function kindOf(text: string, words: Rules, lang: Lang): Kind | null {
  const said = words.read(text);
  let best: { kind: Kind; letters: number } | null = null;
  for (const kind of KINDS) {
    const letters = length(said, words.has[kind], lang);
    if (letters && letters > (best?.letters ?? 0)) best = { kind, letters };
  }
  return best?.kind ?? null;
}

/** Who it is about, in a language that puts the verb before it where a day begins the sentence. */
const TURNED = /^(\p{Ll}+) (ich|wir|er|sie|ihr|ik|we|wij|hij|zij|ze|\p{Lu}\p{Ll}+)(?= |$)/u;

/**
 * As it stands by itself: "my exam is" is my exam, and "habe ich eine Prüfung" without its "Freitag" would be a question.
 * `said`: with the day.
 */
function asTold(text: string, said: string, words: Rules, lang: Lang): string {
  if (lang === "de" || lang === "nl") {
    if (TURNED.test(text) && !said.startsWith(text)) return text.replace(TURNED, "$2 $1");
    // "Morgen is mama jarig".
    if (lang === "nl" && / jarig$/.test(text)) return text.replace(/^is (.+) jarig$/, "$1 is jarig");
  }
  // "The interview is moved to Monday": the interview.
  const [it] = halves(text, words.has.moved, words, lang);
  const bare = it.trim().replace(words.is[0], "").replace(words.is[1], "").trim();
  return kindOf(bare, words, lang) ? bare : text;
}

/** As much of it as is kept, and no half words. */
function cut(text: string): string {
  const line = text.replace(/^[\s,.;:–—-]+|[\s,;:–—-]+$/gu, "");
  if (line.length <= LONGEST) return line;
  const part = line.slice(0, LONGEST - 1);
  return `${part.includes(" ") ? part.slice(0, part.lastIndexOf(" ")) : part}…`;
}
