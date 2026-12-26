// What a line says to take off: "cancel the 5 minute timer", "Yarın saat 3'teki toplantıyı iptal et". Read by the words
// of cancel-words.ts and the things of not-words.ts, and then looked up in the notes and the timers that there are.
// Nothing goes by being read: the bubble shows what was found, each with its button (src/talk/drop.ts).
//
// "Cancel the meeting tomorrow at 3" may be a reminder to call the meeting off. It is a cancellation for certain only
// where the time is said as the thing's own ("tomorrow's meeting", "3'teki toplantı"), or where the thing is one that
// only Nobi keeps: a timer, an alarm, a reminder, a note.

import type { Lang } from "../i18n/core";
import { minutesOf, momentOf } from "./agenda-rules";
import type { AgendaItem } from "./bridge";
import { CANCEL_WORDS } from "./cancel-words";
import { takenOff, thingAmong } from "./not";
import { fallsOn } from "./repeat";
import type { Timer } from "./timers";
import { dense, fold, lengthAmong, lengthOf, readWhen, type When } from "./when";
import { TIME_WORDS } from "./when-words";

export interface Cancel {
  /** What its word says it is: one that counts down, one of the things that may be a note as well, or whatever its other words say. */
  of: "timer" | "thing" | "any";
  /** The day and the hour it is said to be on. */
  date: string | null;
  time: string | null;
  /** The hours of the part of the day it is said to be in, where no hour is said: "this evening" is from 17 to 24. */
  part: readonly [number, number] | null;
  /** How long it was set for ("the 5 minute timer"), or with `fromNow` how long from now it is ("the reminder in ten minutes"). */
  ms: number | null;
  fromNow: boolean;
  /** What it is about, in small letters and without the marks of its letters. */
  about: string[];
  /** It can be meant in no other way; else it may be a reminder to cancel something. */
  sure: boolean;
}

/** The hours of a part of the day, by the hour the reader gives it where no hour is said (`PARTS` in when.ts); the night goes on until five. */
const PART_HOURS: Record<string, readonly [number, number]> = { "09:00": [5, 12], "12:00": [11, 14], "15:00": [12, 18], "19:00": [17, 24], "21:00": [18, 29] };

