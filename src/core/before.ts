// A length that is not counted from now on, by the words of before-words.ts: back from now ("5 minutes ago", "vor
// einer Stunde"), which is over; back from something else ("10 minutes before the meeting at 3", "toplantıdan 10 dk
// önce"), which is how early a reminder comes; or on from something else ("an hour after lunch"). None of them is so
// long from now: no timer comes of it (wish.ts).
//
// What the reader takes for a time of day stays one: "9時15分前" and "5 to 9" are a quarter to nine and five to nine.

import type { Lang } from "../i18n/core";
import { BEFORE_WORDS } from "./before-words";
import { dense, fold, lengthsIn, readWhen } from "./when";

/** A length that is counted from something else than now, and where it stands in the line with the words that say so. */
export interface Back {
  from: number;
  to: number;
  /** How long, in ms; NaN where it counts months or years. */
  ms: number;
  /** "ago": back from now, and so over. Else before or after something the line names. */
  what: "ago" | "before" | "after";
}

interface Form {
  what: Back["what"];
  /** What stands before the length, and what behind it; null: nothing. */
  ahead: RegExp | null;
  behind: RegExp | null;
  /** The thing it is counted from stands before the length (`hangs`), or a word of it behind. */
  needs: "hangs" | "word" | null;
}

const ready = new Map<Lang, { forms: Form[]; hints: string[] }>();
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");

function rules(lang: Lang) {
  const known = ready.get(lang);
  if (known) return known;
  const w = BEFORE_WORDS[lang];
  const loose = dense(lang);
  const gap = loose ? "\\s*" : "\\s+";
  const of = (list: string | undefined, what: Back["what"]) => (list?.split("|") ?? []).map((form) => {
    const needs = form.startsWith("#") ? "hangs" as const : form.endsWith("#") ? "word" as const : null;
    return { what, needs, parts: form.replace("#", "").split("…").map((part) => fold(part.trim(), lang)) };
  });
  // The longest first: "antes de" before "antes".
  const all = [...of(w.ago, "ago"), ...of(w.before, "before"), ...of(w.after, "after")].sort((a, b) => b.parts.join("").length - a.parts.join("").length);
  const made = {
    forms: all.map(({ what, needs, parts: [ahead, behind] }): Form => ({
      what, needs,
      ahead: ahead ? new RegExp(`${loose ? "()" : "(^|[^\\p{L}\\p{N}])"}${esc(ahead)}${gap}$`, "u") : null,
      // "Prima dell'|ora": what ends in a sign of its own needs no gap behind it. And a word of what it is counted from follows.
      behind: behind ? new RegExp(`^${lang === "ko" ? "\\s*" : gap}${esc(behind)}${loose || /['’]$/.test(behind) ? "" : "(?![\\p{L}\\p{N}])"}${needs === "word" ? "(?=\\s+\\p{L})" : ""}`, "u") : null,
    })),
    hints: [...new Set(all.flatMap(({ parts }) => parts.filter(Boolean).map((part) => (loose ? part : part.split(/\s+/)[0]))))],
  };
  ready.set(lang, made);
  return made;
}

/**
 * The first length in `line` that is counted from something else than now; null where there is none. English is
 * typed in every language, with its "ago" as well.
 */
export function countedBack(line: string, now: Date, lang: Lang): Back | null {
  return backIn(line, now, lang) ?? (lang === "en" ? null : backIn(line, now, "en"));
}

function backIn(line: string, now: Date, lang: Lang): Back | null {
  const { forms, hints } = rules(lang);
  const folded = fold(line, lang);
  if (!hints.some((hint) => folded.includes(hint))) return null;
  let said: { from: number; to: number }[] | undefined;
  for (const length of lengthsIn(line, lang)) {
    for (const { ahead, behind, what, needs } of forms) {
      const before = ahead ? ahead.exec(folded.slice(0, length.from)) : null;
      const after = behind ? behind.exec(folded.slice(length.to)) : null;
      if ((ahead && !before) || (behind && !after)) continue;
      const from = before ? before.index + before[1].length : length.from;
      const hangs = what === "ago" ? null : BEFORE_WORDS[lang].hangs?.exec(folded.slice(0, from));
      if (needs === "hangs" && !hangs) continue;
      const to = length.to + (after?.[0].length ?? 0);
      // A length that is a part of what the reader takes for a time of day is none of its own: "9時15分前" is a quarter to nine.
      said ??= readWhen(line, now, lang)?.said ?? [];
      if (said.some((piece) => piece.from <= length.from && piece.to >= length.to && (piece.from < from || piece.to > to))) continue;
      return { from: hangs ? hangs.index + hangs[1].length : from, to, ms: length.ms, what };
    }
  }
  return null;
}
