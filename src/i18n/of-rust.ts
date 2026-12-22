// What Rust says, for the browser's preview and the website's demo, which run
// without it: the same texts, from the same files (src-tauri/locales). Only
// src/demo.ts and src/settings/mock.ts use this, so the app never contains it.

import { getLang, onLangChange, type Lang, type Translations } from "./core";

const files = new Map<Lang, Translations>();

/** Reads the file of the language to start in, and each later one as it is chosen. */
export async function readRustTexts(lang: Lang): Promise<void> {
  onLangChange(() => void read(getLang()));
  await read(lang);
}

async function read(lang: Lang): Promise<void> {
  if (lang === "tr" || lang === "en" || files.has(lang)) return;
  files.set(lang, ((await import(`../../src-tauri/locales/${lang}.json`)) as { default: Translations }).default);
}

/** As `i18n::pick` in Rust, with the languages the other way round. */
export function ofRust(tr: string, en: string, lang = getLang()): string {
  if (lang === "tr") return tr;
  const said = files.get(lang)?.[en];
  return typeof said === "string" ? said : en;
}
