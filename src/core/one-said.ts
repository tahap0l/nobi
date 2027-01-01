// "Bugünün işi: teklifi bitirmek", "today: finish the offer": the one thing that today is for, as a line says it, asks for
// it or says that it is done, by the words of one-words.ts alone. Where it stands is the agenda's to know (one.ts).

import type { Lang } from "../i18n/core";
import { asksSomething } from "./asked";
import { ONE_WORDS } from "./one-words";
import { dense, fold, readWhen } from "./when";

export type OneSaid =
  | { is: "set"; text: string; time: string | null }
  | { is: "asked" | "done" };

/** As much of it as a note holds (agenda.rs MAX_TEXT). */
const LONGEST = 200;

interface Shape {
  before: string;
  after: string;
  /** What ends the shape is the end of the deed's own word: "bitir|mek". */
  grows: boolean;
}
interface Rules {
  give: Shape[];
  ask: Set<string>;
  done: Set<string>;
}
const ready = new Map<Lang, Rules>();

/** "Главное сегодня — закончить", "今天：": one sign for it, however it is typed. */
const signs = (line: string) => line.replace(/\s+[–—]\s+|\s*[:：]\s*(?!\d)/u, ": ");
const flat = (text: string, lang: Lang) => fold(text, lang).replace(/-/g, " ");
/** A whole line, without what doesn't count in it. */
const whole = (text: string, lang: Lang) => flat(text, lang).replace(/[?？!！.。,，、]+/gu, "").replace(dense(lang) ? /\s+/g : /\s+(?=\s)/g, "").trim();

function rules(lang: Lang): Rules {
  const known = ready.get(lang);
  if (known) return known;
  const { give, ask, done } = ONE_WORDS[lang];
  const made: Rules = {
    give: give.split("|").map((shape) => {
      const [before, after] = shape.split("…");
      return { before: flat(before, lang).trimEnd(), after: flat(after, lang), grows: /^\p{L}/u.test(after) && !dense(lang) };
    }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length),
    ask: new Set(ask.split("|").map((line) => whole(line, lang))),
    done: new Set(done.split("|").map((line) => whole(line, lang))),
  };
  ready.set(lang, made);
  return made;
}

/** What `line` says of it; null: nothing. */
export function oneIn(line: string, now: Date, lang: Lang): OneSaid | null {
  const { give, ask, done } = rules(lang);
  const all = whole(line, lang);
  if (ask.has(all)) return { is: "asked" };
  if (/[?？]\s*$/u.test(line)) return null;
  if (done.has(all)) return { is: "done" };
  const typed = signs(line.trim());
  const folded = flat(typed, lang);
  const loose = dense(lang) || lang === "ko";
  for (const { before, after, grows } of give) {
    if (!folded.startsWith(before) || !folded.endsWith(after) || folded.length <= before.length + after.length) continue;
    const middle = typed.slice(before.length, grows ? undefined : typed.length - after.length);
    // A word ends where the rest begins: "heute zählt nurmehr".
    if (!loose && /[\p{L}\p{N}]$/u.test(before) && /^[\p{L}\p{N}]/u.test(middle)) continue;
    const said = middle.replace(/^[\s:,，、"“„«「]+|[\s,，、。.!！"”»」]+$/gu, "");
    if (!said || asksSomething(said, lang)) return null;
    return set(said, now, lang);
  }
  return null;
}

/** With an hour of today it has that; of another day, in a while or every week it is a note like any other. */
function set(said: string, now: Date, lang: Lang): OneSaid | null {
  const when = readWhen(said, now, lang);
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (when && (when.from != null || when.repeat || when.also || when.date !== today)) return null;
  const text = (when?.text ?? said).slice(0, LONGEST);
  return text ? { is: "set", text, time: when?.time ?? null } : null;
}
