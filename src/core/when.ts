// Reads when from a line as somebody types it: "tomorrow 3pm call the bank", "her pazartesi
// 9:30 ekip toplantısı", "tea in 10 min", "明日の15時 歯医者". What is left is what it is about.
//
// Days, months, spans and "tomorrow" are asked of Intl, which every web view brings in every
// language; `when-words.ts` has the few small words Intl doesn't know. Nothing is sent anywhere,
// and nothing is final: whoever typed it sees what was understood before it counts.

import type { Lang } from "../i18n/core";
import { TIME_WORDS, type TimeWords } from "./when-words";

export type Every = "day" | "week" | "month" | "year";

/** What comes again: every `n` of them, on those days of the week (0 is Sunday) where it is weekly. */
export interface Repeat {
  every: Every;
  n: number;
  on?: number[];
}

export interface When {
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", or null for the whole day. */
  time: string | null;
  /** It is counted from now, in ms: a timer. */
  from: number | null;
  repeat: Repeat | null;
  /** What the line says besides. */
  text: string;
}

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
type Unit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";
const UNITS: Unit[] = ["second", "minute", "hour", "day", "week", "month", "year"];
/** A timer runs for a day at most; what is further off is a day on the calendar. */
const LONGEST = DAY;
/** Where a time without its day part may mean the afternoon, the day begins at this hour. */
const DAWN = 6;
/** What a part of the day means without an hour. */
const PARTS = { morning: 9, noon: 12, afternoon: 15, evening: 19, night: 21 } as const;
type Part = keyof typeof PARTS;

const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const noonOf = (d: Date, days = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12);

/** Written without spaces between the words. */
export const dense = (lang: Lang) => lang === "ja" || lang.startsWith("zh");
const syllables = (lang: Lang) => dense(lang) || lang === "ko";

/**
 * A line as it is compared: small letters without their marks ("Yarın" is "yarin", "mañana"
 * "manana"), so that it may be typed without them, and exactly as long as it was.
 */
