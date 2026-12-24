// i18n core shared by the windows. Each area keeps its own messages in Turkish
// and English side by side (`defineMessages(tr, en)`; the type system checks
// that English covers every Turkish key). `{name}` placeholders are filled from
// `vars`.
//
// Every other language is a file in `locales/`, which finds a message's
// translation by its English text. So a new message, or one whose English
// changed, shows in English until somebody translates it, and never as
// something it no longer says. `node scripts/i18n.mjs` lists what is missing.
// src-tauri/src/i18n.rs does the same for the texts written in Rust.
//
// A key may have a macOS wording next to it as `key@mac` ("Start with Windows" →
// "Start at login"); on a Mac that one wins. Linux looks for `key@linux` first.
//
// A key with a count may have its singular next to it as `key#one`: it is used
// whenever `vars.n` is 1 ("{n} sessions" → "1 session"). Turkish never inflects
// the noun after a number, so its `#one` entries just repeat the key's text. A
// language with more forms ("2 сессии", "5 сессий") has them all in its file.

/** Every language by its own name, under the code the settings file, Rust and the relay use. */
export const LANGS = {
  en: "English",
  tr: "Türkçe",
  de: "Deutsch",
  es: "Español",
  fr: "Français",
  id: "Bahasa Indonesia",
  it: "Italiano",
  ja: "日本語",
  ko: "한국어",
  nl: "Nederlands",
  pl: "Polski",
  "pt-BR": "Português (Brasil)",
  ru: "Русский",
  uk: "Українська",
  vi: "Tiếng Việt",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
} as const;

export type Lang = keyof typeof LANGS;
export type LangPref = "auto" | Lang;
export type Platform = "windows" | "macos" | "linux";

export function isLang(code: unknown): code is Lang {
  return typeof code === "string" && Object.prototype.hasOwnProperty.call(LANGS, code);
}

/**
 * The language Nobi has for a browser's or a system's name of one: "de-AT" is
 * "de", "zh-TW" is "zh-Hant", "pt" is "pt-BR". Null: Nobi doesn't speak it.
 */
export function knownLang(tag: string): Lang | null {
  const [main, ...rest] = tag.toLowerCase().split(/[-_]/);
  const is = (...any: string[]) => rest.some((p) => any.includes(p));
  const code =
    main === "zh" ? (!is("hans") && is("hant", "tw", "hk", "mo") ? "zh-Hant" : "zh-Hans")
    : main === "pt" ? "pt-BR"
    : main;
  return isLang(code) ? code : null;
}

/** The first of the browser's languages that Nobi speaks: only until Rust has said which one the system uses. */
export function browserLang(): Lang {
  const tags = typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of tags) {
    const lang = knownLang(tag ?? "");
    if (lang) return lang;
  }
  return "en";
}

/** Turkish and English are in the sources; the others are loaded when they are wanted. */
function builtIn(lang: Lang): boolean {
  return lang === "tr" || lang === "en";
}

let current: Lang = builtIn(browserLang()) ? browserLang() : "en";
let system: Lang = browserLang();
/** The last language asked for: a slow file never overrides a later choice. */
let wanted: Lang = current;
let platform: Platform = detectPlatform();
let wayland = false;
const listeners = new Set<() => void>();
markPlatform();

function detectPlatform(): Platform {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return /Macintosh|Mac OS X/.test(ua) ? "macos" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "windows";
}

function markPlatform() {
  if (typeof document !== "undefined") document.documentElement.dataset.platform = platform;
}

/** Rust says which OS this is; the user agent is only the first guess. `inWayland`: and that it is such a session. */
export function setPlatform(p: Platform, inWayland = false) {
  platform = p;
  wayland = inWayland;
  markPlatform();
}

/** Some of what the island does it can't do in a Wayland session, and nobody is offered that there. */
export const isWayland = (): boolean => wayland;

export function getPlatform(): Platform {
  return platform;
}

