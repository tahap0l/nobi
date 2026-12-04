// Text a hostile prompt may have chosen, with whatever would hide something in
// it made visible: ⟦U+202E⟧ markers for invisible, direction-changing and
// control characters, and a count for long runs of blank lines or spaces. The
// approval card (src/ui/views.ts) and the History tab (src/settings/tabs/
// gecmis.ts) share it; each passes the marker words in its own language.

import { h } from "./dom";

/** The words on the markers and their tooltips, in the window's language. */
export interface RevealWords {
  hidden: string;
  bidi: string;
  control: string;
  oddSpace: string;
  blankLines(n: number): string;
  spaces(n: number): string;
}

/**
 * What would hide something in shown text: runs of blank lines or spaces long
 * enough to push the rest of a command out of sight, a Windows line break (shown
 * as a plain one), and every character that draws nothing — or nothing like
 * itself — but still reaches the program: controls other than tab and newline,
 * format characters (bidi controls, zero-width spaces and joiners, the soft
 * hyphen, tag characters…), variation selectors, blank-looking letters, line and
 * paragraph separators, every space that is not a plain one, and the unassigned
 * characters Unicode reserves as invisible (U+2065, U+FFF0–FFF8, U+E0000–E0FFF),
 * which \p{Cf} leaves out, and the hieroglyph format controls by name, which an
 * older engine's \p{Cf} may not know yet. risk.rs scores the invisible ones as `HIDDEN` and the
 * blank-looking ones as `BLANK`, and lets through the same few with a job to do
 * (`harmlessInvisible` below).
 */
