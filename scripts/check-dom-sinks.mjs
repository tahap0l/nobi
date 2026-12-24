// Fails when the front end writes markup into a page: innerHTML, outerHTML,
// insertAdjacentHTML, document.write, srcdoc, createContextualFragment,
// setHTMLUnsafe / parseHTMLUnsafe or DOMParser. The approval card shows text an
// attacker can choose, in a window that can approve commands, so every node is
// built with `h()` and text nodes (CLAUDE.md, "No innerHTML"); even markup that
// runs no script could restyle or hide part of the card. Comments may name the
// sinks, code may not. Run: `npm run check:dom` (CI runs it too).
//
// Scanned: every tracked .ts, .js, .mjs and .html file under src/, and the
// windows' pages. The website (website/) is a static page with no
// approvals, and is left out. A guard against slips, not a sandbox: a name
// built at run time (`el["inner" + "HTML"]`) gets past it.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The sinks, each with what the report calls it. */
const SINKS = [
  [/\.\s*(?:innerHTML|outerHTML)\b/, "innerHTML / outerHTML"],
  [/\[\s*["'`](?:innerHTML|outerHTML)["'`]\s*\]/, "innerHTML / outerHTML by name"],
  [/(?:^|[{,\s])["'`]?(?:innerHTML|outerHTML)["'`]?\s*:/, "innerHTML / outerHTML as a property to assign"],
  [/\binsertAdjacentHTML\b/, "insertAdjacentHTML"],
  [/\bdocument\s*\.\s*write(?:ln)?\b/, "document.write"],
  [/\bsrcdoc\b/, "srcdoc"],
  [/\bcreateContextualFragment\b/, "createContextualFragment"],
  [/\b(?:setHTMLUnsafe|parseHTMLUnsafe)\b/, "setHTMLUnsafe / parseHTMLUnsafe"],
  [/\bDOMParser\b/, "DOMParser"],
  // No markup, but refused by a built app's policy where the page has a `<style>` of its own (src/ui/dom.ts): it shows in
  // the development build and is missing in the one people install.
  [/\bsetAttribute\(\s*["'`]style["'`]/, 'setAttribute("style")'],
  [/<[^>]*\sstyle\s*=\s*["']/, "a style attribute"],
];

/** Where a `/` starts a regular expression rather than a division: after one of these. */
const EXPRESSION_START = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|delete|void|throw|new|yield|await))\s*$/;

/**
 * `code` with its comments blanked out — strings, template literals and regular
 * expressions kept, line breaks kept so the line numbers stay.
 */
export function stripComments(code) {
  let out = "";
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i];
    const next = code[i + 1];
    if (c === "/" && next === "/") {
      while (i < n && code[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end < 0 ? n : end + 2;
      out += code.slice(i, stop).replace(/[^\n]/g, " ");
      i = stop;
      continue;
    }
    if (c === "/" && EXPRESSION_START.test(out.slice(-24))) {
      // A regular expression, whole: a quote in it starts no string.
      let j = i + 1;
      let inClass = false;
      while (j < n && code[j] !== "\n") {
        if (code[j] === "\\") j++;
        else if (code[j] === "[") inClass = true;
        else if (code[j] === "]") inClass = false;
        else if (code[j] === "/" && !inClass) break;
        j++;
      }
      out += code.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < n && code[j] !== c) {
        if (code[j] === "\\") j++;
        else if (c !== "`" && code[j] === "\n") break;
        j++;
      }
      out += code.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/** An HTML page with its `<!-- … -->` comments blanked out, line breaks kept. */
export function stripHtmlComments(html) {
  return html.replace(/<!--[\s\S]*?(?:-->|$)/g, (m) => m.replace(/[^\n]/g, " "));
}

/** Every sink in `text` (a file's contents), as `{ line, what }`, one per line and sink. */
export function sinks(text, isHtml) {
  const code = isHtml ? stripHtmlComments(text) : stripComments(text);
  const found = [];
  code.split("\n").forEach((line, i) => {
    for (const [re, what] of SINKS) if (re.test(line)) found.push({ line: i + 1, what });
  });
  return found;
}

const SCANNED = /^(?:src\/.*\.(?:ts|js|mjs|html)|[\w-]+\.html)$/;

function main() {
  const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\0")
    .filter((file) => SCANNED.test(file));
  let problems = 0;
  let read = 0;
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch (err) {
      // Deleted in the working tree and not yet staged: nothing to read.
      if (err.code === "ENOENT") continue;
      throw err;
    }
    read++;
    for (const { line, what } of sinks(text, file.endsWith(".html"))) {
      problems++;
      console.error(`${file}:${line}  ${what}: build nodes with h() and text nodes instead, and style them by script`);
    }
  }
  if (problems) {
    console.error(`\n${problems} place(s) write markup into a page (CLAUDE.md, "No innerHTML").`);
    process.exit(1);
  }
  console.log(`OK — ${read} files, no markup written into a page.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