/** Rust knows the system UI language better than the webview does. */
export function setSystemLang(lang: Lang) {
  system = lang;
}

export function resolveLang(pref: LangPref | undefined): Lang {
  return isLang(pref) ? pref : system;
}

export function getLang(): Lang {
  return current;
}

/**
 * Speaks `lang` from here on: at once for Turkish and English, once its file
 * is read for the others (the promise says when).
 */
export async function setLang(lang: Lang): Promise<void> {
  wanted = lang;
  if (!builtIn(lang) && !translations.has(lang)) {
    try {
      const file = (await import(`./locales/${lang}.json`)) as { default: Translations };
      setTranslations(lang, file.default);
    } catch (err) {
      // The files ship inside the app; should one ever not read, English does.
      console.warn(`no translations for ${lang}`, err);
      setTranslations(lang, {});
    }
    if (wanted !== lang) return;
  }
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  if (lang === current) return;
  current = lang;
  for (const fn of listeners) fn();
}

/** Re-render hooks; returns an unsubscribe function. */
export function onLangChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ── Translations ──────────────────────────────────────────────────────────────

/**
 * What a file in `locales/` holds: English text → translation. The translation
 * is an object where it depends on the number in it (`one`, `few`, `many`,
 * `other`) or on the place it stands in (`@` and the message's key).
 */
export type Translations = Readonly<Record<string, string | Readonly<Record<string, string>>>>;

const translations = new Map<Lang, Map<string, string | Readonly<Record<string, string>>>>();

/** The translations of a language, as its file has them (the tests hand in their own). */
export function setTranslations(lang: Lang, texts: Translations) {
  translations.set(lang, new Map(Object.entries(texts)));
}

const plurals = new Map<Lang, Intl.PluralRules>();

function pluralForm(n: number): string {
  let rules = plurals.get(current);
  if (!rules) plurals.set(current, (rules = new Intl.PluralRules(current)));
  return rules.select(n);
}

/**
 * `english` in the current language, if its file has it. With a number: its
 * form for `n`, or the translation of the English singular (`one`) where the
 * language says "one" too.
 */
function translate(english: string, key = "", one?: string, n?: number): string | undefined {
  const texts = translations.get(current);
  const text = texts?.get(english);
  const form = n === undefined ? "other" : pluralForm(n);
  if (typeof text === "object") return text[`@${key}`] ?? text[form] ?? text.other;
  const single = form === "one" && one !== undefined ? texts?.get(one) : undefined;
  return typeof single === "string" ? single : text;
}

/**
 * One of a pair kept outside the message tables: a city, a mascot, a ready-made
 * prompt. `place` stands in for the message's key, where a file tells two uses
 * of an English word apart.
 */
export function ofPair([tr, en]: readonly [tr: string, en: string], place?: string): string {
  return current === "tr" ? tr : current === "en" ? en : (translate(en, place) ?? en);
}

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

export interface MessageTables {
  readonly tr: Readonly<Record<string, string>>;
  readonly en: Readonly<Record<string, string>>;
}

const registered: MessageTables[] = [];

/**
 * Every pair of tables handed to defineMessages so far. The front-end tests
 * check that both languages have the same keys, variants and placeholders
 * (tests/i18n.test.mjs); the types alone only make English cover Turkish.
 */
export function messageTables(): readonly MessageTables[] {
  return registered;
}

/** The number a message is about, and the key of its singular. */
export interface Count {
  n: number;
  one: string;
}

/**
 * Builds a translator for one area. English must cover every Turkish key.
 *
 *   const t = defineMessages({ hi: "Merhaba {name}" }, { hi: "Hello {name}" });
 *   t("hi", { name: "Ada" })
 */
