// A plan from Claude's own ExitPlanMode tool, its Markdown read line by line
// into plain elements: headings, lists, quotes, tables, rules, code blocks and
// paragraphs, with code, emphasis and links inside them.
//
// Every string here comes from Claude: text nodes only, never innerHTML, and
// what would hide or reorder something in it is marked (src/ui/reveal.ts).
// "Approve plan" sends the plan back whole, so every character of it stays on
// the card (island-ui#2). A plan can be as long as the relay forwards (64 KiB)
// and is read on the island's only thread: nothing here may take more than
// linear time on any input — no search repeats one that already failed, and no
// pattern can backtrack over a long run.

import { t } from "../i18n/island";
import { h } from "./dom";
import { revealed } from "./island-reveal";

const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;

/** The emphasis marks, longest first, and the element each makes. */
const MARKS = [
  ["**", "strong"],
  ["__", "strong"],
  ["~~", "del"],
  ["*", "em"],
  ["_", "em"],
] as const;

/**
 * What one inline() call has already searched its text for in vain. Whether a
 * closing mark, a backtick run or a link's "(…)" is there depends only on the
 * text after a point, never on what opened it: once a search from a point
 * fails, every search from further on fails too, so it is not made again. A
 * line of openers that never close is read once, not once per opener.
 */
interface Seen {
  /** Per emphasis mark: no closer at or after this index. */
  noCloser: Map<string, number>;
  /** Per backtick run length: no such run at or after this index. */
  noTicks: Map<number, number>;
  /** The first "]" at or after `closeFrom` is at `closeAt` (-1: there is none). */
  closeFrom: number;
  closeAt: number;
  /** A "]" whose "(…)" does not read as a link's. */
  badClose: number;
}

/** `**bold**`, `__bold__`, `*italic*`, `_italic_` or `~~struck~~` starting at `i`. */
function emphasis(text: string, i: number, seen: Seen): { node: Node; end: number } | null {
  for (const [mark, tag] of MARKS) {
    if (!text.startsWith(mark, i)) continue;
    const first = text[i + mark.length];
    // The mark has to hug the text it opens, and `snake_case` stays text.
    if (!first || SPACE.test(first) || (mark.length === 1 && first === mark)) continue;
    if (mark[0] === "_" && i > 0 && WORD.test(text[i - 1])) continue;
    const from = i + mark.length + 1;
    if (from >= (seen.noCloser.get(mark) ?? Infinity)) continue;
    let j = from;
    for (;;) {
      j = text.indexOf(mark, j);
      if (j < 0) break;
      const single = mark.length === 1 && (text[j - 1] === mark || text[j + 1] === mark);
      if (!SPACE.test(text[j - 1]) && !single && !(mark[0] === "_" && WORD.test(text[j + mark.length] ?? ""))) break;
      j += 1;
    }
    if (j < 0) {
      seen.noCloser.set(mark, Math.min(from, seen.noCloser.get(mark) ?? Infinity));
      continue;
    }
    return { node: h(tag, {}, ...inline(text.slice(i + mark.length, j))), end: j + mark.length };
  }
  return null;
}

/**
 * What follows a link's text from `k`: `(url)`, `(<url>)`, `(url "title")` —
 * or null. One pass, read as CommonMark's pattern reads it: the address runs to
 * a blank, `)` or `>`; a quoted title needs a blank before it.
 */
function linkTail(text: string, k: number): { url: string; title: string; end: number } | null {
  if (text[k] !== "(") return null;
  const blank = (at: number) => at < text.length && SPACE.test(text[at]);
  const quoted = (at: number): number => {
    const q = text[at];
    return q === '"' || q === "'" ? text.indexOf(q, at + 1) : -1;
  };
  const close = (at: number): number => {
    while (blank(at)) at++;
    return text[at] === ")" ? at + 1 : -1;
  };
  const lead = k + 1;
  let p = lead;
  while (blank(p)) p++;
  const afterLead = p;
  if (text[p] === "<") p++;
  const u = p;
  while (p < text.length && text[p] !== ")" && text[p] !== ">" && !blank(p)) p++;
  const url = text.slice(u, p);
  if (text[p] === ">") p++;
  let q = p;
  while (blank(q)) q++;
  if (q > p) {
    const shut = quoted(q);
    if (shut >= 0) {
      const end = close(shut + 1);
      if (end >= 0) return { url, title: text.slice(q, shut + 1), end };
    }
  }
  const end = close(p);
  if (end >= 0) return { url, title: "", end };
  // The blanks right after "(" can also be the gap before a title, with no
  // address at all: `( "a title")`.
  if (afterLead > lead) {
    const shut = quoted(afterLead);
    if (shut >= 0) {
      const tail = close(shut + 1);
      if (tail >= 0) return { url: "", title: text.slice(afterLead, shut + 1), end: tail };
    }
  }
  return null;
}

