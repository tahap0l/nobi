// Tiny i18n core shared by both windows. Each area keeps its own messages
// (`defineMessages(tr, en)`); the English table must have every Turkish key, which
// the type system checks. `{name}` placeholders are filled from `vars`.
//
// A key may have a macOS wording next to it as `key@mac` ("Start with Windows" →
// "Start at login"); on a Mac that one wins. Linux looks for `key@linux` first.
//
// A key with a count may have its singular next to it as `key#one`: it is used
// whenever `vars.n` is 1 ("{n} sessions" → "1 session"). Turkish never inflects
// the noun after a number, so its `#one` entries just repeat the key's text.

export type Lang = "tr" | "en";
export type LangPref = "auto" | Lang;
export type Platform = "windows" | "macos" | "linux";

let current: Lang = detectBrowserLang();
let system: Lang = current;
let platform: Platform = detectPlatform();
const listeners = new Set<() => void>();
markPlatform();

function detectPlatform(): Platform {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return /Macintosh|Mac OS X/.test(ua) ? "macos" : /Linux|X11/.test(ua) && !/Android/.test(ua) ? "linux" : "windows";
}

function markPlatform() {
  if (typeof document !== "undefined") document.documentElement.dataset.platform = platform;
}

/** Rust says which OS this is; the user agent is only the first guess. */
export function setPlatform(p: Platform) {
  platform = p;
  markPlatform();
}

export function getPlatform(): Platform {
  return platform;
}

function detectBrowserLang(): Lang {
  const tag = (typeof navigator !== "undefined" && (navigator.languages?.[0] ?? navigator.language)) || "en";
  return tag.toLowerCase().startsWith("tr") ? "tr" : "en";
}

/** Rust knows the system UI language better than the webview does. */
export function setSystemLang(lang: Lang) {
  system = lang;
}

export function resolveLang(pref: LangPref | undefined): Lang {
  return pref === "tr" || pref === "en" ? pref : system;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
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

/**
 * Builds a translator for one area. English must cover every Turkish key.
 *
 *   const t = defineMessages({ hi: "Merhaba {name}" }, { hi: "Hello {name}" });
 *   t("hi", { name: "Ada" })
 */
export function defineMessages<T extends Record<string, string>>(tr: T, en: { [K in keyof T]: string }) {
  registered.push({ tr, en });
  return (key: keyof T & string, vars?: Vars): string => {
    const table: Record<string, string> = current === "tr" ? tr : en;
    const pick = (k: string): string | undefined =>
      (platform === "macos" ? table[`${k}@mac`] : platform === "linux" ? table[`${k}@linux`] : undefined) ?? table[k];
    const one = vars?.n === 1 ? pick(`${key}#one`) : undefined;
    return fill(one ?? pick(key) ?? tr[key] ?? key, vars);
  };
}

/** Locale tag for Intl (dates, numbers). */
export function locale(): string {
  return current === "tr" ? "tr-TR" : "en-US";
}

// Numbers shown to the user follow the UI language: "2,4" and "%51" in
// Turkish, "2.4" and "51%" in English, on the island as in Settings. Never for
// a number that ends up in CSS or SVG, which wants a dot and a trailing "%".

export function fmtNum(n: number, digits = 0): string {
  return new Intl.NumberFormat(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

/** "%51" in Turkish, "51%" in English; one decimal under 10 %. */
export function fmtPct(part: number, total: number): string {
  const p = total ? part / total : 0;
  const digits = p > 0 && p < 0.1 ? 1 : 0;
  return new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: digits }).format(p);
}

/** A percentage given out of 100, whole: "%38" / "38%". */
export function fmtPercent(p: number): string {
  return new Intl.NumberFormat(locale(), { style: "percent", maximumFractionDigits: 0 }).format(Math.round(p) / 100);
}

/** "1 session" / "3 sessions" — Turkish never inflects the noun after a number. */
export function plural(n: number, one: string, other: string): string {
  return current === "tr" || n === 1 ? one : other;
}
