// Reads when from a line as somebody types it: "tomorrow 3pm call the bank", "her pazartesi
// 9:30 ekip toplantısı", "tea in 10 min", "明日の15時 歯医者". What is left is what it is about.
//
// Days, months, spans and "tomorrow" are asked of Intl, which every web view brings in every
// language; `when-words.ts` has the few small words Intl doesn't know. Nothing is sent anywhere,
// and nothing is final: whoever typed it sees what was understood before it counts.

import type { Lang } from "../i18n/core";
import { COUNTED, DAY_PARTS, LENGTH_WORDS, MONTH_DAY, MORE_WORDS, TIME_WORDS, WAKES, type TimeWords } from "./when-words";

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
  /** Further times of the day, with the first day each falls on: "9 ve 21'de". */
  also?: { date: string; time: string }[];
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
/** A timer runs for a week at most (`LONGEST` in src-tauri/src/timers.rs); what is further off is a note, with its day and time. */
const LONGEST = 7 * DAY;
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
/** "5号电池", "5号线", "5号楼" are a battery, a metro line and a house; "5号电费" and "5号线上会议" are on the fifth. */
const NO_DAY = "|电池|電池|[线線楼樓](?![上下])|[门門](?![诊診])";
const LETTER = /[\p{L}\p{N}]/u;
const PART_OF_A_NUMBER = /[\d.,/]/;
/** Behind a number with a dot: a price, a weight or a version, and no time of day. */
const AMOUNT = /^\s*(?:[$€£₺¥₩₽₴₫%元円圆圓원块塊版]|(?:tl|lira|euros?|eur|usd|dollars?|dolar|zl|pln|chf|reais|pesos?|руб\p{L}*|грн|kg|km|cm|mm|ml|gb|mb|tb|ghz|mhz|hz|l|lts|versions?|versiyon\p{L}*|surum\p{L}*)(?!\p{L})|ドル|ユーロ|ポンド|キロ|グラム|リットル|メートル|センチ|パーセント|달러|유로|킬로|그램|리터|미터|퍼센트|美元|[欧歐]元|港[币幣]|台[币幣]|公斤|公里|千克|厘米|毫米|毫升)/u;
/** And before one: "€ 12.50", "R$ 8.30". */
const PRICE = /(?:[$€£₺¥₩₽₴₫]|(?:^|[^\p{L}])(?:rp|eur|usd|chf))\s*$/u;
/** "Saat: 10.30", as an invitation has it. */
const LABEL = /(?:^|[^\p{L}])(?:time|saat|uhrzeit|hora|heure|ora|orario|tijd|godzina|godz|время|час|gio|jam|pukul|waktu|時間|時刻|时间|시간)\s*[:：]\s*$/u;
/** What has versions: whatever day it comes out, "Python 3.12" is no ten past three. */
const VERSIONED = /(?:^|[^\p{L}\p{N}])(?:v|ver|version|release|build|python|node(?:\.?js)?|deno|bun|npm|go|rust|java|kotlin|swift|ruby|php|perl|dart|flutter|react|angular|vue|django|rails|laravel|spring|typescript|tauri|electron|qt|gtk|gnome|kde|plasma|ubuntu|debian|fedora|mint|kernel|linux|macos|ios|android|windows|docker|kubernetes|k8s|terraform|postgres\w*|mysql|redis|nginx|git|gcc|clang|llvm|cmake|gradle|chrome|firefox|nobi)\s*$/u;
/** Behind a number, or two: it counts somebody. */
const PEOPLE = "(?:people|persons|guests|kids|kisi|misafir|personen|leute|gaste|personas|personnes|persone|pessoas|mensen|osoby?|gosci|человек|людей|осіб|nguoi|orang)";
const COUNTS_PEOPLE = new RegExp(`^\\s*${PEOPLE}(?!\\p{L})`, "u");
/** A number with a dot in it as a time has it, "10.30", and in some languages a date, "24.12"; no part of a longer one. */
const DOTTED = /(\d{1,2})\.(\d{2})(?!\d|[.,:]\d)/gu;
/** Where words stand between it and its day: "tren 10.32 yarın" is a time, but "öde 12.50" and "8.49" are prices, and "deploy 2.14" a version. */
const isSaid = (h: number, min: number) => min !== 50 && (min % 5 === 0 || (h >= DAWN && min % 10 !== 9));
/** A weekday and a date that say the same are one day, if it isn't longer than that until then. */
const SOON = 60;
/** These languages write a date so: "24.12". */
const DAY_DOTS = /^(tr|de|pl|ru|uk)$/;
/** And everywhere such a number is one where it can be no time, "party 26.12", or behind the word that leads to a day: "*on* 5.12", "*le* 5.12". */
const ON_DAY: Partial<Record<Lang, RegExp>> = Object.fromEntries(Object.entries({ en: "on", de: "am|vom", pl: "dnia", es: "el|del", fr: "le|du", id: "tanggal|tgl", it: "il|del", nl: "op", "pt-BR": "dia", vi: "ngay" }).map(([lang, words]) => [lang, new RegExp(`(?:^|[^\\p{L}])(?:${words})\\s+$`, "u")]));
/** What is paid has two places behind its dot, too: "paid 26.10 for the taxi". */
const PAID = /(?:^|[^\p{L}])(?:pay|paid|owes?|owed|costs?|price|spen[dt]|bought|pagar?|pague|debo|cuesta|precio|payer|paie|coute|prix|bayar|harga|pagare|pago|costa|prezzo|betaal|betalen|kost|prijs|custa|preco|gia|tra tien|ode(?!v)\p{L}*|fiyat\p{L}*|ucret\p{L}*|tutar\p{L}*|preis\p{L}*|kostet\p{L}*|\p{L}*zahl\p{L}*|cena|ceny|kosztuj\p{L}*|zaplac\p{L}*)(?!\p{L})/u;
/** What rings, beside a time: "alarm 7.15", "7.15 alarm"; and so does what wakes (`WAKES`). */
const ALARM = /(?:^|[^\p{L}])(?:alarm\p{L}*|будильник\p{L}*)(?!\p{L})|アラーム|알람|闹钟|鬧鐘/u;
/** What a length at the beginning leaves behind: "25 minutes *of* yoga", "30 minutos *de* siesta". */
const OF: Partial<Record<Lang, RegExp>> = { en: /^of\s+/i, es: /^de\s+/i, fr: /^(?:de\s+|d['’](?=\p{L}))/iu, it: /^di\s+/i, "pt-BR": /^de\s+/i };
/** "8.10 утра": of the morning is only a time, "8.10 утром" also a date. */
const OF_DAY = /^\s*(?:утра|дня|вечера|ночи|ранку|вечора|ночі)(?!\p{L})/u;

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

/** One of several times in a line: its hour, or only its part of the day. */
interface Clock {
  h: number | null;
  min: number;
  part: Part | null;
  /** Nobody has to guess which half of the day is meant. */
  sure: boolean;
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
  /** "Quarter past", "menos cuarto": so many minutes past the hour, or before it. */
  quarters: Map<string, number>;
  /** "Gün aşırı", "om de week": every second one of a unit. */
  others: Map<string, Unit>;
  /** "Jeden Morgen", "tối mai": a part of the day, and how far off its day is, or that it is every one. */
  dayParts: Map<string, { part: Part; day: number | null }>;
  /** "Akşama", "à midi": a part of the day that needs no day beside it. */
  alone: Map<string, Part>;
  /** What may stand right behind a day, glued to it or not: "Freitagnachmittag". */
  behind: Map<string, Part>;
  re: Record<
    "time" | "twelve" | "ofPart" | "bareHour" | "through" | "past" | "everyDay" | "otherDay" | "otherUnit" | "moreDays" | "monthDay" | "onDays" | "nextDay" | "workdays" | "dayPart" | "behind" | "afterDay" | "ownShort" | "dayRun" | "dayBefore" | "dayBehind" | "alone" | "range" | "dayMonth" | "itsName" | "itsNumber" | "quarter" | "times" | "clock" | "single" | "everyUnit" | "spanFrom" | "fromSpan" | "bare" | "length" | "near" | "nextMonth" | "day" | "shortDay" | "date" | "tonight" | "part" | "oclock" | "clockWord" | "led" | "counted" | "halfHour" | "at" | "suffix",
    RegExp
  >;
  words: TimeWords;
  /** What only leads to a day where no space parts the words: "这|周五". */
  led: RegExp;
  /** What hangs behind a day or a time: "cuma|için", "明日|の". */
  trail: RegExp;
  /** What leads to the first of two hours: "dalle 14 alle 15". */
  since: RegExp;
  /** What says of a day that something begins on it: before it ("starting"), or behind it ("itibaren"). */
  starts: [RegExp, RegExp];
  /** Words for a part of the day, as they stand with others: "sabah", "matin", "晚上". */
  partOf: Map<string, Part>;
  /** "Between" the hours of one span: before them, or behind them ("arası"). */
  between: [RegExp, RegExp];
  /** "Через 2-3 часа", "2-3 giờ nữa": what says before or behind a length that it is counted from now. */
  within: [RegExp, RegExp];
  /** "From … to": what stands before bare hours, and what between them. */
  span: [RegExp, RegExp];
  /** Before numbers that count pages or people's years, and no hours. */
  numbered: RegExp;
  /** Any unit of time. */
  unit: string;
  /** "Üçte *bir*", "beşte *biri*": a number that has a share of the one before it; and one that stands before another. */
  share: RegExp;
  tens: RegExp;
  /** Nothing but small words that only lead to a day or a time, and one of them right before it. */
  leads: RegExp;
  loose: RegExp;
  /** Between two numbers: up to the second one, "bis" (its first group), "and" (the second), or nothing at all; and that one follows. */
  joint: RegExp;
  runsOn: RegExp;
  /** What begins at an hour: "8 *kahvaltı*", but no "8 yumurta". */
  begins: RegExp;
  /** So many of a thing: "8 eggs", "8 yumurta al". */
  many: RegExp;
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
  for (const x of MORE_WORDS[lang]?.days?.split("|") ?? []) days.set(f(x.slice(2)), Number(x[0]));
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
          // English has "3 w" for weeks, and Polish "o 3 w nocy" for three in the night.
          if (name && !units.has(name) && !(lang === "pl" && name === "w")) units.set(name, unit);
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
  const ending = { ko: "(?:에는|에|은|까지|마다)?", tr: "(?:'?(?:y?[ae]|[dt][ae]n\\s+once|[dt][ae]n?|y?[iu]|n?[iu]n|ki|l[iu]k))?(?:\\s+gun(?:u|ku)?)?", ru: "[аыуеию]?", uk: "[аиуеії]?", pl: "[aeoiy]?", en: "s?", fr: "s?", es: "s?" }[lang as string] ?? "";
  /** A weekday in the forms a sentence bends it into: "в среду", "по средам", "щопонеділка", "w piątki". */
  const form = (name: string): string => {
    const n = esc(name);
    if (lang === "ru") return `${n.replace(/[аяе]$/, "")}(?:[аяуюеыи]|ам|ям)?`;
    if (lang === "uk") return `${n.replace(/ок$/, "о?к").replace(/[ая]$/, "")}(?:[аяуюіи]|[ая][мх]|г(?:[аиу]|а[мх]|ом))?`;
    if (lang === "pl") return `${n.replace(/ek$/, "e?k").replace(/a$/, "")}[aeyiu]?`;
    if (lang === "pt-BR") return `${n}s?`;
    return n + ending;
  };
  const parts = DAY_PARTS[lang];
  const listed = (words: string | undefined) => (words?.split("|") ?? []).map((x): [string, Part] => [f(x.slice(x.indexOf(" "))), x.split(" ")[0] as Part]);
  const dayParts: Reader["dayParts"] = new Map();
  for (const [words, day] of [[parts.every, null], [parts.today, 0], [parts.tomorrow, 1]] as const) for (const [x, part] of listed(words)) dayParts.set(x, { part, day });
  const behind = new Map(listed(parts.behind));
  const alone = new Map(listed(parts.alone));
  const byLength = (list: [string, number][]) => list.sort((a, b) => b[0].length - a[0].length);
  const forms = byLength([...days]).map(([name, i]): [string, number] => [form(name), i]);
  const shortForms = byLength([...shortDays]).map(([name, i]): [string, number] => [`${esc(name)}\\.?`, i]);
  const day = `(${forms.map(([x]) => x).join("|")})`;
  /** After "every", a short name is one, however short: "jeden Mo". But 毎日 is every day. */
  const anyDay = `(${[...forms, ...(dense(lang) ? [] : shortForms)].map(([x]) => x).join("|")})`;
  /** Nothing of the word may be left; but a part of the day may hang on it: "vrijdagmiddag". */
  const ends = behind.size ? `(?:${right}|(?=${any(behind.keys())}${right}))` : right;
  const dayEnd = lang === "ko" ? "" : `${extra.coming ? `(?:\\s+${any(of(extra.coming))})?` : ""}${ends}`;
  // The last is for "12月25日(五)".
  const dayOf = (name: string) => [...forms, ...shortForms].find(([x]) => new RegExp(`^(?:${x})$`, "u").test(name))?.[1] ?? Math.max(0, "日一二三四五六".indexOf(name));
  const and = spaced && lang !== "ko" ? `(?:\\s*,\\s*(?:${any(of(w.and))}\\s+)?|\\s+${any(of(w.and))}\\s+)`
    // "매주 월요일 목요일" needs no word between them.
    : `\\s*(?:${any(of(w.and))}|,)${lang === "ko" ? "?" : ""}\\s*`;
  /** A weekday that is every one of them by its ending: "Mondays", "montags", "maandags", "pazartesileri". */
  const often = { en: "s", de: "s", nl: "s", tr: "(?:l[ae]ri(?:\\s+gun(?:u|leri))?|\\s+gunleri)", ko: "마다" }[lang as string];
  /** … or by the word before it, with its own plural: "los lunes", "w piątki", "às segundas". */
  const each = { es: (n: string) => `${n}s?`, pl: (n: string) => (/ek$/.test(n) ? n.replace(/ek$/, "ki") : n === "niedziela" ? "niedziele" : n.replace(/a$/, "y")), "pt-BR": (n: string) => `${n}s`,
    // But "le mardi 5", "le vendredi de la semaine prochaine" and "il martedì della prossima" are one of them.
    fr: (n: string) => `${n}s?(?!\\s+(?:\\d{1,2}(?!\\s*(?:h|:))|prochain|suivant|de\\s|du\\s|en\\s+huit))`, it: (n: string) => `${n}(?!\\s+(?:\\d{1,2}(?!:)|prossim|dell))` }[lang as string];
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
    // "세일" is a sale, and no three days: those are 삼일. But 열일곱 is seventeen.
    ...(numbers.size ? [lang === "ko" ? `(?!(?:[한두세네열]|다섯|여섯|일곱|여덟|아홉)\\s*일(?!곱))${any(numbers.keys())}` : `${any(numbers.keys())}(?=\\s)`] : []),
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
    // "1 gün 2 saat 30 dakika", "2 Std. 15 Min.": two more at most.
    const more = (i: number) => `${dense(lang) ? "\\s*[と又零]?" : "\\.?\\s*,?"}\\s*(?:\\p{L}{1,3}\\s+)?(?<n${i}>${number})\\s*(?<u${i}>${unit})`;
    return `(?:(?<w>${any(named.keys())})|${some}${measured}${andHalf && `(?:${andHalf})?`}(?:${more(2)}(?:${more(3)})?)?)`;
  };
  // Only now: "po drugiej godzinie" is no span of two hours.
  const hours = new Map((extra.hours?.split(" ") ?? []).map((x, i): [string, number] => [f(x.replace(/_/g, " ")), i + 1]));
  for (const [x, n] of hours) numbers.set(x, n);
  // "Dörde kadar", "yirmi dörde çeyrek var": before a vowel its last sign changes.
  if (lang === "tr") for (const [x, n] of [...numbers]) if (x.endsWith("dort")) numbers.set(x.replace(/t$/, "d"), n);
  const few = `\\d{1,2}|${numbers.size ? `${any(numbers.keys())}${lang === "ko" ? "" : "(?=\\s)"}` : `${HAN}{1,3}[个個]?`}`;
  const from = any(of(w.from));
  const later = any(of(extra.later ?? w.from));
  const [past = "", to = ""] = extra.past?.split("…").map((x) => x.trim()) ?? [];
  const upTo = (least: number, most: number) => [...numbers].filter(([, n]) => n >= least && n <= most).map(([x]) => x);
  /** "three", where a figure may stand for the hour. */
  const hourWord = `${any(upTo(1, 24))}${lang === "ko" ? "" : lang === "vi" ? "(?=\\s)" : "(?=['\\s\\p{L}]|$)"}`;
  const clockWord = any(of(w.oclock).filter((x) => !/[[?]/.test(x)));
  // "O piątej", "um acht", "at eight": the first of them is the word for "a" in most languages ("um ein Angebot bitten").
  /** One o'clock, where it can be told from that all the same: "um eins", "lunch at one", "в час"; but "at one of the cafés" and "в час пик", in the rush hour. */
  const atOne = { de: "|eins", en: "|one(?!\\s+(?:of|on|or|and|another|point|time|go|end|side|stage|place|sitting)(?!\\p{L}))", ru: "|час(?!\\p{L}|\\s+пик)" }[lang as string] ?? "";
  const first = extra.hours || /^(tr|es|id|it|pt-BR)$/.test(lang) ? 1 : 2;
  const hourWords = `(?:${any(extra.hours ? hours.keys() : upTo(first, 24))}${atOne})`;
  /** Behind an hour, the minutes in words: "at eight *thirty*", "alle otto *e trenta*". But "at eight ten people come" has ten of them. */
  const minuteWord = any([...numbers].filter(([, n]) => n >= 10 && n < 60 && n % 5 === 0).map(([x]) => x));
  const minutes = !spaced ? `(?<mw>${HAN}{1,3}(?=\\s*分(?![之钟鐘]))|(?:[二三四五]十五?|十五)(?!\\s*[多几幾]?[个個人名位]))(?:\\s*分)?|(?<quarter>[一三])刻(?![钟鐘])`
    : lang === "ko" ? `(?<mw>${any([...numbers].filter(([, n]) => n < 60).map(([x]) => x))})\\s*분`
    : `(?:\\s+${any(of(w.and))})?\\s+(?<mw>${minuteWord})(?![\\p{L}\\p{N}])(?!\\s+(?:${PEOPLE}|${unit})(?!\\p{L}))`;
  /** Behind a number, what makes a time of it, with its minutes: "14h30", "3pm", "10点半". */
  const mark = `(?:${clockWord}(?![間间간])(?:\\s*\\d{2}\\s*[分분]|\\d{2}(?!\\d)|\\s*[半반])?|[ap]\\.?\\s?m\\.?)${lang === "ko" ? "" : right}`;
  const partOf = new Map<string, Part>();
  for (const part of Object.keys(PARTS) as Part[]) for (const x of of(w[part])) partOf.set(x, part);
  // "Cada mañana y noche", "jeden Morgen und Abend": also as "every" has them.
  for (const [x, part] of [...listed(parts.every), ...behind]) if (spaced && !partOf.has(x.split(" ").pop()!)) partOf.set(x.split(" ").pop()!, part);
  const aPart = any(partOf.keys());
  const andToo = spaced && lang !== "ko" ? `\\s*,\\s*(?:${any(of(w.and))}\\s+)?|\\s+${any(of(w.and))}\\s+` : `\\s*(?:${any(of(w.and))}|[,、])\\s*`;
  /** One of several hours, with what makes a time of it: "9", "21'de", "9 in the evening", "晚上8点". */
  const hourOne = `(?:(?<p>${aPart})\\s*)?(?<at>${before(w.at)})?(?<h>\\d{1,2})(?:[:.](?<m>\\d{2}))?(?<t>(?:\\s*${mark}${lang === "tr" ? `|'?[dt][ae]${right}` : ""})?)(?:${space}(?<q>${aPart})${right}(?!\\s*\\d))?`;
  const oneOf = hourOne.replace(/\?<\w+>/g, "?:");
  /** "a las 3 y media", "saat 3 buçukta", "3時半". */
  const half = `(?<half>${any(of(["半", "반", lang === "tr" ? said.halfBefore : said.halfAfter].filter(Boolean).join("|")))})`;
  /** "Sekizde", "8'den sonra", "8'e kadar", "8 gibi", and "8 de" for "8'de": Turkish says behind an hour that it is one. */
  /** "3'teki", "yarınki", "3'tekini": the one at that time, in whatever case it stands. */
  const ki = "(?:l[ae]r)?(?:n?[iu]|n?[dt][ae]n?|[yn]?[ae])?";
  // "Sabah|ki toplantı", "bu akşam|ki yemek": the one of that part of the day.
  const its = lang === "tr" ? `(?:k[iu]${ki})?` : "";
  const tail = `(?:'?(?:[dt][ae]n\\s+(?:sonra|once|itibaren)|[dt][ae]ki${ki}|[dt][ae]n?|y?[ae]\\s+dogru|y?[ae])|\\s+(?:gibi|civari|civarinda|sularinda|[dt][ae]))${right}`;
  /** The minutes' own word may follow where that of the hour stands: "в 8 часов 30 *минут*", "8 giờ 30 *phút*". */
  const minute = any([...units].filter(([x, to]) => to === "minute" && x.length > 2).map(([x]) => x));
  /** The hours as they stand behind a half or a quarter. */
  const halves = new Map((extra.halfOf?.split(" ") ?? []).flatMap((x, i) => x.split("|").map((one): [string, number] => [f(one), i + 1])));
  const behindHalf = halves.size ? any([...halves.keys(), ...hours.keys()]) : hourWord;
  const re = (source: string) => new RegExp(source, "gu");
  const signs = longest([...of(w.loose), ...of(w.at)]).map(esc).join("|");
  /** "December 25": not in Turkish, where "annemi ara 5'te" is a call at five, and "mar 14:00" is a Tuesday in Spanish. */
  const monthsFirst = lang === "tr" ? [] : [...months.keys()].filter((x) => !shortDays.has(x));
  const second = extra.other?.split("|") ?? [];
  const others = new Map(second.filter((x) => !x.includes("#")).map((x): [string, Unit] => [f(x.slice(x.indexOf(" "))), x.split(" ")[0] as Unit]));
  // "Every second Friday of the month" is another thing.
  const ofMonth = spaced ? `(?!\\s+(?:\\p{L}{1,3}\\s+){0,2}${any([...units].filter(([, to]) => to === "month").map(([x]) => x))}${right})` : "";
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
  /**
   * Behind "at 3", what makes no hour of it: so long, or so much of something ("план на 5 км"). In Russian "в 3 дня" is at
   * three in the afternoon, and "в 3 раза" three times.
   */
  const noHours = `${lang === "ru" ? `${any([...units.keys()].filter((x) => x !== "дня"))}|раза?` : unit}|km|км|kg|кг|cm|см|mb|мб|gb|гб|[€$£₺₽₴]`;
  const word = (words: string) => `${any(of(words))}${right}`;
  const quarters = new Map((extra.quarters?.split("|") ?? []).map((x): [string, number] => [f(x.slice(x.indexOf(" "))), parseInt(x, 10)]));
  const by = `(?<by>${any(quarters.keys())})${right}`;
  const made: Reader = {
    spaced, days, shortDays, dayOf, months, near, nextMonth, units, words: w, unit, count, named,
    share: new RegExp(`^\\s+(${any(numbers.keys())})(?:s?[iu](?:n[iuae]|n[iu]n|nd[ae]n?)?)?${right}`, "u"),
    tens: new RegExp(`(?:^|\\s)${any(numbers.keys())}\\s+$`, "u"),
    leads: new RegExp(`^[\\s,]*(?:(?:${signs})[\\s,]*)*$`, "u"),
    loose: new RegExp(`(?:^|[^\\p{L}\\p{N}])(${signs})$`, "u"),
    joint: new RegExp(`^\\s*(?:([-–—~〜～]|${any(of(w.until))})|[,&]|(${any(of(w.and))}))?\\s*$`, "u"),
    runsOn: new RegExp(`^\\s*(?:[-–—~〜～,&]|${any(of(`${w.until}|${w.and}`))})\\s*(?:${before(w.at)})?\\d`, "u"),
    begins: extra.begins ? new RegExp(`^\\s+${any(of(extra.begins))}${lang === "tr" ? "\\p{L}{0,4}" : ""}${right}`, "u") : /(?!)/u,
    many: extra.counts ? new RegExp(`^\\s+[^\\s,]+\\s+(?:[^\\s,]+\\s+)?${any(of(extra.counts))}$`, "u") : /^(en|es|fr|pt-BR)$/.test(lang) ? /^\s+\p{L}+[sx](?!\p{L})/u : /(?!)/u,
    led: extra.this ? new RegExp(`(${any(of(extra.this))})$`, "u") : /(?!)/u,
    // 周一前往上海 goes to Shanghai, and is no "before Monday".
    trail: extra.trail ? new RegExp(spaced ? `^\\s*${any(of(extra.trail))}(?=\\s|$)` : `^(?!前[往台面])${any(of(extra.trail))}`, "u") : /(?!)/u,
    starts: [extra.start ? new RegExp(`(^|[^\\p{L}\\p{N}])${before(extra.start)}$`, "u") : /(?!)/u, extra.startBehind ? new RegExp(`^\\s*${any(of(extra.startBehind))}(?!床)${spaced && lang !== "ko" ? right : ""}`, "u") : /(?!)/u],
    between: [extra.between ? new RegExp(`(?:^|\\s)${before(extra.between)}$`, "u") : /(?!)/u, extra.betweenBehind ? new RegExp(`^\\s*${any(of(extra.betweenBehind))}${spaced ? right : ""}`, "u") : /(?!)/u],
    within: [new RegExp(`(?:^|[^\\p{L}\\p{N}])${before(w.from)}$`, "u"), new RegExp(`^\\s*${any(of(w.from))}${right}`, "u")],
    span: extra.span ? [new RegExp(`(?:^|[^\\p{L}\\p{N}])${before(extra.span.split(" … ")[0])}$`, "u"), new RegExp(`^${any(of(extra.span.split(" … ")[1]))}$`, "u")] : [/(?!)/u, /(?!)/u],
    numbered: extra.numbered ? new RegExp(`(?:^|[^\\p{L}\\p{N}])${any(of(extra.numbered))}\\s*$`, "u") : /(?!)/u,
    since: extra.since ? new RegExp(`(?:^|\\s)${before(extra.since)}$`, "u") : /(?!)/u,
    others, dayParts, behind, alone, quarters, partOf,
    clockish: new Set(of(w.oclock)),
    re: {
      time: re(`(\\d{1,2}):(\\d{2})(?:\\s*([ap])\\.?\\s?m\\.?(?!\\p{L}))?(?![\\d:])${lang === "tr" ? `(?:${tail})?` : ""}`),
      // "At eight pm", "eight thirty am".
      twelve: re(lang === "en" ? `(?:${before(w.at)})?(?<h>${hourWord})(?:${minutes})?\\s*(?<half>[ap])\\.?\\s?m\\.?(?!\\p{L})` : "(?!)"),
      // "Sabahın sekizinde", "gecenin üçünde".
      ofPart: re(lang === "tr" ? `(?<p>sabah|aksam|gece|ogle)n?in\\s+(?<h>\\d{1,2}|${hourWord})'?s?[iu]nd[ae]n?${right}` : "(?!)"),
      // "Yarın sabah | 8 kahvaltı", "tomorrow morning | eight thirty breakfast", "Freitag | acht Uhr".
      bareHour: spaced && lang !== "ko" ? re(`^\\s+(?<h>\\d{1,2}|${hourWord})(?:\\s+${half}|${minutes})?(?![\\d.:%/'-]|,\\d|\\s*(?:${noHours}|${PEOPLE}|${any(numbers.keys())})(?!\\p{L}))${right}`) : re("(?!)"),
      // From what was read to an hour there may stand a part of the day: "tomorrow | *morning at* | eight".
      through: new RegExp(`^[\\s,]*(?:(?:${signs}|${aPart})[\\s,]*)*$`, "u"),
      // "14–15 Uhr", "from 2 to 3pm", "24–26 December", "10-15 dk": see `withoutEnd`.
      range: re(
        `(?<a>\\d{1,2})(?<am>[:.]\\d{2}|\\.)?(?<aw>\\s*${mark}${lang === "tr" ? "|'?[dt][ae]n(?!\\p{L})" : ""})?`
        // Turkish needs no word between them: "14'ten 15'e".
        + `(?<joint>\\s*[-–—~〜～]\\s*|${lang === "tr" ? "\\s+" : spaced && lang !== "ko" ? `\\s+${any(of(w.until))}\\s+` : `\\s*${any(of(w.until))}\\s*`})`
        + `(?:${before(w.at)})?(?<b>\\d{1,2})(?<bm>[:.]\\d{2}|\\.)?(?<bw>${lang === "tr" ? "'?y?[ae](?!\\p{L})|" : ""}\\s*(?:${mark}|(?:de\\s+|of\\s+)?${any(months.keys())}${right}|${syllables(lang) ? unit : `(?:${any([...units.keys()].filter((x) => x.length > 2))}\\p{L}{0,3}|${any([...units.keys()].filter((x) => x.length <= 2))})`}${right}))?(?<rest>${{ ja: "(?:まで)?", ko: "(?:까지)?", tr: "(?:\\s+aras(?:i|inda)(?!\\p{L}))?" }[lang as string] ?? ""})(?![\\d:/-]|\\.\\d)`,
      ),
      // "9 ve 21'de", "at 9am and 9pm", "早上8点和晚上8点"; "sabah ve akşam". Where a language needs no "and", none: "sabah 9 akşam 9";
      // but "sabah öğle yemeği hazırla" is lunch, made in the morning.
      times: re(`${oneOf}(?:(?:${andToo}${/^(tr|ja|ko|zh-Han[st])$/.test(lang) ? `|\\s*(?=${aPart}\\s*\\d)` : ""})${oneOf})+(?![\\d:/-]|\\.\\d)|${aPart}(?:(?:${andToo}${lang === "tr" ? "|\\s+" : ""})${aPart})+${right}${lang === "tr" ? "(?!\\s+yeme)" : ""}`),
      clock: re(`${hourOne}|(?<only>${aPart})`),
      // "24.12 prezenty", "05.01 врач", "24-12 cadeaus": these languages write their dates so, with or without a last dot.
      dayMonth: re(DAY_DOTS.test(lang) ? `(\\d{1,2})\\.(\\d{2})(?![\\d.:])${lang === "tr" ? `(?:'?(?:y?[ae]|[dt][ae]ki${ki}|[dt][ae]n?)(?!\\p{L})(?:\\s+gunu)?)?` : ""}` : `(\\d{1,2})${/^(nl|id)$/.test(lang) ? "[.-]" : "\\."}(\\d{2})(?![\\d.:-])`),
      // 每周一次 is once a week, and no Monday.
      everyDay: re(`(?:${before(w.every)}${lang === "uk" ? "|що" : ""})${extra.dayWord ? `(?:${before(extra.dayWord)})?` : ""}${anyDay}${dayEnd}${lang.startsWith("zh") ? "(?!次)" : ""}`),
      otherDay: re(`(?:${longest(second.filter((x) => x.includes("#")).map(f)).map((x) => esc(x).replace(/#/g, anyDay)).join("|") || "(?!)"})${dayEnd}${ofMonth}`),
      otherUnit: re(`(${any(others.keys())})${{ ja: "[にでの]?", ko: "(?:으?로|마다)?", "zh-Hans": "的?", "zh-Hant": "的?" }[lang as string] ?? ""}${right}`),
      // "und donnerstags", "y los jueves", "i w czwartki": the second day says it as the first one did.
      moreDays: re(`^${and}(?:${before(w.every)}${lang === "uk" ? "|що" : ""}${extra.onEach ? `|${before(extra.onEach)}` : ""})?${extra.dayWord ? `(?:${before(extra.dayWord)})?` : ""}(?:${often ? `(${any(days.keys())})${often}` : "((?!))"}|${anyDay})${dayEnd}`),
      // "每周一三五", "毎週月・水・金": each sign is a day. In "每周一三点" the 三 is an hour.
      dayRun: re({
        ja: "毎週([日月火水木金土](?:[・、,と]?[日月火水木金土])+)(?:曜日?)?",
        "zh-Hans": "每个?(?:周|星期|礼拜)([一二三四五六日天](?:[、,和]?[一二三四五六日天])+)(?![次点时分个号])",
        "zh-Hant": "每個?(?:週|星期|禮拜)([一二三四五六日天](?:[、,和]?[一二三四五六日天])+)(?![次點時分個號])",
      }[lang as string] ?? "(?!)"),
      // "Salı ve cuma akşamları", "salı ve perşembe günleri", "화요일과 목요일마다"; "mỗi tối thứ Ba": the evenings of those days.
      dayBefore: re(`(${spaced ? "^|[^\\p{L}\\p{N}]" : ""})${day}(?:${and}${lang === "tr" ? "|\\s+" : ""})$`),
      dayBehind: re(lang === "vi" ? `^\\s*${day}${dayEnd}` : "(?!)"),
      // "Am 5.": no part of a longer number; but where nothing parts them an hour may follow, "31日21時".
      monthDay: re(`(?:${MONTH_DAY[lang].replace(/ /g, dense(lang) || lang === "ko" ? "\\s*" : "\\s+").replace("#", "(\\d{1,2})")})(?!:|\\.\\d|\\d${syllables(lang) ? `(?!\\d?(?:[:.]\\d|\\s*${clockWord}))` : ""}${lang.startsWith("zh") ? NO_DAY : ""})${lang === "ko" ? "" : right}`),
      onDays: re(
        often ? `(${any(days.keys())})${often}${dayEnd}(?!-)`
        : each && extra.onEach ? `${before(extra.onEach)}(${[...days.keys()].map((n) => each(esc(n))).join("|")})${right}`
        : "(?!)",
      ),
      // Where nothing parts the words, the week comes first: 周五下午 is no "下" week.
      nextDay: re(`(?:${nextWeek}${small}${day}${dayEnd}${dense(lang) ? "" : `|${day}${small}${nextWeek}${right}`})`),
      dayPart: re(`(${any(dayParts.keys())})${lang === "ko" ? "(?:에)?" : its}${right}`),
      behind: re(`^\\s?(${any(behind.keys())})${right}`),
      alone: re(`(${any(alone.keys())})${lang.startsWith("zh") ? "(?![好茶饭飯])" : ""}${right}`),
      afterDay: re(`(?:${day}|${any(near.keys())})\\s?$`),
      // "T6", "Fr", "pt": too short to be a day by themselves, but beside a time they are one.
      ownShort: re(`(${any([...shortDays.keys()].filter((name) => name.length <= 2))})\\.?${right}`),
      workdays: re(word(w.workdays)),
      single: re(`(?:${[w.daily, w.weekly, w.monthly, w.yearly].map((words) => `(${any(of(figured(words)))})`).join("|")})${right}`),
      // "every 2 weeks", "her iki haftada bir", "una vez cada dos semanas"; the other way round "3 günde bir", "2週間ごと", "3일마다".
      everyUnit: re(`(?:${extra.once ? `(?:${before(extra.once)})?` : ""}${before(figured(w.every))}(${few}${lang === "en" ? "|(?:other|couple\\s+of)(?=\\s)" : ""})?\\s*(${unit})${lang === "tr" ? `(?:${bir}|[dt][ae])?` : onceIn ? `(?:${onceIn})?` : ""}|${lang === "tr" ? `(?:(${few})\\s*)?` : `(${few})\\s*`}(${unit})${onceIn ?? "(?!)"})${right}`),
      spanFrom: re(`${length(true)}\\.?\\s*(?:'?\\p{L}{0,3}\\s+)?${later}${right}`),
      fromSpan: re(`${from}${gap}${length(true)}${right}`),
      bare: re(`${length(false)}${right}`),
      // As it stands beside a word that says so: "an hour | ago", "vor | einer Stunde" (`lengthsIn`).
      length: re(`${length(true)}${right}`),
      near: re(`(${any(near.keys())})${{ tr: `(?:'?(?:y?[ae]|k[iu]${ki}|[dt][ae]n))?`, ko: "(?:에는|에|까지|부터)?" }[lang as string] ?? ""}${ends}`),
      nextMonth: re(`${any(nextMonth)}${right}`),
      day: re(`${day}${dayEnd}`),
      itsName: re(`[(（]\\s*(${[...forms, ...shortForms].map(([x]) => x).join("|")}${lang.startsWith("zh") ? "|[日一二三四五六]" : ""})\\s*[)）]|${day}${dayEnd}${syllables(lang) ? "" : `|(${shortForms.map(([x]) => x).join("|")})${right}`}`),
      itsNumber: new RegExp(/^(tr|ru|uk|vi)$/.test(lang) || syllables(lang) ? "(?!)" : `^\\s+(\\d{1,2})${lang === "de" ? "\\." : ""}(?=\\s|$)(?!\\s+(?:${any([...units.keys()].filter((x) => x.length > 1))}|${clockWord}|[ap]\\.?m)${right}(?!\\s+\\d))`, "u"),
      shortDay: re(`(${any([...shortDays.keys()].filter((name) => name.length > 2 || /^(ru|uk)$/.test(lang)))})\\.?${right}`),
      // "三月五日", "十二月三十一号".
      date: syllables(lang) ? /(\d{1,2}|[一二三四五六七八九十]{1,2})\s*[月월]\s*(\d{1,2}|[一二三四五六七八九十]{1,3})\s*[日일号號]/gu : re(
        `(?:(\\d{1,2})(?:\\.|er|º|ª|-?(?:st|nd|rd|th))?\\s*(?:de\\s+|of\\s+)?(${any(months.keys())})|(${any(monthsFirst)})\\s+(\\d{1,2})(?!:\\d)(?:st|nd|rd|th)?)\\.?${lang === "tr" ? `(?:'?(?:y?[ae]|[dt][ae]ki${ki}|[dt][ae]n?))?(?:\\s+gunu)?` : ""}(?:,?\\s*(?:de\\s+)?(\\d{4}))?${right}`,
      ),
      tonight: re(`${any(of(w.tonight))}${its}${right}`),
      part: re(`(?:${(Object.keys(PARTS) as Part[]).map((p) => `(${any(of(w[p]))})`).join("|")})${lang === "ko" ? "(?:에는|에|까지|부터)?" : its}${right}`),
      // The number of an hour, and what says that it is one.
      oclock: re(`${lang.startsWith("zh") ? `(?:差(?<lack>一刻|(?:\\d{1,2}|${HAN}{1,2})分)[钟鐘]?\\s*)?` : ""}(?<h>\\d{1,2}|${dense(lang) ? `${HAN}{1,3}` : hourWord})(?:[:.](?<m>\\d{2}))?\\s*${clockWord}(?![間간])(?:\\s*(?<m2>\\d{2})(?:\\s*[分분]|\\s*${minute}${right})?(?!\\d)|\\s*${half}|${lang === "ko" ? "\\s*" : ""}(?:${minutes})(?:\\s*${minute}${right})?)?${lang.startsWith("zh") ? `(?:差(?<lacks>一刻|(?:\\d{1,2}|${HAN}{1,2})分)[钟鐘]?)?` : lang === "ja" ? "(?<less>前(?=[にのでは、\\s]|$))?" : lang === "ko" ? "(?:\\s*(?<less>전))?" : ""}${lang === "ko" ? "(?:쯤|경)?(?:에|까지|부터)?" : ""}${right}`),
      clockWord: re(lang === "tr" ? `^${tail}` : `^\\s*(?:${clockWord}${lang === "es" ? "|horas?|hs|hrs" : ""})${right}`),
      led: new RegExp(`(?:^|[^\\p{L}\\p{N}])${before(w.at)}$`, "u"),
      // Only where "once a week" begins with the week: "3 haftada bir kez", "hai tuần một lần", "2日に1回".
      counted: /^(tr|vi|ja|ko)$/.test(lang) ? new RegExp(`(?:^|[^${spaced ? "\\p{L}" : ""}\\p{N}:.])(?:${few})\\s*$`, "u") : /(?!)/,
      quarter: re(!quarters.size ? "(?!)" : /^(en|de|nl|pl|ru|uk)$/.test(lang) ? `(?:${before(w.at)})?${by}\\s+(?<h>\\d{1,2}|${behindHalf}|${hourWord})${right}`
        // "3'ü çeyrek geçe", "beşe çeyrek kala"
        : lang === "tr" ? `(?:${before(w.at)})?(?<h>\\d{1,2}|${hourWord})'?(?:[yn]?[iuea])?\\s+${by}`
        : `${lang === "vi" ? `(?:${before(w.at)})?(?<h>\\d{1,2}|${hourWord})` : `${before(w.at)}(?<h>\\d{1,2}|${hourWords})`}(?:\\s*${clockWord})?\\s+${by}`),
      // "Ten past eight", "um zwanzig vor neun", "às dez para as nove".
      past: re(extra.past ? `(?<at>${before(w.at)})?(?<n>\\d{1,2}|${any(numbers.keys())})(?:\\s+${minute})?\\s+(?:(?<past>${any(of(past))})|(?<to>${any(of(to))}))\\s+(?<h>\\d{1,2}|${hourWord})(?![\\d.:]|\\s*(?:${unit}|${PEOPLE})(?!\\p{L}))${right}` : "(?!)"),
      // "В полдевятого" is one word, and "пол первого этажа" a floor (`isFloor`).
      halfHour: re(extra.halfHour ? `(?:${before(w.at)})?${lang === "ru" ? `${any(of(extra.halfHour.slice(2)))}\\s*` : before(extra.halfHour.slice(2))}(\\d{1,2}|${behindHalf})(?!\\s*${unit}${right}|[\\d:.%/])${right}` : "(?!)"),
      at: re(`${before(w.at)}(?<h>\\d{1,2}${/^(fr|ja|ko|vi|zh-Han[st])$/.test(lang) ? "" : `|${hourWords}${lang === "tr" ? "" : "(?!\\p{L})"}`})(?:[:.](?<m>\\d{2})|\\s+${half}${spaced && lang !== "ko" ? `|${minutes}` : ""})?${lang === "es" ? "(?:\\s*(?:horas?|hs|hrs)(?!\\p{L}))?" : ""}(?![\\d:%/]|\\s*(?:${noHours}${lang === "uk" ? "|осіб|особи|людеи|гостеи|персон" : ""})${right})(?:${lang === "tr" ? `'?[dt][ae]ki${ki}|` : ""}'?[dt][ae]|'y?[ae]${lang === "tr" ? "|\\s+[dt][ae]" : ""})?${right}`),
      // "Sekizde", "on dokuz otuzda", "8 buçukta": `isOclock` tells them from "onda", which is at his place, and "üçte bir", a third.
      suffix: re(lang === "tr" ? `(?<h>\\d{1,2}|${hourWord})(?:[:.](?<m>\\d{2})|\\s+${half}|\\s+(?<mw>${minuteWord}))?(?<tail>${tail})` : "(?!)"),
    },
  };
  // As they stand behind "half" alone; no other pattern takes them for a number.
  for (const [x, n] of halves) if (!numbers.has(x)) numbers.set(x, n);
  if (lang === "ru") numbers.set("час", 1);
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
function besides(line: string, folded: string, taken: [number, number][], loose: [RegExp, RegExp]): string {
  const gone = new Array<boolean>(folded.length).fill(false);
  for (const [a, b] of taken) gone.fill(true, a, b);
  for (const [a, b] of taken) {
    let start = a;
    for (let again = true; again; ) {
      again = false;
      const ahead = folded.slice(0, start).replace(/[\s,;:·–—-]+$/u, "");
      const lead = loose[0].exec(ahead);
      const from = lead ? ahead.length - lead[1].length : 0;
      // "Tới" leads to a day; "tối", the evening, looks like it without its marks.
      if (lead && !gone[from] && !/^tối$/i.test(line.slice(from, ahead.length))) {
        gone.fill(true, from, ahead.length);
        start = from;
        again = true;
      }
    }
    const behind = loose[1].exec(folded.slice(b));
    if (behind) gone.fill(true, b, b + behind[0].length);
    if (line[b] === ":") gone[b] = true;
  }
  let out = "";
  for (let i = 0; i < line.length; i++) out += gone[i] ? (i && gone[i - 1] ? "" : " ") : line[i];
  // "Tee in 4 Min." leaves no dot behind.
  return out.replace(/\s+/g, " ").replace(/(^| )\.(?= |$)/g, "$1").replace(/^[\s,;:·–—-]+|[\s,;:·–—-]+$/gu, "").trim();
}

/** "Every weekday at 9: stand-up": the colon is none of the time's once words follow it. */
const AFTER_TIME = /(\d):(?= +\p{L})/gu;

/** `text` folded; but "tôi" (me) and "bây giờ" (now) keep their marks, or they would be the evening, "tối", and seven o'clock, "bảy giờ". */
const foldLine = (text: string, lang: Lang) =>
  lang === "vi" ? fold(text, lang).replace(/toi|bay/g, (x, at: number) => (/^(?:tôi|bây)$/i.test(text.slice(at, at + 3)) ? text.slice(at, at + 3).toLowerCase() : x)) : fold(text, lang);

/** English is typed in every language, but only these words of it are surely meant so. */
const ENGLISH = /\b(?:today|tonight|tomorrow|every|daily|weekdays|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|in \d+ (?:min|hour|day|week))/i;

/** What `line` says of when, or null when it says nothing of it. */
export function readWhen(line: string, now: Date, lang: Lang): When | null {
  return (lang !== "en" && ENGLISH.test(line) ? readIn(line, now, "en") : null) ?? readIn(line, now, lang);
}

/** How long `line` says, in ms, if it says nothing else and a timer runs as long: "3 days", "1 gün 2 saat", "3 günlük". */
export function lengthOf(line: string, lang: Lang): number | null {
  const r = reader(lang);
  const folded = fold(line.trim(), lang).replace(lang === "tr" ? /l[iu]k$/ : /(?!)/, "");
  r.re.bare.lastIndex = 0;
  const m = r.re.bare.exec(folded);
  if (!m || m[0] !== folded) return null;
  const all = lengthIn(m, r);
  return all > 0 && all <= LONGEST ? all : null;
}

/** How long a match of a length is, in ms; NaN where it counts months or years, which are of no fixed length. */
function lengthIn({ groups: g = {} }: RegExpExecArray, r: Reader): number {
  const ms = { second: SECOND, minute: MINUTE, hour: HOUR, day: DAY, week: 7 * DAY, month: NaN, year: NaN };
  const of = (many: number, unit: string) => many * ms[r.units.get(unit) ?? "year"];
  return g.w ? (r.named.get(g.w.replace(/\s+/g, " ")) ?? NaN) * MINUTE
    : of((g.n ? r.count(g.n) : g.h ? 0.5 : 1) + (g.b || g.a ? 0.5 : 0), g.u) + (g.n2 ? of(r.count(g.n2), g.u2) : 0) + (g.n3 ? of(r.count(g.n3), g.u3) : 0);
}

/**
 * Every length that stands in `line`, as one says it beside a word for it: "5 minutes", "an hour", "einer Stunde", "半小时".
 * From where to where, and how long it is in ms. What it is counted from is for whoever asks to say (before.ts).
 */
export function lengthsIn(line: string, lang: Lang): { from: number; to: number; ms: number }[] {
  const r = reader(lang);
  return every(r.re.length, fold(line, lang), r).map((m) => ({ from: m.index, to: m.index + m[0].length, ms: lengthIn(m, r) }));
}

/** The length in `line` that is no time by itself, and the line without it: "Timer für 5 Minuten abbrechen" says "Timer abbrechen" of five minutes. */
export function lengthAmong(line: string, lang: Lang): { ms: number; rest: string } | null {
  const r = reader(lang);
  const folded = fold(line, lang);
  const m = every(r.re.bare, folded, r)[0];
  if (!m) return null;
  const lead = r.spaced && lang !== "ko" ? /(?:^|\s)(\p{L}{1,3}\s+)$/u.exec(folded.slice(0, m.index)) : null;
  return { ms: lengthIn(m, r), rest: besides(line, folded, [[m.index - (lead?.[1].length ?? 0), m.index + m[0].length]], [r.loose, r.trail]) };
}

/** `line` without the length in it. */
export const withoutLength = (line: string, lang: Lang): string => lengthAmong(line, lang)?.rest ?? line;

/** A line in which one time stands where it named more, as long as it was: from where to where they stood. */
interface Plain {
  folded: string;
  from: number;
  to: number;
  /** Further times of the same day. */
  others: Clock[];
  /** Whether the end says which half of the day the beginning is in; null: that is seen from the beginning itself. */
  sure: boolean | null;
}

/** "Sayfa 14'ten 15'e", "pages from 9 to 17": what stands before the numbers says that they are no hours. */
const isNumbered = (ahead: string, r: Reader) => r.numbered.test(ahead.replace(/(?:\d\S*\s*(?:\p{L}{2,3}\s+)?)+$/u, ""));

/** `h` o'clock at the beginning of a span that ends at `end`, in the place of `room` signs. */
function beginning(h: string, min: string, end: number, half: string | undefined, room: number): { text: string; sure: boolean | null } {
  const other = Number(h) % 12 >= end % 12;
  // "11-1pm" begins in the morning, "2-3pm" doesn't.
  if (half) return { text: `${h}${min && `:${min}`}${other ? (half === "a" ? "p" : "a") : half}m`.padEnd(room), sure: null };
  const text = `${h}:${min || "00"}`;
  // "9 to 17" is said by the 24-hour clock, and "9 to 5" is over noon; "7 to 9" may be in the evening.
  return { text: (text.length > room ? h : text).padEnd(room), sure: Number(h) > 12 || end > 12 || other };
}

/**
 * "14–15 Uhr", "from 9 to 5", "14'ten 15'e", "10시부터 11시까지", "24–26 December", "10-15 dk sonra": what is kept here
 * begins and has no end.
 */
function withoutEnd(folded: string, r: Reader): Plain | null {
  for (const m of folded.matchAll(r.re.range)) {
    const { a, am = "", aw = "", joint, b, bm = "", bw = "", rest = "" } = m.groups!;
    const [ahead, behind] = [folded.slice(0, m.index), folded.slice(m.index + m[0].length)];
    const [from, to] = [Number(a), Number(b)];
    const [den, e] = [/^'?[dt][ae]n$/.test(aw), /^'?y?[ae]$/.test(bw)];
    const counted = !!bw && (r.within[0].test(ahead) || r.within[1].test(behind));
    const clock = !counted && (!bw || e || /^\s*(?:\D{0,2}\d|[ap]\.?\s?m(?!\p{L}))/u.test(bw) || r.clockish.has(bw.trim().replace(/[半반]$/, "")));
    const dash = /[-–—~〜～]/.test(joint);
    if (/[\d.,:/-]$/.test(ahead) || /^,\d/.test(behind) || from === to || (clock ? from > 24 || to > 24 : from > to) || (!joint.trim() && !den)) continue;
    const since = r.since.exec(ahead);
    const spans = r.span[1].test(joint.trim()) ? r.span[0].exec(ahead) : null;
    const lead = since ?? spans;
    const start = lead ? lead.index + (/^[\p{L}\p{N}]/u.test(lead[0]) ? 0 : 1) : m.index;
    if (clock) {
      // "5-6 people", "20.12-23.12": only what says that it is a time makes one of it.
      const isTime = (min: string) => /^(?::|\.(?:00|1[3-9]|[2-5]\d))/.test(min);
      const marked = isTime(bm) || (!!bw && !e) || (dash && ((!!aw && !den) || isTime(am)));
      const said = marked || since || r.re.led.test(ahead);
      // From one to ten one counts, or picks a number.
      if (!said && (!(spans || (den && e) || rest.trim()) || (from === 1 && to === 10) || isNumbered(folded.slice(0, start), r) || COUNTS_PEOPLE.test(behind) || AMOUNT.test(behind))) continue;
    }
    const end = m.index + m[0].length;
    const room = end - start;
    if (!clock) return { folded: folded.slice(0, start) + a.padEnd(room - bw.length - rest.length) + bw + rest + behind, from: start, to: end, others: [], sure: null };
    const half = /^\s*([ap])\.?\s?m/;
    const own = half.exec(aw)?.[1];
    const min = am.length > 1 ? am.slice(1) : /\d{2}/.exec(aw)?.[0] ?? (/[半반]/.test(aw) ? "30" : "");
    const { text, sure } = own ? { text: `${a}${min && `:${min}`}${own}m`.padEnd(room), sure: null } : beginning(a, min, to, half.exec(bw)?.[1], room);
    // "10:00-11:00", "10.00-11.00": written so, it is as the clock has it.
    const plainly = [am, bm].some((x) => /^[:.]\d/.test(x)) && Math.min(from, to) >= DAWN;
    return { folded: folded.slice(0, start) + text + behind, from: start, to: end, others: [], sure: sure === false ? plainly || a[0] === "0" : sure };
  }
  return null;
}

/** Two parts of the day in one word: the sign or two that say the first of them, as long as the word. */
const BOTH: Partial<Record<Lang, [RegExp, string]>> = { "zh-Hans": [/早晚/u, "早上"], "zh-Hant": [/早晚/u, "早上"], ja: [/朝[晩夕]/u, " 朝"], ko: [/아침\s?저녁(?:으로|에)?/u, "아침"] };

/**
 * "9 ve 21'de", "at 9am and 9pm", "a las 9 y a las 21", "sabah ve akşam": the line with the first of them alone, set where
 * the last one stood, and the others. "Between 9 and 17" is no two times, but a span like those of `withoutEnd`.
 */
function apart(folded: string, dates: Set<number>, r: Reader, lang: Lang): Plain | null {
  const both = BOTH[lang]?.[0].exec(folded);
  if (both) {
    const to = both.index + both[0].length;
    return { folded: folded.slice(0, both.index) + BOTH[lang]![1].padStart(both[0].length) + folded.slice(to), from: both.index, to, others: [{ h: null, min: 0, part: "evening", sure: false }], sure: null };
  }
  r.re.times.lastIndex = 0;
  for (let m = r.re.times.exec(folded); m; m = r.re.times.exec(folded)) {
    const ahead = folded.slice(0, m.index);
    const all = [...m[0].matchAll(r.re.clock)].map((x) => ({ said: x[0], ...x.groups }) as Record<"said" | "p" | "at" | "h" | "m" | "t" | "q" | "only", string | undefined>);
    const [first, last] = [all[0], all[all.length - 1]];
    const to = m.index + m[0].length;
    // In the middle of a word or a number: one may begin at the next sign ("дня" in "щодня о 9 і 21"). So it may behind a day: "12.26 | 晚上9点".
    if (/[\d.,:/-]$/.test(ahead) || (r.spaced && LETTER.test(ahead.slice(-1))) || [...dates].some((day) => day >= m!.index && day < to)) {
      r.re.times.lastIndex = m.index + 1;
      continue;
    }
    if (all.some((x) => Number(x.h ?? 0) > 24 || Number(x.m ?? 0) > 59) || isNumbered(ahead, r)) continue;
    const between = first.h && last.h ? r.between[0].exec(ahead) : null;
    const behind = first.h && last.h ? r.between[1].exec(folded.slice(to)) : null;
    // "Items 9 and 10": only what says so makes times of them.
    const marked = first.at || r.re.led.test(ahead) || all.some((x) => x.t || x.p || x.q || (x.m && x.said!.includes(":")));
    if (first.h && !marked && (!behind || isNumbered(ahead, r) || COUNTS_PEOPLE.test(folded.slice(to + behind[0].length)))) continue;
    const [, half] = /^\s*([ap])\.?\s?m/.exec(last.t ?? "") ?? [];
    /** "At 9 and 10pm" is in the evening twice, "at 9 and 9pm" isn't. */
    const halfOf = (x: typeof first): string | undefined => /^\s*([ap])\.?\s?m/.exec(x.t ?? "")?.[1] ?? (half && !x.t ? (Number(x.h) % 12 < Number(last.h) % 12 ? half : half === "a" ? "p" : "a") : undefined);
    if (between || behind) {
      const [from, end] = [between ? between.index : m.index, to + (behind?.[0].length ?? 0)];
      const minutes = first.m ?? /\d{2}/.exec(first.t ?? "")?.[0] ?? (/[半반]/.test(first.t ?? "") ? "30" : "");
      const { text, sure } = beginning(first.h!, minutes, Number(last.h), half, end - from);
      return { folded: folded.slice(0, from) + (first.p ? `${first.p} ${text}`.slice(0, end - from) : text) + folded.slice(end), from, to: end, others: [], sure };
    }
    const others = all.slice(1).map((x): Clock => {
      const part = r.partOf.get((x.p ?? x.q ?? x.only ?? "").replace(/\s+/g, " ")) ?? null;
      if (!x.h) return { h: null, min: 0, part, sure: false };
      const ap = halfOf(x);
      const h = ap ? (Number(x.h) % 12) + (ap === "p" ? 12 : 0) : Number(x.h);
      return { h, min: Number(x.m ?? /\d{2}/.exec(x.t ?? "")?.[0] ?? (/[半반]/.test(x.t ?? "") ? 30 : 0)), part, sure: !!ap || h > 12 || h === 0 };
    });
    const tail = !first.h || first.t ? "" : half ? last.t!.replace(/[ap]/, halfOf(first)!) : last.t ?? "";
    return { folded: ahead + (first.said! + tail).padStart(to - m.index) + folded.slice(to), from: m.index, to, others, sure: null };
  }
  return null;
}

/** The day that two or three numbers name: the next there is, where they say no year; null: there is none. */
function dayOfNumbers(x: RegExpMatchArray, now: Date, lang: Lang): Date | null {
  const iso = x[1].length === 4;
  // "24/12" can only be read one way, wherever one lives. With a dot the day comes first, so that "10.30" is none; but where the month always does.
  const first = Number(x[1]) <= 12 && (!x[3] && /^\d+\./.test(x[0]) ? syllables(lang) : Number(x[2]) > 12 || monthFirst(lang));
  const [day, month] = iso ? [Number(x[3]), Number(x[2])] : first ? [Number(x[2]), Number(x[1])] : [Number(x[1]), Number(x[2])];
  const year = iso ? Number(x[1]) : x[3] ? Number(x[3]) + (x[3].length === 2 ? 2000 : 0) : null;
  const at = year == null ? nextDate(month - 1, day, now) : new Date(year, month - 1, day, 12);
  // "1.2.13" is a version, not a day long gone; and there is no 14.30.
  return at && at.getMonth() === month - 1 && at.getDate() === day && at >= noonOf(now) ? at : null;
}

/** The next day of that number in that month (0 is January) there is, from today on: a 29th of February in some years only. Null: there is none. */
function nextDate(month: number, day: number, now: Date): Date | null {
  for (let year = now.getFullYear(); year <= now.getFullYear() + 8; year++) {
    const at = new Date(year, month, day, 12);
    if (at.getMonth() === month && at.getDate() === day && at >= noonOf(now)) return at;
  }
  return null;
}

/** The month and the day of a match of the reader's pattern for a date by its month's name, and its year where it says one. */
function monthDay(m: RegExpMatchArray, r: Reader, lang: Lang): { month: number; day: number; year: number | null } {
  return syllables(lang) ? { month: han(m[1]) - 1, day: han(m[2]), year: null } : { month: r.months.get(m[2] ?? m[3]) ?? 0, day: Number(m[1] ?? m[4]), year: m[5] ? Number(m[5]) : null };
}

/** "3 Ara" is the third of December, "3 ara" three breaks. */
const isMonth = (x: RegExpMatchArray, text: string, lang: Lang) => lang !== "tr" || x[2] !== "ara" || /\d\s*A/.test(text.slice(x.index!, x.index! + x[0].length));

/**
 * Every day that `line` names by its month, whether there is such a day or not ("31 February"): where it stands, its
 * number, its month (0 is January), and its year where one is said.
 */
export function monthDaysIn(line: string, lang: Lang): { from: number; to: number; day: number; month: number; year: number | null }[] {
  const r = reader(lang);
  return every(r.re.date, foldLine(line, lang), r).filter((m) => isMonth(m, line, lang)).map((m) => ({ from: m.index, to: m.index + m[0].length, ...monthDay(m, r, lang) }));
}

/** Words that name a day, or say that something comes again, and whether a date is the day they name. */
interface NamedDay {
  from: number;
  to: number;
  is(day: Date): boolean;
}

/** Whether what stands from `a` to `b` is cut out of a number with a dot or a comma in it: "5.|5'te", "7|.15". But in "25.12.2026,10:30" the time is whole. */
const cuts = (line: string, a: number, b: number): boolean =>
  (/\d[.,]$/.test(line.slice(Math.max(0, a - 2), a)) && /^\d(?!\d?:\d\d)/.test(line.slice(a, a + 5))) || (/\d/.test(line[b - 1]) && /^[.,]\d/.test(line.slice(b, b + 2)));

/** Whether somebody is to be woken by it, or to get up. */
export const wakes = (text: string, lang: Lang, folded = foldLine(text, lang)): boolean => WAKES[lang].test(folded) || WAKES[lang].test(text);

/** Every match in the line, but for those that begin in the middle of a word or a number. */
function every(re: RegExp, line: string, r: Reader): RegExpExecArray[] {
  // `matchAll` goes on from where the last search with that pattern has stopped.
  re.lastIndex = 0;
  return [...line.matchAll(re)].filter((m) => m[0] && !(r.spaced && m.index && LETTER.test(line[m.index - 1])) && !cuts(line, m.index, m.index + m[0].length));
}

/** All of them in the line, for a number with a dot in it (`withColons`). */
function namedDays(folded: string, text: string, r: Reader, lang: Lang, now: Date): NamedDay[] {
  const all: NamedDay[] = [];
  const add = (re: RegExp, is: (m: RegExpExecArray, end: number) => NamedDay["is"] | null) => {
    for (const m of every(re, folded, r)) {
      const to = m.index + m[0].length;
      const its = is(m, to);
      if (its) all.push({ from: m.index, to, is: its });
    }
  };
  const off = (days: number): NamedDay["is"] => (day) => key(day) === key(noonOf(now, days));
  const weekday = (m: RegExpExecArray): NamedDay["is"] => { const its = r.dayOf(m[1]); return (day) => day.getDay() === its; };
  const other: NamedDay["is"] = () => false;
  add(r.re.day, weekday);
  // A short name is one right beside a number: "Mo 10.30", "10.30 пн". "So" is one in German only where it is written large.
  const short = (m: RegExpExecArray, end: number) =>
    (/^[\s,]*\d/.test(folded.slice(end)) || (!syllables(lang) && /\d\s+$/.test(folded.slice(0, m.index)))) && (lang !== "de" || /^\p{Lu}/u.test(text.slice(m.index))) ? weekday(m) : null;
  add(r.re.shortDay, short);
  add(r.re.ownShort, short);
  const monday = 7 - ((now.getDay() + 6) % 7);
  add(r.re.near, (m) => {
    const days = r.near.get(m[1].replace(/\s+/g, " ")) ?? 0;
    // "Next week 31.12" is any day of it.
    return days < 7 ? off(days) : (day) => day >= noonOf(now, monday) && day <= noonOf(now, Math.max(monday + 6, days));
  });
  add(r.re.tonight, () => off(0));
  add(r.re.dayPart, (m) => { const day = r.dayParts.get(m[1].replace(/\s+/g, " "))?.day; return day == null ? other : off(day); });
  // "Every day", "every two weeks", "on weekdays"; but "every year 8.10" is a birthday.
  add(r.re.single, (m) => (m[1] || m[2] ? other : null));
  add(r.re.everyUnit, (m) => (["day", "week"].includes(r.units.get(m[2] ?? m[4]) ?? "") ? other : null));
  for (const re of [r.re.everyDay, r.re.onDays, r.re.dayRun, r.re.workdays, r.re.date, r.re.monthDay]) add(re, () => other);
  add(/\d{4}-\d{2}-\d{2}|\d{1,2}[./]\d{1,2}[./](?:\d{4}|\d{2})(?!\d)|\d{1,2}\/\d{1,2}|\d{1,2}\.\d{1,2}\.(?=\s)/gu, () => other);
  return all;
}

/** "Подарки 24.12", "встреча 15.30": what has versions is written in other letters. */
const isPlain = (ahead: string) => /[а-яіїєґ]\s+$/.test(ahead) && !/(?:^|\s)верс\S*\s+$/.test(ahead);

/**
 * "Pazartesi 10.30", "morgen 8.10", "saat 04.00": a time that was written with a dot gets its colon, and is from there on what it
 * would be with one. A number that may as well be a date stays one (`dates`): "24.12 prezenty", "08.10 doktor". But beside another day
 * it is one only where it is that day, "Cuma 25.12", "yarın 25.12", and else a time. A price, a version or a page keeps its dot.
 */
function withColons(folded: string, text: string, r: Reader, lang: Lang, now: Date): { line: string; dates: Set<number> } {
  const dates = new Set<number>();
  // In the middle of a word or a number it is neither: "v2.10", "1.10.20".
  const numbers = folded.includes(".") ? every(DOTTED, folded, r).filter((m) => !m.index || !PART_OF_A_NUMBER.test(folded[m.index - 1])) : [];
  if (!numbers.length) return { line: folded, dates };
  const named = namedDays(folded, text, r, lang, now);
  const parts = every(r.re.part, folded, r).map((m) => ({ from: m.index, to: m.index + m[0].length }));
  /** Something else says at what time: "Montag 08.10 um 15 Uhr". */
  const isElsewhere = () => {
    const rest = numbers.reduce((left, m) => left.slice(0, m.index) + " ".repeat(m[0].length) + left.slice(m.index + m[0].length), folded);
    return [r.re.time, r.re.at, r.re.oclock, r.re.suffix].some((re) => every(re, rest, r).some((m) => /\d/.test(m[0])));
  };
  /** The hour stands right behind the number that ends at `to`: "5.12 | 10.30", "12.26 | 晚上9点". */
  const isHourBehind = (to: number, next: RegExpExecArray | undefined) =>
    (!!next && Number(next[1]) < 24 && Number(next[2]) < 60 && (/^\s*[にの]?\s*$/.test(folded.slice(to, next.index)) || r.re.led.test(folded.slice(to, next.index)) || r.re.through.test(folded.slice(to, next.index))))
    || [r.re.time, r.re.at, r.re.oclock].some((re) => every(re, folded, r).some((m) => m.index >= to && /\d/.test(m[0]) && r.re.through.test(folded.slice(to, m.index))));
  /** The one before, and whether it was a time. */
  let last: { to: number; time: boolean } | null = null;

  const what = (m: RegExpExecArray, next: RegExpExecArray | undefined): "time" | "date" | null => {
    const [from, to] = [m.index, m.index + m[0].length];
    const [ahead, behind] = [folded.slice(0, from), folded.slice(to)];
    if (AMOUNT.test(behind) || PRICE.test(ahead) || VERSIONED.test(ahead) || isNumbered(ahead, r)) return null;
    const [h, min] = [Number(m[1]), Number(m[2])];
    const canBe = min < 60 && (h < 24 || (h === 24 && !min));
    // "08.10-10.30": what one of the two can't be, the other isn't.
    const isTwo = !!next && /^\s*[-–—~〜～]\s*$/.test(folded.slice(to, next.index));
    const day = !DAY_DOTS.test(lang) || (isTwo && !dayOfNumbers(next, now, lang)) ? null : dayOfNumbers(m, now, lang);
    r.re.clockWord.lastIndex = 0;
    const its = r.re.clockWord.exec(behind);
    // "26.12 at 10.30", "meet on 5.12", "12.26 10.30 会議": it is a date by what stands beside it, or because it can be no time.
    const written = isTwo || its ? null : dayOfNumbers(m, now, lang);
    if (written) {
      const others = named.filter((n) => n.to <= from || n.from >= to);
      const begins = () => !DAY_DOTS.test(lang) && r.leads.test(ahead) && (isHourBehind(to, next) || isElsewhere());
      const says = syllables(lang) ? isHourBehind(to, next) : ON_DAY[lang]?.test(ahead) || (canBe ? begins() : !PAID.test(folded));
      if (says && (!others.length || others.some((n) => n.is(written)))) return "date";
    }
    // Beside what rings or wakes it is a time: "alarm 7.15", "réveil 7.15".
    if (canBe && (ALARM.test(folded) || wakes(text, lang, folded)) && (numbers.length === 1 || m === numbers[numbers.length - 1]) && !isElsewhere()) return "time";
    // "Saat 10.30", "10.30 Uhr", "10.30'da": it says itself what it is. "24.12'de" can only be a day.
    if (r.re.led.test(ahead) || LABEL.test(ahead) || /^\s*[ap]\.?\s?m(?!\p{L})/u.test(behind) || OF_DAY.test(behind)) return canBe ? "time" : null;
    if (its) return canBe && !(day && /itibaren$/.test(its[0]) && isElsewhere()) ? "time" : lang === "tr" && day ? "date" : null;
    // "24.12. Geschenke" is how a date is written.
    if (day && /^\.\s+\S/.test(behind)) return "date";
    const joint = last && r.joint.exec(folded.slice(last.to, from));
    // "08.10-09.10", "9.00 ve 21.00"; "24.12-26.12", but "24.12 10.30".
    if (joint && last!.time && joint[0].trim()) return canBe ? "time" : null;
    if (joint && !last!.time) return canBe && !joint[1] ? "time" : day ? "date" : null;

    const others = named.filter((n) => n.to <= from || n.from >= to);
    // A date that is that weekday by chance, months from now, is still a time, if it is one that somebody would name: nobody goes to the dentist at 03:05.
    const isSoon = !!day && (day.getTime() - noonOf(now).getTime()) / DAY <= SOON;
    if (day && (isSoon || h < DAWN || min % 5) && others.some((n) => n.is(day))) return "date";
    const [evening, follows] = [parts.some((p) => p.to <= from && !folded.slice(p.to, from).trim()), parts.some((p) => p.from >= to && !folded.slice(to, p.from).trim())];
    const name = every(r.re.itsName, ahead, r).pop();
    /** Where a date may stand: at the beginning, behind the name of its day, or with a nought before it. */
    const placed = m[1][0] === "0" || isPlain(ahead) || r.leads.test(ahead.slice(name ? name.index + name[0].length : 0));
    if (!others.length && !evening && !(follows && !day)) {
      if (day && placed) return "date";
      return canBe && (ahead.trim() ? isPlain(ahead) && !behind.trim() : /^[,:;]?\s/.test(behind)) ? "time" : null;
    }
    /** The word before it is no name of a thing that has versions: "Pazartesi toplantı 10.30". German writes every noun large. */
    const word = /(\S+)\s+$/.exec(text.slice(0, from))?.[1] ?? "";
    const isWord = /^\p{L}[\p{L}\p{M}'’-]*$/u.test(word) && (lang === "de" || !/^\p{Lu}/u.test(word) || !text.slice(0, from).trim().includes(" "));
    const stands = evening || !ahead.trim() || m[1][0] === "0" || others.some((n) => n.to <= from && r.re.through.test(folded.slice(n.to, from)))
      || (isSaid(h, min) && (follows || others.some((n) => n.from >= to && r.re.through.test(folded.slice(to, n.from))) || (isWord && !behind.replace(".", "").trim())));
    return canBe && stands && (r.runsOn.test(behind) || !isElsewhere()) ? "time" : day && placed ? "date" : null;
  };

  let line = folded;
  for (const [i, m] of numbers.entries()) {
    const its = what(m, numbers[i + 1]);
    if (its === "date") dates.add(m.index);
    if (its === "time") line = `${line.slice(0, m.index)}${m[1]}:${m[2]}${line.slice(m.index + m[0].length)}`;
    last = its && { to: m.index + m[0].length, time: its === "time" };
  }
  return { line, dates };
}

function readIn(line: string, now: Date, lang: Lang, once = false): When | null {
  const text = line.replace(/\s/g, " ");
  const r = reader(lang);
  const { line: whole, dates } = withColons(foldLine(text, lang).replace(AFTER_TIME, "$1 "), text, r, lang, now);
  const several = once ? null : apart(whole, dates, r, lang);
  const plain = several ?? withoutEnd(whole, r);
  const folded = plain?.folded ?? whole;
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);
  /** The first match that lies in what nobody has taken yet, and passes. */
  const find = (re: RegExp, ok: (m: RegExpExecArray) => boolean = () => true, notAfter: RegExp | null = r.spaced ? LETTER : null): RegExpExecArray | null => {
    re.lastIndex = 0;
    for (let m = re.exec(folded); m; m = re.exec(folded)) {
      // In the middle of a word or a number: on from the next sign.
      if (!m[0] || (m.index && notAfter?.test(folded[m.index - 1]))) re.lastIndex = m.index + (folded.codePointAt(m.index)! > 0xffff ? 2 : 1);
      // Somebody has the beginning of it: what is left may be one still ("每周一" and 三点).
      else if (!free(m.index, m.index + m[0].length) || cuts(folded, m.index, m.index + m[0].length)) re.lastIndex = m.index + 1;
      else if (ok(m)) return m;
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
  const between = r.leads;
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
      on.push(dayOf(next[1] ?? next[2]));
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
  const everySo = (): Repeat | null => {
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
  /** With the days that stand before `start`, joined to what stands there: "salı ve | cuma akşamları". */
  const andBefore = (start: number, on: number[]): number[] => {
    for (;;) {
      r.re.dayBefore.lastIndex = 0;
      const day = r.re.dayBefore.exec(folded.slice(0, start));
      if (!day) return [...new Set(on)].sort((a, b) => a - b);
      on.push(dayOf(day[2]));
      taken.push([day.index + day[1].length, start]);
      start = day.index + day[1].length;
    }
  };
  /** "How hot is it on the sun": no Sunday has an article. */
  const isTheSun = (x: RegExpExecArray) => lang === "en" && /\bthe\s+$/.test(folded.slice(0, x.index + x[0].indexOf(x[1])));
  /** The days whose evenings, or mornings, are meant; none: all of them. */
  const itsDays = (x: RegExpExecArray): number[] => {
    const on = lang === "tr" ? andBefore(x.index, []) : [];
    if (on.length) return on;
    const end = x.index + x[0].length;
    r.re.dayBehind.lastIndex = 0;
    const day = r.re.dayBehind.exec(folded.slice(end));
    if (!day) return on;
    taken.push([end, end + day[0].length]);
    return more([dayOf(day[1])]);
  };
  let date = null as Date | null;
  // Before "todo dia", which is every day: "todo dia 10" is the tenth of every month.
  let m = find(r.re.monthDay, (x) => !!x[1] && inMonth(x));
  if (m) {
    repeat = { every: "month", n: 1 };
    date = nextOn(Number(m[2]));
    take(m);
  } else if ((m = find(r.re.otherDay))) {
    take(m);
    repeat = { every: "week", n: 2, on: more([dayOf(m.slice(1).find(Boolean) ?? "")]) };
  } else if ((m = find(r.re.dayRun))) {
    take(m);
    const signs = lang === "ja" ? "日月火水木金土" : "日一二三四五六";
    const on = [...m[1].replace(/天/g, "日")].map((sign) => signs.indexOf(sign)).filter((day) => day >= 0);
    repeat = { every: "week", n: 1, on: [...new Set(on)].sort((a, b) => a - b) };
    // "W niedzielę" is on Sunday, "w niedziele" on Sundays: the mark at its end tells.
  } else if ((m = find(r.re.everyDay) ?? find(r.re.onDays, (x) => !/ę$/i.test(text.slice(x.index, x.index + x[0].length))))) {
    take(m);
    repeat = { every: "week", n: 1, on: andBefore(m.index, more([dayOf(m[1])])) };
    // "alle zwei Wochen freitags", "каждые две недели по пятницам"
    const weeks = everySo();
    if (weeks?.every === "week") repeat.n = weeks.n;
  } else if ((m = find(r.re.dayPart, (x) => dayPart(x)?.day === null))) {
    take(m);
    part = dayPart(m)!.part;
    const on = itsDays(m);
    repeat = on.length ? { every: "week", n: 1, on } : { every: "day", n: 1 };
  } else if ((m = find(r.re.workdays, (x) => !isRange(x) || /\d/.test(folded.slice(0, x.index) + folded.slice(x.index + x[0].length))))) {
    repeat = { every: "week", n: 1, on: [1, 2, 3, 4, 5] };
    take(m);
  } else if ((m = find(r.re.single, (x) => !describes(x)))) {
    repeat = { every: m[1] ? "day" : m[2] ? "week" : m[3] ? "month" : "year", n: 1 };
    take(m);
  } else repeat = everySo();
  // "every 2 weeks on Monday", "weekly on Tuesday"
  const weekday = () => {
    if (repeat?.every !== "week" || repeat.on) return;
    const day = find(r.re.day, (x) => beside(x) || atEdge(x));
    if (!day) return;
    take(day);
    repeat.on = andBefore(day.index, more([dayOf(day[1])]));
  };
  weekday();
  // "Hafta içi her sabah", "werktags jeden Morgen", 工作日每天: every day of those.
  if (repeat?.every === "day" && repeat.n === 1 && (m = find(r.re.workdays, beside))) {
    take(m);
    repeat = { every: "week", n: 1, on: [1, 2, 3, 4, 5] };
  } else if (repeat?.on?.join() === "1,2,3,4,5" && (m = find(r.re.single, (x) => !!x[1] && beside(x)))) take(m);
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
    // Half a day more is twelve hours.
    else if (unit === "day") {
      days += Math.floor(n);
      if (n % 1) from = (from ?? 0) + (n % 1) * DAY;
    }
    else if (unit === "week") days += Math.round(n * 7);
    else if (unit === "month") monthsAhead += Math.round(n);
    else if (unit === "year") monthsAhead += Math.round(n * 12);
  };
  const addLength = ({ groups: g = {} }: RegExpExecArray) => {
    if (g.w) return add(r.named.get(g.w.replace(/\s+/g, " ")) ?? 0, "minute");
    add((g.n ? r.count(g.n) : g.h ? 0.5 : 1) + (g.b || g.a ? 0.5 : 0), r.units.get(g.u));
    if (g.n2) add(r.count(g.n2), r.units.get(g.u2));
    if (g.n3) add(r.count(g.n3), r.units.get(g.u3));
  };
  /** Monday to Sunday, everywhere: "next Friday" is the one of the week after this. */
  const nextWeekday = (x: RegExpExecArray) => noonOf(now, ((dayOf(x[1] ?? x[2]) + 6) % 7) - ((now.getDay() + 6) % 7) + (x[0].startsWith("下下") ? 14 : 7));
  if (!repeat && (m = find(r.re.nextDay))) {
    date = nextWeekday(m);
    take(m);
  }
  // Vietnamese "sáu mươi phút" is sixty minutes, "sau mười phút" in ten: only the marks tell. "15 giờ thứ Sáu" is
  // three o'clock on Friday, and what stands behind "lúc" is an hour, never so many of them.
  const six = (x: RegExpExecArray) => lang === "vi" && /^sáu/i.test(text.slice(x.index));
  /** "Sau giờ làm" is after work, and not at six. */
  const isAfter = (x: RegExpExecArray) => lang === "vi" && /^sau\s/.test(x[0]) && !six(x);
  const friday = (x: RegExpExecArray) => lang === "vi" && (/sáu$/i.test(text.slice(0, x.index + x[0].length)) || /thu sau$/.test(x[0]));
  const isHour = (x: RegExpExecArray) => r.clockish.has(x.groups?.u ?? "") && r.re.led.test(folded.slice(0, x.index));
  /** "Za kwadrans dziewiąta" is a quarter to nine, and no quarter of an hour from now. */
  const isQuarter = (x: RegExpExecArray) => {
    r.re.quarter.lastIndex = x.index;
    return r.quarters.size > 0 && r.re.quarter.exec(folded)?.index === x.index;
  };
  const span = repeat || date ? null : find(r.re.fromSpan, (x) => !six(x) && !isQuarter(x)) ?? find(r.re.spanFrom, (x) => !friday(x) && !isHour(x) && !isQuarter(x));
  if (span) {
    addLength(span);
    take(span);
  }

  // ── A day ──
  if (days || monthsAhead) date = monthsAhead ? new Date(now.getFullYear(), now.getMonth() + monthsAhead, now.getDate() + days, 12) : noonOf(now, days);
  /** With a repeat, the day it begins on: "her yıl 5 Mayıs". */
  const begins = !!repeat && !repeat.on;
  /** From where to where the line says that something begins on that day; null where it doesn't. */
  const starts = (x: RegExpExecArray | [number, number]): [number, number] | null => {
    const [a, b] = "index" in x ? [x.index, x.index + x[0].length] : x;
    const before = r.starts[0].exec(folded.slice(0, a));
    const behind = r.starts[1].exec(folded.slice(b));
    return before ? [before.index + before[1].length, b] : behind ? [a, b + behind[0].length] : null;
  };
  /** "Mañana" in "por la mañana" and "Morgen" in "Montag Morgen" are the morning; "Mai" in "gọi Mai" is somebody. */
  const isDay = (x: RegExpExecArray) => {
    r.re.part.lastIndex = r.re.afterDay.lastIndex = 0;
    if ([...folded.matchAll(r.re.part)].some((p) => p.index <= x.index && p.index + p[0].length >= x.index + x[0].length)) return false;
    if (r.behind.has(x[1]) && r.re.afterDay.test(folded.slice(0, x.index))) return false;
    const ahead = folded.slice(0, x.index);
    // "Guten Morgen", "goede morgen"; "gọi Mai" and "hoa mai".
    if (/(?:^|\s)(?:guten|goede)\s$/.test(ahead)) return false;
    return !(lang === "vi" && x[1] === "mai" && (/(?:^|\s)(?:hoa|cay|canh)\s$/.test(ahead) || (x.index > 0 && /^M/.test(text.slice(x.index)))));
  };
  /** "Viernes 25", "vendredi 25 à 15h", "Freitag 25.": the Friday that is a 25th, where one is near. */
  const itsNumber = (day: number) => {
    const [, end] = taken[taken.length - 1];
    const n = r.re.itsNumber.exec(folded.slice(end));
    const at = n && Array.from({ length: 60 }, (_, ahead) => noonOf(now, ahead)).find((x) => x.getDay() === day && x.getDate() === Number(n[1]));
    if (!at) return;
    date = at;
    taken.push([end, end + n[0].length]);
  };
  /** Two numbers for a date. With a dot `withColons` has seen to it; "24-12 cadeaus" is a day, "10-12 cadeaus" ten to twelve of them. */
  const isDate = (x: RegExpExecArray) => {
    if (x[0].includes(".")) return dates.has(x.index);
    const [ahead, behind] = [folded.slice(0, x.index), folded.slice(x.index + x[0].length)];
    r.re.clockWord.lastIndex = 0;
    return !r.re.led.test(ahead) && !r.re.clockWord.test(behind) && !AMOUNT.test(behind) && (x[2][0] === "0" || Number(x[1]) > Number(x[2]));
  };
  const nameDay = (x: RegExpExecArray) => !VERSIONED.test(folded.slice(0, x.index)) && !!dayOfNumbers(x, now, lang);
  /** "Lần thứ 2" is the second time. */
  const isNth = (x: RegExpExecArray) => lang === "vi" && /(?:^|\s)lan\s$/.test(folded.slice(0, x.index));
  /**
   * The day the line names. Beside a rule that is the one it begins on, and of a weekday, "tomorrow" or "next month" only
   * where the line says so (`starts`): "starting Monday every day", "pazartesiden itibaren her sabah".
   */
  const readDay = (starting: boolean) => {
    const ok = (x: RegExpExecArray) => !starting || !!starts(x);
    const any = !begins && !repeat || starting;
    if (starting && (m = find(r.re.nextDay, ok))) {
      date = nextWeekday(m);
      take(m);
    } else if (any && (m = find(r.re.dayPart, (x) => ok(x) && dayPart(x)?.day != null))) {
      const { part: its, day } = dayPart(m)!;
      date = noonOf(now, day!);
      part = its;
      take(m);
    } else if (any && (m = find(r.re.tonight, ok))) {
      date = today;
      part = "evening";
      take(m);
    } else if ((m = find(r.re.date, (x) => ok(x) && isMonth(x, text, lang)))) {
      const { month, day, year } = monthDay(m, r, lang);
      // The next one there is: the 29th of February in a year that has it.
      const at = year == null ? nextDate(month, day, now) : new Date(year, month, day, 12);
      if (at?.getMonth() === month) {
        date = at;
        take(m);
      }
    } else if ((m = find(/(\d{4})-(\d{2})-(\d{2})(?!\d)/gu, (x) => ok(x) && nameDay(x), PART_OF_A_NUMBER))
      || (m = find(/(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2})|\.)(?![\d/])/gu, (x) => ok(x) && nameDay(x), PART_OF_A_NUMBER))
      || (m = find(/(\d{1,2})\/(\d{1,2})(?![\d/])/gu, (x) => x[0] !== "24/7" && ok(x) && nameDay(x), PART_OF_A_NUMBER))
      || (m = find(r.re.dayMonth, (x) => ok(x) && isDate(x) && nameDay(x), PART_OF_A_NUMBER))) {
      date = dayOfNumbers(m, now, lang);
      take(m);
    } else if ((!repeat || repeat.every === "month" || starting) && (m = find(r.re.monthDay, (x) => ok(x) && inMonth(x)))) {
      take(m);
      const next = find(r.re.nextMonth, beside);
      if (next) take(next);
      const at = new Date(now.getFullYear(), now.getMonth() + 1, Number(m[2]), 12);
      // "下个月28号", "gelecek ayın 28'inde": not the 28th that is to come this month.
      date = (next || (lang === "tr" && /(?:^|\s)(?:gelecek|onumuzdeki)\s$/.test(folded.slice(0, m.index)))) && at.getDate() === Number(m[2]) ? at : nextOn(Number(m[2]));
    } else if ((m = find(r.re.near, (x) => ok(x) && isDay(x) && (any || beside(x))))) {
      date = noonOf(now, r.near.get(m[1].replace(/\s+/g, " ")) ?? 0);
      take(m);
      partBehind();
    } else if (any && (m = find(r.re.nextMonth, ok))) {
      date = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12);
      take(m);
    } else if (any && ((m = find(r.re.day, (x) => ok(x) && !isNth(x))) || (m = find(r.re.shortDay, (x) => (starting ? ok(x) : atEdge(x)) && !isTheSun(x))))) {
      const ahead = (dayOf(m[1]) - now.getDay() + 7) % 7;
      date = noonOf(now, ahead);
      take(m);
      itsNumber(dayOf(m[1]));
      partBehind();
    }
    // "Freitag, den 25. Dezember", "12月25日(金)": the day's own name beside its date says nothing new. Another day's does.
    const on = date?.getDay();
    if (on != null && (m = find(r.re.itsName, (x) => beside(x) && dayOf(x[1] ?? x[2] ?? x[3]) === on, syllables(lang) ? null : LETTER))) take(m);
    // So does "tomorrow" beside its date, "yarın 25.12", and a date beside "this evening".
    const same = (day: Date | null) => !!date && !!day && key(day) === key(date);
    if (date && (m = find(r.re.near, (x) => beside(x) && same(noonOf(now, r.near.get(x[1].replace(/\s+/g, " ")) ?? 0))))) take(m);
    if (date && dates.size && (m = find(r.re.dayMonth, (x) => beside(x) && isDate(x) && same(dayOfNumbers(x, now, lang)), PART_OF_A_NUMBER))) take(m);
  };
  if (repeat) {
    readDay(true);
    // The word that says so goes with it.
    const says = date && taken.length > often ? starts(taken[often]) : null;
    if (says) taken[often] = says;
  }
  if ((!repeat || begins) && !span && !date) readDay(false);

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
  /** "В полпервого" is half past twelve, "вымыть пол первого этажа" washes a floor. */
  const isFloor = (x: RegExpExecArray) => lang === "ru" && /^пол\s/.test(x[0]) && !beside(x);
  /** "Ten past eight", but "from ten to twelve" is two hours long, "10 to 12" as well, and "ten after lunch" nothing of the kind. */
  const isPast = (x: RegExpExecArray) => {
    const { at, n, to: until, h } = x.groups!;
    const isUntil = !!until && r.words.until.split("|").includes(until);
    return r.count(n) % 5 === 0 && r.count(n) <= 30 && r.count(h) <= 24 && !(/^\d/.test(n) && isUntil) && !r.span[0].test(folded.slice(0, x.index)) && (!!at || beside(x) || (atEdge(x) && !/^\d/.test(n)));
  };
  /** Whether it says an hour. "一点" is "a bit": one sign alone is an hour only after a part of the day, or with a half. */
  const hourly = (x: RegExpExecArray) => {
    const { h = "", half, lack } = x.groups ?? {};
    if (/^\d/.test(h) || lack) return true;
    if (isAfter(x)) return false;
    // "À trois heures" is a time of day, "trois heures" three hours: where one word says both.
    if (/^(fr|nl|pt-BR|ru|uk)$/.test(lang)) return r.re.led.test(folded.slice(0, x.index)) || !!partBefore(x.index);
    if (!dense(lang) || h.length > 1 || half) return true;
    // "明天三点", "每周一三点": right behind a day it is one, too.
    if (taken.some(([, end]) => end === x.index)) return true;
    r.re.part.lastIndex = 0;
    return [...folded.slice(0, x.index).matchAll(r.re.part)].some((p) => p.index + p[0].length === x.index);
  };
  /** "Dinner at eight", but no "look at two houses today". "Às três" is at three, "as três irmãs" are the three sisters. */
  const inWords = (x: RegExpExecArray) => {
    r.re.part.lastIndex = 0;
    const behind = folded.slice(x.index + x[0].length);
    // "Кино в восемь вечера", "dinner at eight in the evening"; but two evening dresses are no hour.
    const its = r.re.part.exec(behind);
    const itsPart = !!its && !behind.slice(0, its.index).trim() && (lang !== "en" || its[0].includes(" "));
    /** "Tomorrow morning at eight", "domani mattina alle otto": the part of the day stands between them. */
    const evening = partBefore(x.index);
    // "Раз в час" is every hour, "100 км в час" how fast it goes.
    if (x[1] === "час" && /(?:^|\s)раза?\s+$|\d\s*\S+\s+$/.test(folded.slice(0, x.index))) return false;
    return /^(tr|es|id)$/.test(lang) || !!evening || ((atEdge(x) || itsPart) && (lang !== "pt-BR" || /^à/i.test(text.slice(x.index))));
  };
  /** The part of the day right before `at` that belongs to what was read, or begins the line: "yarın *sabah* | sekizde", "*akşam* | 8 film". */
  const partBefore = (at: number): Part | null => {
    for (const p of every(r.re.part, folded.slice(0, at), r)) {
      if (!between.test(folded.slice(p.index + p[0].length, at))) continue;
      const ahead = folded.slice(0, p.index);
      if (!ahead.trim() || taken.some(([a, b]) => (b <= p.index ? r.re.through.test(folded.slice(b, p.index)) : a <= p.index))) return (Object.keys(PARTS) as Part[])[p.slice(1).findIndex(Boolean)];
    }
    // "Bu akşam dokuzda", "her sabah yedide", "Freitagabend um acht": it was read with its day.
    return part && taken.some(([, b]) => b <= at && between.test(folded.slice(b, at))) ? part : null;
  };
  /** Whether so many o'clock can be in that part of the day: "akşam onda" is at ten, "akşam birde süt al" no hour at all. */
  const fits = (h: number, its: Part) => (h > 12 ? h < 24 : { morning: h >= 4 && h < 12, noon: h >= 11 || h <= 2, afternoon: h <= 6 || h === 12, evening: h >= 5 && h < 12, night: h >= 8 || h <= 5 }[its]);
  /** "3'te", "5'e kadar", "sekizde"; but no page, and none of two that were found to be no hours ("1'den 10'a kadar say"). */
  const isOclock = (x: RegExpExecArray) => {
    const [ahead, behind] = [folded.slice(0, x.index), folded.slice(x.index + x[0].length)];
    const { h = "", m: min, half, mw, tail = "" } = x.groups ?? {};
    if (r.count(h) > 24 || isNumbered(ahead, r) || VERSIONED.test(ahead) || /^\s+kadar\s+say/.test(behind)) return false;
    // "Yarın 8 de kahvaltı", "yarın sabah sekiz de"; but "5 de ekmek al" buys five more, "bir de süt al" also some milk, and "10 da 9" is nine of ten.
    if (/^\s+[dt][ae]$/.test(tail) && !min && !half && !mw) {
      const its = partBefore(x.index);
      if (/^\d/.test(h) ? /^\s+\d/.test(behind) || !(its || beside(x)) : h === "bir" || !its || !fits(r.count(h), its)) return false;
    }
    if (/^\d/.test(h)) return !/\d'?[dt][ae]n\s+$/.test(ahead) && !(/[dt][ae]n$/.test(x[0]) && /^\s+\d{1,2}'?y?[ae](?!\p{L})/u.test(behind));
    // "Sekize böl", "ikiden fazla": of the cases only "at eight", "until eight" and "after eight" are hours.
    if (/^y?[ae]$/.test(tail) ? !/^\s+(?:kadar|dogru)(?!\p{L})/u.test(behind) : /^[dt][ae]n$/.test(tail)) return false;
    // "Üçte bir" is a third, "beşte biri" a fifth of it, "ikide bir" every now and then; "otuz dokuzda" no hour.
    const share = r.share.exec(behind);
    if ((share && r.count(share[1]) < r.count(h)) || r.tens.test(ahead)) return false;
    // "Onda kalacağım" is at his place, "birde süt al" typed for "bir de süt al", "ondan sonra" after that; "bire kadar" is until one.
    if (!/^(?:on|bir)$/.test(h) || min || half || mw || /^\s/.test(tail) || r.re.led.test(ahead) || (/^y?[ae]$/.test(tail) && (h === "bir" || beside(x)))) return true;
    const its = /^[dt][ae]$/.test(tail) && !/^\s+kal/.test(behind) ? partBefore(x.index) : null;
    return !!its && fits(r.count(h), its);
  };
  /**
   * "Yarın sabah 8 kahvaltı", "tomorrow morning eight thirty run", "bu akşam 9": an hour right behind a part of the day, with nothing that
   * says so. "Yarın sabah 8 yumurta al" is eight eggs. Where it isn't certain, the hour counts, if a count of things would hardly be so
   * large, and the number stays in the text all the same: nothing is lost.
   */
  const barely = () => {
    const ends = every(r.re.part, folded, r).map((p) => p.index + p[0].length).concat(taken.map(([, b]) => b)).sort((a, b) => b - a);
    for (const end of ends) {
      r.re.bareHour.lastIndex = 0;
      const x = r.re.bareHour.exec(folded.slice(end));
      if (!x || !free(end, end + x[0].length)) continue;
      const { h = "", half, mw } = x.groups ?? {};
      const [hour, behind] = [r.count(h), folded.slice(end + x[0].length)];
      const its = partBefore(end);
      const whole = !!(half || mw);
      if (its ? !fits(hour, its) : !whole || !taken.some(([, b]) => b === end) || hour > 24) continue;
      // "Besok malam dua film" are two films, and none at two in the night; and "on şınav" ten push-ups, where "sınav" is an exam.
      const certain = whole || !behind.trim() || (r.begins.test(behind) && !(its === "night" && hour < DAWN) && !/^\s+şınav/iu.test(text.slice(end + x[0].length)));
      if (!certain && (hour < DAWN || !(date || repeat) || r.many.test(behind) || AMOUNT.test(behind))) continue;
      const is: [number, number] = [its ? hourOf(hour, its) : hour, mw ? r.count(mw) : half ? 30 : 0];
      // One that has gone by today was rather so many of something.
      if (!certain && !repeat && date && key(date) === key(now) && is[0] * 60 + is[1] <= now.getHours() * 60 + now.getMinutes()) continue;
      if (!set(is[0], is[1], !!its)) continue;
      part ??= its;
      if (certain) taken.push([end, end + x[0].length]);
      return;
    }
  };
  if (from == null) {
    const clock = find(r.re.time, undefined, /[\d.,:]/);
    const twelve = clock ? null : find(/(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s?m\.?(?!\p{L})/gu, undefined, /[\p{L}\d.,:]/u);
    const said = clock ?? twelve;
    if (said) {
      const [h, min] = [Number(said[1]), Number(said[2] ?? 0)];
      // "9:05" is a time of the morning; "3:30" hardly anybody's of the night, unless it is written "03:30".
      if (said[3] ? h >= 1 && h <= 12 && set((h % 12) + (said[3] === "p" ? 12 : 0), min, true) : set(h, min, h >= DAWN || said[1][0] === "0")) take(said);
    } else if ((m = find(r.re.twelve))) {
      const { h, mw, half } = m.groups!;
      if (r.count(h) <= 12 && set((r.count(h) % 12) + (half === "p" ? 12 : 0), mw ? r.count(mw) : 0, true)) take(m);
    } else if ((m = find(r.re.ofPart))) {
      if (set(r.count(m.groups!.h), 0, false)) {
        part = r.partOf.get(m.groups!.p) ?? part;
        take(m);
      }
    } else if ((m = find(r.re.quarter))) {
      const at = r.count(m.groups!.h) * 60 + (r.quarters.get(m.groups!.by.replace(/\s+/g, " ")) ?? 0);
      if (set(Math.floor(at / 60) || 12, at % 60, false)) take(m);
    } else if ((m = find(r.re.past, isPast))) {
      const { n, past, h } = m.groups!;
      const at = r.count(h) * 60 + (past ? 1 : -1) * r.count(n);
      if (set(Math.floor(at / 60) || 12, at % 60, false)) take(m);
    } else if ((m = find(r.re.halfHour, (x) => !isFloor(x)))) {
      // "half past 3"; but "halb 4" is on the way to it.
      const hour = r.count(m[1]) - Number(MORE_WORDS[lang]?.halfHour?.[0]);
      if (set(hour || 12, 30, false)) take(m);
    } else if ((m = find(r.re.oclock, hourly)) || (m = find(r.re.suffix, isOclock)) || (m = find(r.re.at, (x) => (/^\d/.test(x[1]) ? Number(x[1]) <= 24 : inWords(x))))) {
      const { h = "", m: min, m2, mw, half, quarter, lack, lacks = lack, less = lacks } = m.groups ?? {};
      const past = lacks ? (lacks === "一刻" ? 15 : han(lacks.replace("分", ""))) : Number(min ?? m2 ?? (mw ? r.count(mw) : half ? 30 : quarter ? han(quarter) * 15 : 0));
      // "9時15分前" and "差一刻九点" are a quarter to nine. "Saat 04'te": a nought before it says which half of the day it is.
      if (set(less && past ? (r.count(h) + 23) % 24 : r.count(h), less && past ? 60 - past : past, h[0] === "0")) take(m);
    }
    // "Saat yarımda" is half past twelve; but "film yarımda kaldı" has stopped halfway.
    if (!time && lang === "tr" && (m = find(/(?:saat\s+)?yarim(?:'?da|a\s+kadar)(?!\p{L})/gu, (x) => /^saat/.test(x[0]) || (beside(x) && !/^\s+kal/.test(folded.slice(x.index + x[0].length))))) && set(12, 30, true)) take(m);
    if (!time) barely();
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
    // "Fri 9:00": beside a time a short name is one. German writes its two letters large: "so 9:30" is no Sunday. One sign
    // is one only before it: "金 15時", but "15時 水を飲む" is a glass of water, and "9시 일" work.
    const near2 = (x: RegExpExecArray) => beside(x) && (!syllables(lang) || taken.some(([a]) => a > x.index)) && (lang !== "de" || /^\p{Lu}/u.test(text.slice(x.index)));
    if (time && !date && !repeat && !span && (m = find(r.re.shortDay, atEdge) ?? find(r.re.ownShort, near2))) {
      date = noonOf(now, (dayOf(m[1]) - now.getDay() + 7) % 7);
      take(m);
      late = taken.length - 1;
    }
    // "tomorrow evening", "akşam 8'de"; an evening dress and a 朝会 at nine are none.
    // "Ăn tối" and "저녁 식사" are dinner, at whatever hour, and "thứ Sáu tới" is the coming Friday.
    const isOther = (x: RegExpExecArray) => (lang === "ko" && !!time && /^\s*(?:식사|약속|밥)/.test(folded.slice(x.index + x[0].length))) || lang === "vi" && (/(?:^|\s)(?:an|com|bua)\s$/.test(folded.slice(0, x.index)) || /tới/i.test(text.slice(x.index, x.index + x[0].length)))
      // "No llegues tarde mañana", "não chegue tarde" and "más tarde" are late, and no afternoon.
      || (/^(es|pt-BR)$/.test(lang) && x[0] === "tarde" && /(?:^|\s)(?:(?:lleg|cheg)\p{L}+|mas|mais|muy|muito|demasiado)\s$/u.test(folded.slice(0, x.index)));
    // "Friday night", "tomorrow evening"; but a "movie night Friday" is what it is about, and at 7 it is evening all the same.
    const isMeal = (x: RegExpExecArray) => lang === "tr" && /^\s+yeme/.test(folded.slice(x.index + x[0].length));
    const isAbout = (x: RegExpExecArray) => lang === "en" && /^(?:morning|afternoon|evening|night)$/.test(x[0]) && !taken.some(([, end]) => end <= x.index && between.test(folded.slice(end, x.index)));
    const daypart = (x: RegExpExecArray) => beside(x) && !isOther(x) && (r.spaced || !time || !/^\s*\p{L}/u.test(folded.slice(x.index + x[0].length)) || taken.some(([a]) => a === x.index + x[0].length));
    if ((time || date || repeat) && (m = find(r.re.part, daypart))) {
      const about = isAbout(m);
      if (time || !about) part ??= (Object.keys(PARTS) as Part[])[m.slice(1).findIndex(Boolean)];
      // "Yarın akşam yemeği" is in the evening, and still a dinner.
      if (!about && !isMeal(m)) take(m);
    }
    // "Monday 9:00 weekly review": the time stood between them.
    const before = taken.length;
    weekday();
    if (taken.length > before) again = before;
  }

  // "30 min" and nothing else about when: that long from now, where it stands at either end.
  let isBare = false;
  if (!span && !date && !repeat && !time && !part) {
    const short = ({ groups: g = {} }: RegExpExecArray) => !!g.w || (!(g.n && /\d/.test(g.n) && r.clockish.has(g.u)) && ["second", "minute", "hour"].includes(r.units.get(g.u) ?? ""));
    // "2 saatlik toplantı" lasts so long; "2 saatlik sayaç" is one.
    const lasts = (x: RegExpExecArray) => lang === "tr" && /l[iu]k$/.test(x[0]) && !/^\s*(?:$|sayac|zamanlayici|timer|alarm)/.test(folded.slice(x.index + x[0].length));
    const bare = find(r.re.bare, (x) => atEdge(x) && short(x) && !lasts(x) && !isAfter(x));
    if (bare) {
      addLength(bare);
      // "200 hours of sleep": nobody waits for that.
      if (from! > LONGEST) from = null;
      else {
        take(bare);
        isBare = !folded.slice(0, bare.index).trim();
      }
    }
  }

  // "Akşama ekmek al", "à midi manger": nothing else says when.
  if (!taken.length && (m = find(r.re.alone, atEdge))) {
    part = r.alone.get(m[1].replace(/\s+/g, " ")) ?? null;
    take(m);
  }
  // "À midi et demi", "ao meio-dia e meia".
  if (part === "noon" && !time) {
    const [, end] = taken[taken.length - 1];
    const half = /^\s+(?:et\s+demie?|e\s+mezz[ao]|e\s+meia|y\s+media)(?!\p{L})/u.exec(folded.slice(end));
    if (half && set(12, 30, true)) taken.push([end, end + half[0].length]);
  }
  if (!taken.length) return null;
  const loose: [RegExp, RegExp] = r.spaced
    ? [r.loose, r.trail]
    : [r.led, r.trail];
  if (plain) {
    const { from: a, to: b } = plain;
    const its = taken.filter(([x, y]) => x < b && y > a);
    // Several times are only taken for that where a day, a rule or the end of the line stands beside them: "madde 2 ve 3'te hata".
    if (several && (!its.length || (!time && !part) || !(repeat || taken.length > 1 || !folded.slice(0, its[0][0]).trim() || !folded.slice(its[0][1]).trim()))) return readIn(line, now, lang, true);
    // With the beginning goes its end, and with the first time the others.
    for (const x of its) [x[0], x[1]] = [Math.min(x[0], a), Math.max(x[1], b)];
    if (its.length && time) sure = plain.sure ?? sure;
  }
  const rest = besides(text, folded, taken, loose);
  const about = isBare && OF[lang] ? rest.replace(OF[lang], "") : rest;
  /** Days and hours, or more of them than a timer runs: that is a day and its time. */
  const isFar = from != null && (days > 0 || monthsAhead > 0 || from > LONGEST);
  const kind = (i: number): Said["kind"] => (i < often || i >= again ? "repeat" : i === late || (i < daily && (from == null || isFar)) ? "day" : "time");
  const said = taken.map(([a, b], i): Said => ({ kind: kind(i), from: a, to: b })).filter((x, i, all) => !all.slice(0, i).some((y) => y.kind === x.kind && y.from === x.from && y.to === x.to));

  // ── Put together ──
  if (from != null && from > 0) {
    const day = new Date(now.getFullYear(), now.getMonth() + monthsAhead, now.getDate() + days, now.getHours(), now.getMinutes(), now.getSeconds());
    const at = new Date((isFar ? day : now).getTime() + from);
    return { date: key(at), time: `${pad(at.getHours())}:${pad(at.getMinutes())}`, from: isFar ? null : from, repeat: null, text: about, said };
  }
  /** The day was said by its name. */
  const isNamed = () => taken.some(([a, b]) => [...r.days.keys()].some((name) => folded.slice(a, b).startsWith(name.slice(0, 3))));
  /** The first day it falls on with that time of day. */
  const firstDay = (at: [number, number] | null): Date => {
    const minutes = at ? at[0] * 60 + at[1] : null;
    const past = minutes != null && minutes <= now.getHours() * 60 + now.getMinutes();
    const isToday = (day: Date) => key(day) === key(today);
    if (repeat?.on) {
      // `date`: the day it begins on, where the line names one.
      let day = date ?? today;
      while (!repeat.on.includes(day.getDay()) || (past && isToday(day))) day = noonOf(day, 1);
      return day;
    }
    if (!date) return noonOf(now, past ? 1 : 0);
    if (!past || !isToday(date)) return date;
    // "every month, 1 January": that is the day it begins on.
    if (repeat) {
      const [m, y] = [repeat.every === "month" ? repeat.n : 0, repeat.every === "year" ? repeat.n : 0];
      return m && date.getDate() > 28 ? nextOnAfter(date) : new Date(date.getFullYear() + y, date.getMonth() + m, date.getDate() + (repeat.every === "week" ? 7 * repeat.n : repeat.every === "day" ? 1 : 0), 12);
    }
    // A weekday that is today, with its time gone by, is the one in a week.
    return isNamed() ? noonOf(now, 7) : date;
  };
  const others = plain?.others ?? [];
  // "At 9 and 21" is said by the 24-hour clock, "at 8 and 8" is once in the evening.
  if (others.some((x) => x.sure)) sure = true;
  // "Wake me at 6" is in the morning, whatever the clock says now. "Today" at an hour that has gone by can only be the evening's.
  const early = time as [number, number] | null;
  const isGone = !!early && !!date && !repeat && key(date) === key(today) && !isNamed() && early[0] * 60 + early[1] <= now.getHours() * 60 + now.getMinutes();
  if (early && early[0] > 0 && early[0] < 12 && !part && !isGone && wakes(text, lang, folded)) sure = true;
  const settle = ([h, min]: [number, number], its: Part | null, isSure: boolean): [number, number] =>
    its ? [hourOf(h, its), min] : isSure ? [h, min] : [guess(h, min, now, repeat ? null : date ?? today, !!date || !!repeat), min];
  const at: [number, number] | null = time ? settle(time, part, sure) : part ? [PARTS[part], 0] : null;
  const times = at ? [at] : [];
  for (const x of others) {
    const before = times[times.length - 1];
    if (!before) break;
    const [h, min]: [number, number] = x.h != null ? settle([x.h, x.min], x.part, x.sure || sure)
      : x.part && time ? [hourOf((time as [number, number])[0], x.part), before[1]] : [PARTS[x.part ?? "evening"], 0];
    times.push(h <= before[0] && h < 12 && !x.sure && !x.part ? [h + 12, min] : [h, min]);
  }
  // Of a rule each time has its own first day; else all of them are on the same.
  const placed = times.map((x) => ({ date: key(firstDay(repeat ? x : times[0])), time: `${pad(x[0])}:${pad(x[1])}` }));
  const [first = { date: key(firstDay(null)), time: null }, ...also] = placed;
  return { ...first, from: null, repeat, ...(also.length ? { also } : {}), text: about, said };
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
