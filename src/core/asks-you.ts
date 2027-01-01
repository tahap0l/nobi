// Whether an agent's turn ended by asking the person something. "I've fixed the parser. Shall I also update the tests?" waits
// for them, and is not done; "All tests pass. Anything else?" is done. It is read here from the end of the agent's own text
// (answer.ts), in any of the seventeen languages (asks-you-words.ts), and it would rather miss a question than make one up: a
// result with a polite ending stays a result.

import { bare } from "./bare-line";
import { ASKS_WORDS, OPENS, type AsksWords } from "./asks-you-words";

/** Longest question shown, in letters. */
const MAX = 280;
/** Only an answer's end is read: so many parts of it, and so many letters of a line. */
const PARTS = 80;
const LINE = 1200;
/** Statements that may stand behind a question that is still open: its reason, or what comes then. */
const BEHIND = 2;
/** Polite sentences passed over on the way to it. */
const POLITE = 3;

// ---------------------------------------------------------------- its sentences

type Kind = "text" | "item" | "head" | "row" | "code";

interface Piece {
  kind: Kind;
  text: string;
  asks: boolean;
  /** Which paragraph, item or heading it is of. */
  of: number;
}

/** Question marks: ? and its full-width, Greek, Arabic, doubled, small, upright and Ethiopic forms. */
const ASKING = "?\\uFF1F\\u037E\\u061F\\u2047-\\u2049\\u203D\\uFE56\\uFE16\\u1367";
const STOPPING = ".!\\u2026\\u3002\\uFF01\\uFF0E\\uFF61\\u0589\\u06D4\\u0964\\u1362";
const CLOSING = "\"'\\u201D\\u2019\\u00BB\\u300D\\u300F)\\]\\uFF09\\u3011";

