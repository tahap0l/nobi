// "Where did we fix the login test?": what of such a line is looked for in the user's past sessions (past.rs), and which
// ending each word has. The words of the question are in past-words.ts.
//
// The sessions lie on this computer and are read there. What is found stands in the bubble or in Settings and goes
// nowhere by itself: no question to an AI has it in it, and the voice is told of it no more than that it is there
// (`atOnce` in aloud.ts).

import { getLang, type Lang } from "../i18n/core";
import { PAST_WORDS, type PastWords } from "./past-words";
import { dense, fold } from "./when";

/** A word as Rust looks for it (`Word` in past/words.rs). */
export interface PastWord {
  text: string;
  /** What it may begin with in a text: itself without an ending. */
  stems: string[];
  /** It has to be all of a word there. */
  alone?: boolean;
  /** It helps, and need not be there. */
  weak?: boolean;
}

export interface Past {
  /** What is looked for, as it was typed. */
  said: string;
  words: PastWord[];
  /** The line speaks of sessions: it can mean nothing else. */
  sure: boolean;
}

/** One part of what is shown: marked where it is one of the words. */
export interface PastPiece {
  text: string;
  hit?: boolean;
}

/** A session that was found (`Hit` in past/search.rs). */
export interface PastFound {
  id: number;
  /** As in Settings: "claude", "codex". */
  agent: string;
  project: string;
  at: number;
  asked: PastPiece[];
  place: PastPiece[];
  files: string[];
  others: number;
  /** The line that takes it up again in a terminal; empty: there is none. */
  line: string;
  /** Nobi can start that. */
  opens: boolean;
}

/** So many words are looked for (`MOST_WORDS` in past/words.rs). */
const MOST = 8;
/** More than so many make it a text. */
const LONGEST = 220;

interface Shapes {
  session: RegExp;
  which: RegExp;
  find: RegExp;
  where: RegExp;
  we: RegExp | null;
  was: RegExp | null;
  deeds: RegExp;
  never: RegExp | null;
  small: RegExp;
  weak: RegExp;
}
const shapes = new Map<Lang, Shapes>();

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
/** Nothing marks where a word ends. */
const isLoose = (lang: Lang) => dense(lang);

function shapesOf(lang: Lang): Shapes {
  const known = shapes.get(lang);
  if (known) return known;
  const words = PAST_WORDS[lang];
  const any = (list: string, ends = "") => {
    // The longest first: "ne zaman" before "ne", "修复了" before "修复".
    const all = list.split("|").map((word) => fold(word, lang)).sort((a, b) => b.length - a.length)
      .map((word) => escaped(word).replace(/~$/, "\\p{L}*").replace(/ /g, "\\s+"));
    const one = `(?:${all.join("|")})${ends && `(?:${ends})`}`;
    // The sign before it is taken along: an older web view can't look back.
    return new RegExp(isLoose(lang) ? `()${one}` : `(^|[^\\p{L}\\p{N}])${one}(?![\\p{L}\\p{N}])`, "gu");
  };
  const made: Shapes = {
    session: any(words.session), which: any(words.which), find: any(words.find), where: any(words.where),
    we: words.we ? any(words.we) : null, was: words.was ? any(words.was) : null,
    deeds: any(words.deeds, words.ends), never: words.never ? any(words.never) : null,
    small: any(words.small), weak: any(words.weak),
  };
  shapes.set(lang, made);
  return made;
}

interface Span {
  from: number;
  to: number;
}
const all = (text: string, pattern: RegExp): Span[] => [...text.matchAll(pattern)].map((m) => ({ from: m.index! + m[1].length, to: m.index! + m[0].length }));
const first = (text: string, pattern: RegExp): Span | undefined => all(text, pattern)[0];