interface Words {
  drop: { before: string; after: string }[];
  /** A piece of each of them: only a line that has one is worth reading. */
  hints: string[];
  timers: Set<string>;
  small: string[];
  no: RegExp;
  /** A part of the day and nothing else: "sabahki", "this evening", "晚上". */
  part: RegExp;
}
const ready = new Map<string, Words>();

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Korean has spaces, and hangs its endings on the words as Japanese does. */
const loose = (lang: Lang) => dense(lang) || lang === "ko";
/** Vietnamese words are told apart by their marks ("hủy" cancels, "Huy" is somebody), where the line has any. */
const isMarked = (line: string, lang: Lang) => lang === "vi" && line.toLowerCase() !== fold(line, lang);
const plain = (text: string, lang: Lang, marked: boolean) => (marked ? text.toLowerCase().normalize("NFC") : fold(text, lang)).replace(/[’`]/g, "'");

function wordsOf(lang: Lang, marked: boolean): Words {
  const known = ready.get(`${lang} ${marked}`);
  if (known) return known;
  const w = CANCEL_WORDS[lang];
  const all = (list: string) => list.split("|").map((x) => plain(x, lang, marked));
  const drop = all(w.drop).map((x) => {
    const [before, after] = x.split("…").map((side) => side.trim());
    return { before, after };
    // The longest first: "… iptal eder misin" before "… iptal".
  }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length);
  const made: Words = {
    drop,
    hints: [...new Set(drop.map(({ before, after }) => (before.length >= after.length ? before : after)))],
    timers: new Set(w.timers.split("|")),
    small: all(w.small).sort((a, b) => b.length - a.length),
    no: new RegExp(loose(lang) ? all(w.no).map(escaped).join("|") : `(?:^|[^\\p{L}])(?:${all(w.no).map(escaped).join("|")})(?![\\p{L}'])`, "u"),
    part: new RegExp(`^(?:${(["morning", "noon", "afternoon", "evening", "night", "tonight"] as const).flatMap((name) => TIME_WORDS[lang][name].split("|")).map((x) => escaped(fold(x, lang))).join("|")})[\\p{L}']{0,6}$`, "u"),
  };
  ready.set(`${lang} ${marked}`, made);
  return made;
}

/** What hangs on a word, or stands between two, without meaning anything of its own. */
const PARTICLES = /^[のをはがもにでへと的了吧把掉]+|[のをはがもにでへと的了吧把掉]+$/gu;

/** The words of `text` that say which one is meant. */
function aboutOf(text: string, lang: Lang, marked: boolean): string[] {
  const { small } = wordsOf(lang, marked);
  const said = plain(text, lang, marked);
  if (dense(lang)) {
    const left = small.reduce((rest, word) => rest.split(word).join(" "), said.replace(/[\s\p{P}]+/gu, " "));
    return left.split(" ").map((word) => word.replace(PARTICLES, "")).filter(Boolean);
  }
  const words = small.filter((x) => x.includes(" ")).reduce((rest, phrase) => rest.split(phrase).join(" "), said).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  // What an apostrophe cuts off: "l'", "'s". What is looked up is without the marks of its letters, as it is compared.
  return words.filter((word) => !small.includes(word) && !/^[a-zа-яіїєґ]$/u.test(word)).map((word) => fold(word, lang));
}

/** What stands in the place of "…" in one of the ways to say so, where `rest` is said in one; "" where it names nothing. */
function dropped(rest: string, lang: Lang, marked: boolean): string | null {
  const { drop, small, hints } = wordsOf(lang, marked);
  let said = plain(rest, lang, marked).replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, "");
  if (!hints.some((hint) => said.includes(hint))) return null;
  const [free, spaced] = [!loose(lang), !dense(lang)];
  // "Please cancel …", "… iptal et lütfen", "…取消吧": what says nothing stands round it.
  for (let found = true; found; ) {
    found = false;
    for (const word of small) {
      const [starts, ends] = [said.startsWith(word) && (!spaced || /^[\s,]/.test(said.slice(word.length))), said.endsWith(word) && (!spaced || /[\s,]$/.test(said.slice(0, -word.length)))];
      if (!starts && !ends) continue;
      // Never the verb itself: "o" is small, and "o" is no line.
      const without = (starts ? said.slice(word.length) : said.slice(0, -word.length)).replace(/^[\s,]+|[\s,]+$/gu, "");
      if (!without || !hints.some((hint) => without.includes(hint))) continue;
      [said, found] = [without, true];
    }
  }
  for (const { before, after } of drop) {
    if (said.length < before.length + after.length || !said.startsWith(before) || !said.endsWith(after)) continue;
    const middle = said.slice(before.length, said.length - after.length);
    // "Cancellation" cancels nothing: a word ends where the rest begins.
    if (free && ((before && /^[\p{L}\p{N}]/u.test(middle)) || (after && /[\p{L}\p{N}]$/u.test(middle)))) continue;
    return middle.trim();
  }
  return null;
}

interface Read {
  when: When | null;
  /** The line without its time. */
  rest: string;
  ms: number | null;
  /** The time is said as the thing's own. */
  own: boolean;
}

/** The line's time, with the mark that says whose it is taken off where that hides it: "tomorrow's", "3시의". */
function timeOf(line: string, now: Date, lang: Lang): Read {
  const marks = CANCEL_WORDS[lang].its?.behind?.split("|") ?? [];
  /** Where such words stand in the line without their marks. */
  const bared: [number, number][] = [];
  let bare = line;
  if (marks.length && !dense(lang)) {
    const words = [...line.matchAll(/\S+/gu)];
    let cut = 0;
    bare = "";
    let end = 0;
    words.forEach((m, i) => {
      const word = m[0].replace(/[’`]/g, "'");
      const mark = marks.find((x) => word.length > x.length && word.toLowerCase().endsWith(x));
      const alone = mark ? word.slice(0, -mark.length) : "";
      // "Tomorrow's", and "this evening's" with the word before it.
      const isTime = (text: string) => readWhen(text, now, lang)?.text.trim() === "";
      const reads = !!mark && (isTime(alone) || (i > 0 && isTime(`${words[i - 1][0]} ${alone}`)));
      bare += line.slice(end, m.index) + (reads ? m[0].slice(0, -mark!.length) : m[0]);
      end = m.index + m[0].length;
      if (!reads) return;
      bared.push([m.index - cut, m.index - cut + alone.length]);
      cut += mark!.length;
    });
    bare += line.slice(end);
  }
  const when = readWhen(bare, now, lang);
  if (when) return { when, rest: when.text, ms: when.from, own: isOwn(bare, when, bared, lang) };
  // "The 5 minute timer": a length that is no time by itself.
  const length = lengthAmong(bare, lang);
  return { when: null, rest: length?.rest ?? bare, ms: length && length.ms > 0 ? length.ms : null, own: false };
}

/**
 * Whether the line's time is said as the thing's own (`its` in cancel-words.ts), all of it: "Yarın saat 3'teki toplantı" is
 * tomorrow's meeting at three, but "bugünkü mailleri 5'te sil" deletes today's mails at five. `bared`: where a mark was
 * taken off a time.
 */
function isOwn(line: string, when: When, bared: [number, number][], lang: Lang): boolean {
  const its = CANCEL_WORDS[lang].its;
  if (!its || !when.said.length) return false;
  const folded = fold(line, lang).replace(/[’`]/g, "'");
  const among = (list: string | undefined, word: string | undefined) => !!list && !!word && list.split("|").includes(word);
  const pieces = [...when.said].sort((a, b) => a.from - b.from);
  const owns = pieces.map(({ from, to }) => {
    const [piece, left, right] = [folded.slice(from, to).trim(), folded.slice(0, from).trimEnd(), folded.slice(to)];
    if (its.own?.test(piece) || bared.some(([a, b]) => a < to && b > from)) return true;
    if (its.behind?.split("|").some((mark) => right.startsWith(mark))) return true;
    const before = /[\p{L}']+$/u.exec(left)?.[0];
    return among(its.before, before) || (among(its.between, before) && /^\s*[\p{L}\p{N}]/u.test(right));
  });
  // What stands right beside one of them is of the same time: "Yarın | saat 3'teki", "de mañana | a las 3".
  const leads = TIME_WORDS[lang].at.split("|").map((x) => fold(x, lang));
  const joined = (a: number, b: number) => {
    const between = folded.slice(pieces[a].to, pieces[b].from).replace(/[\s,]+/g, " ").trim();
    return !between || leads.includes(between);
  };
  for (let i = pieces.length - 2; i >= 0; i--) owns[i] ||= owns[i + 1] && joined(i, i + 1);
  for (let i = 1; i < pieces.length; i++) owns[i] ||= owns[i - 1] && joined(i - 1, i);
  return owns.every(Boolean);
}

/**
 * What `line` says to take off; null where it says no such thing. `wants`: whether a text is made as a reminder or a note
 * is, which asks for one: "remind me to cancel the meeting at 3".
 */
export function cancelOf(line: string, now: Date, lang: Lang, wants: (text: string) => boolean): Cancel | null {
  const marked = isMarked(line, lang);
  const words = wordsOf(lang, marked);
  let read: Read | undefined;
  const time = () => (read ??= timeOf(line, now, lang));
  // A thing that is set and stopped here, with a word that stops it; or whatever is named, with a word that cancels it.
  let found = takenOff(line, () => time().rest, lang);
  if (!found) {
    if (!words.hints.some((hint) => plain(line, lang, marked).includes(hint))) return null;
    const what = dropped(time().rest, lang, marked);
    if (what == null) return null;
    found = thingAmong(what, lang) ?? { thing: "", besides: what };
  }
  if (words.no.test(plain(line, lang, marked)) || wants(line) || wants(time().rest)) return null;
  const { when, ms, own } = time();
  const about = aboutOf(found.besides, lang, marked);
  // "Cancel" alone names nothing.
  if (!found.thing && !about.length && !when) return null;
  // Counted from now, it has no hour of its own: "the 5 minute timer", "the reminder in ten minutes".
  const clock = when && when.from == null ? when : null;
  const day = when?.said.some((piece) => piece.kind === "day") ? when.date : null;
  // "Tomorrow evening" names no hour: the reader's seven o'clock stands for all of the evening.
  const folded = fold(line, lang);
  const hour = clock?.said.some((piece) => piece.kind === "time" && !words.part.test(folded.slice(piece.from, piece.to).trim()));
  const part = clock?.time && !hour ? PART_HOURS[clock.time] ?? null : null;
  // "In 5 minutes" is counted from now; "5 minutes" alone is how long something was set for.
  const fromNow = !!when && when.from != null && !when.said.some((piece) => lengthOf(line.slice(piece.from, piece.to), lang) != null);
  return {
    of: !found.thing ? "any" : words.timers.has(found.thing) ? "timer" : "thing",
    date: day, time: part ? null : clock?.time ?? null, part, ms, fromNow, about, sure: !!found.thing || own,
  };
}

/** What a cancellation means of all there is. */
export interface Meant {
  notes: AgendaItem[];
  timers: Timer[];
}

/** So many are shown at most: more than that is no answer to "which one". */
const MOST = 5;
/** A timer that was set for "ten minutes from now" rings within so long of it. */
const NEAR_MS = 90_000;

/** The same hour, whichever half of the day: "3'teki" is said of 15:00 and of 03:00. */
const sameHour = (a: string, b: string) => a === b || Math.abs(minutesOf(`2000-01-01 ${a}`) - minutesOf(`2000-01-01 ${b}`)) === 720;

/** Whether two words are one, bent as languages bend them: "toplantıyı" and "toplantısı", "встречу" and "встреча", "회의를" and "회의". */
function alike(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let same = 0;
  while (same < short.length && short[same] === long[same]) same++;
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/u.test(short)) return same === short.length && same >= 2;
  if (same === short.length) return short.length >= 4 || (short.length === 3 && long.length <= 5);
  return same >= 5 && short.length - same <= 2 && long.length - same <= 2;
}

/** Whether `text` has every one of `about`'s words. */
function says(text: string, about: string[], lang: Lang): boolean {
  if (!about.length) return true;
  const said = fold(text, lang);
  const whole = said.replace(/\s+/g, "");
  if (dense(lang)) return about.every((word) => word.length >= 2 && whole.includes(word));
  const words = said.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  // Korean hangs a sign on a word and writes two words as one: "회의를" is the "회의" of "팀 회의", and so is "팀회의".
  const hangs = (word: string) => lang === "ko" && word.length >= 2 && (whole.includes(word) || (word.length > 2 && whole.includes(word.slice(0, -1))));
  return about.every((word) => words.some((own) => alike(word, own)) || hangs(word));
}

/**
 * The notes and the timers `cancel` means: those that are on its day, at its hour, of its length and about its words,
 * and no others; the next first. A note that is done, a tick of a series and a day gone by are none of them.
 */
export function meantBy(cancel: Cancel, notes: readonly AgendaItem[], timers: readonly Timer[], now: Date, lang: Lang): Meant {
  const { of, date, time, part, ms, fromNow, about } = cancel;
  const at = momentOf(now);
  const today = at.slice(0, 10);
  const named = !!date || !!time || !!part || about.length > 0;
  /** Whether a time of day is in the part of it that was said. */
  const inPart = (clock: string) => !part || [0, 24].some((more) => Number(clock.slice(0, 2)) + more >= part[0] && Number(clock.slice(0, 2)) + more < part[1]);
  /** Counted from now: the moment that is, to the minute. */
  const then = ms == null || !fromNow ? null : minutesOf(at) + Math.round(ms / 60_000);
  const isNote = (item: AgendaItem): boolean => {
    if (item.done || item.of || of === "timer") return false;
    if (date ? item.date !== date && !(item.repeat && item.date < date && fallsOn(item.repeat, date)) : item.date < today) return false;
    if (time && !(item.time && sameHour(item.time, time))) return false;
    if (part && !(item.time && inPart(item.time))) return false;
    if (!says(item.text, about, lang)) return false;
    if (then != null) return !!item.time && Math.abs(minutesOf(`${item.date} ${item.time}`) - then) <= 1;
    // A note has no length: "the 5 minute alarm" is a timer, unless something else is said of it.
    // "Cancel the alarm": one that still rings today.
    return named || (ms == null && of === "thing" && item.date === today && !!item.time && `${item.date} ${item.time}` >= at);
  };
  const isTimer = (timer: Timer): boolean => {
    // "Cancel the meeting" stops no timer, unless one is called so.
    if (of === "any" && !about.length) return false;
    const rings = momentOf(new Date(timer.at));
    if (date && rings.slice(0, 10) !== date) return false;
    if ((time && !sameHour(rings.slice(11), time)) || !inPart(rings.slice(11))) return false;
    if (ms != null && timer.length !== ms && !(fromNow && Math.abs(timer.at - (now.getTime() + ms)) <= NEAR_MS)) return false;
    return says(timer.text, about, lang);
  };
  const running = timers.filter(isTimer).sort((a, b) => a.at - b.at).slice(0, MOST);
  const kept = notes.filter(isNote).sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
  return { timers: running, notes: kept.slice(0, MOST - running.length) };
}
