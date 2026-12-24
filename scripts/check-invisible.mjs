// Fails when a tracked file contains invisible or direction-changing
// characters: zero-width spaces, bidi controls, BOMs in the middle of a file,
// invisible fillers and operators, variation selectors, tag characters, stray
// control characters. Nobi flags these in commands as an obfuscation trick
// (risk.rs `HIDDEN`); its own source must be free of them. Run:
// `npm run check:invisible` (CI runs it too).
//
// Every tracked file is read, whatever its name (installer scripts,
// PowerShell, XML and plist files included), except the images IMAGES names.
// Git's own idea of text is not used: it calls a file binary when a NUL comes
// in its first 8000 bytes, or when it is UTF-16, and such a file would go
// unread. A file that is not UTF-8 is reported; a NUL is a control character
// like any other. The character ranges are written as code points on purpose,
// so this file does not contain the characters it looks for.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** The image formats the repository keeps: everything else must be UTF-8 text. */
const IMAGES = /\.(?:png|jpg|bmp|webp|ico|icns|mp4)$/i;

const ranges = [
  [0x0000, 0x0008], // C0 controls (tab, line feed and carriage return are fine)
  [0x000b, 0x000c],
  [0x000e, 0x001f],
  [0x007f, 0x009f], // delete and the C1 controls
  [0x00ad, 0x00ad], // soft hyphen
  [0x034f, 0x034f], // combining grapheme joiner
  [0x061c, 0x061c], // Arabic letter mark (a bidi control)
  [0x115f, 0x1160], // Hangul fillers: valid, invisible JS identifiers
  [0x17b4, 0x17b5], // Khmer inherent vowels
  [0x180b, 0x180f], // Mongolian variation selectors and vowel separator
  [0x200b, 0x200f], // zero-width space … right-to-left mark
  [0x2028, 0x2029], // line and paragraph separators
  [0x202a, 0x202e], // bidi embeddings and overrides
  [0x2060, 0x2064], // word joiner and the invisible operators
  [0x2065, 0x206f], // bidi isolates, the deprecated format characters, and U+2065 (reserved as invisible)
  [0x3164, 0x3164], // Hangul filler
  [0xfe00, 0xfe0f], // variation selectors (an emoji's own is fine, see `harmless`)
  [0xfeff, 0xfeff], // zero-width no-break space / BOM
  [0xffa0, 0xffa0], // halfwidth Hangul filler
  [0xfff0, 0xfffb], // reserved as invisible (U+FFF0–FFF8) and the interlinear annotation
  [0x13430, 0x1343f], // Egyptian hieroglyph format controls
  [0x1bca0, 0x1bca3], // shorthand format controls
  [0x1d173, 0x1d17a], // musical symbol format controls
  [0xe0000, 0xe0fff], // tag characters, which can hide text inside text, the variation
  // selectors supplement, which can carry a payload, and the rest Unicode reserves as invisible
];
const hex = (n) => n.toString(16);
const pattern = new RegExp(`[${ranges.map(([a, b]) => `\\u{${hex(a)}}-\\u{${hex(b)}}`).join("")}]`, "gu");

/**
 * What an emoji's text or emoji presentation selector (U+FE0E, U+FE0F) may
 * follow: the pictograph blocks risk.rs `is_pictograph` lists. A keycap's
 * digit, `#` or `*` takes one too, when the keycap mark (U+20E3) comes next.
 */
const PICTOGRAPH = new RegExp(
  "^[" +
    [
      [0xa9, 0xa9],
      [0xae, 0xae],
      [0x203c, 0x203c],
      [0x2049, 0x2049],
      [0x2122, 0x2122],
      [0x2139, 0x2139],
      [0x2194, 0x21ff],
      [0x2300, 0x23ff],
      [0x24c2, 0x24c2],
      [0x25a0, 0x27bf],
      [0x2900, 0x297f],
      [0x2b00, 0x2bff],
      [0x3030, 0x3030],
      [0x303d, 0x303d],
      [0x3297, 0x3297],
      [0x3299, 0x3299],
      [0x1f000, 0x1faff],
    ]
      .map(([a, b]) => `\\u{${hex(a)}}-\\u{${hex(b)}}`)
      .join("") +
    "]$",
  "u",
);
const KEYCAP = /^[0-9#*]$/;

/** The character that ends just before `at`, a surrogate pair kept whole. */
function before(text, at) {
  if (at <= 0) return "";
  const low = text.charCodeAt(at - 1);
  const start = low >= 0xdc00 && low <= 0xdfff && at >= 2 ? at - 2 : at - 1;
  return String.fromCodePoint(text.codePointAt(start));
}

/** A match that is an emoji's own presentation selector (a heart, then U+FE0F; the keycap 1). */
function harmless(line, m) {
  const code = m[0].codePointAt(0);
  if (code !== 0xfe0e && code !== 0xfe0f) return false;
  const at = m.index ?? 0;
  const prev = before(line, at);
  return PICTOGRAPH.test(prev) || (KEYCAP.test(prev) && line.codePointAt(at + 1) === 0x20e3);
}

/** Tracked files, without symbolic links and submodules (mode 120000, 160000). */
function trackedFiles() {
  return execFileSync("git", ["ls-files", "--stage", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean)
    .map((entry) => {
      const tab = entry.indexOf("\t");
      return { mode: entry.slice(0, 6), file: entry.slice(tab + 1) };
    })
    .filter(({ mode }) => mode !== "120000" && mode !== "160000")
    .map(({ file }) => file);
}

const utf8 = new TextDecoder("utf-8", { fatal: true });
const files = [...new Set(trackedFiles())].filter((file) => !IMAGES.test(file));
let problems = 0;
let read = 0;
for (const file of files) {
  let bytes;
  try {
    bytes = readFileSync(file);
  } catch (err) {
    // Deleted in the working tree and not yet staged: nothing to read.
    if (err.code === "ENOENT") continue;
    throw err;
  }
  read++;
  let text;
  try {
    text = utf8.decode(bytes);
  } catch {
    problems++;
    console.error(`${file}  not UTF-8 text (UTF-16? a binary file? an image IMAGES does not name?)`);
    continue;
  }
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    // A BOM as the very first character of a file is tolerated.
    const scan = i === 0 && line.charCodeAt(0) === 0xfeff ? line.slice(1) : line;
    for (const m of scan.matchAll(pattern)) {
      if (harmless(scan, m)) continue;
      problems++;
      const code = m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
      console.error(`${file}:${i + 1}:${(m.index ?? 0) + 1}  U+${code}`);
    }
  });
}

if (problems) {
  console.error(`\n${problems} invisible/bidi character(s) or unreadable file(s) found. Write them as escapes instead.`);
  process.exit(1);
}
console.log(`OK — ${read} files, no invisible or bidi characters.`);
