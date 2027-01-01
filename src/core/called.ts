// What the mascot is called. It is Nobi until somebody gives it a name of its own, by word ("your name is Boncuk",
// called-words.ts) or in Settings → Mascot.
//
// One name for all the shapes it can have, and not one for each: whichever kind is chosen, it is the same one that comes
// in another coat. All of them introduce themselves as Nobi, and what it remembers, its diary and what it has become stay
// when the coat changes; somebody who calls their owl Boncuk and tries the fox on would only wonder who that stranger is.
//
// Its lines are written for Nobi, and its other name is put into them here. What is asked of an AI says Nobi as ever: how
// somebody calls their mascot is nobody else's business.

import { getLang, type Lang } from "../i18n/core";

export const BORN = "Nobi";
/** So many letters at most (settings.rs `LONGEST_NAME`). */
export const LONGEST_NAME = 24;

/** What it is called, by the setting: "" is Nobi. */
export const calledBy = (mascotName: string): string => mascotName || BORN;

/** `name` as it may be kept: "" for its own one, and for what is none. */
export function asName(name: string): string {
  const clean = Array.from(name.replace(/[\p{Cc}\p{Cf}<>{}"“”„«»「」]/gu, "").replace(/\s+/g, " ").trim()).slice(0, LONGEST_NAME).join("").trim();
  return clean.toLowerCase() === BORN.toLowerCase() ? "" : clean;
}

/** One of its lines, as somebody says it who is called `name`. */
export function asCalled(line: string, name: string, lang: Lang = getLang()): string {
  if (!name || name === BORN || !line.includes(BORN)) return line;
  if (lang === "tr") return line.replace(/Nobi(?:['’](\p{Ll}+))?/gu, (_, ending?: string) => (ending ? `${name}'${bend(name, ending)}` : name));
  // After a last consonant a Korean name has one syllable more before what hangs on it: "봄|이야".
  if (lang === "ko") return line.replace(/Nobi(?=야|라고|라|다|란다|예요)/g, closes(name) ? `${name}이` : name).replace(/Nobi/g, name);
  // Latin letters stand apart from the signs round them, and signs don't.
  if ((lang === "ja" || lang.startsWith("zh")) && !/[A-Za-z]/.test(name)) return line.replace(/ ?Nobi ?/g, name);
  return line.replaceAll(BORN, name);
}

/** A Hangul syllable with a consonant at its end. */
function closes(name: string): boolean {
  const last = name.codePointAt(name.length - 1) ?? 0;
  return last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 !== 0;
}

/** An ending that is written for "Nobi" ("yim", "nin", "den"), for `name`: "Boncuk'um", "Ada'yım", "Pamuk'tan". */
function bend(name: string, ending: string): string {
  const said = name.toLocaleLowerCase("tr");
  const last = /[aeıioöuü](?=[^aeıioöuü]*$)/u.exec(said)?.[0] ?? "e";
  const hard = /[fstkçşhp]$/u.test(said);
  const open = /[aeıioöuü]$/u.test(said);
  const narrow = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" }[last]!;
  const wide = /[aıou]/u.test(last) ? "a" : "e";
  return ending
    // What only keeps two vowels apart goes where there is one: "Nobi|y|im", "Boncuk|um".
    .replace(/^[yns](?=[aeıiuü])/u, (c) => (open ? c : ""))
    .replace(/^d/u, hard ? "t" : "d")
    .replace(/[ıiuü]/gu, narrow)
    .replace(/[ae]/gu, wide);
}