/** What `line` looks for in past sessions, by the words of that language; null where it asks for something else. */
export function pastIn(line: string, lang: Lang): Past | null {
  if (!line || line.length > LONGEST) return null;
  const words: PastWords = PAST_WORDS[lang];
  const is = shapesOf(lang);
  const folded = fold(line, lang);
  if (is.never && first(folded, is.never)) return null;
  const session = first(folded, is.session);
  const where = first(folded, is.where);
  const which = first(folded, is.which);
  // "Search my sessions for redis", "geçmiş oturumlarda redis ara": told at one end of the line.
  const letters = folded.replace(/[\s\p{P}]+$/u, "");
  const told = session && all(folded, is.find).find(({ from, to }) => isLoose(lang) || /^[\s\p{P}]*$/u.test(folded.slice(0, from)) || to === letters.length);
  const we = is.we ? first(folded, is.we) : undefined;
  // "Was the login test fixed": nobody says who did it, and what was done stands at the end.
  const was = is.was ? first(folded, is.was) : undefined;
  const deeds = all(folded, is.deeds).filter(({ from, to }) => ![session, where, which, told].some((other) => other && from < other.to && to > other.from));
  // Of several one is what was done: "where did we *fix* the login test", "den Login-Test *repariert*".
  const deed = words.last || (is.we && !we) ? deeds[deeds.length - 1] : deeds.find(({ from }) => from >= (we?.to ?? where?.to ?? which?.to ?? 0)) ?? deeds[0];
  const asks = !!(which && session && deed);
  const likely = !!(where && deed && (!is.we || we || was));
  if (!told && !asks && !likely) return null;
  const sure = !!told || asks;
  // "The session in which *we fixed* it", "*düzelttiğimiz* oturum": it says which one is meant.
  const says = asks || likely || where || we || (deed && session && !folded.slice(deed.to, Math.max(deed.to, session.from)).trim());
  // What belongs to the question goes, and no more: a session cookie and a search page are looked for.
  const gone = [where, which, we, told, sure ? session : undefined, says ? deed : undefined];
  let rest = line;
  for (const span of gone) if (span) rest = rest.slice(0, span.from) + " ".repeat(span.to - span.from) + rest.slice(span.to);
  const found = wordsIn(rest, lang);
  return found.length ? { said: found.map(({ text }) => text).join(" "), words: found, sure } : null;
}

/** The words that `text` is about, each once. Where it says little, that is what is looked for. */
export function wordsIn(text: string, lang: Lang = getLang()): PastWord[] {
  const { small, weak } = shapesOf(lang);
  const whole = (pattern: RegExp, word: string) => { const folded = fold(word, lang); return all(folded, pattern).some(({ from, to }) => from === 0 && to === folded.length); };
  const seen = new Set<string>();
  const found: PastWord[] = [];
  for (const word of split(text, lang)) {
    const folded = fold(word, lang);
    if (whole(small, word) || seen.has(folded)) continue;
    seen.add(folded);
    found.push({ text: word, stems: stemsOf(word, lang), ...(lang === "vi" ? { alone: true } : {}), ...(whole(weak, word) ? { weak: true } : {}) });
  }
  // With nothing but those they are what is meant: "where did we fix the error".
  if (found.every((word) => word.weak)) for (const word of found) delete word.weak;
  // A sign or a figure by itself stands everywhere.
  const some = found.filter((word) => Array.from(word.text).length > 1);
  return (some.length ? some : []).slice(0, MOST);
}

