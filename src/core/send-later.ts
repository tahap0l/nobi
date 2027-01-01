// "codex: fix the login test, at 3 am", "… when my limit resets", "once shop-web is done, codex: write the tests", "every
// weekday at 9: look at last night's CI": a line that puts an agent to work later. What says when stands at one end of the
// line, or next to the agent, and is cut off; the rest is read as if it stood alone (send-off.ts). It is only proposed, like
// all that is read there: the bubble shows it beside "now", and nothing is planned before its user presses for it.
//
// Pure: who works, and when a limit is over, comes with the call.

import type { Lang } from "../i18n/core";
import type { Starts } from "./planned";
import { LATER_WORDS } from "./send-later-words";
import { momentIn, startsAt } from "./starts";
import { UNTIL_WORDS } from "./until-words";
import { dense, fold, lengthOf } from "./when";
import { TIME_WORDS } from "./when-words";

/** A session that is at work, and what people call it. */
export interface Works {
  id: string;
  name: string;
  calls: readonly string[];
}

/** What the island's page knows of it, and tells the bubble as that opens. */
export interface Laters {
  works: Works[];
  /** When the limit of an agent's plan is over, by its id: only where somebody knows. */
  resets: Record<string, number>;
}
export const NO_LATERS: Laters = { works: [], resets: {} };

/** From the message with the facts for small talk (chat-facts.ts), if it is of that shape. */
export function readLaters(raw: string): Laters {
  try {
    const { later } = JSON.parse(raw) as { later?: { works?: unknown; resets?: unknown } };
    const isText = (v: unknown): v is string => typeof v === "string";
    const works = (Array.isArray(later?.works) ? later.works.slice(0, 20) : []) as Partial<Works>[];
    return {
      works: works.filter((one): one is Works => isText(one?.id) && isText(one.name) && Array.isArray(one.calls) && one.calls.every(isText)),
      resets: Object.fromEntries(Object.entries(later?.resets ?? {}).filter((one): one is [string, number] => Number.isFinite(one[1]))),
    };
  } catch {
    return NO_LATERS;
  }
}

/** When, as the line has it. */
export type Later =
  | { on: "clock"; starts: Starts }
  | { on: "limit" }
  /** `session` is null where nobody of that name is at work. */
  | { on: "after"; name: string; session: string | null };

export interface Cut {
  later: Later;
  /** The line without it. */
  rest: string;
  /** It stands at the beginning, before a colon: "every weekday at 9: …". */
  heads: boolean;
}

/** What says when is no longer than that, in words, or in signs where a language writes without spaces. */
const MOST_WORDS = 11;
const MOST_SIGNS = 24;

/** Without what only joined it to the rest. */
const trimmed = (text: string): string => text.replace(/^[\s,;:，、：.。—–-]+|[\s,;，、—–-]+$/gu, "").trim();
/** As it is said: without what ends it. */
const plain = (text: string): string => trimmed(text).replace(/[\s.!。！:：]+$/u, "");
const either = (words: string): string => `(?:${words})`;

// ── The words of a language, once it is spoken ───────────────────────────────

/** What may stand between a phrase and the rest: a space, a comma; nothing at all where words aren't parted. */
const GAP = "[\\s,;:，、：。—–-]";
const SIGN = "[\\u3040-\\u9fff\\uac00-\\ud7af]";

interface Words {
  limit: [head: RegExp, tail: RegExp];
  /** Before a name that is waited for, where its language has something there, and behind it. */
  when: RegExp | null;
  over: RegExp;
  /** "Cuando termine shop-web": both stand before it. */
  overFirst: RegExp | null;
  /** Something is to be over by that time, or takes as long: what begins with such a word, ends with one, or follows one. */
  ends: [begins: RegExp, ends: RegExp, follows: RegExp];
}

const known = new Map<Lang, Words>();

