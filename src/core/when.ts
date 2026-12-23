// Reads when from a line as somebody types it: "tomorrow 3pm call the bank", "her pazartesi
// 9:30 ekip toplantısı", "tea in 10 min", "明日の15時 歯医者". What is left is what it is about.
//
// Days, months, spans and "tomorrow" are asked of Intl, which every web view brings in every
// language; `when-words.ts` has the few small words Intl doesn't know. Nothing is sent anywhere,
// and nothing is final: whoever typed it sees what was understood before it counts.

import type { Lang } from "../i18n/core";
import { COUNTED, DAY_PARTS, LENGTH_WORDS, MONTH_DAY, MORE_WORDS, TIME_WORDS, type TimeWords } from "./when-words";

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
  /** Which words say it. Where none names a day, the day only follows from the time. */
  said: Said[];
}

/** From sign `from` up to `to` the line names a day, a time, or how often. */
export interface Said {
  kind: "day" | "time" | "repeat";
  from: number;
  to: number;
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

/** Numbers in signs, as they stand before 点 and 分钟. */
const HAN = "[一二三四五六七八九十两兩]";
function han(text: string): number {
  if (/^\d/.test(text)) return Number(text.replace(",", "."));
  const [tens, ones] = text.includes("十") ? text.split("十") : ["", text];
  const one = (c: string) => (c ? "一二三四五六七八九".indexOf(c.replace(/[两兩]/, "二")) + 1 : 0);
  return (text.includes("十") ? (tens ? one(tens) : 1) * 10 : 0) + one(ones);
}
const LETTER = /[\p{L}\p{N}]/u;
const PART_OF_A_NUMBER = /[\d.,/]/;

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
  /** The number of the weekday that `name` is, as it stands in a sentence ("cumaya", "по пятницам"). */
  dayOf(name: string): number;
  months: Map<string, number>;
  /** "today" → 0, "tomorrow" → 1 … and "next week" → 7. */
  near: Map<string, number>;
  nextMonth: string[];
  units: Map<string, Unit>;
  /** Forms that also say a clock time ("15h"): no span of their own without a word that says so. */
  clockish: Set<string>;
  /** What a number says, in figures, signs or words. */
  count(said: string): number;
  /** Lengths with a name of their own, in minutes. */
  named: Map<string, number>;
  /** "Gün aşırı", "om de week": every second one of a unit. */
  others: Map<string, Unit>;
  /** "Jeden Morgen", "tối mai": a part of the day, and how far off its day is, or that it is every one. */
  dayParts: Map<string, { part: Part; day: number | null }>;
  /** What may stand right behind a day, glued to it or not: "Freitagnachmittag". */
  behind: Map<string, Part>;
  re: Record<
    "everyDay" | "otherDay" | "otherUnit" | "moreDays" | "monthDay" | "onDays" | "nextDay" | "workdays" | "dayPart" | "behind" | "afterDay" | "ownShort" | "single" | "everyUnit" | "spanFrom" | "fromSpan" | "bare" | "near" | "nextMonth" | "day" | "shortDay" | "date" | "tonight" | "part" | "oclock" | "clockWord" | "led" | "counted" | "halfHour" | "at" | "suffix",
    RegExp
  >;
  words: TimeWords;
  /** Any unit of time. */
  unit: string;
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
  for (const x of MORE_WORDS[lang]?.short?.split("|") ?? []) shortDays.set(f(x.slice(2)), Number(x[0]));
  // "月曜9時": the last sign is often left out.
  if (lang === "ja") for (const [name, i] of [...days]) days.set(name.replace(/日$/, ""), i);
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
  const extra = MORE_WORDS[lang] ?? {};
  for (const word of extra.near?.split("|") ?? []) near.set(f(word.slice(2)), Number(word[0]));
  const units = new Map<string, Unit>();
  for (const more of extra.units?.split("|") ?? []) {
    const [unit, name] = more.split(" ");
    units.set(f(name), unit as Unit);
  }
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
  // What stands before a match is looked at in `readWhen` (`find`): no look-behind, which the web
  // view of macOS 11 to 13.2 refuses.
  const right = spaced ? `(?![\\p{L}\\p{N}]${lang === "en" ? "|'s" : ""})` : "";
  const gap = spaced ? "\\s+" : "\\s*";
  /** Before something: a word needs its space, a sign or an elision ("all'") none. */
  const before = (words: string) =>
    `(?:${longest(of(words)).map((x) => (/[\p{L}\p{N}]$/u.test(x) && spaced ? `${esc(x)}\\s+` : `${esc(x)}\\s*`)).join("|")})`;
  /** Cases a name takes on at its end, where the language has them. */
  const ending = { ko: "(?:에는|에|은|까지|마다)?", tr: "(?:'?(?:y?[ae]|[dt][ae]n?|y?[iu]|n?[iu]n|ki|l[iu]k))?(?:\\s+gun(?:u|leri)?)?", ru: "[аыуеию]?", uk: "[аиуеії]?", pl: "[aeoiy]?", en: "s?", fr: "s?", es: "s?" }[lang as string] ?? "";
  /** A weekday in the forms a sentence bends it into: "в среду", "по средам", "щопонеділка", "w piątki". */
  const form = (name: string): string => {
    const n = esc(name);
    if (lang === "ru") return `${n.replace(/[аяе]$/, "")}(?:[аяуюеыи]|ам|ям)?`;
    if (lang === "uk") return `${n.replace(/ок$/, "о?к").replace(/[ая]$/, "")}(?:[аяуюіи]|[ая][мх]|га)?`;
    if (lang === "pl") return `${n.replace(/ek$/, "e?k").replace(/a$/, "")}[aeyiu]?`;
    if (lang === "pt-BR") return `${n}s?`;
    return n + ending;
  };
  const parts = DAY_PARTS[lang];
  const listed = (words: string | undefined) => (words?.split("|") ?? []).map((x): [string, Part] => [f(x.slice(x.indexOf(" "))), x.split(" ")[0] as Part]);
  const dayParts: Reader["dayParts"] = new Map();
  for (const [words, day] of [[parts.every, null], [parts.today, 0], [parts.tomorrow, 1]] as const) for (const [x, part] of listed(words)) dayParts.set(x, { part, day });
  const behind = new Map(listed(parts.behind));
  const byLength = (list: [string, number][]) => list.sort((a, b) => b[0].length - a[0].length);
  const forms = byLength([...days]).map(([name, i]): [string, number] => [form(name), i]);
  const shortForms = byLength([...shortDays]).map(([name, i]): [string, number] => [`${esc(name)}\\.?`, i]);
  const day = `(${forms.map(([x]) => x).join("|")})`;
  /** After "every", a short name is one, however short: "jeden Mo". But 毎日 is every day. */
  const anyDay = `(${[...forms, ...(dense(lang) ? [] : shortForms)].map(([x]) => x).join("|")})`;
  /** Nothing of the word may be left; but a part of the day may hang on it: "vrijdagmiddag". */
  const ends = behind.size ? `(?:${right}|(?=${any(behind.keys())}${right}))` : right;
  const dayEnd = lang === "ko" ? "" : `${extra.coming ? `(?:\\s+${any(of(extra.coming))})?` : ""}${ends}`;
  const dayOf = (name: string) => [...forms, ...shortForms].find(([x]) => new RegExp(`^(?:${x})$`, "u").test(name))?.[1] ?? 0;
  const and = spaced && lang !== "ko" ? `(?:\\s*,\\s*(?:${any(of(w.and))}\\s+)?|\\s+${any(of(w.and))}\\s+)`
    // "매주 월요일 목요일" needs no word between them.
    : `\\s*(?:${any(of(w.and))}|,)${lang === "ko" ? "?" : ""}\\s*`;
  /** A weekday that is every one of them by its ending: "Mondays", "montags", "pazartesileri". */
  const often = { en: "s", de: "s", tr: "l[ae]ri", ko: "마다" }[lang as string];
  /** … or by the word before it, with its own plural: "los lunes", "w piątki", "às segundas". */
  const each = { es: (n: string) => `${n}s?`, pl: (n: string) => (/ek$/.test(n) ? n.replace(/ek$/, "ki") : n === "niedziela" ? "niedziele" : n.replace(/a$/, "y")), "pt-BR": (n: string) => `${n}s` }[lang as string];
  const nextWeek = any([...[...near].filter(([, n]) => n === 7).map(([x]) => x), ...(extra.nextWeek ? of(extra.nextWeek) : [])]);
  const small = spaced ? "\\s+(?:\\p{L}{1,5}\\s+)?" : "\\s*の?\\s*";
  const unit = any(units.keys());
  const said = LENGTH_WORDS[lang];
  const numbers = new Map<string, number>();
  for (const [i, words] of (said.numbers?.split(" ") ?? []).entries()) for (const word of words.split("|")) numbers.set(f(word.replace(/_/g, " ")), COUNTED[i]);
  const named = new Map((said.named?.split("|") ?? []).map((x): [string, number] => [f(x.slice(x.indexOf(" "))), parseInt(x, 10)]));
  /** "20", "zwei ", "二十", "3个": what counts the unit that follows. */
  const number = [
    `\\d+(?:[.,]\\d+)?${lang.startsWith("zh") ? "\\s*[个個]?" : ""}`,
    ...(numbers.size ? [`${any(numbers.keys())}${lang === "ko" ? "" : "(?=\\s)"}`] : []),
    ...(dense(lang) ? [`${HAN}{1,3}[个個]?`] : []),
  ].join("|");
  const count = (text: string) => numbers.get(text.replace(/\s+/g, " ")) ?? han(text.replace(/\s*[个個]$/, ""));
  const space = syllables(lang) ? "\\s*" : "\\s+";
  const halfOf = /^(ru|uk)$/.test(lang) ? `${any(of(w.half))}\\s*` : before(w.half);
  /**
   * So long: "20 min", "1 saat 15 dk", "two and a half hours", "полчаса". `led`: a word beside it says
   * that it is a span; then "an hour" is one, too, and the unit may be bent ("через минуту", "in 3 Tagen").
   */
  const length = (led: boolean) => {
    const counts = `(?<n>${number})\\s*${said.halfBefore ? `(?<b>${any(of(said.halfBefore))}\\s*)?` : ""}|(?<h>${halfOf})`;
    const [long, short] = [[...units.keys()].filter((x) => x.length > 2 || syllables(lang)), [...units.keys()].filter((x) => x.length <= 2 && !syllables(lang))];
    // "in 3 h", but no "ч" with half a "чай" behind it.
    const measured = led && !syllables(lang) ? `(?<u>${any(long)}|${any(short)}(?!\\p{L}))\\p{L}{0,3}` : `(?<u>${unit})`;
    const andHalf = said.halfAfter ? `${space}(?<a>${any(of(said.halfAfter))})${right}` : "";
    // "через час": Slavic languages leave the "one" out.
    const some = led ? `(?:${counts}|${before(w.one)})${/^(ru|uk|pl)$/.test(lang) ? "?" : ""}`
      // "An hour" may be anything; "an hour and a half" is so long.
      : `(?:${counts}${andHalf ? `|${before(w.one)}(?=${unit}${andHalf.replace("?<a>", "?:")})` : ""})`;
    const rest = `(?:\\s*(?:\\p{L}{1,3}\\s+)?(?<n2>${number})\\s*(?<u2>${unit}))?`;
    return `(?:(?<w>${any(named.keys())})|${some}${measured}${andHalf && `(?:${andHalf})?`}${rest})`;
  };
  const few = `\\d{1,2}|${numbers.size ? `${any(numbers.keys())}${lang === "ko" ? "" : "(?=\\s)"}` : `${HAN}{1,3}[个個]?`}`;
  const from = any(of(w.from));
  /** "three", where a figure may stand for the hour. */
  const hourWord = `${any([...numbers].filter(([, n]) => n <= 12).map(([x]) => x))}${lang === "ko" ? "" : "(?=['\\s\\p{L}]|$)"}`;
  const clockWord = any(of(w.oclock).filter((x) => !/[[?]/.test(x)));
  /** "a las 3 y media", "saat 3 buçukta", "3時半". */
  const half = `(?<half>${any(of(["半", "반", lang === "tr" ? said.halfBefore : said.halfAfter].filter(Boolean).join("|")))})`;
  const re = (source: string) => new RegExp(source, "gu");
  const second = extra.other?.split("|") ?? [];
  const others = new Map(second.filter((x) => !x.includes("#")).map((x): [string, Unit] => [f(x.slice(x.indexOf(" "))), x.split(" ")[0] as Unit]));
  // "Every second Friday of the month" is another thing.
  const ofMonth = spaced ? `(?!\\s+(?:\\p{L}{1,3}\\s+){0,2}${any([...units].filter(([, to]) => to === "month").map(([x]) => x))})` : "";
  /**
   * "Haftada bir" is once a week, "haftada bir gün" one day of it. But "günde bir bardak su" is a glass of water
   * each day, and "bir" stays with the glass.
   */
  const glass = `(?:bir|1)\\s+(?:${any(of(extra.measures ?? ""))}|${any(numbers.keys())})(?!\\p{L})`;
  const bir = `[dt][ae]\\s+(?!${glass})(?:bir|1)(?:\\s+(?:kez|kere|defa|gun))?`;
  /** Once in so many of them: "3 günde bir", "2週間ごと", "2주마다", "dua minggu sekali". */
  const onceIn = { tr: `(?:${bir}|[dt][ae](?=\\s+${glass}))`, id: "\\s+sekali", vi: "\\s+(?:mot|1)\\s+lan", ja: "(?:ごとに?|に[一1][回度])", ko: "(?:\\s*마다|에\\s*(?:한|1)\\s*[번회])", "zh-Hans": "\\s*[一1]次", "zh-Hant": "\\s*[一1]次" }[lang as string];
  /** "Once a week" is "1x a week" as well. */
  const [once, ...figures] = extra.once ? of(extra.once) : [];
  const figured = (words: string) => of(words).flatMap((x) => [x, ...(once && x.includes(once) ? figures.map((figure) => x.replace(once, figure)) : [])]).join("|");
  const word = (words: string) => `${any(of(words))}${right}`;
  const made: Reader = {
    spaced, days, shortDays, dayOf, months, near, nextMonth, units, words: w, unit, count, named,
    others, dayParts, behind,
    clockish: new Set(of(w.oclock)),
    re: {
      // 每周一次 is once a week, and no Monday.
      everyDay: re(`(?:${before(w.every)}${lang === "uk" ? "|що" : ""})${anyDay}${dayEnd}${lang.startsWith("zh") ? "(?!次)" : ""}`),
      otherDay: re(`(?:${longest(second.filter((x) => x.includes("#")).map(f)).map((x) => esc(x).replace(/#/g, anyDay)).join("|") || "(?!)"})${dayEnd}${ofMonth}`),
      otherUnit: re(`(${any(others.keys())})${{ ja: "[にでの]?", ko: "(?:으?로|마다)?", "zh-Hans": "的?", "zh-Hant": "的?" }[lang as string] ?? ""}${right}`),
      moreDays: re(`^${and}(?:${before(w.every)}${lang === "uk" ? "|що" : ""})?${anyDay}${dayEnd}`),
      monthDay: re(`(?:${MONTH_DAY[lang].replace(/ /g, dense(lang) || lang === "ko" ? "\\s*" : "\\s+").replace("#", "(\\d{1,2})")})(?![\\d:]|\\.\\d)${lang === "ko" ? "" : right}`),
      onDays: re(
        often ? `(${any(days.keys())})${often}(?:\\s+gun(?:u|leri))?${dayEnd}(?!-)`
        : each && extra.onEach ? `${before(extra.onEach)}(${[...days.keys()].map((n) => each(esc(n))).join("|")})${right}`
        : "(?!)",
      ),
      // Where nothing parts the words, the week comes first: 周五下午 is no "下" week.
      nextDay: re(`(?:${nextWeek}${small}${day}${dayEnd}${dense(lang) ? "" : `|${day}${small}${nextWeek}${right}`})`),
      dayPart: re(`(${any(dayParts.keys())})${lang === "ko" ? "(?:에)?" : ""}${right}`),
      behind: re(`^\\s?(${any(behind.keys())})${right}`),
      afterDay: re(`(?:${day}|${any(near.keys())})\\s?$`),
      // "T6", "Fr", "pt": too short to be a day by themselves, but beside a time they are one.
      ownShort: re(`(${any([...shortDays.keys()].filter((name) => name.length <= 2))})\\.?${right}`),
      workdays: re(word(w.workdays)),
      single: re(`(?:${[w.daily, w.weekly, w.monthly, w.yearly].map((words) => `(${any(of(figured(words)))})`).join("|")})${right}`),
      // "every 2 weeks", "her iki haftada bir", "una vez cada dos semanas"; the other way round "3 günde bir", "2週間ごと", "3일마다".
      everyUnit: re(`(?:${extra.once ? `(?:${before(extra.once)})?` : ""}${before(figured(w.every))}(${few}${lang === "en" ? "|(?:other|couple\\s+of)(?=\\s)" : ""})?\\s*(${unit})${lang === "tr" ? `(?:${bir}|[dt][ae])?` : onceIn ? `(?:${onceIn})?` : ""}|${lang === "tr" ? `(?:(${few})\\s*)?` : `(${few})\\s*`}(${unit})${onceIn ?? "(?!)"})${right}`),
      spanFrom: re(`${length(true)}\\s*(?:'?\\p{L}{0,3}\\s+)?${from}${right}`),
      fromSpan: re(`${from}${gap}${length(true)}${right}`),
      bare: re(`${length(false)}${right}`),
      near: re(`(${any(near.keys())})${{ tr: "(?:'?(?:y?a|ki|dan))?", ko: "(?:에는|에|까지|부터)?" }[lang as string] ?? ""}${ends}`),
      nextMonth: re(`${any(nextMonth)}${right}`),
      day: re(`${day}${dayEnd}`),
      shortDay: re(`(${any([...shortDays.keys()].filter((name) => name.length > 2 || /^(ru|uk)$/.test(lang)))})\\.?${right}`),
      date: syllables(lang) ? /(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일号號]/gu : re(
        `(?:(\\d{1,2})(?:\\.|er|º|ª|-?(?:st|nd|rd|th))?\\s*(?:de\\s+|of\\s+)?(${any(months.keys())})|(${any(months.keys())})\\s+(\\d{1,2})(?:st|nd|rd|th)?)\\.?${lang === "tr" ? "(?:'?(?:y?[ae]|[dt][ae]n?))?(?:\\s+gunu)?" : ""}(?:,?\\s*(?:de\\s+)?(\\d{4}))?${right}`,
      ),
      tonight: re(word(w.tonight)),
      part: re(`(?:${(Object.keys(PARTS) as Part[]).map((p) => `(${any(of(w[p]))})`).join("|")})${lang === "ko" ? "(?:에는|에|부터)?" : ""}${right}`),
      // The number of an hour, and what says that it is one.
      oclock: re(`(?<h>\\d{1,2}|${dense(lang) ? `${HAN}{1,3}` : hourWord})(?:[:.](?<m>\\d{2}))?\\s*${clockWord}(?![間간])(?:\\s*(?<m2>\\d{2})(?:\\s*[分분])?(?!\\d)|\\s*${half})?${lang === "ko" ? "(?:에|까지|부터)?" : ""}${right}`),
      clockWord: re(`^\\s*${clockWord}${right}`),
      led: new RegExp(`(?:^|[^\\p{L}\\p{N}])${before(w.at)}$`, "u"),
      // Only where "once a week" begins with the week: "3 haftada bir kez", "hai tuần một lần", "2日に1回".
      counted: /^(tr|vi|ja|ko)$/.test(lang) ? new RegExp(`(?:^|[^${spaced ? "\\p{L}" : ""}\\p{N}:.])(?:${few})\\s*$`, "u") : /(?!)/,
      halfHour: re(extra.halfHour ? `(?:${before(w.at)})?${before(extra.halfHour.slice(2))}(\\d{1,2}|${hourWord})(?!\\s*${unit}${right}|[\\d:.%/])${right}` : "(?!)"),
      at: re(`${before(w.at)}(?<h>\\d{1,2}${/^(tr|es|id)$/.test(lang) ? `|${hourWord}` : ""})(?:[:.](?<m>\\d{2})|\\s+${half})?(?![\\d:%/]|\\s*(?:${unit})${right})(?:'?[dt][ae]|'y?[ae])?${right}`),
      suffix: re(lang === "tr" ? `(?<h>\\d{1,2})(?:[:.](?<m>\\d{2})|\\s+${half})?'?(?:[dt][ae]n?|y?[ae])${right}` : "(?!)"),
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
      const from = lead ? ahead.length - lead[1].length : 0;
      if (lead && !gone[from]) {
        gone.fill(true, from, ahead.length);
        start = from;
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

/** English is typed in every language, but only these words of it are surely meant so. */
const ENGLISH = /\b(?:today|tonight|tomorrow|every|daily|weekdays|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|in \d+ (?:min|hour|day|week))/i;

/** What `line` says of when, or null when it says nothing of it. */
export function readWhen(line: string, now: Date, lang: Lang): When | null {
  return (lang !== "en" && ENGLISH.test(line) ? readIn(line, now, "en") : null) ?? readIn(line, now, lang);
}

function readIn(line: string, now: Date, lang: Lang): When | null {
  const text = line.replace(/\s/g, " ");
  const folded = fold(text, lang);
  const r = reader(lang);
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);
  /** The first match that lies in what nobody has taken yet, and passes. */
  const find = (re: RegExp, ok: (m: RegExpExecArray) => boolean = () => true, notAfter: RegExp | null = r.spaced ? LETTER : null): RegExpExecArray | null => {
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      // In the middle of a word or a number: on from the next sign.
      if (!m[0] || (m.index && notAfter?.test(folded[m.index - 1]))) re.lastIndex = m.index + (folded.codePointAt(m.index)! > 0xffff ? 2 : 1);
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
  let part: Part | null = null;
  const { dayOf } = r;
  const small = r.words.loose.split("|").concat(r.words.at.split("|")).map((x) => fold(x, lang).trim()).filter(Boolean).sort((a, b) => b.length - a.length);
  const signs = small.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")).join("|");
  const between = new RegExp(`^[\\s,]*(?:(?:${signs})[\\s,]*)*$`, "u");
  /** It stands next to something that was read, with no more than small words between. */
  const beside = (m: RegExpExecArray) => {
    const end = m.index + m[0].length;
    return taken.some(([a, b]) => (b <= m.index ? between.test(folded.slice(b, m.index)) : between.test(folded.slice(end, a))));
  };

  // ── What comes again ──
  let repeat: Repeat | null = null;
  /** "… and Thursday": the days that hang on the one just read, and no other in the line. */
  const more = (on: number[]): number[] => {
    for (;;) {
      const [, end] = taken[taken.length - 1];
      r.re.moreDays.lastIndex = 0;
      const next = r.re.moreDays.exec(folded.slice(end));
      if (!next) return [...new Set(on)].sort((a, b) => a - b);
      on.push(dayOf(next[1]));
      taken.push([end, end + next[0].length]);
    }
  };
  const today = noonOf(now);
  /** The next 15th; the next 31st is not in February. */
  const nextOn = (day: number): Date => {
    for (let ahead = day < now.getDate() ? 1 : 0; ; ahead++) {
      const at = new Date(now.getFullYear(), now.getMonth() + ahead, day, 12);
      if (at.getDate() === day) return at;
    }
  };
  const inMonth = (x: RegExpExecArray) => Number(x[2]) >= 1 && Number(x[2]) <= 31;
  /** "The weekly report" and "haftalık raporu hazırla" name a thing; "weekly report" is one that comes again. */
  const describes = (x: RegExpExecArray) => {
    // "Hai tuần một lần" is once in two weeks, "3 haftalık" is three weeks long.
    if (r.re.counted.test(folded.slice(0, x.index))) return true;
    if (lang === "en") return /(?:^|[^\p{L}])(?:the|my|our|your|this|a)\s+$/u.test(folded.slice(0, x.index));
    const then = lang === "tr" && /l[iu]k$/.test(x[0]) ? /^\s+\p{L}+[iu]\s+(\p{L}+)/u.exec(folded.slice(x.index + x[0].length)) : null;
    return !!then && !r.days.has(then[1]);
  };
  /** Every so many days, weeks, months or years. */
  const every = (): Repeat | null => {
    const other = find(r.re.otherUnit);
    if (other) {
      take(other);
      return { every: r.others.get(other[1].replace(/\s+/g, " ")) as Every, n: 2 };
    }
    const m = find(r.re.everyUnit, (x) => ["day", "week", "month", "year"].includes(r.units.get(x[2] ?? x[4]) ?? "")
      // A number it doesn't know, "100 günde bir", makes it no "günde bir".
      && (!!(x[2] ?? x[3]) || !/\d\s*$/.test(folded.slice(0, x.index)) && !r.re.counted.test(folded.slice(0, x.index))));
    if (!m) return null;
    take(m);
    return { every: r.units.get(m[2] ?? m[4]) as Every, n: /^(?:other|couple)/.test(m[1] ?? "") ? 2 : Math.max(1, r.count(m[1] ?? m[3] ?? "1")) };
  };
  const dayPart = (x: RegExpExecArray) => r.dayParts.get(x[1].replace(/\s+/g, " "));
  /** "Monday to Friday" is every week with a time beside it; a holiday from Monday to Friday is not. */
  const isRange = (x: RegExpExecArray) => {
    r.re.day.lastIndex = 0;
    return r.re.day.test(x[0]);
  };
  let date: Date | null = null;
  // Before "todo dia", which is every day: "todo dia 10" is the tenth of every month.
  let m = find(r.re.monthDay, (x) => !!x[1] && inMonth(x));
  if (m) {
    repeat = { every: "month", n: 1 };
    date = nextOn(Number(m[2]));
    take(m);
  } else if ((m = find(r.re.otherDay))) {
    take(m);
    repeat = { every: "week", n: 2, on: more([dayOf(m.slice(1).find(Boolean) ?? "")]) };
  } else if ((m = find(r.re.everyDay) ?? find(r.re.onDays))) {
    take(m);
    repeat = { every: "week", n: 1, on: more([dayOf(m[1])]) };
    // "alle zwei Wochen freitags", "каждые две недели по пятницам"
    const weeks = every();
    if (weeks?.every === "week") repeat.n = weeks.n;
  } else if ((m = find(r.re.dayPart, (x) => dayPart(x)?.day === null))) {
    repeat = { every: "day", n: 1 };
    part = dayPart(m)!.part;
    take(m);
  } else if ((m = find(r.re.workdays, (x) => !isRange(x) || /\d/.test(folded.slice(0, x.index) + folded.slice(x.index + x[0].length))))) {
    repeat = { every: "week", n: 1, on: [1, 2, 3, 4, 5] };
    take(m);
  } else if ((m = find(r.re.single, (x) => !describes(x)))) {
    repeat = { every: m[1] ? "day" : m[2] ? "week" : m[3] ? "month" : "year", n: 1 };
    take(m);
  } else repeat = every();
  // "every 2 weeks on Monday", "weekly on Tuesday"
  const weekday = () => {
    if (repeat?.every !== "week" || repeat.on) return;
    const day = find(r.re.day, (x) => beside(x) || atEdge(x));
    if (!day) return;
    take(day);
    repeat.on = more([dayOf(day[1])]);
  };
  weekday();
  /** "Freitag|nachmittag", "Montag Morgen": the part of the day that hangs on the day just read. */
  const partBehind = () => {
    if (!r.behind.size || !taken.length) return;
    const [, end] = taken[taken.length - 1];
    r.re.behind.lastIndex = 0;
    const m = r.re.behind.exec(folded.slice(end));
    if (!m || !free(end, end + m[0].length)) return;
    part ??= r.behind.get(m[1]) ?? null;
    taken.push([end, end + m[0].length]);
  };
  if (repeat?.on) partBehind();
  /** So many of `taken` say how often, and those from `again` on; between them they name a day, and later a time (`said`). */
  const often = taken.length;
  let again = Infinity;

  // ── A span counted from now ──
  let from: number | null = null;
  let days = 0;
  let monthsAhead = 0;
  const add = (n: number, unit: Unit | undefined) => {
    if (unit === "second") from = (from ?? 0) + n * SECOND;
    else if (unit === "minute") from = (from ?? 0) + n * MINUTE;
    else if (unit === "hour") from = (from ?? 0) + n * HOUR;
    else if (unit === "day") days += Math.round(n);
    else if (unit === "week") days += Math.round(n * 7);
    else if (unit === "month") monthsAhead += Math.round(n);
    else if (unit === "year") monthsAhead += Math.round(n * 12);
  };
  const addLength = ({ groups: g = {} }: RegExpExecArray) => {
    if (g.w) return add(r.named.get(g.w.replace(/\s+/g, " ")) ?? 0, "minute");
    add((g.n ? r.count(g.n) : g.h ? 0.5 : 1) + (g.b || g.a ? 0.5 : 0), r.units.get(g.u));
    if (g.n2) add(r.count(g.n2), r.units.get(g.u2));
  };
  if (!repeat && (m = find(r.re.nextDay))) {
    // Monday to Sunday, everywhere: "next Friday" is the one of the week after this.
    date = noonOf(now, ((dayOf(m[1] ?? m[2]) + 6) % 7) - ((now.getDay() + 6) % 7) + 7);
    take(m);
  }
  // Vietnamese "sáu mươi phút" is sixty minutes, "sau mười phút" in ten: only the marks tell. "15 giờ thứ Sáu" is
  // three o'clock on Friday, and what stands behind "lúc" is an hour, never so many of them.
  const six = (x: RegExpExecArray) => lang === "vi" && /^sáu/i.test(text.slice(x.index));
  const friday = (x: RegExpExecArray) => lang === "vi" && (/sáu$/i.test(text.slice(0, x.index + x[0].length)) || /thu sau$/.test(x[0]));
  const isHour = (x: RegExpExecArray) => r.clockish.has(x.groups?.u ?? "") && r.re.led.test(folded.slice(0, x.index));
  const span = repeat || date ? null : find(r.re.fromSpan, (x) => !six(x)) ?? find(r.re.spanFrom, (x) => !friday(x) && !isHour(x));
  if (span) {
    addLength(span);
    take(span);
  }

  // ── A day ──
  if (days || monthsAhead) date = monthsAhead ? new Date(now.getFullYear(), now.getMonth() + monthsAhead, now.getDate() + days, 12) : noonOf(now, days);
  /** With a repeat, the day it begins on: "her yıl 5 Mayıs". */
  const begins = !!repeat && !repeat.on;
  /** "Mañana" in "por la mañana" and "Morgen" in "Montag Morgen" are the morning; "Mai" in "gọi Mai" is somebody. */
  const isDay = (x: RegExpExecArray) => {
    r.re.part.lastIndex = r.re.afterDay.lastIndex = 0;
    if ([...folded.matchAll(r.re.part)].some((p) => p.index <= x.index && p.index + p[0].length >= x.index + x[0].length)) return false;
    if (r.behind.has(x[1]) && r.re.afterDay.test(folded.slice(0, x.index))) return false;
    return !(lang === "vi" && x[1] === "mai" && x.index && /^M/.test(text.slice(x.index)));
  };
  if ((!repeat || begins) && !span && !date) {
    if (!begins && (m = find(r.re.dayPart, (x) => dayPart(x)?.day != null))) {
      const { part: its, day } = dayPart(m)!;
      date = noonOf(now, day!);
      part = its;
      take(m);
    } else if (!begins && (m = find(r.re.tonight))) {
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
    } else if ((m = find(/(\d{4})-(\d{2})-(\d{2})(?!\d)/gu, undefined, PART_OF_A_NUMBER)) || (m = find(/(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2})|\.)(?![\d/])/gu, undefined, PART_OF_A_NUMBER)) || (m = find(/(\d{1,2})\/(\d{1,2})(?![\d/])/gu, undefined, PART_OF_A_NUMBER))) {
      const iso = m[1].length === 4;
      const first = monthFirst(lang);
      const [a, b] = iso ? [Number(m[3]), Number(m[2])] : first ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
      const year = iso ? Number(m[1]) : m[3] ? Number(m[3]) + (m[3].length === 2 ? 2000 : 0) : now.getFullYear();
      let at = new Date(year, b - 1, a, 12);
      if (!iso && !m[3] && at < noonOf(now)) at = new Date(year + 1, b - 1, a, 12);
      // "1.2.13" is a version, not a day long gone.
      if (at.getMonth() === b - 1 && at.getDate() === a && at >= today) {
        date = at;
        take(m);
      }
    } else if ((!repeat || repeat.every === "month") && (m = find(r.re.monthDay, inMonth))) {
      date = nextOn(Number(m[2]));
      take(m);
    } else if ((m = find(r.re.near, (x) => isDay(x) && (!begins || beside(x))))) {
      date = noonOf(now, r.near.get(m[1].replace(/\s+/g, " ")) ?? 0);
      take(m);
      partBehind();
    } else if (!begins && (m = find(r.re.nextMonth))) {
      date = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12);
      take(m);
    } else if (!begins && ((m = find(r.re.day)) || (m = find(r.re.shortDay, atEdge)))) {
      const ahead = (dayOf(m[1]) - now.getDay() + 7) % 7;
      date = noonOf(now, ahead);
      take(m);
      partBehind();
    }
  }

  // ── A time ──
  const daily = taken.length;
  /** The one short name of a day that is only read beside a time. */
  let late = -1;
  let time: [number, number] | null = null;
  /** It was said which half of the day is meant, or it can only be one. */
  let sure = false;
  const set = (h: number, min: number, isSure: boolean) => {
    if (h > 24 || min > 59 || (h === 24 && min)) return false;
    time = [h % 24, min];
    sure = isSure || h > 12 || h === 0;
    return true;
  };
  /** Whether it says an hour. "一点" is "a bit": one sign alone is an hour only after a part of the day, or with a half. */
  const hourly = (x: RegExpExecArray) => {
    const { h = "", half } = x.groups ?? {};
    if (/^\d/.test(h)) return true;
    // "À trois heures" is a time of day, "trois heures" three hours: where one word says both.
    if (/^(fr|nl|pt-BR|ru|uk)$/.test(lang)) return r.re.led.test(folded.slice(0, x.index));
    if (!dense(lang) || h.length > 1 || half) return true;
    r.re.part.lastIndex = 0;
    return [...folded.slice(0, x.index).matchAll(r.re.part)].some((p) => p.index + p[0].length === x.index);
  };
  if (from == null) {
    const clock = find(/(\d{1,2}):(\d{2})(?:\s*([ap])\.?\s?m\.?(?!\p{L}))?(?![\d:])(?:'?[dt][ae]n?(?!\p{L})|'y?[ae](?!\p{L}))?/gu, undefined, /[\d.,:]/);
    const twelve = clock ? null : find(/(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s?m\.?(?!\p{L})/gu, undefined, /[\p{L}\d.,:]/u);
    const said = clock ?? twelve;
    if (said) {
      const [h, min] = [Number(said[1]), Number(said[2] ?? 0)];
      // "9:05" is a time of the morning; "3:30" hardly anybody's of the night, unless it is written "03:30".
      if (said[3] ? h >= 1 && h <= 12 && set((h % 12) + (said[3] === "p" ? 12 : 0), min, true) : set(h, min, h >= DAWN || said[1][0] === "0")) take(said);
    } else if ((m = find(r.re.halfHour))) {
      // "half past 3"; but "halb 4" is on the way to it.
      const hour = r.count(m[1]) - Number(MORE_WORDS[lang]?.halfHour?.[0]);
      if (set(hour || 12, 30, false)) take(m);
    } else if ((m = find(r.re.oclock, hourly)) || (m = find(r.re.suffix, (x) => Number(x[1]) <= 24)) || (m = find(r.re.at, (x) => r.count(x[1]) <= 24)) || (m = find(/^\s*(?<h>\d{1,2})\.(?<m>\d{2})(?=\s)/gu))) {
      const { h = "", m: min, m2, half } = m.groups ?? {};
      if (set(r.count(h), Number(min ?? m2 ?? (half ? 30 : 0)), false)) take(m);
    }
    // "9:30 Uhr"
    if (said && time) {
      const [, end] = taken[taken.length - 1];
      r.re.clockWord.lastIndex = 0;
      const word = r.re.clockWord.exec(folded.slice(end));
      if (word) taken.push([end, end + word[0].length]);
    }
    // "every Monday 9 stand-up": nothing else stands there so barely.
    if (!time && repeat?.on) {
      const [, end] = taken[taken.length - 1];
      const plain = /^\s+(\d{1,2})(?=\s+\p{L})/u.exec(folded.slice(end));
      if (plain && Number(plain[1]) >= DAWN && Number(plain[1]) < 24 && !new RegExp(`^\\s*${r.unit}(?!\\p{L})`, "u").test(folded.slice(end + plain[0].length)) && set(Number(plain[1]), 0, true)) taken.push([end, end + plain[0].length]);
    }
    // "Fri 9:00": beside a time a short name is one. German writes its two letters large: "so 9:30" is no Sunday.
    const near2 = (x: RegExpExecArray) => beside(x) && (lang !== "de" || /^\p{Lu}/u.test(text.slice(x.index)));
    if (time && !date && !repeat && !span && (m = find(r.re.shortDay, atEdge) ?? find(r.re.ownShort, near2))) {
      date = noonOf(now, (dayOf(m[1]) - now.getDay() + 7) % 7);
      take(m);
      late = taken.length - 1;
    }
    // "tomorrow evening", "akşam 8'de"; an evening dress and a 朝会 at nine are none.
    const daypart = (x: RegExpExecArray) => beside(x) && (r.spaced || !time || !/^\s*\p{L}/u.test(folded.slice(x.index + x[0].length)) || taken.some(([a]) => a === x.index + x[0].length));
    if ((time || date || repeat) && (m = find(r.re.part, daypart))) {
      part ??= (Object.keys(PARTS) as Part[])[m.slice(1).findIndex(Boolean)];
      take(m);
    }
    // "Monday 9:00 weekly review": the time stood between them.
    const before = taken.length;
    weekday();
    if (taken.length > before) again = before;
  }

  // "30 min" and nothing else about when: that long from now, where it stands at either end.
  if (!span && !date && !repeat && !time && !part) {
    const short = ({ groups: g = {} }: RegExpExecArray) => !!g.w || (!(g.n && /\d/.test(g.n) && r.clockish.has(g.u)) && ["second", "minute", "hour"].includes(r.units.get(g.u) ?? ""));
    const bare = find(r.re.bare, (x) => atEdge(x) && short(x));
    if (bare) {
      addLength(bare);
      take(bare);
    }
  }

  if (!taken.length) return null;
  const loose = r.spaced
    ? [new RegExp(`(?:^|[^\\p{L}\\p{N}])(${signs})$`, "u"), /^(tr|ko|vi|id)$/.test(lang) ? new RegExp(`^\\s*(?:${signs})(?![\\p{L}\\p{N}])(?=\\s|$)`, "u") : /(?!)/u]
    : [/(?!)/u, new RegExp(`^(?:${signs})`, "u")];
  const about = besides(text, folded, taken, loose);
  const kind = (i: number): Said["kind"] => (i < often || i >= again ? "repeat" : i === late || (i < daily && from == null) ? "day" : "time");
  const said = taken.map(([a, b], i): Said => ({ kind: kind(i), from: a, to: b }));

  // ── Put together ──
  if (from != null && from > 0 && from <= LONGEST && !days && !monthsAhead) {
    const at = new Date(now.getTime() + from);
    return { date: key(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, from, repeat: null, text: about, said };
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
  // "every month, 1 January": that is the day it begins on.
  else if (repeat && past && key(date) === key(today)) {
    const [m, y] = [repeat.every === "month" ? repeat.n : 0, repeat.every === "year" ? repeat.n : 0];
    date = m && date.getDate() > 28 ? nextOnAfter(date) : new Date(date.getFullYear() + y, date.getMonth() + m, date.getDate() + (repeat.every === "week" ? 7 * repeat.n : repeat.every === "day" ? 1 : 0), 12);
  }
  // A weekday that is today, with its time gone by, is the one in a week.
  else if (key(date) === key(today) && past && r.days.size && !find(/(?!)/gu)) {
    const named = taken.some(([a, b]) => [...r.days.keys()].some((name) => folded.slice(a, b).startsWith(name.slice(0, 3))));
    if (named) date = noonOf(now, 7);
  }
  return { date: key(date), time: at ? `${pad(at[0])}:${pad(at[1])}` : null, from: null, repeat, text: about, said };
}

/** The same day of the next month that has it. */
function nextOnAfter(day: Date): Date {
  for (let ahead = 1; ; ahead++) {
    const at = new Date(day.getFullYear(), day.getMonth() + ahead, day.getDate(), 12);
    if (at.getDate() === day.getDate()) return at;
  }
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