/** A link `[text](url "title")`, or an image `![…](…)`, starting at `i`. */
function linkAt(text: string, i: number, seen: Seen): { label: string; url: string; title: string; end: number } | null {
  const open = text[i] === "!" ? i + 1 : i;
  // The text runs to the first "]": one search serves every "[" before it.
  let close: number;
  if (seen.closeFrom <= open && (seen.closeAt < 0 || seen.closeAt > open)) close = seen.closeAt;
  else {
    close = text.indexOf("]", open);
    seen.closeFrom = open;
    seen.closeAt = close;
  }
  if (close < 0 || close === seen.badClose) return null;
  const tail = linkTail(text, close + 1);
  if (!tail) {
    seen.badClose = close;
    return null;
  }
  return { label: text.slice(open + 1, close), ...tail };
}

/**
 * A link is shown as its text and where it points — and its title, as written:
 * "Approve plan" sends the plan back whole, so nothing in it may be left off
 * the card (island-ui#2). Nothing on the card opens it.
 */
function linkText(label: string, url: string, title = ""): Node[] {
  const nodes: Node[] = [];
  const target = [url, title].filter(Boolean).join(" ");
  if (label && label !== url) nodes.push(h("span", { class: "plan-link" }, ...inline(label)), document.createTextNode(" "));
  if (target) nodes.push(h("span", { class: "plan-url" }, revealed(label && label !== url ? `(${target})` : target)));
  return nodes.length ? nodes : [revealed(label, "prose")];
}

const AUTOLINK = /<((?:https?|mailto|ftp):[^\s<>]+)>/iy;

/**
 * Inline Markdown — code, bold, italics, strike-through, links and autolinks —
 * as text nodes in plain elements. Anything it does not know stays text.
 */
function inline(text: string): Node[] {
  const out: Node[] = [];
  const seen: Seen = { noCloser: new Map(), noTicks: new Map(), closeFrom: Infinity, closeAt: -1, badClose: -1 };
  let plain = "";
  const flush = () => {
    if (plain) out.push(revealed(plain, "prose"));
    plain = "";
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "\\" && /[\\`*_{}[\]()#+\-.!>~|<]/.test(text[i + 1] ?? "")) {
      plain += text[i + 1];
      i += 2;
      continue;
    }
    if (c === "`") {
      let n = 1;
      while (text[i + n] === "`") n++;
      const from = i + n;
      const end = from >= (seen.noTicks.get(n) ?? Infinity) ? -1 : text.indexOf("`".repeat(n), from);
      if (end >= 0) {
        flush();
        const code = text.slice(from, end);
        out.push(h("code", {}, revealed(/^ .* $/.test(code) ? code.slice(1, -1) : code)));
        i = end + n;
      } else {
        seen.noTicks.set(n, Math.min(from, seen.noTicks.get(n) ?? Infinity));
        plain += text.slice(i, from);
        i = from;
      }
      continue;
    }
    if (c === "[" || (c === "!" && text[i + 1] === "[")) {
      const link = linkAt(text, i, seen);
      if (link) {
        flush();
        out.push(...linkText(link.label, link.url, link.title));
        i = link.end;
        continue;
      }
    }
    if (c === "<") {
      AUTOLINK.lastIndex = i;
      const m = AUTOLINK.exec(text);
      if (m) {
        flush();
        out.push(h("span", { class: "plan-url" }, revealed(m[1])));
        i += m[0].length;
        continue;
      }
    }
    const em = c === "*" || c === "_" || c === "~" ? emphasis(text, i, seen) : null;
    if (em) {
      flush();
      out.push(em.node);
      i = em.end;
      continue;
    }
    plain += c;
    i++;
  }
  flush();
  return out;
}

/** Columns a line is indented by (a tab counts as four). */
function indentOf(line: string): number {
  let n = 0;
  for (const ch of line) {
    if (ch === " ") n++;
    else if (ch === "\t") n += 4 - (n % 4);
    else break;
  }
  return n;
}

const LIST_ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])(?:[ \t]+([\s\S]*))?$/;
const isBlank = (ch: string | undefined) => ch === " " || ch === "\t";

/**
 * `s` without the spaces and tabs at its ends — only those: String.trim would
 * also drop a byte-order mark, a line separator or a no-break space there, and
 * the card would show less than "Approve plan" sends.
 */
function trimBlanks(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && isBlank(s[a])) a++;
  while (b > a && isBlank(s[b - 1])) b--;
  return s.slice(a, b);
}