/** They are read in small letters without their marks (`fold`), with which a pattern is made only once: letters of every script whatever their size take their time. */
function wordsOf(lang: Lang): Words {
  const has = known.get(lang);
  if (has) return has;
  const { limit, when, not } = LATER_WORDS[lang];
  const f = (words: string) => fold(words, lang);
  const right = dense(lang) || lang === "ko" ? "" : "(?![\\p{L}\\p{N}])";
  const done = either(f(UNTIL_WORDS[lang].done).split("|").sort((a, b) => b.length - a.length).map((one) => one.replace(/ /g, "\\s+")).join("|"));
  // "The", "o", "l'": whatever small word its language has before a name.
  const the = "(?:\\p{L}{1,4}(?:'|\\s+))?";
  const small = either([TIME_WORDS[lang].loose, TIME_WORDS[lang].at].join("|").split("|").filter((word) => /^\p{L}+$/u.test(word)).map(f).join("|"));
  const made: Words = {
    limit: [new RegExp(`^${either(f(limit))}(?=${GAP}|${SIGN})`, "u"), new RegExp(`(^|${GAP}|${SIGN})${either(f(limit))}$`, "u")],
    when: when ? new RegExp(`(^|${GAP}|${SIGN})${either(f(when))}\\s*${the}$`, "u") : null,
    over: new RegExp(`^(?:'?\\p{L}{0,5})\\s*${done}${right}`, "u"),
    overFirst: when && right ? new RegExp(`(^|${GAP})${either(f(when))}\\s+${done}\\s+${the}$`, "u") : null,
    ends: [new RegExp(`^${either(f(not))}${right}`, "u"), new RegExp(`${either(f(not))}$`, "u"), new RegExp(`(?:^|${right ? "[^\\p{L}\\p{N}]" : ""})${either(f(not))}(?:\\s+${small})*$`, "u")],
  };
  known.set(lang, made);
  return made;
}

// ── A limit, and another session ─────────────────────────────────────────────

interface Phrase {
  rest: string;
  heads: boolean;
}

/** From sign `from` up to `to` the line says when: what is left, if that is at one of its ends. */
function without(line: string, from: number, to: number): Phrase | null {
  const [before, behind] = [line.slice(0, from), line.slice(to)];
  if (!trimmed(before) && behind) return { rest: trimmed(behind), heads: /^\s*[:：]/u.test(behind) };
  return /^[\s.!。！]*$/u.test(behind) ? { rest: trimmed(before), heads: false } : null;
}

function limitIn(line: string, folded: string, lang: Lang): Phrase | null {
  const [head, tail] = wordsOf(lang).limit;
  const first = head.exec(folded);
  if (first) return without(line, 0, first[0].length);
  const end = folded.replace(/[\s.!。！]+$/u, "");
  const last = tail.exec(end);
  return last && without(line, last.index + last[1].length, end.length);
}

/** Names may be written with a space, a dash or a dot in them, or in capitals. */
const sameName = (text: string): string => text.replace(/[-_.]/g, " ");

/** "When shop-web is done": of the sessions at work, or of a project where nobody is. */
function afterIn(line: string, folded: string, lang: Lang, works: readonly Works[], others: readonly string[]): { later: Later } & Phrase | null {
  const names = [
    ...works.flatMap(({ id, name, calls }) => [name, ...calls].map((call) => ({ call, name, session: id as string | null }))),
    ...others.map((name) => ({ call: name, name, session: null })),
  ].filter(({ call }) => call.length > 1).sort((a, b) => b.call.length - a.call.length);
  const { when, over, overFirst } = wordsOf(lang);
  const flat = sameName(folded);
  for (const { call, name, session } of names) {
    const its = sameName(fold(call, lang));
    for (let at = flat.indexOf(its); at >= 0; at = flat.indexOf(its, at + 1)) {
      if (/[\p{L}\p{N}]/u.test(folded[at - 1] ?? "") && !dense(lang)) continue;
      const [before, behind] = [folded.slice(0, at), folded.slice(at + its.length)];
      const first = overFirst?.exec(before);
      const end = over.exec(behind);
      const begins = first ?? (end && when ? when.exec(before) : null);
      // Where nothing has to stand before a name, something may ("等 shop-web 完成后").
      if (!first && !(end && (begins || !LATER_WORDS[lang].when || dense(lang)))) continue;
      const from = begins ? begins.index + begins[1].length : at;
      const found = without(line, from, at + its.length + (first ? 0 : end![0].length));
      if (found) return { later: { on: "after", name, session }, ...found };
    }
  }
  return null;
}

// ── The clock ────────────────────────────────────────────────────────────────

