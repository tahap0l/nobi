// What an agent said at the end of its turn: kept for the session page, and one
// plain line of it for the list and the desktop notification.
//
// The text is the agent's own Markdown. The page draws it with the plan's reader
// (ui/plan.ts); here its marks are only taken off, a line at a time, so a line
// reads as a sentence. Linear in the text's length, like everything the island
// does with an agent's words. Kept in memory with its session, never on disk.

export interface Answer {
  text: string;
  /** The relay had to cut it (hook/src/main.rs MAX_ANSWER). */
  cut: boolean;
  /** Its first words in one line, without marks. */
  line: string;
}

/** Longest line made: a notification shows less, a row less still. */
const MAX_LINE = 280;
/** Lines looked at: the first words are near the top, or there are none. */
const MAX_LINES = 60;

/** A line of Markdown as text; "" for one that only draws something. */
function bare(line: string): string {
  const t = line.trim();
  // A rule, a table's rule row, the underline of a heading.
  if (/^[-=*_|:\s]+$/.test(t)) return "";
  return t
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s?/, "")
    .replace(/^(?:[-*+]|\d{1,3}[.)])\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(/!?\[([^\][]*)\]\([^()\s]*\)/g, "$1")
    .replace(/[`*]+/g, "")
    .replace(/(^|\s)_{1,2}(?=\S)/g, "$1")
    .replace(/(\S)_{1,2}(?=\s|[.,;:!?]|$)/g, "$1")
    .replace(/^\||\|$/g, "")
    .replace(/\s*\|\s*/g, " · ")
    .trim();
}

/** The first words of `markdown` in one line; code blocks are left out. */
export function firstWords(markdown: string, max = MAX_LINE): string {
  let out = "";
  let fence = "";
  let left = MAX_LINES;
  for (const raw of markdown.slice(0, 16_000).split("\n")) {
    if (left-- <= 0 || out.length > max) break;
    const mark = /^\s*(`{3,}|~{3,})/.exec(raw)?.[1] ?? "";
    if (mark) {
      if (!fence) fence = mark[0];
      else if (mark[0] === fence) fence = "";
      continue;
    }
    if (fence) continue;
    const text = bare(raw);
    if (!text) continue;
    // Each line is a sentence of its own: a heading, a list item.
    if (out && !/[.,;:!?…]$/.test(out)) out += ".";
    out += (out ? " " : "") + text;
  }
  const letters = Array.from(out);
  if (letters.length <= max) return out;
  const cut = letters.slice(0, max).join("");
  const word = cut.lastIndexOf(" ");
  return `${(word > max * 0.6 ? cut.slice(0, word) : cut).replace(/[\s.,;:]+$/, "")}…`;
}

/** What the relay sent (`nobi_answer`) as an answer; null when there is none. */
export function readAnswer(raw: unknown): Answer | null {
  const o = raw as { text?: unknown; cut?: unknown } | null | undefined;
  const text = typeof o?.text === "string" ? o.text.trim() : "";
  return text ? { text, cut: o?.cut === true, line: firstWords(text) } : null;
}
