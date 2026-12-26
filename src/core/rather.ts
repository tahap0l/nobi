// A time that is taken back for another one, by the words of rather-words.ts: "not in 5 minutes, in 10", "5 dk sonra
// değil 10 dk sonra", "at 3, no, at 4". The line is read as it is meant, without the time that isn't and the words that
// said so. Where a time is taken back and no other stands there ("the meeting is not tomorrow"), it is no time to set
// anything for.
//
// Only a time counts: "remind me not to eat at 5" and "kırmızı değil mavi kalem" take nothing back.

import type { Lang } from "../i18n/core";
import { NOT_WORDS } from "./not-words";
import { RATHER_WORDS } from "./rather-words";
import { dense, fold, readWhen, type Said } from "./when";
import { TIME_WORDS } from "./when-words";

/** The line as it is meant; or `denied`: its time is taken back, and no other is said. */
export type Rather = { line: string } | { denied: true };

interface Mark {
  /** Where it stands in a folded line: what is before it, and the mark itself. */
  re: RegExp;
  /** The time it is about stands behind it; else before it. */
  after: boolean;
  /** Said between a mistyped time and the one that is meant. */
  oops: boolean;
  /** It is one of both kinds: then a comma behind it tells which. */
  both: boolean;
}

interface Rules {
  marks: Mark[];
  /** One of these is in every line that takes a time back. */
  hints: string[];
  /** Behind the time that isn't meant: what leads to the one that is. */
  but: RegExp;
  /** Nothing but small words that lead to a time: "not *on* Friday", "nicht *um* 5". */
  lead: RegExp;
  /** The same between two pieces of one time, where a comma may stand as well. */
  between: RegExp;
  /** Where a time that is taken back ends at the latest: a sign, or the word that leads to the other one. */
  stop: RegExp;
  /** "Vergiss *nicht*", "n'oublie *pas*": what asks not to forget takes nothing back. */
  forget: RegExp;
}

const ready = new Map<Lang, Rules>();
const SIGNS = "\\s,;:，、；：–—-";
const esc = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** A number that stands alone, as an hour or so many minutes are written. */
const NUMBER = "\\d{1,4}(?:[.:]\\d{2})?";

function rules(lang: Lang): Rules {
  const known = ready.get(lang);
  if (known) return known;
  const w = RATHER_WORDS[lang];
  const loose = dense(lang);
  const f = (text: string) => fold(text, lang);
  const [l, r] = loose ? ["()", ""] : ["(^|[^\\p{L}\\p{N}])", "(?![\\p{L}\\p{N}])"];
  const oops = w.oops.split("|").map(f);
  const nots = w.not.split("|").map((form) => ({ text: f(form.replace("…", "")), after: form.endsWith("…") }));
  const mark = (text: string, after: boolean, isOops: boolean): Mark => {
    // "3시가 아니라": what hangs on its time has nothing before it.
    const glued = loose || (lang === "ko" && !isOops && !/^\s/.test(text));
    const both = isOops ? nots.some((n) => n.text.trim() === text.trim()) : oops.includes(text.trim());
    return { re: new RegExp(`${glued ? "()" : l}(${esc(text.trim())})${r}`, "gu"), after, oops: isOops, both };
  };
  const marks = [...nots.map(({ text, after }) => ({ text, one: mark(text, after, false) })), ...oops.map((text) => ({ text, one: mark(text, false, true) }))]
    // The longest first: "and not" before "not", "değil de" before "değil".
    .sort((a, b) => b.text.trim().length - a.text.trim().length).map(({ one }) => one);
  const words = (list: string) => list.split("|").map(f).filter((x) => /[\p{L}\p{N}]/u.test(x)).sort((a, b) => b.length - a.length).map(esc).join("|") || "(?!)";
  const t = TIME_WORDS[lang];
  const leads = words(`${t.loose}|${t.at}|${t.from}`);
  const led = (signs: string) => new RegExp(loose ? `^[${signs}]*(?:(?:${leads})[${signs}]*)*$` : `^[${signs}]*(?:(?:${leads})(?:[${signs}]+|$))*$`, "u");
  const made: Rules = {
    marks,
    hints: [...new Set([...nots.map((n) => n.text.trim()), ...oops].map((text) => (loose ? text : text.split(/\s+/)[0])))],
    but: new RegExp(`^[${SIGNS}]*(?:${words(w.but ?? "")})${r}`, "u"),
    lead: led("\\s"),
    between: led("\\s,"),
    stop: new RegExp(`[,;，、；]|${loose ? "" : "[^\\p{L}\\p{N}]"}(?:${words(w.but ?? "")})${r}`, "u"),
    forget: new RegExp(`${l}(${words(NOT_WORDS[lang].forget.split("|").filter((x) => !x.includes("…")).join("|"))})${r}`, "gu"),
  };
  ready.set(lang, made);
  return made;
}

