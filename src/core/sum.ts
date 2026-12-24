// Sums and measures typed in one line: "12*7+3", "18% of 340", "%18 340", "250 + 20%",
// "10 km mi", "5 ft 11 in cm", "72 °F in °C", "$240 + 18%". Worked out here; what a measure is
// called in every language comes from Intl. "100 $ in ₺" is only read here (money.ts).

import { getLang, type Lang } from "../i18n/core";
import { bareMoney, homeCurrency, inOneCurrency, moneySign, moneyText, tradeIn, type Trade } from "./money";

/** Commas are for the part after the point. */
const COMMA: Record<Lang, boolean> = {
  en: false, tr: true, de: true, es: true, fr: true, id: true, it: true, ja: false, ko: false, nl: true, pl: true,
  "pt-BR": true, ru: true, uk: true, vi: true, "zh-Hans": false, "zh-Hant": false,
};

/** "1.234,5" and "1,234.5" are the same number, each in its own land. */
export function readNumber(raw: string, lang: Lang): number {
  const text = raw.replace(/[\s\u00a0\u202f']/g, "");
  const [comma, dot] = [text.lastIndexOf(","), text.lastIndexOf(".")];
  let plain = text;
  if (comma >= 0 && dot >= 0) plain = comma > dot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  else {
    const sign = comma >= 0 ? "," : ".";
    const many = text.split(sign).length > 2;
    // "1.234": a thousand where commas are for the rest, one and a bit elsewhere.
    const thousands = many || (new RegExp(`^\\d{1,3}\\${sign}\\d{3}$`).test(text) && (sign === ".") === COMMA[lang]);
    plain = thousands ? text.split(sign).join("") : text.replace(",", ".");
  }
  return /^\d*\.?\d+$|^\d+\.$/.test(plain) ? Number(plain) : NaN;
}

/** Its thousands stand apart by a space, "1 250,50", or not at all. */
const NUMBER = /\d{1,3}(?: \d{3})+(?:[.,]\d+)?(?!\d)|\d[\d.,\u00a0\u202f']*/y;

/** What `text` comes to; NaN when it is no sum. */
export function sum(text: string, lang: Lang): number {
  const s = text.replace(/[×✕x*·]/gi, "*").replace(/[÷:]/g, "/").replace(/[−–]/g, "-").replace(/\*\*/g, "^").replace(/=\s*\??\s*$/, "");
  let at = 0;
  let deep = 0;
  const skip = () => {
    while (/\s/.test(s[at] ?? "")) at++;
  };
  const eat = (c: string) => {
    skip();
    if (s[at] !== c) return false;
    at++;
    return true;
  };
  /** A number, and whether it is a share ("20 %"). */
  type Part = { n: number; share: boolean };
  const atom = (): Part => {
    skip();
    if (++deep > 60) return { n: NaN, share: false };
    if (eat("-")) return { n: -power().n, share: false };
    if (eat("+")) return power();
    if (eat("√")) return { n: Math.sqrt(atom().n), share: false };
    if (eat("%")) return { n: atom().n / 100, share: true };
    if (eat("(")) {
      const inner = total();
      return eat(")") ? { n: inner, share: false } : { n: NaN, share: false };
    }
    NUMBER.lastIndex = at;
    const m = NUMBER.exec(s);
    if (!m) return { n: NaN, share: false };
    at += m[0].length;
    return { n: readNumber(m[0].replace(/[.,']$/, ""), lang), share: false };
  };
  const power = (): Part => {
    let a = atom();
    if (eat("%")) a = { n: a.n / 100, share: true };
    if (eat("^")) return { n: a.n ** power().n, share: false };
    return a;
  };
  const product = (): Part => {
    let a = power();
    for (;;) {
      if (eat("*")) a = { n: a.n * power().n, share: false };
      else if (eat("/")) a = { n: a.n / power().n, share: false };
      else return a;
    }
  };
  function total(): number {
    let n = product().n;
    for (;;) {
      const plus = eat("+");
      if (!plus && !eat("-")) return n;
      const b = product();
      // "250 + 20 %" is a fifth more, as on any till.
      const by = b.share ? n * b.n : b.n;
      n += plus ? by : -by;
    }
  }
  const n = total();
  skip();
  return at === s.length ? n : NaN;
}

// ── Measures ─────────────────────────────────────────────────────────────────

type Kind = "length" | "mass" | "volume" | "speed" | "data" | "area" | "heat" | "time";
/** What one of them is of the first of its kind, by its name in Intl, and how else it is written. */
const MEASURES: [string, Kind, number, string][] = [
  ["meter", "length", 1, "m"],
  ["kilometer", "length", 1000, "km"],
  ["centimeter", "length", 0.01, "cm"],
  ["millimeter", "length", 0.001, "mm"],
  ["mile", "length", 1609.344, "mi"],
  ["yard", "length", 0.9144, "yd"],
  ["foot", "length", 0.3048, "ft|'"],
  ["inch", "length", 0.0254, "in|\"|″"],
  ["kilogram", "mass", 1, "kg|kilo|kilos"],
  ["gram", "mass", 0.001, "g|gr"],
  ["pound", "mass", 0.45359237, "lb|lbs"],
  ["ounce", "mass", 0.028349523125, "oz"],
  ["stone", "mass", 6.35029318, "st"],
  ["liter", "volume", 1, "l|lt"],
  ["milliliter", "volume", 0.001, "ml"],
  ["gallon", "volume", 3.785411784, "gal"],
  ["fluid-ounce", "volume", 0.0295735295625, "fl oz"],
  ["kilometer-per-hour", "speed", 1, "km/h|kmh|kph"],
  ["mile-per-hour", "speed", 1.609344, "mph"],
  ["meter-per-second", "speed", 3.6, "m/s"],
  ["byte", "data", 1, "B"],
  ["kilobyte", "data", 1e3, "KB"],
  ["megabyte", "data", 1e6, "MB"],
  ["gigabyte", "data", 1e9, "GB"],
  ["terabyte", "data", 1e12, "TB"],
  ["megabit", "data", 125_000, "Mb|Mbit"],
  ["gigabit", "data", 125_000_000, "Gb|Gbit"],
  ["hectare", "area", 1, "ha"],
  ["acre", "area", 0.40468564224, "ac"],
  ["celsius", "heat", 1, "°C|c"],
  ["fahrenheit", "heat", 5 / 9, "°F|f"],
  ["second", "time", 1, "s"],
  ["minute", "time", 60, "min"],
  ["hour", "time", 3600, "h"],
  ["day", "time", 86_400, "d"],
  ["week", "time", 604_800, "w"],
];
/** What the other land uses, where nobody says what to turn it into. */
const TWIN: Record<string, string> = {
  kilometer: "mile", mile: "kilometer", meter: "foot", foot: "meter", centimeter: "inch", inch: "centimeter", yard: "meter",
  kilogram: "pound", pound: "kilogram", gram: "ounce", ounce: "gram", stone: "kilogram", liter: "gallon", gallon: "liter",
  milliliter: "fluid-ounce", "fluid-ounce": "milliliter", "kilometer-per-hour": "mile-per-hour", "mile-per-hour": "kilometer-per-hour",
  celsius: "fahrenheit", fahrenheit: "celsius", hectare: "acre", acre: "hectare",
};

/** What a language calls the measures. */
interface Named {
  /** Every name, folded, with the measure it stands for. */
  all: Map<string, string>;
  /** Beginnings of the longer ones, longest first: "милю", "kilometreyi", "метрах" are known by them. */
  stems: [string, string][];
  /** "degrees", "derece", "度": what both kinds of heat are called says nothing about which. */
  degree: Set<string>;
  longest: number;
}
const names = new Map<Lang, Named>();

const LETTER = /[\p{L}\p{M}]/u;
/** Written without spaces between the words. */
const TOGETHER = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
/** Korean does have spaces, and small words that hang on a measure: "피트로", but the day (일) in "메일" and "일주" is none. */
const HANGUL = /[\uac00-\ud7af]/;
const HANGS_ON = /^(?:으?로|은|는|이|가|을|를|에|인|야|예|입|나|정도|쯤|이면|면|의|도)/;
/** Small letters, and the wide signs of East Asia as plain ones. */
const fold = (text: string) => text.normalize("NFKC").replace(/İ/g, "i").toLowerCase().replace(/\u0307/g, "");

/** Every name of every measure in a language, and in English. */
function named(lang: Lang): Named {
  const known = names.get(lang);
  if (known) return known;
  const all = new Map<string, string>();
  const forms = new Map<string, Set<string>>(MEASURES.map(([unit]) => [unit, new Set<string>()]));
  for (const tongue of new Set<Lang>([lang, "en"])) {
    for (const [unit, kind] of MEASURES) {
      for (const unitDisplay of ["long", "short"] as const) {
        for (const n of [0, 1, 2, 5, 1.5]) {
          try {
            const parts = new Intl.NumberFormat(tongue, { style: "unit", unit, unitDisplay }).formatToParts(n);
            const name = parts.filter((p) => p.type === "unit").map((p) => fold(p.value).replace(/\.$/, "").trim()).filter(Boolean);
            // "degrees Fahrenheit": each word by itself, as people leave one of them out.
            for (const word of kind === "heat" ? name.flatMap((x) => x.split(" ")) : [name.join(" ")]) if (word) forms.get(unit)!.add(word);
          } catch {
            // An engine without this measure: its sign does.
          }
        }
      }
    }
  }
  const degree = new Set([...forms.get("celsius")!].filter((x) => LETTER.test(x) && x.length > 1 && forms.get("fahrenheit")!.has(x)));
  for (const [unit, , , signs] of MEASURES) for (const sign of signs.split("|")) if (!all.has(fold(sign))) all.set(fold(sign), unit);
  const stems: [string, string][] = [];
  for (const [unit, list] of forms) {
    for (const name of list) {
      if (degree.has(name)) continue;
      if (!all.has(name)) all.set(name, unit);
      if (name.length >= 4 && /^\p{L}+$/u.test(name)) stems.push([name.slice(0, Math.max(4, name.length - 2)), unit]);
    }
  }
  stems.sort((a, b) => b[0].length - a[0].length);
  const found = { all, stems, degree, longest: Math.max(...[...all.keys()].map((x) => x.length)) };
  names.set(lang, found);
  return found;
}

type Token = { is: "num" | "pct"; n: number } | { is: "unit"; unit: string } | { is: "degree" } | { is: "word"; word: string };
/** A number, its thousands apart by a space too. */
const AMOUNT = /^-?(?:\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d[\d.,]*\d|\d)/;

/** "percent" in a language and in English, before a number or after it. Intl has it for most; here is what else people write. */
const shares = new Map<Lang, [after: RegExp, before: RegExp]>();

/** "15 percent", "yüzde 15" and "１５％" with the signs they stand for. */
function withSigns(line: string, lang: Lang): string {
  let known = shares.get(lang);
  if (!known) {
    const all = new Set(["per cent", "per cento", "phần trăm", "퍼센트", "百分之"]);
    for (const tongue of new Set<Lang>([lang, "en"])) {
      for (const n of [1, 2, 5, 1.5]) {
        try {
          const parts = new Intl.NumberFormat(tongue, { style: "unit", unit: "percent", unitDisplay: "long" }).formatToParts(n);
          for (const { value } of parts) if (LETTER.test(value)) all.add(value.trim());
        } catch {
          // An engine without it: the sign does.
        }
      }
    }
    const name = [...all].sort((a, b) => b.length - a.length).join("|");
    shares.set(lang, (known = [new RegExp(`(\\d)\\s?(?:${name})`, "giu"), new RegExp(`(?:${name})\\s?(?=\\d)`, "giu")]));
  }
  const narrow = line.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return narrow.replace(known[0], "$1%").replace(known[1], "%");
}

/** The line as numbers, shares, measures and other words; null when there is a sign in it that none of them has. */
function tokens(line: string, lang: Lang): Token[] | null {
  const { all, stems, degree, longest } = named(lang);
  const out: Token[] = [];
  let s = line;
  while (s.trim()) {
    const apart = /^\s/.test(s);
    s = s.trimStart();
    const last = out[out.length - 1] as Token | undefined;
    // Turkish puts the sign first: %18.
    const before = /^%\s?(?=\d)/.exec(s);
    if (before) s = s.slice(before[0].length);
    // "%18 340" are two numbers, "18 340" is one.
    const number = (before ? /^\d[\d.,]*\d|^\d/ : AMOUNT).exec(s);
    if (number) {
      const n = readNumber(number[0].replace("-", ""), lang) * (number[0].startsWith("-") ? -1 : 1);
      if (Number.isNaN(n)) return null;
      s = s.slice(number[0].length);
      const after = /^\s?%/.exec(s);
      if (after) s = s.slice(after[0].length);
      out.push({ is: before || after ? "pct" : "num", n });
      continue;
    }
    if (before) return null;
    // "what's", "89,90'ın": what hangs on a word or on a number is no word by itself.
    const hangs = last && last.is !== "unit" && /^['’][\p{L}\p{M}]+/u.exec(s);
    if (hangs) {
      s = s.slice(hangs[0].length);
      continue;
    }
    const counted = last?.is === "num";
    let name = "";
    for (let n = Math.min(longest, s.length); n > 0 && !name; n--) {
      const head = s.slice(0, n);
      const [end, next] = [head[n - 1], s[n] ?? " "];
      // A name ends where its letters do, but where words are written together: "180cmは何フィート".
      if (LETTER.test(end) && LETTER.test(next) && !TOGETHER.test(end) && !TOGETHER.test(next)) continue;
      // "in" is a word unless a number stands before it, and in "340'ın" the sign is no foot.
      if ((head === "in" || /^[a-z]$/.test(head)) && !counted && last?.is !== "word" && last?.is !== "unit") continue;
      if (head === "in" && !counted) continue;
      // "24 godziny w Krakowie": a week only behind its number.
      if (head === "w" && !counted) continue;
      // "d'ici", "l'heure": what is left of a word, and no day or litre.
      if (/^[a-z]$/.test(head) && !counted && /^['’]\p{L}/u.test(s.slice(n))) continue;
      if (/^['"\u2033]$/.test(head) && (!counted || LETTER.test(next))) continue;
      if (HANGUL.test(head[0]) && !counted) {
        const rest = s.slice(n);
        if ((!apart && last?.is === "word" && last.word !== "몇") || (HANGUL.test(rest[0] ?? "") && !HANGS_ON.test(rest))) continue;
      }
      if (all.has(head) || degree.has(head)) name = head;
    }
    if (name) {
      out.push(degree.has(name) ? { is: "degree" } : { is: "unit", unit: all.get(name)! });
      s = s.slice(name.length);
    } else if (TOGETHER.test(s[0])) {
      if (last?.is === "word") last.word += s[0];
      else out.push({ is: "word", word: s[0] });
      s = s.slice(1);
    } else if (LETTER.test(s[0])) {
      const word = /^[\p{L}\p{M}]+/u.exec(s)![0];
      const stem = stems.find(([x]) => word.startsWith(x) && word.length - x.length <= 6);
      out.push(stem ? { is: "unit", unit: stem[1] } : { is: "word", word });
      s = s.slice(word.length);
    } else if (/^['’=?!:;,.…。、¿]/.test(s)) s = s.slice(1);
    else return null;
  }
  return out;
}

/** A question has a few short words in it; a sentence has more. */
const few = (words: { word: string }[], most: number) =>
  words.length <= most && words.every(({ word }) => word.length <= (TOGETHER.test(word) ? 8 : 14));

const measure = (unit: string) => MEASURES.find(([name]) => name === unit)!;

function turn(n: number, from: string, to: string): number {
  if (from === to) return n;
  if (from === "celsius") return (n * 9) / 5 + 32;
  if (from === "fahrenheit") return ((n - 32) * 5) / 9;
  return (n * measure(from)[2]) / measure(to)[2];
}

export interface Worked {
  /** "42", "6.21 miles", as the language writes it. */
  text: string;
  /** The bare number, to copy. */
  plain: string;
  /** Money wanted in another currency: what it comes to depends on the day (rates.ts), and `text` only says what is asked. */
  trade?: Trade;
}

/** What a line comes to, and of what. */
interface Result {
  n: number;
  unit?: string;
}

function shown({ n, unit }: Result, lang: Lang): Worked | null {
  if (!Number.isFinite(n)) return null;
  // Rounded where a computer's sums end in crumbs.
  const size = Math.abs(n);
  const digits = unit ? (size >= 100 ? 1 : size >= 1 ? 2 : 4) : size >= 1e6 ? 2 : 8;
  const value = Number(n.toPrecision(13));
  const options: Intl.NumberFormatOptions = { maximumFractionDigits: digits };
  const plain = new Intl.NumberFormat(lang, { ...options, useGrouping: false }).format(value);
  if (!unit) return { text: new Intl.NumberFormat(lang, options).format(value), plain };
  try {
    // Degrees, speeds and bytes are said by their signs.
    const unitDisplay = ["heat", "speed", "data"].includes(measure(unit)[1]) ? "short" : "long";
    return { text: new Intl.NumberFormat(lang, { ...options, style: "unit", unit, unitDisplay }).format(value), plain };
  } catch {
    return { text: `${plain} ${measure(unit)[3].split("|")[0]}`, plain };
  }
}

/** "10 km mi", "5 ft 11 in cm", "72°F", "5 miles in km", "18% of 340", in whatever words stand between. */
function converted(text: string, lang: Lang): Result | null {
  const list = tokens(fold(text).replace(/^how (?:much|many) (?:is|are) /, "").replace(/[−–]/g, "-").replace(/\s+/g, " "), lang);
  if (!list) return null;
  const words = list.filter((t) => t.is === "word");
  const heat = list.some((t) => t.is === "degree");
  const parts = list.filter((t) => t.is !== "word" && t.is !== "degree");
  // A share of the number beside it: "18% of 340", "340'ın %18'i", "340の18%".
  if (parts.length === 2 && parts.some((t) => t.is === "pct") && parts.some((t) => t.is === "num")) {
    const [a, b] = parts as { n: number }[];
    return few(words, 3) ? { n: (a.n * b.n) / 100 } : null;
  }
  // "華氏 72 度": the name stands before the number.
  if (parts[0]?.is === "unit" && measure(parts[0].unit)[1] === "heat" && parts[1]?.is === "num") parts.splice(0, 2, parts[1], parts[0]);
  const amounts: [n: number, unit: string][] = [];
  let to = "";
  for (let i = 0; i < parts.length; i++) {
    const [t, next] = [parts[i], parts[i + 1]];
    if (t.is === "num" && next?.is === "unit" && !to) {
      amounts.push([t.n, next.unit]);
      i++;
    } else if (t.is === "unit" && amounts.length) to = t.unit;
    else return null;
  }
  if (!amounts.length) return null;
  const from = amounts[0][1];
  const kind = measure(from)[1];
  // "5 ft 11 in" is one length; degrees are never added up.
  if (amounts.some(([, unit]) => measure(unit)[1] !== kind) || (amounts.length > 1 && kind === "heat")) return null;
  if (!to) {
    // Words without a measure to turn it into: "10 km run with the dog". "72 °F in degrees" is one.
    if (words.length && !(heat && kind === "heat" && few(words, 1))) return null;
    // Two of them, "5 h 5 min", are what they are; a height is wanted in the other land's measure.
    to = amounts.length > 1 ? (kind === "length" && from === "foot" ? "centimeter" : "") : TWIN[from] ?? "";
  } else if (!few(words, 4)) return null;
  if (!to || measure(to)[1] !== kind || (to === from && amounts.length === 1)) return null;
  const n = amounts.reduce((all, [k, unit]) => all + turn(k, unit, to), 0);
  // Five seconds are no weeks: whoever gets a nought for an answer hadn't asked for that.
  return Math.abs(n) < 0.0001 && amounts[0][0] ? null : { n, unit: to };
}

/** A number alone, a time ("12:30", "10:30-11:30"), a date or a telephone number is no sum. */
const NO_SUM = /\d{1,2}:\d{2}(?!\d)|^\d{1,4}([/.-])\d{1,2}\1\d{2,4}$|^\+?\d{2,4}(?:[- ]\d{2,4}){2,}$/;
const HAS_SIGN = /[-+*×x·÷/:^%()√−–]/i;

function result(line: string, lang: Lang): Result | null {
  const text = withSigns(line, lang);
  const measured = converted(text, lang);
  if (measured) return measured;
  if (!HAS_SIGN.test(text.slice(1)) || (NO_SUM.test(text) && !/\s[-+]\s/.test(text))) return null;
  const n = sum(text, lang);
  return Number.isNaN(n) ? null : { n };
}

/** What `line` comes to, when it is a sum, a measure or money; null for anything else. */
export function workOut(line: string, lang: Lang = getLang()): Worked | null {
  const text = line.trim();
  if (text.length > 200 || !/\d/.test(text)) return null;
  // "$240 + 18%", "3 x 19,90 €": a sum, in that money.
  const home = homeCurrency(lang);
  const paid = inOneCurrency(text, home);
  const bill = paid && result(paid.rest.trim(), lang);
  if (paid && bill && !bill.unit && Number.isFinite(bill.n)) {
    return { text: moneyText(bill.n, paid.code, lang), plain: bareMoney(bill.n, paid.code, lang) };
  }
  const found = result(text, lang);
  if (found) return shown(found, lang);
  const trade = tradeIn(text, home, (amount) => readNumber(amount, lang));
  return trade && { text: `${moneyText(trade.n, trade.from, lang)} → ${moneySign(trade.to, lang)}`, plain: "", trade };
}
