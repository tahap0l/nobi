// The languages besides Turkish and English: that their files are sound, and
// that a text finds its translation (src/i18n/core.ts). What a file lacks is no
// error, as it shows in English; `node scripts/i18n.mjs` lists it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { defineMessages, getLang, knownLang, LANGS, ofPair, onLangChange, setLang, setPlatform, setTranslations } from "../src/i18n/core.ts";
import { firstWeekday } from "../src/core/week.ts";
import { FILES, languages, report, texts, wanted, wrong } from "../scripts/i18n.mjs";

test("each language has its files, and each file its language", async () => {
  const langs = (await languages()).sort();
  assert.ok(langs.includes("de"));
  for (const [side, file] of Object.entries(FILES)) {
    const has = readdirSync(dirname(file("de"))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
    assert.deepEqual(has.sort(), langs, side);
  }
});

// The script finds Rust's texts by the ways they are written. One written some
// other way would stay English in fifteen languages without anybody noticing,
// so every Turkish string in there has to be one it knows. `given/words.rs` says
// nothing: its words are what people write round a password.
test("the script knows every text Rust says in Turkish", async () => {
  const known = new Set([...(await texts()).rust.values()].map((t) => t.tr));
  const dir = fileURLToPath(new URL("../src-tauri/src/", import.meta.url));
  const problems = [];
  for (const file of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".rs") && !/i18n\.rs$|regression\.rs$|given[\\/]words\.rs$/.test(f))) {
    const code = readFileSync(join(dir, file), "utf8").replace(/\r\n/g, "\n").split(/#\[cfg\(test\)\]\s*mod tests/)[0].replace(/^\s*\/\/.*$/gm, "");
    for (const [, literal] of code.matchAll(/"((?:[^"\\\n]|\\[\s\S])*)"/g)) {
      const text = literal.replace(/\\\n\s*/g, "").replace(/\\(["\\])/g, "$1").replace(/\\n/g, "\n");
      // Not said: a suffix, and what stands in for no text at all.
      if (/[ğşıİĞŞüöçÜÖÇ]/.test(text) && !known.has(text) && !/^(?:gün|dür|dır|Diğer)$/.test(text)) problems.push(`${file}: ${text}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("no translation is empty, fills in something else or lacks a form", async () => {
  const problems = (await report()).flatMap(({ lang, sides }) => sides.flatMap(({ side, wrong }) => wrong.map((w) => `${lang} ${side}: ${w}`)));
  assert.deepEqual(problems, []);
});

test("what is wrong with a translation is seen", () => {
  const plain = { tr: "{n} dosya: {path}", counted: false, one: false };
  assert.deepEqual(wrong("de", "{n} files: {path}", plain, "{n} Dateien: {path}"), []);
  assert.equal(wrong("de", "{n} files: {path}", plain, "{n} Dateien").length, 1);
  assert.equal(wrong("de", "{n} files: {path}", plain, " ").length, 1);
  const counted = { tr: "{n} dosya", counted: true, one: false };
  assert.deepEqual(wrong("de", "{n} files", counted, "{n} Dateien"), []);
  // Russian tells three forms apart, so one text is not enough for it.
  assert.equal(wrong("ru", "{n} files", counted, "{n} файлов").length, 3);
  assert.deepEqual(wrong("ru", "{n} files", counted, { one: "{n} файл", few: "{n} файла", many: "{n} файлов", other: "{n} файлов" }), []);
  assert.equal(wrong("ja", "{n} files", counted, { one: "{n}件", other: "{n}件" }).length, 1);
  // The English singular is a text of its own only where there are two forms.
  const one = { tr: "{n} dosya", counted: false, one: true };
  assert.deepEqual(["de", "fr", "ru", "ja"].filter((lang) => wanted(lang, "{n} file", one)), ["de", "fr"]);
});

// As in Rust (`known` in src-tauri/src/i18n.rs).
test("a browser's name for a language finds Nobi's", () => {
  for (const [tag, lang] of [
    ["tr-TR", "tr"], ["en-GB", "en"], ["de-AT", "de"], ["pt", "pt-BR"], ["pt-PT", "pt-BR"],
    ["zh", "zh-Hans"], ["zh-CN", "zh-Hans"], ["zh-TW", "zh-Hant"], ["zh-Hant-HK", "zh-Hant"], ["zh-Hans-HK", "zh-Hans"],
    ["sv-SE", null], ["", null], ["toString", null],
  ]) {
    assert.equal(knownLang(tag), lang, tag);
  }
});

const t = defineMessages(
  { hi: "Merhaba {name}", "hi@mac": "Selam {name}", files: "{n} dosya", "files#one": "{n} dosya", open: "Aç", opens: "Aç", bare: "Çevrilmedi {n}", "bare#one": "Çevrilmedi" },
  { hi: "Hello {name}", "hi@mac": "Hi {name}", files: "{n} files", "files#one": "{n} file", open: "Open", opens: "Open", bare: "Untranslated {n}", "bare#one": "Untranslated" },
);

/** Everything below makes its own files: the real ones are for people to change. */
async function speak(lang, texts) {
  setTranslations(lang, texts);
  await setLang(lang);
}

test("a message is found by its English, and is English where nobody translated it", async () => {
  await speak("de", { "Hello {name}": "Hallo {name}", "Hi {name}": "Servus {name}" });
  setPlatform("windows");
  assert.equal(t("hi", { name: "Ada" }), "Hallo Ada");
  setPlatform("macos");
  assert.equal(t("hi", { name: "Ada" }), "Servus Ada");
  assert.equal(t("bare", { n: 1 }), "Untranslated");
  assert.equal(t("bare", { n: 2 }), "Untranslated 2");
  await setLang("tr");
  assert.equal(t("hi", { name: "Ada" }), "Selam Ada");
  await setLang("en");
  assert.equal(t("hi", { name: "Ada" }), "Hi Ada");
});

test("a number picks the form its language has for it", async () => {
  const said = (...numbers) => numbers.map((n) => t("files", { n }));
  await speak("de", { "{n} files": "{n} Dateien", "{n} file": "{n} Datei" });
  assert.deepEqual(said(0, 1, 2), ["0 Dateien", "1 Datei", "2 Dateien"]);
  // French counts nothing as one.
  await speak("fr", { "{n} files": "{n} fichiers", "{n} file": "{n} fichier" });
  assert.deepEqual(said(0, 1, 2), ["0 fichier", "1 fichier", "2 fichiers"]);
  await speak("ru", { "{n} files": { one: "{n} файл", few: "{n} файла", many: "{n} файлов", other: "{n} файлов" } });
  assert.deepEqual(said(1, 3, 5, 11, 21), ["1 файл", "3 файла", "5 файлов", "11 файлов", "21 файл"]);
  await speak("ja", { "{n} files": "{n}件" });
  assert.deepEqual(said(1, 5), ["1件", "5件"]);
});

test("one English word may be two in another language", async () => {
  await speak("de", { Open: { other: "Öffnen", "@open": "Offen", "@library": "Offenes" } });
  assert.deepEqual([t("open"), t("opens")], ["Offen", "Öffnen"]);
  assert.deepEqual([ofPair(["Aç", "Open"]), ofPair(["Aç", "Open"], "library"), ofPair(["Kedi", "Cat"])], ["Öffnen", "Offenes", "Cat"]);
});

test("a language is loaded when it is wanted, and the last one asked for wins", async () => {
  await setLang("en");
  let changes = 0;
  const stop = onLangChange(() => changes++);
  // Not used by any test above, so its file is still to be read.
  const slow = setLang("it");
  assert.equal(getLang(), "en");
  const last = setLang("tr");
  await Promise.all([slow, last]);
  assert.equal(getLang(), "tr");
  await setLang("it");
  assert.equal(getLang(), "it");
  assert.notEqual(ofPair(["Kaydet", "Save"]), "Save");
  assert.equal(changes, 2);
  stop();
});

test("the week starts where the system or the language's country starts it", () => {
  for (const [lang, system, day] of [
    ["tr", "en-US", 1], ["en", "en-US", 7], ["en", "en-GB", 1], ["en", "de-DE", 1],
    ["de", "en-US", 1], ["ja", "en-US", 7], ["pt-BR", "en-US", 7], ["pt-BR", "pt-PT", 7],
  ]) {
    assert.equal(firstWeekday(lang, system), day, `${lang} on ${system}`);
  }
});

// What the system shows of Nobi before a window of its own does: the Windows
// installer, and macOS's question whether Nobi may see what is playing.
test("the installer and macOS speak every language too", () => {
  const read = (path) => readFileSync(new URL(`../src-tauri/${path}`, import.meta.url), "utf8");
  const NSIS = {
    en: "English", tr: "Turkish", de: "German", es: "Spanish", fr: "French", id: "Indonesian", it: "Italian", ja: "Japanese", ko: "Korean",
    nl: "Dutch", pl: "Polish", "pt-BR": "PortugueseBR", ru: "Russian", uk: "Ukrainian", vi: "Vietnamese", "zh-Hans": "SimpChinese", "zh-Hant": "TradChinese",
  };
  assert.deepEqual(Object.keys(NSIS).sort(), Object.keys(LANGS).sort());
  const { languages: installer, customLanguageFiles } = JSON.parse(read("tauri.conf.json")).bundle.windows.nsis;
  assert.deepEqual([...installer].sort(), Object.values(NSIS).sort());
  const strings = (path) => [...read(path).matchAll(/^LangString (\w+) \$\{LANG_(\w+)\} "/gm)].map(([, name, lang]) => `${lang} ${name}`);
  const names = strings("nsis/installer-ui.nsh").filter((s) => s.startsWith("ENGLISH ")).map((s) => s.slice(8));
  assert.ok(names.length > 5);
  const has = new Set([...strings("nsis/installer-ui.nsh"), ...strings("nsis/languages.nsh")]);
  // makensis only warns about a text a language lacks, and then shows an empty one.
  assert.deepEqual(Object.values(NSIS).flatMap((l) => names.map((n) => `${l.toUpperCase()} ${n}`)).filter((s) => !has.has(s)), []);
  // makensis reads a file as UTF-8 by its byte order mark. Tauri puts one in front of these itself, and a second is an error.
  const marked = (path) => read(path).startsWith("\uFEFF");
  assert.ok(marked("nsis/languages.nsh"));
  for (const [lang, path] of Object.entries(customLanguageFiles)) {
    assert.ok(strings(path).length > 20 && strings(path).every((s) => s.startsWith(`${lang.toUpperCase()} `)), path);
    assert.ok(!marked(path), `${path} has a byte order mark`);
  }
  const files = JSON.parse(read("tauri.macos.conf.json")).bundle.macOS.files;
  // Every question macOS puts to the user in Nobi's name, in each language.
  const asks = [...read("Info.plist").matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)].map(([, key]) => key);
  assert.ok(asks.includes("NSAppleEventsUsageDescription") && asks.includes("NSDocumentsFolderUsageDescription"));
  for (const lang of Object.keys(LANGS)) {
    const texts = read(files[`Resources/${lang}.lproj/InfoPlist.strings`]);
    for (const key of asks) assert.match(texts, new RegExp(`"${key}" = "[^"]*Nobi[^"]*";`), `${lang} ${key}`);
    assert.match(texts, /"NSAppleEventsUsageDescription" = "[^"]*Spotify[^"]*";/, lang);
  }
});
