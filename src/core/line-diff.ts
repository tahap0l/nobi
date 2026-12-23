// An edit as a change: which lines stay, which go, which come, and what in a line is
// different. For the request card, where `>` that becomes `>=` must not take two
// blocks of text to be compared by eye. Pure.

export interface DiffRow {
  kind: "same" | "add" | "del";
  text: string;
  /** The part of the line that is different, when most of it isn't: [start, end) in UTF-16 units. */
  mark?: [number, number];
}

/** Beyond this many lines on a side a table of all pairs is too much for one frame: the card shows the two texts. */
const MOST_LINES = 600;
/** Lines that share at least this much are one line that was changed, not one that went and one that came. */
const ALIKE = 0.4;

/** The change from `before` to `after`, line by line; null when it is too long to work out here. */
export function lineDiff(before: string, after: string): DiffRow[] | null {
  const a = before === "" ? [] : before.split("\n");
  const b = after === "" ? [] : after.split("\n");
  if (a.length > MOST_LINES || b.length > MOST_LINES) return null;
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const rows: DiffRow[] = a.slice(0, head).map((text) => ({ kind: "same", text }));
  rows.push(...middle(a.slice(head, a.length - tail), b.slice(head, b.length - tail)));
  rows.push(...a.slice(a.length - tail).map((text): DiffRow => ({ kind: "same", text })));
  return rows;
}

function middle(a: string[], b: string[]): DiffRow[] {
  // The longest run of lines both have, by the usual table: `len[i][j]` is that of a[i..] and b[j..].
  const w = b.length + 1;
  const len = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i * w + j] = a[i] === b[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let gone: string[] = [];
  let come: string[] = [];
  const flush = () => {
    rows.push(...block(gone, come));
    gone = [];
    come = [];
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      rows.push({ kind: "same", text: a[i] });
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && len[(i + 1) * w + j] >= len[i * w + j + 1])) gone.push(a[i++]);
    else come.push(b[j++]);
  }
  flush();
  return rows;
}

/** What goes and what comes in one place: as many of each, and they are the same lines changed, with the change marked. */
function block(gone: string[], come: string[]): DiffRow[] {
  const marks = gone.length === come.length ? gone.map((line, i) => changed(line, come[i])) : [];
  return [
    ...gone.map((text, i): DiffRow => ({ kind: "del", text, ...(marks[i] ? { mark: marks[i][0] } : {}) })),
    ...come.map((text, i): DiffRow => ({ kind: "add", text, ...(marks[i] ? { mark: marks[i][1] } : {}) })),
  ];
}

const high = (code: number) => code >= 0xd800 && code < 0xdc00;
const low = (code: number) => code >= 0xdc00 && code < 0xe000;

/** Where two lines that are mostly the same differ, in each of them; null when they are two different lines. */
export function changed(a: string, b: string): [[number, number], [number, number]] | null {
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  // Never half of a character that takes two units.
  if (head > 0 && high(a.charCodeAt(head - 1))) head--;
  if (tail > 0 && low(a.charCodeAt(a.length - tail))) tail--;
  const shared = a.slice(0, head).trim().length + a.slice(a.length - tail).trim().length;
  if (shared < ALIKE * Math.max(a.trim().length, b.trim().length)) return null;
  return [[head, a.length - tail], [head, b.length - tail]];
}

export type Folded = DiffRow | { kind: "fold"; rows: DiffRow[] };

/** Unchanged lines kept beside a change; a longer stretch folds away. */
const AROUND = 2;

/** The rows with long unchanged stretches folded: what is left is the change and its place. */
export function folded(rows: DiffRow[]): Folded[] {
  const out: Folded[] = [];
  for (let i = 0; i < rows.length; ) {
    if (rows[i].kind !== "same") {
      out.push(rows[i++]);
      continue;
    }
    let end = i;
    while (end < rows.length && rows[end].kind === "same") end++;
    const from = i === 0 ? i : i + AROUND;
    const to = end === rows.length ? end : end - AROUND;
    // Folding a line or two would take as much room as they do.
    if (to - from > 2) {
      out.push(...rows.slice(i, from), { kind: "fold", rows: rows.slice(from, to) }, ...rows.slice(to, end));
    } else out.push(...rows.slice(i, end));
    i = end;
  }
  return out;
}

/** How many lines go and come. */
export function countLines(rows: DiffRow[]): { added: number; removed: number } {
  return { added: rows.filter((r) => r.kind === "add").length, removed: rows.filter((r) => r.kind === "del").length };
}