export function defineMessages<T extends Record<string, string>>(tr: T, en: { [K in keyof T]: string }) {
  registered.push({ tr, en });
  return (key: keyof T & string, vars?: Vars, count?: Count): string => {
    const n = count?.n ?? (typeof vars?.n === "number" ? vars.n : undefined);
    const oneKey = count?.one ?? `${key}#one`;
    const at = (table: Record<string, string>, k: string): string | undefined =>
      (platform === "macos" ? table[`${k}@mac`] : platform === "linux" ? table[`${k}@linux`] : undefined) ?? table[k];
    if (!builtIn(current)) {
      const said = translate(at(en, key) ?? key, key, n === undefined ? undefined : at(en, oneKey), n);
      if (said !== undefined) return fill(said, vars);
    }
    const table: Record<string, string> = current === "tr" ? tr : en;
    return fill((n === 1 ? at(table, oneKey) : undefined) ?? at(table, key) ?? tr[key] ?? key, vars);
  };
}

/** Locale tag for Intl (dates, numbers). */
export function locale(): string {
  return current === "tr" ? "tr-TR" : current === "en" ? "en-US" : current;
}

// A formatter takes a while to make and none to use (History has hundreds of
// dates, every one of them drawn again with each change): one each is kept.

const dateFormats = new Map<string, Intl.DateTimeFormat>();
const numberFormats = new Map<string, Intl.NumberFormat>();

/** Dates and times as `lang` writes them. Made anew when the clock's time zone changes: Nobi runs for weeks. */
export function dateFormat(options: Intl.DateTimeFormatOptions, lang = locale()): Intl.DateTimeFormat {
  const key = `${lang} ${new Date().getTimezoneOffset()} ${JSON.stringify(options)}`;
  let format = dateFormats.get(key);
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(lang, options)));
  return format;
}

export function numberFormat(options: Intl.NumberFormatOptions, lang = locale()): Intl.NumberFormat {
  const key = `${lang} ${JSON.stringify(options)}`;
  let format = numberFormats.get(key);
  if (!format) numberFormats.set(key, (format = new Intl.NumberFormat(lang, options)));
  return format;
}

// Numbers shown to the user follow the UI language: "2,4" and "%51" in
// Turkish, "2.4" and "51%" in English, on the island as in Settings. Never for
// a number that ends up in CSS or SVG, which wants a dot and a trailing "%".

export function fmtNum(n: number, digits = 0): string {
  return numberFormat({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

/** A number and what it counts ("gigabyte"), as the language writes it, on one line: "3.1 GB", "3,1 Go". */
export function fmtUnit(n: number, unit: string, digits = 0): string {
  return numberFormat({ style: "unit", unit, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n).replace(/ /g, "\u00a0");
}

const QUOTES: Partial<Record<Lang, readonly [string, string]>> = {
  de: ["„", "“"], pl: ["„", "”"], fr: ["«\u00a0", "\u00a0»"], es: ["«", "»"], ru: ["«", "»"], uk: ["«", "»"], ja: ["「", "」"], "zh-Hant": ["「", "」"],
};
/** Somebody else's words, or the user's own, between the marks the language has for that. */
export function quoted(text: string, lang: Lang = getLang()): string {
  const [opens, closes] = QUOTES[lang] ?? ["“", "”"];
  return opens + text + closes;
}

/** Between a word and what is said of it. French keeps it off the word, Chinese and Japanese have one of their own. */
export const colon = (lang = locale()): string => (lang === "fr" ? "\u00a0: " : /^(?:zh|ja)/.test(lang) ? "：" : ": ");

/** "%51" in Turkish, "51%" in English; one decimal under 10 %. */
export function fmtPct(part: number, total: number): string {
  const p = total ? part / total : 0;
  const digits = p > 0 && p < 0.1 ? 1 : 0;
  return numberFormat({ style: "percent", maximumFractionDigits: digits }).format(p);
}

/** A percentage given out of 100, whole: "%38" / "38%". */
export function fmtPercent(p: number): string {
  return numberFormat({ style: "percent", maximumFractionDigits: 0 }).format(Math.round(p) / 100);
}
