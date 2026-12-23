// Sums and measures typed in one line: "12*7+3", "18% of 340", "%18 340", "250 + 20%",
// "10 km mi", "72 °F in °C", "5 pounds kg". Worked out here; what a measure is called in
// every language comes from Intl.

import { getLang, type Lang } from "../i18n/core";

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

const NUMBER = /\d[\d.,\u00a0\u202f']*/y;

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

/** "18% of 340", "%18 340", "340'ın %18'i": a share of a number, whatever stands between the two. */
function share(text: string, lang: Lang): number {
  const a = /^\s*(?:%\s*(\d[\d.,]*)|(\d[\d.,]*)\s*%)\s*(?:\p{L}{1,4}['’]?\s+)?(\d[\d.,]*)\s*[?=]*\s*$/u.exec(text);
  if (a) return (readNumber(a[1] ?? a[2], lang) / 100) * readNumber(a[3], lang);
  const b = /^\s*(\d[\d.,]*?)\s*(?:['’]?\p{L}{1,4})?\s+(?:%\s*(\d[\d.,]*)|(\d[\d.,]*)\s*%)(?:['’]?\p{L}{1,3})?\s*[?=]*\s*$/u.exec(text);
  return b ? (readNumber(b[2] ?? b[3], lang) / 100) * readNumber(b[1], lang) : NaN;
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

const names = new Map<Lang, Map<string, string>>();

/** Every name of every measure in a language, and in English. */
function named(lang: Lang): Map<string, string> {
  const known = names.get(lang);
  if (known) return known;
  const all = new Map<string, string>();
  const put = (name: string, unit: string) => {
    const plain = name.toLocaleLowerCase(lang).replace(/\.$/, "").trim();
    if (plain && !all.has(plain)) all.set(plain, unit);
  };
  for (const [unit, , , signs] of MEASURES) for (const sign of signs.split("|")) put(sign, unit);
  for (const tongue of new Set<Lang>([lang, "en"])) {
    for (const [unit] of MEASURES) {
      for (const unitDisplay of ["long", "short"] as const) {
        for (const n of [1, 2, 5]) {
          try {
            const parts = new Intl.NumberFormat(tongue, { style: "unit", unit, unitDisplay }).formatToParts(n);
            put(parts.filter((p) => p.type === "unit").map((p) => p.value).join(""), unit);
          } catch {
            // An engine without this measure: its sign does.
          }
        }
      }
    }
  }
  names.set(lang, all);
  return all;
}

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
}

function shown(n: number, lang: Lang, unit?: string): Worked | null {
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

/** "10 km mi", "10 km kaç mil", "72°F in °C", "5 lb": how much that is in the other one. */
function converted(text: string, lang: Lang): Worked | null {
  const all = named(lang);
  const m = /^\s*(-?\d[\d.,]*)\s*(.+?)\s*[?=]*\s*$/u.exec(text);
  if (!m) return null;
  const n = readNumber(m[1].replace("-", ""), lang) * (m[1].startsWith("-") ? -1 : 1);
  const rest = m[2].toLocaleLowerCase(lang).replace(/\s+/g, " ");
  // The longest name that the rest begins with, and then the longest it ends with.
  const list = [...all.keys()].sort((a, b) => b.length - a.length);
  const letter = (c: string | undefined) => !!c && /\p{L}/u.test(c);
  const first = list.find((name) => rest.startsWith(name) && !letter(rest[name.length]));
  if (!first || Number.isNaN(n)) return null;
  const from = all.get(first)!;
  const behind = rest.slice(first.length).trim();
  if (!behind) return TWIN[from] ? shown(turn(n, from, TWIN[from]), lang, TWIN[from]) : null;
  const last = list.find((name) => behind.endsWith(name) && !letter(behind[behind.length - name.length - 1]));
  const to = last && all.get(last);
  // At most two words between them: "10 km kaç mil eder" is a question, a sentence isn't.
  if (!to || behind.slice(0, behind.length - last.length).trim().split(" ").length > 2) return null;
  if (measure(from)[1] !== measure(to)[1]) return null;
  return shown(turn(n, from, to), lang, to);
}

/** What `line` comes to, when it is a sum or a measure; null for anything else. */
export function workOut(line: string, lang: Lang = getLang()): Worked | null {
  const text = line.trim();
  if (text.length > 200 || !/\d/.test(text)) return null;
  const measured = converted(text, lang);
  if (measured) return measured;
  const part = share(text, lang);
  if (!Number.isNaN(part)) return shown(part, lang);
  // A number alone, a time ("12:30") or a date is no sum.
  if (!/[-+*×x·÷/:^%()√−–]/i.test(text.slice(1)) || /^\d{1,2}:\d{2}$|^\d{1,4}([/.-])\d{1,2}\1\d{2,4}$/.test(text)) return null;
  const n = sum(text, lang);
  return Number.isNaN(n) ? null : shown(n, lang);
}
