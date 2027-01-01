// The languages besides Turkish and English: what is translated and what is not.
//
//   node scripts/i18n.mjs                 how complete each language is
//   node scripts/i18n.mjs de              what German still lacks, ready to fill in
//   node scripts/i18n.mjs --prune         drops translations of texts that are gone, and sorts the files
//
// The sources hold every text in Turkish and English. A language's two files,
// src/i18n/locales/<lang>.json for the windows and src-tauri/locales/<lang>.json
// for what Rust writes, find a translation by the English text; what they lack
// shows in English. A translation is a text, or an object where it depends on
// the number in it ("one", "few", "many", "other") or on the message it stands
// for ("@" and the message's key).

import "../tests/setup.mjs";

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = (path) => import(pathToFileURL(join(root, "src", path)).href);

export const FILES = {
  ui: (lang) => join(root, "src", "i18n", "locales", `${lang}.json`),
  rust: (lang) => join(root, "src-tauri", "locales", `${lang}.json`),
};

/** The languages with files of their own. */
export async function languages() {
  const { LANGS } = await src("i18n/core.ts");
  return Object.keys(LANGS).filter((l) => l !== "tr" && l !== "en");
}

/**
 * A text to translate: its Turkish, where it is used, whether a number picks
 * its form (`counted`), or whether it is only the singular of another (`one`).
 */
const add = (texts, en, tr, where, extra = {}) => {
  const has = texts.get(en) ?? { tr, where: [], counted: false, one: false };
  has.where.push(where);
  if (extra.counted) has.counted = true;
  has.one = extra.one ? has.one || has.where.length === 1 : false;
  texts.set(en, has);
};

