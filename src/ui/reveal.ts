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
 * paragraph separators, and every space that is not a plain one.
 */
const HIDDEN =
  /(?:\r?\n[ \t]*){4,}|[ \t]{40,}|\r\n|[\u0000-\u0008\u000B-\u001F\u007F-\u009F\p{Cf}\u00A0\u034F\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200A\u2028\u2029\u202F\u205F\u2800\u3000\u3164\uFE00-\uFE0F\uFFA0\u{E0100}-\u{E01EF}]/gu;
const BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/;
const ODD_SPACE = /[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/;
/**
 * Emoji, by block. Spelled out rather than \p{Extended_Pictographic}, which the
 * oldest WebKit the app runs on (Safari 14) may not know: a regex it cannot
 * parse would stop the whole window. Missing one only marks a joiner.
 */
const PICTOGRAPH = /^[\u00A9\u00AE\u203C\u2049\u2122\u2139\u2194-\u21FF\u2300-\u23FF\u24C2\u25A0-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3030\u303D\u3297\u3299\u{1F000}-\u{1FAFF}]$/u;
const SKIN_TONE = /^[\u{1F3FB}-\u{1F3FF}]$/u;

/** The character — a whole code point — that ends at `end`. */
function charBefore(text: string, end: number): string {
  if (end <= 0) return "";
  const lo = text.charCodeAt(end - 1);
  const hi = end >= 2 ? text.charCodeAt(end - 2) : 0;
  return lo >= 0xdc00 && lo <= 0xdfff && hi >= 0xd800 && hi <= 0xdbff ? text.slice(end - 2, end) : text[end - 1];
}

/**
 * A joiner or presentation selector inside an emoji (woman + ZWJ + laptop, a heart
 * with VS16, the keycap 1) is how the emoji is drawn, not something hidden: it stays.
 */
function emojiGlue(text: string, at: number, ch: string): boolean {
  if (ch === "\uFE0F" || ch === "\uFE0E") {
    const prev = charBefore(text, at);
    return PICTOGRAPH.test(prev) || /^[0-9#*]$/.test(prev);
  }
  if (ch !== "\u200D") return false;
  let prev = charBefore(text, at);
  if (prev === "\uFE0F" || SKIN_TONE.test(prev)) prev = charBefore(text, at - prev.length);
  const next = text.codePointAt(at + 1);
  return PICTOGRAPH.test(prev) && next !== undefined && PICTOGRAPH.test(String.fromCodePoint(next));
}

function hiddenMarker(text: string, title: string): HTMLElement {
  return h("span", { class: "hidden-char", title, text });
}

/**
 * Appends `text`, making what would hide something visible: every invisible,
 * direction-changing or control character becomes a ⟦U+XXXX⟧ marker (the
 * boxes also lay text out strictly left to right, so nothing can reorder it).
 */
/** A piece of revealed text: plain text, or a marker with its tooltip. */
export interface RevealPart {
  text: string;
  /** Set for a marker: what it stands for. */
  title?: string;
}

/**
 * `text` in pieces, with what would hide something made visible: every
 * invisible, direction-changing or control character becomes a ⟦U+XXXX⟧
 * marker, and long runs of blank lines or spaces a count.
 */
export function revealParts(text: string, words: RevealWords): RevealPart[] {
  const parts: RevealPart[] = [];
  const plain = (t: string) => {
    if (t) parts.push({ text: t });
  };
  let i = 0;
  for (const m of text.matchAll(HIDDEN)) {
    const run = m[0];
    const at = m.index;
    if (emojiGlue(text, at, run)) continue;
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
 * Appends `text` to `parent`, markers as boxes (they also lay text out strictly
 * left to right, so nothing can reorder it). Text nodes only: no HTML.
 */
export function appendRevealed(parent: Node, text: string, words: RevealWords): void {
  for (const part of revealParts(text, words)) {
    parent.appendChild(part.title === undefined ? document.createTextNode(part.text) : hiddenMarker(part.text, part.title));
  }
}

/** `text` with the same markers as plain text, for a tooltip or a copy. */
export function revealedText(text: string, words: RevealWords): string {
  return revealParts(text, words)
    .map((p) => p.text)
    .join("");
}
