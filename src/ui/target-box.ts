// The approval card's target box, as text: JSON arguments laid out for reading,
// and where each finding's excerpt is marked in what the box shows. Pure — no
// DOM — so the front-end tests import it (tests/target-box.test.mjs); views.ts
// turns the result into text nodes and <mark>s.

import type { RiskFinding, RiskLevel } from "../core/bridge";

/** A target as its box shows it, and where each character of the original went. */
export interface Shown {
  text: string;
  /** Index in `text` of each character of the original; null when nothing moved. */
  map: number[] | null;
}

/** A few numbers that belong together, a place on the screen or a part of it: they stay on one line. */
const NUMBERS = /^\[\s*-?\d[\d.eE+-]*(?:\s*,\s*-?\d[\d.eE+-]*){1,7}\s*\]/;

/**
 * JSON arguments laid out one value per line, for reading. Only whitespace is
 * added: every token stays exactly as sent (a long number is never rounded
 * through JSON.parse), so what the box shows is still what runs.
 */
export function prettyJson(src: string): Shown | null {
  if (!/^[[{]/.test(src) || src.length > 200_000) return null;
  try {
    JSON.parse(src);
  } catch {
    return null;
  }
  let out = "";
  let depth = 0;
  let inString = false;
  const map: number[] = new Array(src.length + 1);
  const newline = () => {
    out += `\n${"  ".repeat(Math.max(0, depth))}`;
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inString) {
      map[i] = out.length;
      out += c;
      if (c === "\\" && i + 1 < src.length) {
        map[++i] = out.length;
        out += src[i];
      } else if (c === '"') {
        inString = false;
      }
      continue;
    }
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      map[i] = out.length;
      continue;
    }
    const row = c === "[" ? NUMBERS.exec(src.slice(i, i + 120)) : null;
    if (row) {
      for (const end = i + row[0].length; i < end; i++) {
        map[i] = out.length;
        if (!/\s/.test(src[i])) out += src[i] === "," ? ", " : src[i];
      }
      i--;
      continue;
    }
    if (c === "}" || c === "]") {
      depth--;
      newline();
    }
    map[i] = out.length;
    out += c;
    if (c === '"') {
      inString = true;
    } else if (c === ":") {
      out += " ";
    } else if (c === ",") {
      newline();
    } else if (c === "{" || c === "[") {
      let k = i + 1;
      while (k < src.length && /\s/.test(src[k])) k++;
      if (src[k] === (c === "{" ? "}" : "]")) {
        // {} and [] stay on one line.
        for (let s = i + 1; s < k; s++) map[s] = out.length;
        map[k] = out.length;
        out += src[k];
        i = k;
      } else {
        depth++;
        newline();
      }
    }
  }
  map[src.length] = out.length;
  return { text: out, map };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Every place `needle` is in `text`, in order and without overlaps:
 * case-insensitive, but matched on the text itself, so the offsets are right
 * even after a dotted İ (which lower-cases to two characters). In JSON a
 * string's quotes and backslashes are escaped: `json` looks for that spelling too.
 */
export function locateAll(text: string, needle: string, json: boolean): [number, number][] {
  const forms = new Set([needle]);
  if (json) forms.add(JSON.stringify(needle).slice(1, -1));
  const found: [number, number][] = [];
  for (const form of forms) {
    for (const m of text.matchAll(new RegExp(escapeRe(form), "giu"))) found.push([m.index, m.index + m[0].length]);
  }
  found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const apart: [number, number][] = [];
  for (const r of found) if (!apart.length || r[0] >= apart[apart.length - 1][1]) apart.push(r);
  return apart;
}

/** A needle that is one ASCII word, as the engine's rules name a program (`nc`, `scp`). */
const ONE_WORD = /^[A-Za-z0-9_]+$/;

/** A UTF-16 unit of an ASCII word: what the engine's `\b` counts (`ascii_boundaries` in risk.rs). */
function wordUnit(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) || code === 95;
}

/**
 * Whether an occurrence stands as a word of its own: `nc` the program, not the
 * `nc` inside `rsync`. The end of an excerpt that was cut (…) is not its real end.
 */
function standsAlone(text: string, [start, end]: [number, number], cut: boolean): boolean {
  if (start > 0 && wordUnit(text.charCodeAt(start - 1))) return false;
  return cut || end >= text.length || !wordUnit(text.charCodeAt(end));
}

/**
 * Adds [start, end) to `taken` (sorted, apart) unless it meets a range already
 * there; says whether it did.
 */
function claim(taken: [number, number][], start: number, end: number): boolean {
  // The first range that ends after `start`: the only one that can meet it.
  let lo = 0;
  let hi = taken.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (taken[mid][1] <= start) lo = mid + 1;
    else hi = mid;
  }
  if (lo < taken.length && taken[lo][0] < end) return false;
  taken.splice(lo, 0, [start, end]);
  return true;
}

export interface Mark {
  /** Offsets in the text the box shows (`Shown.text`). */
  start: number;
  end: number;
  level: RiskLevel;
  /** Which finding it belongs to: its place in the list. */
  finding: number;
}

/**
 * Where to mark each finding in the box, in order. Rust sends the text that
 * triggered a finding, not where it was; the first copy of it is often a
 * harmless one the engine passed over (inside an echoed sentence, a
 * `.env.example`, a `--dry-run`), and marking only that one would steer the eye
 * to the decoy. So every copy is marked. An excerpt that is one word (a
 * program's name) is marked where it stands as a word, when it does anywhere.
 * Findings come most severe first, and a later one never covers an earlier
 * one's mark. `map` places the target's characters in the box's layout (JSON
 * laid out by `prettyJson`); null when the box shows the target as it is.
 */
export function findingMarks(target: string, findings: readonly RiskFinding[], map: readonly number[] | null): Mark[] {
  const marks: Mark[] = [];
  const taken: [number, number][] = [];
  for (const [finding, f] of findings.entries()) {
    const cut = f.excerpt.endsWith("…");
    const needle = f.excerpt.replace(/…$/, "").trim();
    if (needle.length < 2) continue;
    let found = locateAll(target, needle, map !== null);
    if (ONE_WORD.test(needle)) {
      const alone = found.filter((r) => standsAlone(target, r, cut));
      if (alone.length) found = alone;
    }
    for (const [s, e] of found) {
      const start = map ? map[s] : s;
      const end = map ? map[e - 1] + 1 : e;
      if (claim(taken, start, end)) marks.push({ start, end, level: f.level, finding });
    }
  }
  return marks.sort((a, b) => a.start - b.start);
}