export function fold(text: string, lang: Lang): string {
  let out = "";
  for (const c of text) {
    let to = /\s/.test(c) ? " " : /[’ʼ‘`´]/.test(c) ? "'" : c.toLocaleLowerCase(lang);
    if (to === "ı") to = "i";
    else if (!syllables(lang)) to = to.normalize("NFD").replace(/\p{M}+/gu, "").replace("ł", "l").replace("đ", "d");
    // Whatever becomes of it, every place in the line stays where it is.
    out += to.length === c.length ? to : c;
  }
  return out;
}

interface Reader {
  spaced: boolean;
  /** Weekdays by their number, long and short names. */
  days: Map<string, number>;
  shortDays: Map<string, number>;
  months: Map<string, number>;
  /** "today" → 0, "tomorrow" → 1 … and "next week" → 7. */
  near: Map<string, number>;
  nextMonth: string[];
  units: Map<string, Unit>;
  /** Forms that also say a clock time ("15h"): no span of their own without a word that says so. */
  clockish: Set<string>;
  re: Record<
    "everyDay" | "workdays" | "single" | "everyUnit" | "spanFrom" | "fromSpan" | "half" | "bare" | "near" | "nextMonth" | "day" | "shortDay" | "date" | "tonight" | "part" | "oclock" | "at" | "suffix",
    RegExp
  >;
  words: TimeWords;
}

const readers = new Map<Lang, Reader>();

/** What Intl says, or nothing on an engine that can't. */
function ask<T>(what: () => T, instead: T): T {
  try {
    return what();
  } catch {
    return instead;
  }
}

function reader(lang: Lang): Reader {
  const known = readers.get(lang);
  if (known) return known;
  const spaced = !dense(lang);
  const f = (word: string) => fold(word, lang).trim();
  const bare = (word: string) => f(word).replace(/\.$/, "");
  const days = new Map<string, number>();
  const shortDays = new Map<string, number>();
  for (let i = 0; i < 7; i++) {
    // 3 January 2027 is a Sunday.
    const date = new Date(2027, 0, 3 + i, 12);
    days.set(bare(new Intl.DateTimeFormat(lang, { weekday: "long" }).format(date)), i);
    const short = bare(new Intl.DateTimeFormat(lang, { weekday: "short" }).format(date));
    // "周一" is as plain as "星期一"; "月" alone is the moon, and a month.
    if (dense(lang) && short.length > 1) days.set(short, i);
    else if (!days.has(short)) shortDays.set(short, i);
  }
  // "segunda" is what everybody says for "segunda-feira".
  for (const [name, i] of [...days]) if (name.includes("-feira")) days.set(name.replace("-feira", ""), i);
  const months = new Map<string, number>();
  for (let i = 0; i < 12; i++) {
    for (const month of ["long", "short"] as const) {
      const parts = new Intl.DateTimeFormat(lang, { month, day: "numeric" }).formatToParts(new Date(2027, i, 5));
      const name = bare(parts.find((p) => p.type === "month")?.value ?? "");
      if (name && !/^\d+$/.test(name)) months.set(name, i);
    }
  }
  const near = new Map<string, number>();
  const nextMonth: string[] = [];
  ask(() => {
    const said = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    for (const n of [0, 1, 2]) {
      const word = f(said.format(n, "day"));
      if (!/\d/.test(word)) near.set(word, n);
    }
    near.set(f(said.format(1, "week")), 7);
    nextMonth.push(f(said.format(1, "month")));
  }, undefined);
  const units = new Map<string, Unit>();
  for (const tongue of new Set<Lang>([lang, "en"])) {
    for (const unit of UNITS) {
      for (const unitDisplay of ["long", "short", "narrow"] as const) {
        for (const n of [1, 2, 5]) {
          const parts = ask(() => new Intl.NumberFormat(tongue, { style: "unit", unit, unitDisplay }).formatToParts(n), []);
          const name = bare(parts.filter((p) => p.type === "unit").map((p) => p.value).join(""));
          if (name && !units.has(name)) units.set(name, unit);
        }
      }
    }
  }
  const w = TIME_WORDS[lang];
  const esc = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const longest = (list: Iterable<string>) => [...new Set(list)].filter(Boolean).sort((a, b) => b.length - a.length);
  const any = (list: Iterable<string>) => `(?:${longest(list).map(esc).join("|") || "(?!)"})`;
  const of = (words: string) => words.split("|").map(f);
  const left = spaced ? "(?<![\\p{L}\\p{N}])" : "";
  const right = spaced ? "(?![\\p{L}\\p{N}])" : "";
  const gap = spaced ? "\\s+" : "\\s*";
  /** Before something: a word needs its space, a sign or an elision ("all'") none. */
  const before = (words: string) =>
    `(?:${longest(of(words)).map((x) => (/[\p{L}\p{N}]$/u.test(x) && spaced ? `${esc(x)}\\s+` : `${esc(x)}\\s*`)).join("|")})`;
  /** Cases a name takes on at its end, where the language has them. */
  const ending = { tr: "(?:'?(?:y?[ae]|[dt][ae]n?|y?[iu]|n?[iu]n|ki|l[iu]k))?(?:\\s+gun(?:u|leri)?)?", ru: "[аыуеию]?", uk: "[аиуеії]?", pl: "[aeoiy]?", en: "s?", fr: "s?", es: "s?" }[lang as string] ?? "";
  const stem = (name: string) => (/^(ru|uk|pl)$/.test(lang) && /[аяa]$/.test(name) ? name.slice(0, -1) : name);
  const named = [...days.keys()].map((name) => esc(stem(name))).sort((a, b) => b.length - a.length).join("|");
  const soft = lang === "ru" ? "[аяую]?" : lang === "uk" ? "[аяуюіи]?" : lang === "pl" ? "[aeyi]?" : ending;
  const day = `(${named})${soft}`;
  const unit = any(units.keys());
  // With a word that says so, a span may be bent: "через минуту", "in 3 Tagen".
  const bent = `(${unit})(?:\\p{L}{0,3})?`;
  const number = "(\\d+(?:[.,]\\d+)?)";
  const half = `(${before(w.half)})`;
  // "через час": Slavic languages leave the "one" out.
  const some = `(?:${number}\\s*|${half}|${before(w.one)})${/^(ru|uk|pl)$/.test(lang) ? "?" : ""}`;
  const more = `(?:\\s*(?:\\p{L}{1,3}\\s+)?(\\d+)\\s*(${unit}))?`;
  const from = any(of(w.from));
  const re = (source: string) => new RegExp(source, "gu");
  const word = (words: string) => `${left}${any(of(words))}${right}`;
  const made: Reader = {
    spaced, days, shortDays, months, near, nextMonth, units, words: w,
    clockish: new Set(of(w.oclock)),
    re: {
      everyDay: re(`${left}${before(w.every)}${day}${right}`),
      workdays: re(word(w.workdays)),
      single: re(`${left}(?:(${any(of(w.daily))})|(${any(of(w.weekly))})|(${any(of(w.monthly))})|(${any(of(w.yearly))}))${right}`),
      everyUnit: re(`${left}${before(w.every)}(\\d{1,2})?\\s*(${unit})${right}`),
      spanFrom: re(`${left}${some}${bent}${more}${spaced ? "\\s*" : "\\s*"}(?:'?\\p{L}{0,3}\\s+)?${from}${right}`),
      fromSpan: re(`${left}${from}${gap}${some}${bent}${more}${right}`),
      half: re(`${left}${half}(${unit})${right}`),
      bare: re(`${left}(\\d+(?:[.,]\\d+)?)\\s*(${unit})${more}${right}`),
      near: re(`${left}(${any(near.keys())})${lang === "tr" ? "(?:'?(?:y?a|ki|dan))?" : ""}${right}`),
      nextMonth: re(`${left}${any(nextMonth)}${right}`),
      day: re(`${left}${day}${right}`),
      shortDay: re(`${left}(${any([...shortDays.keys()].filter((name) => name.length > 2 || /^(ru|uk)$/.test(lang)))})\\.?${right}`),
      date: syllables(lang) ? /(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일号號]/gu : re(
        `${left}(?:(\\d{1,2})(?:\\.|er|º|ª|-?(?:st|nd|rd|th))?\\s*(?:de\\s+|of\\s+)?(${any(months.keys())})|(${any(months.keys())})\\s+(\\d{1,2})(?:st|nd|rd|th)?)\\.?${lang === "tr" ? "(?:'?(?:y?[ae]|[dt][ae]))?" : ""}(?:,?\\s*(?:de\\s+)?(\\d{4}))?${right}`,
      ),
      tonight: re(word(w.tonight)),
      part: re(`${left}(?:${(Object.keys(PARTS) as Part[]).map((p) => `(${any(of(w[p]))})`).join("|")})${right}`),
      // The number of an hour, and what says that it is one.
      oclock: re(`${left}(\\d{1,2})(?:[:.](\\d{2}))?\\s*${any(of(w.oclock).filter((x) => !/[[?]/.test(x)))}(?![間간])(?:\\s*(\\d{2})(?:\\s*[分분])?(?!\\d)|\\s*(半|반))?${lang === "ko" ? "(?:에|까지|부터)?" : ""}${right}`),
      at: re(`${left}${before(w.at)}(\\d{1,2})(?:[:.](\\d{2}))?(?![\\d:%/]|\\s*(?:${unit})${right})(?:'?[dt][ae]|'y?[ae])?${right}`),
      suffix: re(lang === "tr" ? `${left}(\\d{1,2})(?:[:.](\\d{2}))?(\\s+bucuk)?'?(?:[dt][ae]n?|y?[ae])${right}` : "(?!)"),
    },
  };
  readers.set(lang, made);
  return made;
}

/** The hours a day gets where nobody says which half of it is meant. */
function hourOf(h: number, part: Part | null): number {
  if (h > 12 || h === 0) return h;
  if (part === "morning") return h % 12;
  if (part === "noon") return h < 6 ? h + 12 : h;
  if (part === "afternoon" || part === "evening") return h === 12 ? 12 : h + 12;
  if (part === "night") return h === 12 ? 0 : h < 6 ? h : h + 12;
  return h;
}

/** `line` with `parts` of it cut out, and the small words that only led to them. */
function besides(line: string, folded: string, taken: [number, number][], loose: RegExp[]): string {
  const gone = new Array<boolean>(folded.length).fill(false);
  for (const [a, b] of taken) gone.fill(true, a, b);
  for (const [a, b] of taken) {
    let start = a;
    for (let again = true; again; ) {
      again = false;
      const ahead = folded.slice(0, start).replace(/[\s,;:·–—-]+$/u, "");
      const lead = loose[0].exec(ahead);
      if (lead && !gone[lead.index]) {
        gone.fill(true, lead.index, ahead.length);
        start = lead.index;
        again = true;
      }
    }
    const behind = loose[1].exec(folded.slice(b));
    if (behind) gone.fill(true, b, b + behind[0].length);
  }
  let out = "";
  for (let i = 0; i < line.length; i++) out += gone[i] ? (i && gone[i - 1] ? "" : " ") : line[i];
  return out.replace(/\s+/g, " ").replace(/^[\s,;:·–—-]+|[\s,;:·–—-]+$/gu, "").trim();
}

/** What `line` says of when, or null when it says nothing of it. */
export function readWhen(line: string, now: Date, lang: Lang): When | null {
  const text = line.replace(/\s/g, " ");
  const folded = fold(text, lang);
  const r = reader(lang);
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);
  /** The first match that lies in what nobody has taken yet, and passes. */
  const find = (re: RegExp, ok: (m: RegExpExecArray) => boolean = () => true): RegExpExecArray | null => {
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      if (!m[0]) re.lastIndex++;
      else if (free(m.index, m.index + m[0].length) && ok(m)) return m;
    }
    return null;
  };
  const take = (m: RegExpExecArray) => taken.push([m.index, m.index + m[0].length]);
  const atEdge = (m: RegExpExecArray) => {
    const end = m.index + m[0].length;
    const touches = taken.some(([a, b]) => /^[\s,]*$/.test(folded.slice(Math.min(b, m.index), Math.max(b, m.index))) || /^[\s,]*$/.test(folded.slice(Math.min(end, a), Math.max(end, a))));
    return !folded.slice(0, m.index).trim() || !folded.slice(end).trim() || touches;
  };
  const dayOf = (name: string): number => {
    for (const [full, i] of r.days) if (full === name || full.startsWith(name)) return i;
    return r.shortDays.get(name) ?? 0;
  };

  // ── What comes again ──
  let repeat: Repeat | null = null;
  let m = find(r.re.everyDay);
  if (m) {
    repeat = { every: "week", n: 1, on: [dayOf(m[1])] };
    take(m);
    // "every Monday and Thursday"
    for (let more = find(r.re.day); more; more = find(r.re.day)) {
      repeat.on!.push(dayOf(more[1]));
      const [, end] = taken[taken.length - 1];
      const joined = more.index > end && /^[\s,&+、]*(?:\p{L}{1,4}\s+)?$/u.test(folded.slice(end, more.index));
      taken.push([joined ? end : more.index, more.index + more[0].length]);
    }
    repeat.on = [...new Set(repeat.on)].sort((a, b) => a - b);
  } else if ((m = find(r.re.workdays))) {
    repeat = { every: "week", n: 1, on: [1, 2, 3, 4, 5] };
    take(m);
  } else if ((m = find(r.re.single))) {
    repeat = { every: m[1] ? "day" : m[2] ? "week" : m[3] ? "month" : "year", n: 1 };
    take(m);
  } else {
    m = find(r.re.everyUnit, (x) => ["day", "week", "month", "year"].includes(r.units.get(x[2]) ?? ""));
    if (m) {
      repeat = { every: r.units.get(m[2]) as Every, n: Math.max(1, Number(m[1] ?? 1)) };
      take(m);
    }
  }

  // ── A span counted from now ──
  let from: number | null = null;
  let days = 0;
  let monthsAhead = 0;
  const count = (raw: string | undefined, isHalf: string | undefined) => (raw ? Number(raw.replace(",", ".")) : isHalf ? 0.5 : 1);
  const add = (n: number, name: string | undefined) => {
    const unit = r.units.get(name ?? "");
    if (unit === "second") from = (from ?? 0) + n * SECOND;
    else if (unit === "minute") from = (from ?? 0) + n * MINUTE;
    else if (unit === "hour") from = (from ?? 0) + n * HOUR;
    else if (unit === "day") days += Math.round(n);
    else if (unit === "week") days += Math.round(n * 7);
    else if (unit === "month") monthsAhead += Math.round(n);
    else if (unit === "year") monthsAhead += Math.round(n * 12);
  };
  const span = repeat ? null : find(r.re.fromSpan) ?? find(r.re.spanFrom);
  if (span) {
    add(count(span[1], span[2]), span[3]);
    if (span[4]) add(Number(span[4]), span[5]);
    take(span);
  }

  // ── A day ──
  let date: Date | null = null;
  const today = noonOf(now);
  if (days || monthsAhead) date = monthsAhead ? new Date(now.getFullYear(), now.getMonth() + monthsAhead, now.getDate() + days, 12) : noonOf(now, days);
  let part: Part | null = null;
  if (!repeat && !span) {
    if ((m = find(r.re.tonight))) {
      date = today;
      part = "evening";
      take(m);
    } else if ((m = find(r.re.date))) {
      const month = syllables(lang) ? Number(m[1]) - 1 : r.months.get(m[2] ?? m[3]) ?? 0;
      const day = Number(syllables(lang) ? m[2] : m[1] ?? m[4]);
      const year = m[5] ? Number(m[5]) : now.getFullYear();
      let at = new Date(year, month, day, 12);
      // The next one there is.
      if (!m[5] && at < noonOf(now)) at = new Date(year + 1, month, day, 12);
      if (at.getMonth() === month) {
        date = at;
        take(m);
      }
    } else if ((m = find(/(?<![\d.,/])(\d{4})-(\d{2})-(\d{2})(?!\d)/gu)) || (m = find(/(?<![\d.,/])(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2})|\.)(?![\d/])/gu)) || (m = find(/(?<![\d.,/])(\d{1,2})\/(\d{1,2})(?![\d/])/gu))) {
      const iso = m[1].length === 4;
      const first = monthFirst(lang);
      const [a, b] = iso ? [Number(m[3]), Number(m[2])] : first ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
      const year = iso ? Number(m[1]) : m[3] ? Number(m[3]) + (m[3].length === 2 ? 2000 : 0) : now.getFullYear();
      let at = new Date(year, b - 1, a, 12);
      if (!iso && !m[3] && at < noonOf(now)) at = new Date(year + 1, b - 1, a, 12);
      if (at.getMonth() === b - 1 && at.getDate() === a) {
        date = at;
        take(m);
      }
    } else if ((m = find(r.re.near))) {
      date = noonOf(now, r.near.get(m[1]) ?? 0);
      take(m);
    } else if ((m = find(r.re.nextMonth))) {
      date = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12);
      take(m);
    } else if ((m = find(r.re.day)) || (m = find(r.re.shortDay, atEdge))) {
      const ahead = (dayOf(m[1]) - now.getDay() + 7) % 7;
      date = noonOf(now, ahead);
      take(m);
    }
  }

  // ── A time ──
  let time: [number, number] | null = null;
  /** It was said which half of the day is meant, or it can only be one. */
  let sure = false;
  const set = (h: number, min: number, isSure: boolean) => {
    if (h > 24 || min > 59 || (h === 24 && min)) return false;
    time = [h % 24, min];
    sure = isSure || h > 12 || h === 0;
    return true;
  };
  if (from == null) {
    const clock = find(/(?<![\d.,:])(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s?m\.?(?!\p{L}))?(?![\d:])(?:'?[dt][ae]n?(?!\p{L})|'y?[ae](?!\p{L}))?/gu);
    const twelve = clock ? null : find(/(?<![\p{L}\d.,:])(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s?m\.?(?!\p{L})/gu);
    const said = clock ?? twelve;
    if (said) {
      const [h, min] = [Number(said[1]), Number(said[2] ?? 0)];
      // "9:05" is a time of the morning; "3:30" hardly anybody's of the night, unless it is written "03:30".
      if (said[3] ? h >= 1 && h <= 12 && set((h % 12) + (said[3] === "p" ? 12 : 0), min, true) : set(h, min, h >= DAWN || said[1][0] === "0")) take(said);
    } else if ((m = find(r.re.oclock)) || (m = find(r.re.suffix, (x) => Number(x[1]) <= 24)) || (m = find(r.re.at, (x) => Number(x[1]) <= 24)) || (m = find(/^\s*(\d{1,2})\.(\d{2})(?=\s)/gu))) {
      const min = m[2] ?? (/^\d{2}$/.test(m[3] ?? "") ? m[3] : m[4] || (m[3] ?? "").trim() ? "30" : "0");
      if (set(Number(m[1]), Number(min), false)) take(m);
    }
    // "Fri 9:00": beside a time a short name is one.
    if (time && !date && !repeat && !span && (m = find(r.re.shortDay, atEdge))) {
      date = noonOf(now, (dayOf(m[1]) - now.getDay() + 7) % 7);
      take(m);
    }
    if ((time || date || repeat) && (m = find(r.re.part))) {
      part ??= (Object.keys(PARTS) as Part[])[m.slice(1).findIndex(Boolean)];
      take(m);
    }
  }

  // "30 min" and nothing else about when: that long from now, where it stands at either end.
  if (!span && !date && !repeat && !time && !part) {
    const bare = find(r.re.half, atEdge) ?? find(r.re.bare, (x) => atEdge(x) && !r.clockish.has(x[2]) && ["second", "minute", "hour"].includes(r.units.get(x[2]) ?? ""));
    if (bare) {
      const halfway = !/^\d/.test(bare[0].trim());
      add(halfway ? 0.5 : count(bare[1], undefined), bare[2]);
      if (!halfway && bare[3]) add(Number(bare[3]), bare[4]);
      take(bare);
    }
  }

  if (!taken.length) return null;
  const small = r.words.loose.split("|").concat(r.words.at.split("|")).map((x) => fold(x, lang).trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const signs = small.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")).join("|");
  const loose = r.spaced
    ? [new RegExp(`(?<![\\p{L}\\p{N}])(?:${signs})$`, "u"), /^(tr|ko|vi|id)$/.test(lang) ? new RegExp(`^\\s*(?:${signs})(?![\\p{L}\\p{N}])(?=\\s|$)`, "u") : /(?!)/u]
    : [/(?!)/u, new RegExp(`^(?:${signs})`, "u")];
  const about = besides(text, folded, taken, loose);

  // ── Put together ──
  if (from != null && from > 0 && from <= LONGEST && !days && !monthsAhead) {
    const at = new Date(now.getTime() + from);
    return { date: key(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, from, repeat: null, text: about };
  }
  let at: [number, number] | null = time;
  if (at) {
    const [h, min]: [number, number] = at;
    if (part) at = [hourOf(h, part), min];
    else if (!sure) at = [guess(h, min, now, date ?? (repeat ? null : today), !!date || !!repeat), min];
  } else if (part) at = [PARTS[part], 0];
  const minutes = at ? at[0] * 60 + at[1] : null;
  const past = minutes != null && minutes <= now.getHours() * 60 + now.getMinutes();
  if (repeat?.on) {
    let ahead = 0;
    while (!repeat.on.includes((now.getDay() + ahead) % 7) || (ahead === 0 && past)) ahead++;
    date = noonOf(now, ahead);
  } else if (!date) date = noonOf(now, past ? 1 : 0);
  // A weekday that is today, with its time gone by, is the one in a week.
  else if (key(date) === key(today) && past && r.days.size && !find(/(?!)/gu)) {
    const named = taken.some(([a, b]) => [...r.days.keys()].some((name) => folded.slice(a, b).startsWith(name.slice(0, 3))));
    if (named) date = noonOf(now, 7);
  }
  return { date: key(date), time: at ? `${pad(at[0])}:${pad(at[1])}` : null, from: null, repeat, text: about };
}

/** "at 3": the afternoon's, unless the morning's is what comes next. */
function guess(h: number, min: number, now: Date, day: Date | null, fixed: boolean): number {
  if (h >= 12) return h;
  const isToday = !fixed || (day != null && key(day) === key(noonOf(now)));
  if (!isToday) return h < DAWN ? h + 12 : h;
  const clock = now.getHours() * 60 + now.getMinutes();
  if (h >= DAWN && h * 60 + min > clock) return h;
  if ((h + 12) * 60 + min > clock) return h + 12;
  return h < DAWN ? h + 12 : h;
}

/** Whether 3/4 is the fourth of March. */
function monthFirst(lang: Lang): boolean {
  const where = lang === "en" && typeof navigator !== "undefined" && /^en-/i.test(navigator.language ?? "") ? navigator.language : lang;
  return ask(() => {
    const order = new Intl.DateTimeFormat(where, { day: "numeric", month: "numeric" }).formatToParts(new Date(2027, 0, 5)).map((p) => p.type);
    return order.indexOf("month") < order.indexOf("day");
  }, false);
}