/** A sentence's end. Latin marks need a space behind them, or "a.ts" would be two sentences. */
const END = new RegExp(
  `[\\u3002\\uFF01\\uFF0E\\uFF61\\uFF1F]+[${CLOSING}]*|[${STOPPING}${ASKING};]+[${CLOSING}]*(?=\\s|$|[\\p{sc=Han}\\p{sc=Hiragana}\\p{sc=Katakana}])`,
  "gu",
);
const ENDED = new RegExp(`[:${STOPPING}${ASKING}][${CLOSING}]*$`, "u");
/** A mark with something said before it: "`?.`" and "(?)" are none. */
const ASKED = new RegExp(`[\\p{L}\\p{N}"'\\u201D\\u2019\\u00BB\\u300D\\u300F)\\]%+#/\\uE000-\\uE00F]\\s*!*[${ASKING}][${ASKING}${STOPPING}]*[${CLOSING}\\s]*$`, "u");
/** Most Greek keyboards write theirs as a semicolon. */
const ASKED_IN_GREEK = /\p{sc=Greek}{2}[^;]*;+\s*$/u;
/** Armenian has its mark inside the word. */
const ASKED_WITHIN = /\u055E/;
/** Japanese, Korean and Chinese often ask without a mark: "テストも更新しましょうか。" */
const ASKED_BY_ITS_ENDING = /(?:ます|です|ません|でしょう|ましょう|でした|ました)か[。.]?$|(?:까요|[습합됩입]니까|나요|인가요)[.]?$|\p{sc=Han}(?:吗|嗎)[。.]?$/u;
/** Shortened words with a capital behind them: "z. B. Redis", "ca. 5 MB". */
const SHORTENED = /(?:^|[\s(])(?:\p{L}|(?:\p{L}\.\s?)+\p{L}|vs|mrs?|ms|dr|prof|st|no|nr|inc|ltd|fig|bzw|ca|ggf|evtl|inkl|vgl|sog|bkz|örn|np|напр)$/iu;

// A mark inside code, a quotation or an address ends nothing there. It is put aside while sentences are told apart.
const ASIDE = ".?!;\u2026\u3002\uFF1F\uFF01";
const aside = (text: string): string => text.replace(/[.?!;\u2026\u3002\uFF1F\uFF01]/g, (c) => String.fromCharCode(0xe000 + ASIDE.indexOf(c)));
const back = (text: string): string => text.replace(/[\uE000-\uE007]/g, (c) => ASIDE[c.charCodeAt(0) - 0xe000]);

function setAside(line: string): string {
  return line
    .replace(/`[^`]+`/g, aside)
    .replace(/"[^"]{1,300}"|“[^”]{1,300}”|„[^“”]{1,300}[“”]|«[^»]{1,300}»|「[^」]{1,300}」|『[^』]{1,300}』/g, aside)
    .replace(/https?:\/\/[^\s)>\]]+(?=[^\s)>\]])/g, aside);
}

function kindOf(line: string): Kind {
  if (/^#{1,6}\s/.test(line)) return "head";
  // Tables, quoted lines and boxes to tick: whatever they ask, they ask somebody else or later.
  if (/^[|>]/.test(line) || /^[-*+]\s+\[[ xX]\]/.test(line)) return "row";
  if (/^(?:[-*+\u2022\u2013]|[*_]{0,3}\(?(?:\d{1,3}|\p{L})[.)])\s/u.test(line) || /^\d\uFE0F?\u20E3/.test(line)) return "item";
  return "text";
}

/** An answer's blocks, its end only: paragraphs, items, headings, and where code stands. */
function blocksOf(markdown: string): { kind: Kind; text: string }[] {
  const blocks: { kind: Kind; text: string }[] = [];
  let fence = "";
  let apart = true;
  for (const raw of markdown.split("\n")) {
    const mark = /^\s*(`{3,}(?=[^`]*$)|~{3,})/.exec(raw)?.[1] ?? "";
    if (fence) {
      if (mark.startsWith(fence) && raw.trim() === mark) fence = "";
      continue;
    }
    if (mark) {
      fence = mark;
      apart = true;
      blocks.push({ kind: "code", text: "" });
      continue;
    }
    const line = raw.trim();
    const kind = kindOf(line);
    const text = line ? bare(setAside(line.length > LINE ? line.slice(-LINE) : line)) : "";
    if (!text) {
      apart = true;
      continue;
    }
    const last = blocks[blocks.length - 1];
    const indented = last?.kind === "item" && /^\s{2}/.test(raw);
    // A line that only goes on: an agent may break its lines at eighty letters.
    const goesOn = !apart && kind === "text" && (last?.kind === "text" || last?.kind === "item") && !ENDED.test(last.text);
    if (goesOn && (/^[\p{Ll}(]/u.test(text) || (last.text.length >= 60 && (last.kind === "text" || indented)))) last.text = `${last.text} ${text}`.slice(-LINE);
    else blocks.push({ kind: kind === "text" && indented ? "item" : kind, text });
    apart = false;
  }
  return blocks.slice(-PARTS);
}

function sentences(text: string): string[] {
  const found: string[] = [];
  let from = 0;
  for (const mark of text.matchAll(END)) {
    const to = mark.index + mark[0].length;
    const before = text.slice(Math.max(from, mark.index - 40), mark.index);
    if (/^;+$/.test(mark[0]) && !/\p{sc=Greek}{2}/u.test(before)) continue;
    if (mark[0] === "." && (SHORTENED.test(before) || /^\s*\p{Ll}/u.test(text.slice(to, to + 6)))) continue;
    found.push(text.slice(from, to).trim());
    from = to;
  }
  found.push(text.slice(from).trim());
  return found.filter((one) => /[\p{L}\p{N}]/u.test(one));
}

function asks(sentence: string): boolean {
  return ASKED.test(sentence) || ASKED_IN_GREEK.test(sentence) || ASKED_WITHIN.test(sentence) || ASKED_BY_ITS_ENDING.test(sentence);
}

function piecesOf(markdown: string): Piece[] {
  return blocksOf(markdown).flatMap(({ kind, text }, of): Piece[] => {
    if (kind === "code" || kind === "row") return [{ kind, text, asks: false, of }];
    return sentences(text).map((one) => ({ kind, text: one, asks: asks(one), of }));
  });
}

// ---------------------------------------------------------------- what they mean

/** Written without spaces between words, or with their endings grown onto them. */
const DENSE = ["ja", "ko", "zh-Hans", "zh-Hant"];

type Words = { spaced: RegExp; dense: RegExp };

function patterns(of: keyof AsksWords, flags = "u"): Words {
  const all = Object.entries(ASKS_WORDS);
  const list = (dense: boolean) =>
    all
      .filter(([lang]) => DENSE.includes(lang) === dense)
      .map(([, words]) => words[of])
      .join("|")
      .replace(/~/g, "[^ ,.:;]*");
  return { spaced: new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${list(false)})(?![\\p{L}\\p{N}])`, flags), dense: new RegExp(list(true), flags) };
}

const made = new Map<keyof AsksWords, Words>();
/** Built when the first turn ends, and not before. */
function words(of: keyof AsksWords): Words {
  let one = made.get(of);
  if (!one) made.set(of, (one = patterns(of)));
  return one;
}

const says = (of: keyof AsksWords, said: string): boolean => words(of).spaced.test(said) || words(of).dense.test(said);

/** A sentence as the patterns read it: in small letters, without quotation marks, pictures and its last sign. */
function plain(text: string): string {
  return back(text.slice(-600))
    .normalize("NFC")
    .toLowerCase()
    .replace(/\u0307/g, "")
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/["\u201C\u201D\u201E\u00AB\u00BB\u300C-\u300F()[\]{}\p{Extended_Pictographic}\uFE0F\u200D]+/gu, " ")
    .replace(/\u00BF/g, ", ")
    .replace(/[\s,]*,[\s,]*/g, ", ")
    .replace(/\s+/g, " ")
    .replace(new RegExp(`^[\\s,\u00A1]+|[\\s,:;${STOPPING}${ASKING}]+$`, "gu"), "");
}

/** "Anything else?" bows out; "shall I merge it, or is there anything else?" does not. */
function bowsOut(said: string): boolean {
  if (!says("bows", said)) return false;
  const halves = said.split(words("or").spaced).flatMap((half) => half.split(words("or").dense));
  return !halves.some((half) => says("you", half) && !says("bows", half));
}

/** "(y/n)", "(recommended)": said aside, and nothing by itself. */
const ASIDE_ONLY = /^[(\uFF08\[][^()]{0,60}[)\uFF09\]][.!]?$/;
/** "Should it lock? No: one writer is enough." has its answer. */
const ANSWERED = /^(?:yes|no|yep|nope|evet|hayır|ja|nein|sí|oui|non|sì|nee|tak|nie|sim|não|да|нет|так|ні|có|không|ya|tidak|はい|いいえ|네|아니요|是|不)[,.:;!–—、。，]/iu;

/** The questions in a row that end at `i`: asked together, they are one. */
function firstOf(pieces: Piece[], i: number): number {
  let from = i;
  while (from > 0 && i - from < 4 && pieces[from - 1].kind === pieces[i].kind && pieces[from - 1].asks && !bowsOut(plain(pieces[from - 1].text))) from--;
  return from;
}

/** What stands over the list that `i` is in. */
function over(pieces: Piece[], i: number): number {
  while (i >= 0 && pieces[i].kind === "item") i--;
  return i >= 0 && (pieces[i].kind === "text" || pieces[i].kind === "head") ? i : -1;
}

/** Whether a question is put to the person. At the very end every one is; with something behind it, in a list or as a heading it has to say so. */
function meant(pieces: Piece[], from: number, i: number, last: boolean): boolean {
  if (last && pieces[i].kind === "text") return true;
  if (pieces.slice(from, i + 1).some((one) => says("you", plain(one.text)))) return true;
  const top = pieces[i].kind === "item" ? over(pieces, i) : -1;
  return top >= 0 && (says("lead", plain(pieces[top].text)) || says("you", plain(pieces[top].text)));
}

/** In one line, and no longer than shown anywhere. */
function oneLine(text: string): string {
  const line = back(text).replace(/\s+/g, " ").trim();
  const letters = Array.from(line);
  if (letters.length <= MAX) return line;
  const cut = letters.slice(0, MAX).join("");
  const word = cut.lastIndexOf(" ");
  return `${(word > MAX * 0.6 ? cut.slice(0, word) : cut).replace(/[\s.,;:]+$/, "")}\u2026`;
}

function shown(pieces: Piece[], from: number, i: number): string {
  const text = pieces.slice(from, i + 1).map((one) => one.text).join(" ");
  const item = pieces[i].kind === "item";
  const top = item ? over(pieces, i) : -1;
  // One question that runs over its list: "Do you want me to: add tests / update the docs?"
  if (from === i && top >= 0 && !pieces[top].asks && pieces[top].text.endsWith(":") && says("you", plain(pieces[top].text))) {
    return oneLine(`${pieces[top].text} ${pieces.slice(top + 1, i + 1).map((one) => one.text).join(" / ")}`);
  }
  // "Want me to?" says nothing without the sentence before it.
  const before = pieces[from - 1];
  const near = before && (item ? before.of === pieces[from].of : before.kind === "text");
  const short = text.length < (/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u.test(text) ? 6 : 14);
  return oneLine(short && near && before.text.length + text.length < 160 ? `${before.text} ${text}` : text);
}

/** What the agent asks at the end of `markdown`, in one line; null when it asks nothing, or only out of politeness. */
export function questionOf(markdown: string): string | null {
  const pieces = piecesOf(markdown);
  let last = true;
  let behind = 0;
  let polite = 0;
  for (let i = pieces.length - 1; i >= 0; i--) {
    const { kind, text, asks: mark } = pieces[i];
    if (kind === "code" || kind === "row") {
      last = false;
      continue;
    }
    const said = plain(text);
    const bows = mark && bowsOut(said);
    if (mark && !bows) {
      const from = firstOf(pieces, i);
      return meant(pieces, from, i, last) ? shown(pieces, from, i) : null;
    }
    // Another part of the answer begins here.
    if (kind === "head") return null;
    if (kind === "item") {
      last = false;
      continue;
    }
    if (bows || ASIDE_ONLY.test(text) || says("after", said)) {
      if (++polite > POLITE) return null;
      continue;
    }
    // "Would you like me to:", and then a list without a mark.
    if (!last && text.endsWith(":") && pieces[i + 1]?.kind === "item" && OPENS.test(said)) {
      const list = pieces.slice(i + 1, i + 7).filter((one) => one.kind === "item");
      return oneLine(`${text} ${list.map((one) => one.text).join(" / ")}`);
    }
    last = false;
    if (++behind > BEHIND || ANSWERED.test(text)) return null;
  }
  return null;
}