const INVISIBLE_CLASS = String.raw`[\u0000-\u0008\u000B-\u001F\u007F-\u009F\p{Cf}\u00A0\u034F\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200A\u2028\u2029\u202F\u205F\u2800\u3000\u3164\uFE00-\uFE0F\uFFA0\u2065\uFFF0-\uFFF8\u{13430}-\u{1343F}\u{E0000}-\u{E0FFF}]`;
const HIDDEN = new RegExp(String.raw`(?:\r?\n[ \t]*){4,}|[ \t]{40,}|\r\n|` + INVISIBLE_CLASS, "gu");
/** One character of the class above. */
const INVISIBLE = new RegExp(`^${INVISIBLE_CLASS}$`, "u");
const BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/;
const ODD_SPACE = /[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/;
/** The spaces prose is set with (a no-break space before a French colon): not marked in prose. */
const PROSE_SPACE = /^[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]$/;

/**
 * How text is revealed. `code` — a command, a path, a code block — marks every
 * hidden thing, long runs of blanks and odd spaces included. `prose` — a
 * question, an option, a plan's sentences — marks what hides or reorders text
 * (controls, invisible and direction-changing characters) but leaves the spaces
 * it is set with alone: prose collapses blank runs anyway.
 */
export type RevealMode = "code" | "prose";
/**
 * Emoji, by block. Spelled out rather than \p{Extended_Pictographic}, which the
 * oldest WebKit the app runs on (Safari 14) may not know: a regex it cannot
 * parse would stop the whole window. Missing one only marks a joiner.
 */
const PICTOGRAPH = /^[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2194-\u21FF\u2300-\u23FF\u24C2\u25A0-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3030\u303D\u3297\u3299\u{1F000}-\u{1FAFF}]$/u;
/**
 * Letters a joiner may sit between besides emoji (risk.rs `joins`): the scripts
 * that join or part letters with one — Arabic and Persian, Syriac, the Indic
 * scripts and Sinhala, Myanmar, Khmer, Mongolian. Not Latin, Greek or Cyrillic,
 * where a joiner only hides a seam.
 */
const JOINING = /^[\u0600-\u08FF\u0900-\u0DFF\u1000-\u109F\u1780-\u18AF\uA8E0-\uA8FF\uFB50-\uFDFF\uFE70-\uFEFE]$/u;
/** The three tag flags Unicode recommends for general use: England, Scotland, Wales. */
const TAG_FLAGS = ["gbeng", "gbsct", "gbwls"];

/** The character — a whole code point — that ends at `end`. */
function charBefore(text: string, end: number): string {
  if (end <= 0) return "";
  const lo = text.charCodeAt(end - 1);
  const hi = end >= 2 ? text.charCodeAt(end - 2) : 0;
  return lo >= 0xdc00 && lo <= 0xdfff && hi >= 0xd800 && hi <= 0xdbff ? text.slice(end - 2, end) : text[end - 1];
}

/** A letter a joiner may sit between: an emoji or a letter of a joining script, not itself invisible. */
function joins(ch: string): boolean {
  return (PICTOGRAPH.test(ch) || JOINING.test(ch)) && !INVISIBLE.test(ch);
}

/** A tag letter or digit, as a flag is spelled (`gbeng`). */
function isTagSpec(code: number): boolean {
  return (code >= 0xe0030 && code <= 0xe0039) || (code >= 0xe0061 && code <= 0xe007a);
}

/**
 * Whether the tag character at `at` belongs to England's, Scotland's or Wales's
 * flag: the black flag, `gbeng`, `gbsct` or `gbwls` in tag letters, the cancel
 * tag (risk.rs `in_flag`). Any other run of tags is text smuggled past the eye.
 */
function inFlag(text: string, at: number): boolean {
  let start = at;
  let letters = 0;
  let flag = false;
  while (start > 0) {
    const prev = charBefore(text, start);
    const code = prev.codePointAt(0)!;
    if (isTagSpec(code) && letters < 5) {
      start -= prev.length;
      letters += 1;
      continue;
    }
    flag = code === 0x1f3f4;
    break;
  }
  if (!flag) return false;
  let spelled = "";
  for (let i = start; i < text.length; ) {
    const code = text.codePointAt(i)!;
    if (isTagSpec(code) && spelled.length < 5) {
      spelled += String.fromCodePoint(code - 0xe0000);
      i += code > 0xffff ? 2 : 1;
      continue;
    }
    return code === 0xe007f && TAG_FLAGS.includes(spelled) && at <= i;
  }
  return false;
}

/**
 * An invisible character with a job to do, as risk.rs `harmless_invisible` lets
 * it be: a joiner inside an emoji (woman + ZWJ + laptop) or between letters of a
 * script that needs it (a Persian word), a presentation selector after an emoji
 * or in a keycap (a heart with VS16, the keycap 1), the tags of a flag. It is how
 * the text is drawn, not something hidden: it stays.
 */
function harmlessInvisible(text: string, at: number, ch: string): boolean {
  if (ch === "\uFE0F" || ch === "\uFE0E") {
    const prev = charBefore(text, at);
    return PICTOGRAPH.test(prev) || (/^[0-9#*]$/.test(prev) && text[at + 1] === "\u20E3");
  }
  if (ch === "\u200D" || ch === "\u200C") {
    let prev = charBefore(text, at);
    // A heart with its selector, then the joiner.
    if (prev === "\uFE0F" || prev === "\uFE0E") prev = charBefore(text, at - prev.length);
    const next = text.codePointAt(at + 1);
    return joins(prev) && next !== undefined && joins(String.fromCodePoint(next));
  }
  const code = ch.codePointAt(0)!;
  return code >= 0xe0020 && code <= 0xe007f && inFlag(text, at);
}

function hiddenMarker(text: string, title: string): HTMLElement {
  return h("span", { class: "hidden-char", title, text });
}

/** A piece of revealed text: plain text, or a marker with its tooltip. */
export interface RevealPart {
  text: string;
  /** Set for a marker: what it stands for. */
  title?: string;
}

/**
 * `text` in pieces, with what would hide something made visible: every
 * invisible, direction-changing or control character becomes a ⟦U+XXXX⟧
 * marker, and (as code) long runs of blank lines or spaces a count.
 */
export function revealParts(text: string, words: RevealWords, mode: RevealMode = "code"): RevealPart[] {
  const parts: RevealPart[] = [];
  const plain = (t: string) => {
    if (t) parts.push({ text: t });
  };
  let i = 0;
  for (const m of text.matchAll(HIDDEN)) {
    const run = m[0];
    const at = m.index;
    if (harmlessInvisible(text, at, run)) continue;
    // Left in the plain text: a blank run (four characters or more, all blank)
    // or a typographic space, in prose.
    if (mode === "prose" && ((run.length >= 4 && /^[\r\n \t]+$/.test(run)) || PROSE_SPACE.test(run))) continue;
    plain(text.slice(i, at));
    i = at + run.length;
    if (run === "\r\n") {
      plain("\n");
    } else if (run.includes("\n")) {
      // Keep one line break either side so the text stays readable, and say how
      // many blank lines there were. The run ends with the next line's own
      // indentation, which stays: the card keeps the code's shape (island-ui#4).
      const blank = Math.max(1, (run.match(/\n/g) ?? []).length - 1);
      const indent = /[ \t]*$/.exec(run)?.[0] ?? "";
      plain("\n");
      parts.push({ text: words.blankLines(blank), title: words.hidden });
      plain("\n");
      if (indent.length >= 40) parts.push({ text: words.spaces(indent.length), title: words.hidden });
      else plain(indent);
    } else if (/^[ \t]{2,}$/.test(run)) {
      parts.push({ text: words.spaces(run.length), title: words.hidden });
    } else {
      const code = run.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
      const title = BIDI.test(run)
        ? words.bidi
        : CONTROL.test(run)
          ? words.control
          : ODD_SPACE.test(run)
            ? words.oddSpace
            : words.hidden;
      parts.push({ text: `⟦U+${code}⟧`, title });
    }
  }
  plain(text.slice(i));
  return parts;
}

/**
 * Appends `text` to `parent`, markers as boxes that read left to right in any
 * paragraph. Text nodes only: no HTML.
 */
export function appendRevealed(parent: Node, text: string, words: RevealWords, mode: RevealMode = "code"): void {
  for (const part of revealParts(text, words, mode)) {
    parent.appendChild(part.title === undefined ? document.createTextNode(part.text) : hiddenMarker(part.text, part.title));
  }
}

/** `text` with the same markers as plain text, for a tooltip or a copy. */
export function revealedText(text: string, words: RevealWords, mode: RevealMode = "code"): string {
  return revealParts(text, words, mode)
    .map((p) => p.text)
    .join("");
}