const MARK = /[,;:，、：—–\n]/;

interface Piece {
  piece: string;
  rest: string;
  /** The comma or colon between them, "" for none. */
  by: string;
}

/** Where the line can be cut in two, the longest piece at that end first. */
function pieces(line: string, lang: Lang, at: "head" | "tail"): Piece[] {
  const places: number[] = [];
  for (let i = 1; i < line.length; i++) {
    if (dense(lang) || (/\s/.test(line[i]) && !/\s/.test(line[i - 1])) || (/\S/.test(line[i]) && MARK.test(line[i - 1]))) places.push(i);
  }
  const most = dense(lang) ? MOST_SIGNS : MOST_WORDS;
  const near = at === "tail" ? places.slice(-most) : places.slice(0, most).reverse();
  return near.map((i) => {
    const [a, b] = [line.slice(0, i), line.slice(i)];
    const [last, next] = [a.trimEnd().slice(-1), b.trimStart().slice(0, 1)];
    const by = MARK.test(last) ? last : MARK.test(next) ? next : "";
    return at === "tail" ? { piece: b, rest: a, by } : { piece: a, rest: b, by };
  });
}

/** "The CI *of* tonight", "de CI *van* vannacht": what follows belongs to what it says. */
const OF = /^(?:of|van|von|vom|de|del|du|des|di|da|do|от|з|із|z|ze|dari|của)\s/iu;

/** Whether something is to be over by `said`, or takes as long: one word for that stands before it, or behind it. */
function isEnd(before: string, said: string, lang: Lang): boolean {
  return (lang === "en" ? [lang] : [lang, "en" as const]).some((one) => {
    const [begins, ends, follows] = wordsOf(one).ends;
    return begins.test(fold(said, one)) || follows.test(fold(before, one)) || (one === lang && ends.test(fold(said, one)));
  });
}

/** What `said` says of the clock, if it says nothing else. */
function clockOf(said: string, by: string, now: Date, lang: Lang): Starts | null {
  if (!said || /^\d+$/.test(said) || lengthOf(said, lang) !== null) return null;
  // "16:00" may be anything the task is about, and so may "tonight" behind what it belongs to; a comma says what is meant.
  if (!by && (/^[\d:.]+$/.test(said) || (!/\d/.test(said) && OF.test(said)))) return null;
  const read = momentIn(said, now, lang);
  // "*Nos* dias úteis às 9h: …": before a colon a small word more changes nothing.
  return read && (!read.rest || (/[:：]/.test(by) && /^\p{L}{1,3}$/u.test(read.rest))) ? startsAt(read.moment, null, now) : null;
}

function clockIn(line: string, now: Date, lang: Lang): Cut | null {
  if (!/[\d〇一二三四五六七八九十]/.test(line) && !momentIn(line, now, lang)) return null;
  const at = (end: "head" | "tail", only?: RegExp): Cut | null => {
    for (const { piece, rest, by } of pieces(line, lang, end)) {
      if (only && !only.test(by)) continue;
      const said = plain(piece);
      const starts = clockOf(said, by, now, lang);
      if (!starts) continue;
      // The shorter pieces are the same time, only without the word that makes an end of it.
      if (isEnd(end === "tail" ? plain(rest) : "", said, lang) || (end === "head" && isEnd("", trimmed(rest), lang))) return null;
      return { later: { on: "clock", starts }, rest: trimmed(rest), heads: end === "head" && /[:：]/.test(by) };
    }
    return null;
  };
  // "Every weekday at 9: …" is sure, whatever the rest ends with.
  return at("head", /[:：]/) ?? at("tail") ?? at("head");
}

/** What `line` says of when at one of its ends; null: nothing. `others`: projects by their names, where nobody may be at work. */
export function laterOf(line: string, now: Date, lang: Lang, works: readonly Works[], others: readonly string[]): Cut | null {
  const text = line.trim();
  for (const one of lang === "en" ? [lang] : [lang, "en" as const]) {
    const folded = fold(text, one);
    const limit = limitIn(text, folded, one);
    if (limit) return { later: { on: "limit" }, ...limit };
    const after = afterIn(text, folded, one, works, others);
    if (after) return after;
  }
  return clockIn(text, now, lang);
}
