// A time that can't be: "10:75", "25:00", "saat 25", "31 February", "2027-02-31". The reader takes none of them for a
// time, and what is left would be a note without one; so it is asked for again (wish.ts), with the words of
// never-words.ts for an hour.
//
// Only what is meant as a time counts: "1:75" is a scale, and "Matthew 25:40" a verse.

import type { Lang } from "../i18n/core";
import { HOUR_WORDS } from "./never-words";
import { dense, fold, lengthsIn, monthDaysIn, readWhen } from "./when";
import { TIME_WORDS } from "./when-words";

/** What stands in the line for a time of day, or for a day, and is none. */
export interface Never {
  of: "time" | "day";
  /** As it was typed. */
  said: string;
}

interface Rules {
  /** A word that leads to a time of day, right before it. */
  led: RegExp;
  /** Nothing but such words and signs: what stands between a day and its time. */
  between: RegExp;
  hours: RegExp[];
}

const ready = new Map<Lang, Rules>();
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** These languages write a date so: "24.12" (`DAY_DOTS` in when.ts). */
const DAY_DOTS = /^(tr|de|pl|ru|uk)$/;
/** Behind a number: it is an amount, and no day. */
const AMOUNT = /^\s*(?:[$€£₺¥₩₽₴₫%]|(?:tl|lira|euros?|eur|usd|zl|pln|chf|руб\p{L}*|грн|kg|km|cm|mm|ml|gb|mb)(?!\p{L}))/u;

function rules(lang: Lang): Rules {
  const known = ready.get(lang);
  if (known) return known;
  const loose = dense(lang) || lang === "ko";
  const f = (text: string) => fold(text, lang);
  const t = TIME_WORDS[lang];
  const words = (list: string) => list.split("|").map(f).filter((x) => /[\p{L}\p{N}@]/u.test(x)).sort((a, b) => b.length - a.length).map(esc).join("|") || "(?!)";
  const [l, r] = loose ? ["", ""] : ["(?:^|[^\\p{L}\\p{N}])", "(?![\\p{L}\\p{N}])"];
  const made: Rules = {
    led: new RegExp(`${l}(?:${words(t.at)})\\s*$`, "u"),
    between: new RegExp(`^[\\s,]*(?:(?:${words(`${t.at}|${t.loose}`)})[\\s,]*)*$`, "u"),
    // "25時間" and "25시간" are so many hours long.
    hours: HOUR_WORDS[lang].split("|").map((form) => {
      const [before, after] = form.split("#").map((part) => esc(f(part.trim())));
      const gap = (part: string) => (part && !loose && /[\p{L}\p{N}.]$/u.test(part) ? "\\s*" : "");
      return new RegExp(`${before ? `${l.replace("(?:", "(")}${before}${gap(before) && "\\s+"}` : `${l.replace("(?:", "(") || "()"}`}(\\d{1,2})${after ? `${loose || /^\\\\?[^\\p{L}\\p{N}]/u.test(after) ? "\\s*" : "\\s*"}${after}${loose ? "(?![間间간])" : r}` : "(?![\\p{L}\\p{N}]|[.:,]\\d)"}`, "gu");
    }),
  };
  ready.set(lang, made);
  return made;
}

/** How many days that month has (0 is January); without a year, at most. */
const daysIn = (month: number, year: number | null) => new Date(year ?? 2028, month + 1, 0).getDate();

/** What `line` says for a time and can be none; null: nothing of the kind. */
export function neverIn(line: string, now: Date, lang: Lang): Never | null {
  if (!/\d/.test(line)) return null;
  return clockIn(line, now, lang) ?? hourIn(line, lang) ?? (lang === "en" ? null : hourIn(line, "en")) ?? dayIn(line, lang) ?? (lang === "en" ? null : dayIn(line, "en"));
}