/** A time in a line, where the line is as it was typed. */
interface Taken {
  /** All of it, from where to where. */
  from: number;
  to: number;
  /** Its pieces, the one nearest to the mark first. None: a number that stands alone. */
  pieces: Said[];
  /** The nearest piece, with the small words that led to it. */
  near: [number, number];
}

/** The kinds of time the reader finds in `text`; null: there is none. */
function kindsIn(text: string, now: Date, lang: Lang): Set<Said["kind"]> | null {
  const when = readWhen(text, now, lang);
  if (!when) return null;
  return new Set<Said["kind"]>([...when.said.map((piece) => piece.kind), ...(when.from != null ? ["time" as const] : [])]);
}

/** `line` without those parts of it, and without the signs that stood between them. */
function without(line: string, cuts: [number, number][], lang: Lang): string {
  let out = "";
  let at = 0;
  for (const [a, b] of [...cuts].sort((x, y) => x[0] - y[0])) {
    if (a > at) out += line.slice(at, a) + (dense(lang) ? "" : " ");
    at = Math.max(at, b);
  }
  return tidy(out + line.slice(at));
}

const tidy = (text: string) =>
  text.replace(/\s+/g, " ").replace(/\s+([,;:，、；：])/gu, "$1").replace(/([,;:，、；：])(?:\s*[,;:，、；：])+/gu, "$1")
    .replace(new RegExp(`^[${SIGNS}]+|[${SIGNS}]+$`, "gu"), "").trim();

/**
 * What `line` means once the time it takes back is gone. Null: it takes none back. English is typed in every
 * language, with its "not" as well.
 */
export function rather(line: string, now: Date, lang: Lang): Rather | null {
  return ratherIn(line, now, lang) ?? (lang === "en" ? null : ratherIn(line, now, "en"));
}