/** Every text of the windows: the message tables, and the pairs kept beside them. */
async function uiTexts() {
  const texts = new Map();
  const core = await src("i18n/core.ts");
  for (const path of ["i18n/island.ts", "i18n/talk.ts", "i18n/drill.ts", "i18n/past.ts", "i18n/planned.ts", "settings/i18n.ts", "core/bridge.ts", "ui/keys.ts"]) await src(path);
  // tn(n, "…One", "…Other"): two keys that are one text in a language's file.
  const pairs = new Map();
  const code = readdirSync(join(root, "src"), { recursive: true }).filter((f) => f.endsWith(".ts"));
  for (const file of code) {
    for (const [, one, other] of readFileSync(join(root, "src", file), "utf8").matchAll(/\btn\([^"]+"([\w.]+)", "([\w.]+)"/g)) pairs.set(one, other);
  }
  const plurals = new Set(pairs.values());
  for (const { tr, en } of core.messageTables()) {
    for (const [key, text] of Object.entries(en)) {
      const one = key.endsWith("#one") || pairs.has(key);
      add(texts, text, tr[key], key, { one, counted: `${key}#one` in en || plurals.has(key) });
    }
  }
  const { MASCOT_THEMES } = await src("core/mascot-theme.ts");
  for (const m of Object.values(MASCOT_THEMES)) add(texts, m.en, m.tr, "a mascot");
  const { WEATHER_CITIES } = await src("core/island-widgets.ts");
  for (const [tr, en] of Object.values(WEATHER_CITIES)) add(texts, en, tr, "a city");
  const { LEVELS } = await src("ui/labels.ts");
  for (const [tr, en] of Object.values(LEVELS)) add(texts, en, tr, "a risk level");
  const { PROMPT_LIBRARY } = await src("ui/prompt-library.ts");
  for (const { name, prompts } of PROMPT_LIBRARY) {
    add(texts, name[1], name[0], "a tab of the prompt library");
    for (const { title, text } of prompts) for (const [tr, en] of [title, text]) add(texts, en, tr, "the prompt library");
  }
  return texts;
}

const LITERAL = String.raw`"((?:[^"\\]|\\[\s\S])*)"`;

/** What a Rust string literal says. */
function unescape(literal) {
  return literal.replace(/\\(?:\r?\n\s*|u\{([0-9a-fA-F_]+)\}|x([0-9a-fA-F]{2})|([\s\S]))/g, (_, u, x, c) =>
    u || x ? String.fromCodePoint(Number.parseInt((u ?? x).replace(/_/g, ""), 16)) : c ? ({ n: "\n", t: "\t", r: "\r", 0: "\0" }[c] ?? c) : "",
  );
}

/** Every text Rust writes, found by the ways it writes them (src-tauri/src/i18n.rs). */
function rustTexts() {
  const texts = new Map();
  const dir = join(root, "src-tauri", "src");
  for (const file of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".rs") && f !== "i18n.rs").sort()) {
    const code = readFileSync(join(dir, file), "utf8").split(/#\[cfg\(test\)\]\s*mod tests/)[0].replace(/^\s*\/\/.*$/gm, "");
    const name = file.replace(/\\/g, "/");
    const all = (pattern) => [...code.matchAll(new RegExp(pattern, "g"))].map((m) => m.slice(1).map(unescape));
    for (const [en, tr] of all(String.raw`\b(?:pick|both|say!)\(\s*${LITERAL},\s*${LITERAL}`)) add(texts, en, tr, name);
    for (const [one, en, tr] of all(String.raw`\bcount\(\s*[^"]+?,\s*${LITERAL},\s*${LITERAL},\s*${LITERAL}`)) {
      if (one !== en) add(texts, one, tr, name, { one: true });
      add(texts, en, tr, name, { counted: true });
    }
    // The risk engine's labels: (Turkish, English), and in SYNTHETIC (id, level, English, Turkish).
    if (name === "risk.rs") {
      for (const [en, tr] of all(String.raw`\b(?:Critical|High|Medium|Low),\s*${LITERAL},\s*${LITERAL},?\s*\)`)) add(texts, en, tr, name);
      for (const [tr, en] of all(String.raw`(?<!pick)\(\s*${LITERAL},\s*${LITERAL},?\s*\)`)) if (/ /.test(en) && /^[A-Z]/.test(en)) add(texts, en, tr, name);
    }
  }
  return texts;
}

export async function texts() {
  return { ui: await uiTexts(), rust: rustTexts() };
}

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
/** The forms a counted text needs, by what the language tells apart in whole numbers. */
export function forms(lang) {
  const rules = new Intl.PluralRules(lang);
  return [...new Set(Array.from({ length: 200 }, (_, n) => rules.select(n)))];
}

/** Said the same everywhere: a path, a command, a file's name, the columns of an exported file. */
const SAME = /^(?:[A-Z]:\\\S*$|\/(?:Users|home)\/\S*$|curl -s |rust regex |nobi-[\w.]+$|time,project,)/;

/**
 * Whether a language needs its own text for this one. Not for names, which are
 * the same in Turkish too (a file may still have them: "パリ"), and not for an
 * English singular where the language has other forms, or none.
 */
export function wanted(lang, en, text) {
  if (en === text.tr || SAME.test(en)) return false;
  return !text.one || forms(lang).sort().join() === "one,other";
}

/** What is wrong with a translation; empty when nothing is. */
export function wrong(lang, en, text, said) {
  const problems = [];
  const several = typeof said === "object" && said !== null;
  const every = several ? Object.entries(said) : [["", said]];
  const known = new Set([...forms(lang), "other"]);
  for (const [form, one] of every) {
    if (typeof one !== "string" || (!one.trim() && en.trim())) problems.push(`${form || "it"} is empty`);
    else if (placeholders(one) !== placeholders(en) && !(form === "one" && placeholders(one) === "" && placeholders(en) === "n")) {
      problems.push(`${form || "it"} fills {${placeholders(one)}}, not {${placeholders(en)}}`);
    }
    if (form && !form.startsWith("@") && !known.has(form)) problems.push(`"${form}" is no form of ${lang}`);
  }
  if (several && !("other" in said)) problems.push('"other" is missing');
  if (text.counted && forms(lang).length > 2) {
    for (const form of forms(lang)) if (!several || !(form in said)) problems.push(`"${form}" is missing`);
  }
  return problems;
}

export const read = (path) => JSON.parse(readFileSync(path, "utf8"));

/** Per language and side: what is missing, what is left over and what is wrong. */
export async function report(langs) {
  const all = await texts();
  return (langs ?? (await languages())).map((lang) => ({
    lang,
    sides: Object.entries(all).map(([side, from]) => {
      const has = read(FILES[side](lang));
      return {
        side,
        total: [...from].filter(([en, t]) => wanted(lang, en, t)).length,
        missing: [...from].filter(([en, t]) => wanted(lang, en, t) && !(en in has)),
        gone: Object.keys(has).filter((en) => !from.has(en)),
        wrong: Object.entries(has).flatMap(([en, said]) => (from.has(en) ? wrong(lang, en, from.get(en), said).map((p) => `${JSON.stringify(en)}: ${p}`) : [])),
      };
    }),
  }));
}

async function main(args) {
  if (args[0] === "--prune") {
    const all = await texts();
    for (const lang of await languages()) {
      for (const [side, from] of Object.entries(all)) {
        const has = read(FILES[side](lang));
        const kept = [...from.keys()].filter((en) => en in has).map((en) => [en, has[en]]);
        writeFileSync(FILES[side](lang), `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
      }
    }
    return;
  }
  for (const { lang, sides } of await report(args.length ? args : undefined)) {
    for (const { side, total, missing, gone, wrong } of sides) {
      console.log(`${lang.padEnd(8)} ${side.padEnd(5)} ${total - missing.length}/${total}${gone.length ? `, ${gone.length} left over` : ""}${wrong.length ? `, ${wrong.length} wrong` : ""}`);
      for (const w of wrong) console.log(`  wrong: ${w}`);
      if (args.length) for (const [en, t] of missing) console.log(`  ${JSON.stringify(en)}: ${t.counted && forms(lang).length > 2 ? JSON.stringify(Object.fromEntries(forms(lang).map((f) => [f, ""]))) : '""'},`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