/** "10:75", "25:00": written as a time of day, where a time is meant. */
function clockIn(line: string, now: Date, lang: Lang): Never | null {
  const r = rules(lang);
  const folded = fold(line, lang);
  for (const m of folded.matchAll(/(\d{1,2}):(\d{2})(?![\d:]|\.\d)/gu)) {
    if (m.index && /[\d:.,]/.test(folded[m.index - 1])) continue;
    const [h, min] = [Number(m[1]), Number(m[2])];
    if (min < 60 && (h < 24 || (h === 24 && !min))) continue;
    const [ahead, to] = [folded.slice(0, m.index), m.index + m[0].length];
    // "Saat 10:75", "10:75'te", "10:75 Uhr": it says itself that it is one.
    const says = r.led.test(ahead) || (lang === "tr" && /^'?[dt][ae](?!\p{L})/u.test(folded.slice(to))) || r.hours.some((re) => new RegExp(re.source.replace("(\\d{1,2})", "(\\d{1,2}:\\d{2})"), "u").test(folded));
    // "1:75" is a scale, wherever it stands.
    if (!says && h === 1) continue;
    // Right behind a day or another word for when ("yarın 25:00"), or where the line begins with it as a time is written
    // ("25:00 toplantı"). "Read Matthew 25:40 tomorrow" has a verse in it.
    const blank = `${line.slice(0, m.index)}${" ".repeat(m[0].length)}${line.slice(to)}`;
    const behind = () => (readWhen(blank, now, lang)?.said ?? []).some((piece) => piece.to <= m.index && r.between.test(folded.slice(piece.to, m.index)));
    if (says || (!ahead.trim() && m[1].length === 2) || behind()) return { of: "time", said: line.slice(m.index, to) };
  }
  return null;
}

/** "Saat 25", "25 o'clock", "25時": an hour by its word, with a number that no clock has. */
function hourIn(line: string, lang: Lang): Never | null {
  const folded = fold(line, lang);
  let lengths: { from: number; to: number }[] | undefined;
  for (const re of rules(lang).hours) {
    re.lastIndex = 0;
    for (const m of folded.matchAll(re)) {
      const from = m.index + m[1].length;
      const to = m.index + m[0].length;
      const number = from + m[0].slice(m[1].length).indexOf(m[2]);
      // "9:30 Uhr" and "6.30 Uhr" have their hour before the sign.
      if (Number(m[2]) <= 24 || AMOUNT.test(folded.slice(to)) || /[\d:.,]/.test(folded[number - 1] ?? "")) continue;
      // "Saat 25 dakika" and "1 saat 25 dakika" are lengths: they go on behind the hour, or begin before it.
      lengths ??= lengthsIn(line, lang);
      if (lengths.some((length) => number < length.to && number + m[2].length > length.from && (length.from < from || length.to > to))) continue;
      // "Saat 25'te": what hangs on it goes with it.
      const hangs = lang === "tr" ? /^'?[dt][ae](?!\p{L})/u.exec(folded.slice(to))?.[0].length ?? 0 : 0;
      return { of: "time", said: line.slice(from, to + hangs) };
    }
  }
  return null;
}

/** "31 February", "2027-02-31", "31.02.2027", and "31.02" where a date is written so and a line begins with it. */
function dayIn(line: string, lang: Lang): Never | null {
  for (const { from, to, day, month, year } of monthDaysIn(line, lang)) {
    // "40 sets" and "45 mar" are no days at all: only what could be one in another month.
    if (day >= 29 && day <= 31 && day > daysIn(month, year)) return { of: "day", said: line.slice(from, to) };
  }
  const none = (day: number, month: number, year: number | null) => month >= 1 && month <= 12 && day >= 29 && day <= 31 && day > daysIn(month - 1, year);
  const iso = /(?:^|[^\d.,/-])((\d{4})-(\d{2})-(\d{2}))(?![\d-])/u.exec(line);
  if (iso && none(Number(iso[4]), Number(iso[3]), Number(iso[2]))) return { of: "day", said: iso[1] };
  const whole = /(?:^|[^\d.,/-])((\d{1,2})([./])(\d{1,2})\3(\d{4}))(?![\d./])/u.exec(line);
  if (whole) {
    const [a, b, y] = [Number(whole[2]), Number(whole[4]), Number(whole[5])];
    // Whichever of the two is the month: there is no such day.
    const is = (day: number, month: number) => month >= 1 && month <= 12 && day >= 1 && day <= daysIn(month - 1, y);
    if (!is(a, b) && !is(b, a) && (none(a, b, y) || none(b, a, y))) return { of: "day", said: whole[1] };
  }
  const short = DAY_DOTS.test(lang) ? /^\s*((\d{1,2})\.(\d{2})\.?)(?![\d:]|\.\d)(?=\s+\p{L})/u.exec(line) : null;
  if (short && none(Number(short[2]), Number(short[3]), null) && !AMOUNT.test(fold(line.slice(short[0].length), lang))) return { of: "day", said: short[1] };
  return null;
}
