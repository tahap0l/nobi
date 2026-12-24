// The agenda's line while it is typed: the note it will become, and which words made it so.
//
// The words stay in the field as they were typed; what was understood of them stands below it, piece by
// piece, each with an ×. Pressed, those words are words again and count for nothing: that is what makes
// a wrong guess harmless ("Friday's report" is no appointment).

import type { Lang } from "../i18n/core";
import { dayKey, parseDay } from "./agenda";
import { fresh, momentOf } from "./agenda-rules";
import type { AgendaItem } from "./bridge";
import { ruleOf, type Rule } from "./repeat";
import { dense, fold, readWhen, type When } from "./when";

/** What holds where the line says nothing else: the day on the card, or the note that is being changed. */
export interface Base {
  date: string;
  time: string | null;
  repeat: Rule | null;
}

export type Piece = "day" | "time" | "repeat";

/** A further time the line names: a note of its own. */
export type Also = { date: string; time: string };

export interface NoteLine extends Base {
  /** "9 ve 21'de": the times after the first. */
  also?: Also[];
  /** What the note says. */
  text: string;
  /** The words each piece was read from; none where it holds from before or follows from another one. */
  said: Record<Piece, string[]>;
  /** The time has gone by today, so it is tomorrow's: nobody said so. */
  moved: boolean;
}

/** Each run of one of these signs stands for words that were given back. */
const HIDDEN = 0xe000;
const RUNS = /([\uE000-\uE0FF])\1*/g;

/** Where the words that were given back stand in the line; one that was deleted since is left out. */
function places(raw: string, kept: readonly string[], lang: Lang): { from: number; to: number; word: string }[] {
  const folded = fold(raw, lang);
  const out: { from: number; to: number; word: string }[] = [];
  for (const word of kept) {
    const sought = fold(word, lang);
    for (let at = folded.indexOf(sought); at >= 0 && sought; at = folded.indexOf(sought, at + 1)) {
      if (out.some((p) => at < p.to && at + sought.length > p.from)) continue;
      out.push({ from: at, to: at + sought.length, word });
      break;
    }
  }
  return out;
}

/** The words of `kept` that are still in the line. */
export const stillThere = (raw: string, kept: readonly string[], lang: Lang): string[] => places(raw, kept, lang).map((p) => p.word);

/**
 * What the line says. `kept`: words that were given back; `here`: the day on the card is meant, though the
 * time has gone by there.
 */
export function readLine(raw: string, base: Base, now: Date, lang: Lang, kept: readonly string[] = [], here = false): NoteLine {
  const back = places(raw, kept, lang).slice(0, 0xff);
  let hidden = raw;
  back.forEach(({ from, to }, i) => {
    hidden = hidden.slice(0, from) + String.fromCharCode(HIDDEN + i).repeat(to - from) + hidden.slice(to);
  });
  const today = dayKey(now);
  let when = readWhen(hidden, now, lang);
  const names = (w: When | null, kind: Piece) => !!w?.said.some((s) => s.kind === kind);
  // "At 9" on Friday's page is Friday morning, and "every month" there begins on Friday.
  if (when && when.from == null && !names(when, "day") && base.date !== today) {
    const morning = parseDay(base.date);
    morning.setHours(0, 0, 0, 0);
    when = readWhen(hidden, morning, lang);
  }
  const words = (kind: Piece) => (when?.said ?? []).filter((s) => s.kind === kind).map((s) => raw.slice(s.from, s.to).trim());
  const said = { day: words("day"), time: words("time"), repeat: words("repeat") };
  const text = (when?.text ?? hidden).replace(RUNS, (run) => {
    const { from, to } = back[run.charCodeAt(0) - HIDDEN];
    return raw.slice(from, to);
  }).replace(/\s+/g, " ").trim();
  const moved = !!when && when.from == null && !said.day.length && !when.repeat && when.date > base.date && !here;
  const named = !!when && (when.from != null || !!said.day.length || !!when.repeat);
  const date = when && (named || moved) ? when.date : base.date;
  const repeat = when?.repeat ? ruleOf(when.repeat, date) : base.repeat && said.day.length ? { ...base.repeat, since: date } : base.repeat;
  // A day that was named or a rule has its own days for them; "here", they stay on the day of the card.
  const also = when?.also?.map((x) => ({ ...x, date: named || moved ? x.date : base.date }));
  return { text, date, time: when?.time ?? base.time, repeat, ...(also ? { also } : {}), said, moved };
}

/** The note as it is kept: a new one, or `was` changed. Given another time, it has not been read or put off yet. */
export function noteOf(line: NoteLine, early: number, was: AgendaItem | null, id: string, now: Date): AgendaItem {
  const note: AgendaItem = { ...(was ?? { id, done: false }), text: line.text, date: line.date, time: line.time };
  delete note.repeat;
  delete note.early;
  if (line.repeat) note.repeat = line.repeat;
  if (early && line.time) note.early = early;
  const same = was && was.date === note.date && was.time === note.time && was.early === note.early;
  return same || note.done ? note : fresh(note, momentOf(now));
}

/** The notes the line becomes, one for each of its times; `was` turns into the first of them. */
export function notesOf(line: NoteLine, early: number, was: AgendaItem | null, newId: () => string, now: Date): AgendaItem[] {
  const more = (line.also ?? []).map((at) => ({ ...line, ...at, repeat: line.repeat && { ...line.repeat, since: at.date } }));
  return [noteOf(line, early, was, newId(), now), ...more.map((one) => noteOf(one, early, null, newId(), now))];
}

/** Every word of `text` that would be read as something: a note that is changed keeps them as words. */
export function wordsRead(text: string, now: Date, lang: Lang): string[] {
  const kept: string[] = [];
  for (let again = 0; again < 6; again++) {
    const { said } = readLine(text, { date: dayKey(now), time: null, repeat: null }, now, lang, kept);
    const more = [...said.repeat, ...said.day, ...said.time].filter(Boolean);
    if (!more.length) break;
    kept.push(...more);
  }
  return kept;
}

/** Most of them that are shown while somebody types. */
const MOST = 8;
const folded = new WeakMap<AgendaItem, { lang: Lang; text: string }>();
const foldedText = (item: AgendaItem, lang: Lang): string => {
  const known = folded.get(item);
  if (known?.lang === lang) return known.text;
  const text = fold(item.text, lang);
  folded.set(item, { lang, text });
  return text;
};

/** Notes with every word that has been typed so far: the open ones first, the next of them at the top. */
export function similar(items: readonly AgendaItem[], typed: string, lang: Lang): AgendaItem[] {
  const words = fold(typed, lang).split(/\s+/).filter(Boolean);
  // One sign of Chinese says as much as a word.
  if (words.join("").length < (dense(lang) || lang === "ko" ? 2 : 3)) return [];
  const found = items.filter((i) => !i.of && words.every((word) => foldedText(i, lang).includes(word)));
  const open = found.filter((i) => !i.done);
  const done = found.filter((i) => i.done).reverse();
  return [...open, ...done].slice(0, MOST);
}