/**
 * A table's rule row, such as `| --- | :-: |`: cells of dashes, a colon at
 * either end, between pipes. Read cell by cell — a pattern for the whole row
 * could backtrack over a long run of blanks.
 */
function isTableRule(line: string): boolean {
  if (!line.includes("-") || !line.includes("|")) return false;
  let s = trimBlanks(line);
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s !== "" && s.split("|").every((cell) => /^[ \t]*:?-+:?[ \t]*$/.test(cell));
}

/**
 * An ATX heading (`## Title ##`): its level and text, or null. A run of hashes
 * after a blank at the end closes it; it is not part of the text.
 */
function atxHeading(line: string): { level: number; text: string } | null {
  let level = 0;
  while (line[level] === "#") level++;
  if (level < 1 || level > 6) return null;
  if (level === line.length) return { level, text: "" };
  if (!isBlank(line[level])) return null;
  let a = level;
  while (isBlank(line[a])) a++;
  let end = line.length;
  while (isBlank(line[end - 1])) end--;
  let b = end;
  while (b > a && line[b - 1] === "#") b--;
  if (b < end && b > a && isBlank(line[b - 1])) {
    end = b;
    while (isBlank(line[end - 1])) end--;
  }
  return { level, text: line.slice(a, Math.max(a, end)) };
}

/** A table row's cells; `\|` is a pipe inside a cell. */
function cellsOf(line: string): string[] {
  let s = trimBlanks(line);
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const out: string[] = [];
  let cell = "";
  for (let k = 0; k < s.length; k++) {
    if (s[k] === "\\" && s[k + 1] === "|") {
      cell += "|";
      k++;
    } else if (s[k] === "|") {
      out.push(trimBlanks(cell));
      cell = "";
    } else {
      cell += s[k];
    }
  }
  out.push(trimBlanks(cell));
  return out;
}

/**
 * Rows are filled out with empty cells to this many columns, so a short row
 * keeps its borders. A wider table is drawn ragged: filling a thousand short
 * rows to a thousand columns would make a million cells out of a few
 * kilobytes.
 */
const FILL_COLUMNS = 64;

interface ListFrame {
  indent: number;
  ordered: boolean;
  el: HTMLElement;
  item: HTMLElement | null;
}

/**
 * A plan's Markdown as headings, lists (nested, numbered from where the plan
 * starts them), quotes, tables, rules, code blocks and paragraphs. Read line by
 * line into plain elements: nothing is ever parsed as HTML.
 */