function ratherIn(line: string, now: Date, lang: Lang): Rather | null {
  const r = rules(lang);
  const folded = fold(line, lang);
  if (!r.hints.some((hint) => folded.includes(hint))) return null;

  /** The time that ends where the line does before `at`. */
  const before = (at: number): Taken | null => {
    const side = line.slice(0, at).replace(new RegExp(`[${SIGNS}]+$`, "u"), "");
    const said = [...(readWhen(side, now, lang)?.said ?? [])].sort((x, y) => y.to - x.to);
    if (said[0]?.to === side.length) {
      const pieces = [said[0]];
      for (const next of said.slice(1)) {
        if (!r.between.test(folded.slice(next.to, pieces[pieces.length - 1].from))) break;
        pieces.push(next);
      }
      return { from: pieces[pieces.length - 1].from, to: side.length, pieces, near: [said[0].from, side.length] };
    }
    const bare = new RegExp(`(^|[^\\p{L}\\p{N}.,:])(${NUMBER})$`, "u").exec(side);
    if (!bare) return null;
    const from = bare.index + bare[1].length;
    return { from, to: side.length, pieces: [], near: [from, side.length] };
  };
  /** The time that the line goes on with from `at`. */
  const behind = (at: number): Taken | null => {
    const from = at + new RegExp(`^[${SIGNS}]*`, "u").exec(line.slice(at))![0].length;
    // Up to the next sign, or the word that leads to the other time: "5 minutes, in 10" and "5 minutes but 10" are no quarter of an hour.
    const ends = r.stop.exec(folded.slice(from));
    for (const text of ends ? [line.slice(from, from + ends.index), line.slice(from)] : [line.slice(from)]) {
      const said = [...(readWhen(text, now, lang)?.said ?? [])].sort((x, y) => x.from - y.from).map((piece) => ({ ...piece, from: piece.from + from, to: piece.to + from }));
      if (!said[0] || !r.lead.test(folded.slice(from, said[0].from))) continue;
      const pieces = [said[0]];
      for (const next of said.slice(1)) {
        if (!r.between.test(folded.slice(pieces[pieces.length - 1].to, next.from))) break;
        pieces.push(next);
      }
      return { from, to: pieces[pieces.length - 1].to, pieces, near: [from, said[0].to] };
    }
    const bare = new RegExp(`^((?:\\p{L}+\\s+){0,2})(${NUMBER})(?![\\p{L}\\p{N}]|[.,:]\\d)`, "u").exec(line.slice(from));
    return bare && r.lead.test(fold(bare[1], lang)) ? { from, to: from + bare[0].length, pieces: [], near: [from, from + bare[0].length] } : null;
  };

  /**
   * The line without `wrong` and what said so (`cuts`). Of a time in several pieces the nearest goes for certain, one
   * further off only if the line names its kind again: "yarın 3'te değil 4'te" stays tomorrow.
   */
  const dropped = (wrong: Taken, cuts: [number, number][]): string => {
    let [from, to] = wrong.near;
    let best = without(line, [...cuts, [from, to]], lang);
    for (const piece of wrong.pieces.slice(1)) {
      const wider: [number, number] = [Math.min(from, piece.from), Math.max(to, piece.to)];
      const left = without(line, [...cuts, wider], lang);
      if (!kindsIn(left, now, lang)?.has(piece.kind)) break;
      [from, to, best] = [wider[0], wider[1], left];
    }
    return best;
  };

  /** The one number of `wrong` gives way to the number that is `right`: "saat 5 değil 6". Null where it has none, or several. */
  const swapped = (wrong: Taken, right: Taken, cuts: [number, number][]): string | null => {
    const numbers = [...line.slice(...wrong.near).matchAll(new RegExp(NUMBER, "g"))];
    if (!wrong.pieces.length || numbers.length !== 1) return null;
    const at = wrong.near[0] + numbers[0].index;
    const number = new RegExp(NUMBER).exec(line.slice(right.from, right.to))![0];
    // What stands behind the number has moved by as much as the new one is longer.
    const moved = number.length - numbers[0][0].length;
    const shift = ([a, b]: [number, number]): [number, number] => [a > at ? a + moved : a, b > at ? b + moved : b];
    const meant = without(`${line.slice(0, at)}${number}${line.slice(at + numbers[0][0].length)}`, [...cuts, [right.from, right.to] as [number, number]].map(shift), lang);
    return readWhen(meant, now, lang) ? meant : null;
  };

  r.forget.lastIndex = 0;
  const kept = [...folded.matchAll(r.forget)].map((m) => [m.index + m[1].length, m.index + m[0].length]);
  const found: { at: number; to: number; mark: Mark }[] = [];
  for (const mark of r.marks) {
    mark.re.lastIndex = 0;
    for (let m = mark.re.exec(folded); m; m = mark.re.exec(folded)) {
      const at = m.index + m[1].length;
      // A longer one has these words already: "and not" is no "not" as well. The same words may be of both kinds.
      const to = at + m[2].length;
      if (!found.some((one) => at < one.to && to > one.at && !(at === one.at && to === one.to)) && !kept.some(([a, b]) => at >= a && to <= b)) found.push({ at, to, mark });
      mark.re.lastIndex = at + 1;
    }
  }
  let denied = false;
  for (const { at, to, mark } of found.sort((a, b) => a.at - b.at)) {
    // "A las 5, no, a las 6" mistyped the five; "a las 6, no a las 5" says which one it is not.
    if (mark.both && mark.oops !== /^\s*[,;:，、；：–—-]/u.test(line.slice(to))) continue;
    const cuts: [number, number][] = [[at, to]];
    const wrong = mark.after ? behind(to) : before(at);
    if (!wrong) continue;
    const but = mark.after ? r.but.exec(folded.slice(wrong.to)) : null;
    if (but) cuts.push([wrong.to, wrong.to + but[0].length]);
    const right = behind(mark.after ? wrong.to + (but?.[0].length ?? 0) : to);
    // Right behind it stands the time that is meant: of the same kind, where the first was only mistyped.
    const meant = !!right?.pieces.length && (wrong.pieces.length ? !mark.oops || right.pieces[0].kind === wrong.pieces[0].kind : right.pieces[0].kind === "time");
    if (meant) return { line: dropped(wrong, cuts) };
    const swap = right && !right.pieces.length ? swapped(wrong, right, cuts) : null;
    if (swap) return { line: swap };
    if (mark.oops) continue;
    // Or anywhere else in the line: "in 10 minutes, not 5".
    const kinds = kindsIn(without(line, [...cuts, [wrong.from, wrong.to]], lang), now, lang);
    if (wrong.pieces.length ? kinds : kinds?.has("time")) return { line: dropped(wrong, cuts) };
    denied ||= wrong.pieces.length > 0;
  }
  return denied ? { denied: true } : null;
}