/** The words of a text. What belongs together stays so: "login.test.ts", "max_width", "src/cart.ts"; "shop-web" is two. */
function split(text: string, lang: Lang): string[] {
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}_./#+'’]*/gu) ?? [];
  const plain = words.map((word) => word.replace(/[./'’]+$/u, "")).filter(Boolean);
  return isLoose(lang) ? plain.flatMap((word) => cut(word, lang)) : plain;
}

/** Chinese and Japanese have no gaps: the web view knows their words, and where it doesn't, two signs make one. */
function cut(run: string, lang: Lang): string[] {
  const { small } = shapesOf(lang);
  const found: string[] = [];
  // What only joins them goes first: "登录页面|的|颜色".
  for (const part of run.replace(small, " ").match(/[A-Za-z0-9_./#+-]+|[^\sA-Za-z0-9_./#+-]+/g) ?? []) {
    if (/^[A-Za-z0-9]/.test(part) || Array.from(part).length <= 2) found.push(part);
    else found.push(...segmented(part, lang));
  }
  return found;
}

/** Older web views don't know it. */
interface Segmenter {
  segment(text: string): Iterable<{ segment: string; isWordLike?: boolean }>;
}
const { Segmenter } = Intl as unknown as { Segmenter?: new (lang: string, how: { granularity: "word" }) => Segmenter };

function segmented(run: string, lang: Lang): string[] {
  const signs = Array.from(run);
  const pairs = signs.slice(0, -1).map((sign, i) => sign + signs[i + 1]);
  if (!Segmenter) return pairs;
  const words: string[] = [];
  let single = "";
  for (const { segment, isWordLike } of new Segmenter(lang, { granularity: "word" }).segment(run)) {
    if (isWordLike && Array.from(segment).length === 1) single += segment;
    else {
      // Signs it has no word for make one together: "页|面".
      words.push(single, isWordLike ? segment : "");
      single = "";
    }
  }
  const found = [...words, single].filter((word) => Array.from(word).length > 1);
  return found.length ? found : pairs;
}

// ── Endings ──────────────────────────────────────────────────────────────────

/** So much has to be left of a word without its ending. */
const LEAST = 4;

/** Endings by language, as patterns over folded letters, and what stands in their place where that changes. */
const ENDS: Partial<Record<Lang, [RegExp, string][]>> = {
  en: [[/([^aeiou])ies$/, "$1y"], [/(x|ch|sh|ss|z)es$/, "$1"], [/([^siu])s$/, "$1"], [/ing$/, ""], [/ed$/, ""]],
  // Only what more than one is called by: "Seiten", "Buttons".
  de: [[/(e|er|el)n$/, "$1"], [/([^siu])s$/, "$1"]],
  es: [[/([lnrsdz])es$/, "$1"], [/([aeo])s$/, "$1"]],
  fr: [[/([^siu])s$/, "$1"], [/eaux$/, "eau"]],
  it: [[/(\p{L}{3}[^aeiou])[aeio]$/u, "$1"]],
  nl: [[/([bdfgklmnprst])\1en$/, "$1"], [/([^e])en$/, "$1"], [/([^siu])s$/, "$1"]],
  "pt-BR": [[/oes$/, "ao"], [/ais$/, "al"], [/([rzs])es$/, "$1"], [/([aeo])s$/, "$1"]],
  pl: [[/(?:ami|ach|owi|ow|om|em|ego|emu|ych|ie|[aeiouy])$/, ""]],
  ru: [[/(?:иями|ями|ами|иях|иеи|ием|иям|ии|ия|ию|ие|ов|ев|еи|ои|ыи|ая|яя|ое|ее|ые|ом|ем|ам|ям|ах|ях|ую|юю|[аеиоуыьюя])$/, ""]],
  uk: [[/(?:іями|ями|ами|ією|ії|ія|ію|ів|ев|еи|ою|ею|ого|ому|ии|ах|ях|ам|ям|ом|ем|[аеиіоуьюя])$/, ""]],
  id: [[/nya$/, ""]],
};

/** Turkish hangs one ending on another: "sayfa|sı|nı", "test|i|ni", "buton|lar|ı". */
const TR = /^(?:l[ae]r)?(?:[iu]?m[iu]z|s?[iu]n?)?(?:[yn]?[ae]|[yn]?[iu]|n?[iu]n|n?[dt][ae]n?|[dt][ae]ki|y?l[ae])?$/;
/** And softens what stands before it: "reng|i" is "renk", "kitab|ı" is "kitap". */
const SOFT: Record<string, string> = { g: "k", b: "p", d: "t" };
/** Korean puts a small word behind each: "로그인|을", "테스트|에서". */
const KO = /(?:에서는|에서|에게|으로|까지|부터|하고|이랑|한테|을|를|이|가|은|는|에|의|로|와|과|도|만|랑)$/;

/** What `word` may begin with in a text. */
export function stemsOf(word: string, lang: Lang): string[] {
  // "API'yi", "pagina's": the sign says where the name ends.
  const named = /^(\p{L}[\p{L}\p{N}]+)['’]\p{L}+$/u.exec(word)?.[1];
  if (named && !/^(?:fr|it)$/.test(lang)) return [named];
  // "L'écran": what stands before it is no part of it.
  const bare = word.replace(/^(?:\p{L}|qu|dell|nell|all|sull|un)['’](?=\p{L}{2})/iu, "");
  // A name out of a program has no ending.
  if (/[\d_./#+]/.test(bare) || /\p{Ll}\p{Lu}/u.test(bare)) return [bare];
  if (lang === "ko") {
    const less = bare.replace(KO, "");
    return [Array.from(less).length >= 2 ? less : bare];
  }
  const folded = fold(bare, lang);
  if (folded.length !== bare.length) return [bare];
  if (lang === "tr") {
    // The shortest that leaves nothing but an ending; a word of four letters is one without.
    for (let at = LEAST; at < folded.length; at++) {
      if (!TR.test(folded.slice(at))) continue;
      const stem = folded.slice(0, at);
      const hard = /^[aeiou]/.test(folded.slice(at)) && SOFT[stem.slice(-1)];
      return hard ? [stem, stem.slice(0, -1) + hard] : [stem];
    }
    return [bare];
  }
  const [end, instead] = (ENDS[lang] ?? []).find(([end]) => end.test(folded)) ?? [];
  const less = end ? folded.replace(end, instead!) : folded;
  if (less === folded || less.length < LEAST) return [bare];
  // "Queries" is "query" in a text, and "queries" as well.
  return folded.startsWith(less) ? [less] : [less, folded];
}