export function planView(markdown: string): HTMLElement {
  const root = h("div", { class: "plan" });
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let lists: ListFrame[] = [];
  let quote: HTMLElement | null = null;
  // The paragraph the line before made: a "---" or "===" under it makes it a heading.
  let para: HTMLElement | null = null;
  let blank = false;

  const top = () => lists[lists.length - 1];
  /** Closes the lists a line indented by `indent` is no longer inside. */
  const leave = (indent: number) => {
    while (lists.length && indent < top().indent + 2) lists.pop();
  };
  const heading = (level: number, content: Node[]) =>
    h(level <= 1 ? "h3" : level === 2 ? "h4" : level === 3 ? "h5" : "h6", {}, ...content);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const indent = indentOf(raw);
    const line = trimBlanks(raw);

    const fence = /^(`{3,}|~{3,})/.exec(line);
    if (fence) {
      const close = new RegExp(`^[ \\t]*${fence[1][0] === "`" ? "`" : "~"}{${fence[1].length},}[ \\t]*$`);
      const body: string[] = [];
      let j = i + 1;
      for (; j < lines.length && !close.test(lines[j]); j++) body.push(lines[j]);
      const pre = h("pre", { class: "plan-code" }, revealed(body.join("\n")));
      // What follows the fence ("bash", or anything else written there) is part
      // of the plan too: shown on the block, never dropped (island-ui#2).
      const info = trimBlanks(line.slice(fence[1].length));
      const block = info
        ? h("div", { class: "plan-code-block" }, h("span", { class: "plan-code-info" }, revealed(info)), pre)
        : pre;
      // Indented under a list item, the code belongs to that item.
      leave(indent);
      (lists.length && top().item ? top().item! : root).append(block);
      i = j;
      para = quote = null;
      blank = false;
      continue;
    }

    if (!line) {
      blank = true;
      para = quote = null;
      continue;
    }

    const setext = para && !blank && /^(=+|-+)$/.test(line) ? line[0] : "";
    if (setext && para) {
      para.replaceWith(heading(setext === "=" ? 1 : 2, [...para.childNodes]));
      para = null;
      continue;
    }

    const atx = indent < 4 ? atxHeading(line) : null;
    if (atx) {
      lists = [];
      root.append(heading(atx.level, inline(atx.text)));
      para = quote = null;
      blank = false;
      continue;
    }

    // "---", "***", "- - -": a rule (it wins over a list item, as in CommonMark).
    if (/^([-*_])(?:[ \t]*\1){2,}$/.test(line) && indent < 4) {
      lists = [];
      root.append(h("hr"));
      para = quote = null;
      blank = false;
      continue;
    }

    // A table: a row of cells, then a rule row such as "| --- | :-: |".
    const rule = lines[i + 1] ?? "";
    if (line.includes("|") && isTableRule(rule)) {
      const head = cellsOf(line);
      const align = cellsOf(rule).map((c) =>
        c.startsWith(":") && c.endsWith(":") ? "center" : c.endsWith(":") ? "right" : "",
      );
      const rows: string[][] = [];
      let j = i + 2;
      for (; j < lines.length && trimBlanks(lines[j]) && lines[j].includes("|"); j++) rows.push(cellsOf(lines[j]));
      // Every cell is shown, a row longer than the header's too: a cell left
      // off would be plan text the card hides but "Approve plan" sends
      // (island-ui#2). The header gets empty cells for the extra columns.
      let columns = head.length;
      for (const r of rows) columns = Math.max(columns, r.length);
      const fill = columns <= FILL_COLUMNS ? columns : 0;
      const row = (cells: string[], tag: "th" | "td") =>
        h(
          "tr",
          {},
          ...Array.from({ length: Math.max(cells.length, fill) }, (_, k) => {
            const cell = h(tag, {}, ...inline(cells[k] ?? ""));
            if (align[k]) cell.style.textAlign = align[k];
            return cell;
          }),
        );
      const tbody = h("tbody", {}, ...rows.map((r) => row(r, "td")));
      lists = [];
      root.append(h("div", { class: "plan-table" }, h("table", {}, h("thead", {}, row(head, "th")), tbody)));
      i = j - 1;
      para = quote = null;
      blank = false;
      continue;
    }

    const q = /^>[ \t]?([\s\S]*)$/.exec(line);
    if (q && indent < 4) {
      lists = [];
      if (quote) quote.append(h("br"), ...inline(q[1]));
      else {
        quote = h("blockquote", {}, ...inline(q[1]));
        root.append(quote);
      }
      para = null;
      blank = false;
      continue;
    }
    quote = null;

    const item = LIST_ITEM.exec(raw);
    if (item) {
      const ordered = /\d/.test(item[2]);
      // Lists this item sits to the left of are over (a column either way is the same level).
      while (lists.length && indent < top().indent - 1) lists.pop();
      let frame: ListFrame | undefined = lists.length ? top() : undefined;
      if (frame && indent >= frame.indent + 2 && frame.item) {
        // Indented under the item before: a list of its own inside that item.
        const el = h(ordered ? "ol" : "ul");
        frame.item.append(el);
        frame = { indent, ordered, el, item: null };
        lists.push(frame);
      } else if (!frame || frame.ordered !== ordered) {
        // The first item, or a numbered list right after bullets (or the other way
        // round): a new list where the old one was.
        if (frame) lists.pop();
        const el = h(ordered ? "ol" : "ul");
        (lists.length && top().item ? top().item! : root).append(el);
        frame = { indent, ordered, el, item: null };
        lists.push(frame);
      }
      if (ordered && !frame.el.childElementCount) {
        // Numbered from where the plan starts it ("5) …" is 5, not 1).
        const start = parseInt(item[2], 10);
        if (start !== 1) frame.el.setAttribute("start", String(start));
      }
      const content = item[3] ?? "";
      const task = /^\[( |x|X)\][ \t]+([\s\S]*)$/.exec(content);
      const li = task
        ? h("li", { class: task[1] === " " ? "task" : "task done" }, ...inline(task[2]))
        : h("li", {}, ...inline(content));
      frame.el.append(li);
      frame.item = li;
      para = null;
      blank = false;
      continue;
    }

    // More text for a list item: indented under it, or a line that runs straight on.
    if (lists.length) {
      if (blank) leave(indent);
      if (lists.length && top().item) {
        const li = top().item!;
        if (blank) li.append(h("p", {}, ...inline(line)));
        else li.append(h("br"), ...inline(line));
        para = null;
        blank = false;
        continue;
      }
    }

    lists = [];
    para = h("p", {}, ...inline(line));
    root.append(para);
    blank = false;
  }
  if (!root.childNodes.length) root.append(h("p", { class: "plan-empty", text: t("plan.empty") }));
  return root;
}
