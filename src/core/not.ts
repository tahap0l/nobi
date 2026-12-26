// Whether a line that a time makes a wish of says NOT to do that, by the words of not-words.ts: "don't remind me at 5",
// "cancel the 5 minute timer", "5 dk sayaç kurma".
//
// Compared word by word, and sign by sign where no spaces part them: one pattern of all these phrases would take a quarter
// of a second to make, and a line is read anew at every key.

import type { Lang } from "../i18n/core";
import { NOT_ME, NOT_WORDS } from "./not-words";
import { dense, fold } from "./when";

/** Its words; "#" for one of the things, "…" for a few words or none, "^" for the beginning of the line and "$" for its end. */
type Phrase = string[];

interface NotRules {
  /** The words of a line, or of a phrase. */
  words(text: string): string[];
  things: Phrase[];
  /** What a language hangs on them: "sayac|ı", "будильник|а", "アラーム|を". */
  bends: RegExp | null;
  /** So many words may stand before the thing itself ("the 5 minute | timer"), and in the place of "…". */
  most: Record<string, number>;
  /** Null where the verb says it by itself. */
  dont: Phrase[] | null;
  set: Phrase[];
  /** The same, as it is said with nothing else: "5 dk sonra | kurma". */
  alone: Phrase[];
  tell: Phrase[];
  off: Phrase[];
  nothing: Phrase[];
  forget: Phrase[];
  /** One of these is in every line that says so: only then the rest is worth a look. */
  hints: string[];
}
const ready = new Map<string, NotRules>();

/** Turkish, Japanese and Korean have the verb behind the thing: "hatırlatma kurma" sets none, "çadır kurma hatırlatması" is one. */
const VERB_LAST = /^(tr|ja|ko)$/;
/** "Alarm|ımı", "hatırlatma|ları"; but "noteri" is the notary, and no note. */
const BENDS: Partial<Record<Lang, RegExp>> = {
  tr: /^(?:l[ae]r)?(?:[iu]?m|[iu]n|s?[iu])?(?:y?[ae]|y?[iu]|n?[iu]n|n?[dt][ae]n?|[dt][ae]ki(?:n?[iu]|l[ae]r[iu]?)?)?$/,
  pl: /^\p{L}{0,4}$/u,
  ru: /^\p{L}{0,4}$/u,
  uk: /^\p{L}{0,4}$/u,
  ja: /^[をはも]$/,
  ko: /^[을를은는이가도]$/,
};
/** With these beside it, a verb is still all that the line says: "*please* don't start *it*", "*ne le* lance pas", "*bunu* kurma". */
const BESIDE = /^(?:please|pls|it|that|this|lutfen|sakin|bunu|sunu|onu|bitte|das|es|ihn|ne|n'|l'|le|la|les|lo|los|las|por|favor|per|favore|tolong|itu|ini|het|dat|hem|aub|prosze|go|to|o|a|пожалуйста|его|це|його|будь|ласка|no|nó|请|請|它|吧|了|よ|ね)$/;
/** No phrase reaches over these. */
const MARK = /^[,;:、。，；：]$/;
const SIGN = /^[#…^$]$/;
/** Before a thing there are only small words and numbers: "the 5 minute | timer", "tomorrow's 7 am | alarm", "завтрашний | будильник". */
const SMALL = /^(?:.{1,5}|\d.*|.*'|minutes?|morning|evening|existing|current|running|morgig..?|heutig..?|jutrzejsz.{1,3}|dzisiejsz.{1,3}|porann.{1,3}|завтрашн.{1,3}|сегодняшн.{1,3}|сьогоднішн.{1,3}|утренн.{1,3}|ранков.{1,3}|вечерн.{1,3}|вечірн.{1,3})$/u;

/** `marked`: with the marks of its letters, which make the word in Vietnamese ("đừng" is don't, "dùng" to use, "đúng" sharp). */
function rules(lang: Lang, marked: boolean): NotRules {
  const known = ready.get(`${lang} ${marked}`);
  if (known) return known;
  const w = NOT_WORDS[lang];
  const loose = dense(lang) || lang === "ko";
  const words = (text: string) => {
    const said = marked ? text.toLocaleLowerCase(lang).normalize("NFC") : fold(text, lang);
    // "Rappelle-moi" is typed "rappelle moi", too; "l'alarme" and "don't" are two words each.
    return loose ? [...said.replace(/\s+/g, "")] : said.replace(/-/g, " ").match(/[\p{L}\p{M}]+'?|\d[\d.:]*|\S/gu) ?? [];
  };
  const all = (list: string): Phrase[] => list.split("|").map((x) => x.split(/([#…^$])/).flatMap((piece) => (SIGN.test(piece) ? [piece] : words(piece))));
  const [dont, set, tell, nothing] = [w.dont ? all(w.dont) : null, all(w.set), all(w.tell), all(w.nothing)];
  // "Cancel the timer" is typed "timer cancel" as well, and then it is all that is said of it.
  const off = all(w.off).flatMap((x) => (x.indexOf("#") === x.length - 1 && !/[…^]/.test(x.join("")) ? [x, ["#", ...x.slice(0, -1), "$"]] : [x]));
  const says = [...(dont ?? [...set, ...tell]), ...off, ...nothing, ...(w.ends ? all(w.ends[0]) : [])];
  const made: NotRules = {
    words, dont, tell, off, nothing, things: all(w.things), forget: all(w.forget), bends: BENDS[lang] ?? null,
    most: loose ? { "#": 0, "…": 8 } : { "#": 3, "…": 6 },
    set: VERB_LAST.test(lang) ? set.map((x) => ["#", "…", ...x]) : set,
    alone: set.map((x) => x.filter((word) => !BESIDE.test(word))),
    hints: [...new Set(says.map((x) => (loose ? x.join("").split(/[#…^$]/).find(Boolean)! : x.find((word) => !SIGN.test(word))!)))],
  };
  ready.set(`${lang} ${marked}`, made);
  return made;
}

/** Where `thing` may end if it begins at `at`: "sayacı", "geri sayımı", "アラーム|を". */
function endsOf(thing: Phrase, line: string[], at: number, { bends, most }: NotRules): number[] {
  const to = at + thing.length;
  if (to > line.length || thing.some((word, i) => (i < thing.length - 1 ? line[at + i] !== word : !line[at + i].startsWith(word)))) return [];
  const hangs = line[to - 1].slice(thing[thing.length - 1].length);
  if (hangs) return bends?.test(hangs) ? [to] : [];
  return !most["#"] && line[to] && bends?.test(line[to]) ? [to, to + 1] : [to];
}

/** Where one of the things may end that begins at `at`. */
const thingsAt = (line: string[], at: number, r: NotRules): number[] => r.things.flatMap((thing) => endsOf(thing, line, at, r));

/** The first of the things between `from` and `to`: where it stands, and which of the table it is. */
function thingIn(line: string[], from: number, to: number, r: NotRules): { at: number; to: number; nth: number } | null {
  for (let at = from; at < to; at++) {
    for (let nth = 0; nth < r.things.length; nth++) {
      const ends = endsOf(r.things[nth], line, at, r);
      if (ends.length) return { at, to: ends[ends.length - 1], nth };
    }
  }
  return null;
}

/** Where `phrase` ends if it stands at `at`, and -1 if it doesn't. */
function endOf(phrase: Phrase, line: string[], at: number, r: NotRules): number {
  if (!phrase.length) return at;
  const [first, ...rest] = phrase;
  if (first === "^" || first === "$") return at === (first === "^" ? 0 : line.length) ? endOf(rest, line, at, r) : -1;
  if (first !== "#" && first !== "…") return line[at] === first ? endOf(rest, line, at + 1, r) : -1;
  for (let i = at; i <= at + r.most[first]; i++) {
    for (const next of first === "#" ? thingsAt(line, i, r) : [i]) {
      const to = endOf(rest, line, next, r);
      if (to >= 0) return to;
    }
    if (i >= line.length || MARK.test(line[i]) || (first === "#" && !SMALL.test(line[i]))) return -1;
  }
  return -1;
}

/**
 * Whether `line` says so. `without` gives what is left of it without the time, which may stand between the words ("Wecker um 7
 * löschen"), and `wants` says whether a line is made as a reminder or a note is: "remind me to cancel the alarm" is one.
 */
export function saysNot(line: string, without: () => string, wants: (line: string) => boolean, lang: Lang): boolean {
  const { but, ends } = NOT_WORDS[lang];
  const me = NOT_ME[lang];
  const marked = isMarked(line, lang);
  const r = rules(lang, marked);
  const whole = r.words(line);
  const signs = whole.join("");
  if (but?.test(line)) return false;
  const hinted = r.hints.some((hint) => (r.most["#"] ? whole.includes(hint) : signs.includes(hint)));
  if (!hinted && !me) return false;
  const rest = without();
  const stands = (phrases: Phrase[], words: string[]) => words.some((_, at) => phrases.some((x) => endOf(x, words, at, r) >= 0));
  // "Don't call me in 10 minutes" is said to whoever reads it, and no reminder for oneself. "Don't let me forget the keys" asks for one.
  const toMe = !!me && me.test(marked ? rest.toLowerCase().normalize("NFC") : fold(rest, lang)) && !stands(r.forget, whole);
  if (!hinted) return toMe && !(wants(line) || wants(rest));
  const both = [whole, r.words(rest)];
  /** Whether one of `verbs` is not to be done; `only`: and nothing else is said. */
  const isNot = (verbs: Phrase[], words: string[], only = false) =>
    words.some((_, at) => !(only && at) && (r.dont?.map((x) => endOf(x, words, at, r)) ?? [at]).some((from) => from >= 0 && verbs.some((x) => {
      const to = endOf(x, words, from, r);
      return only ? to === words.length : to >= 0;
    })));
  const isWish = () => wants(line) || wants(rest);
  // "Erinnere mich um 5 nicht" begins as a reminder does. Where "don't" stands before its verb, what begins so says it of something else.
  if (both.some((words) => stands(r.nothing, words) || isNot(r.tell, words)) || ends?.[1].test(fold(rest, lang))) return !r.dont || !isWish();
  const isSet = both.some((words) => isNot(r.set, words) && words.some((_, at) => thingsAt(words, at, r).length > 0));
  const isOff = both.some((words) => stands(r.off, words)) && !stands(r.forget, whole);
  return (isSet || isOff || toMe || isNot(r.alone, both[1].filter((word) => !BESIDE.test(word)), true)) && !isWish();
}

/** One of the things, as the table has it, and what a line says besides it and the words that take it off. */
export interface Thing {
  thing: string;
  besides: string;
}

const isMarked = (line: string, lang: Lang) => lang === "vi" && line.toLowerCase() !== fold(line, lang);

/**
 * The thing `line` says to take off: "timer" for "cancel my 5 minute timers", "sayaç" for "çay sayacını durdur". Null where it
 * says no such thing, or not to forget one. `without` gives the line without its time, as for `saysNot`.
 */
export function takenOff(line: string, without: () => string, lang: Lang): Thing | null {
  const r = rules(lang, isMarked(line, lang));
  const whole = r.words(line);
  const signs = whole.join("");
  if (!r.hints.some((hint) => (r.most["#"] ? whole.includes(hint) : signs.includes(hint)))) return null;
  if (whole.some((_, at) => r.forget.some((x) => endOf(x, whole, at, r) >= 0))) return null;
  for (const words of [r.words(without()), whole]) {
    for (let at = 0; at < words.length; at++) {
      // The one that says most: "# iptal et" before "# iptal".
      const [phrase, to] = r.off.reduce<[Phrase | null, number]>((most, x) => {
        const end = endOf(x, words, at, r);
        return end > most[1] || (end === most[1] && most[0] && x.length > most[0].length) ? [x, end] : most;
      }, [null, -1]);
      const thing = phrase && thingIn(words, at, to, r);
      if (!phrase || !thing) continue;
      const said = new Set(phrase.filter((word) => !SIGN.test(word)));
      return { thing: NOT_WORDS[lang].things.split("|")[thing.nth], besides: left(words, (i) => (i >= thing.at && i < thing.to) || (i >= at && i < to && said.has(words[i])), r) };
    }
  }
  return null;
}

/** The first of the things in `text`, which says nothing of what is done with it: "reminder" in "the dentist reminder". */
export function thingAmong(text: string, lang: Lang): Thing | null {
  const r = rules(lang, isMarked(text, lang));
  const words = r.words(text);
  const thing = thingIn(words, 0, words.length, r);
  return thing && { thing: NOT_WORDS[lang].things.split("|")[thing.nth], besides: left(words, (i) => i >= thing.at && i < thing.to, r) };
}

/** The words that are left without those that `gone` names, with a space where some went: what stood apart stays apart. */
const left = (words: string[], gone: (i: number) => boolean, r: NotRules): string =>
  words.map((word, i) => (gone(i) ? " " : word)).join(r.most["#"] ? " " : "").replace(/\s+/g, " ").trim();

const forgets = new Map<Lang, { ends: RegExp; around: RegExp | null }>();

/**
 * What a note is about, without "don't forget" at its beginning or its end: "milk" for "don't forget milk", "toplantı" for "unutma toplantı"
 * and "toplantıyı unutma", "das Treffen" for "vergiss das Treffen nicht". The same text where nothing else is said.
 */
export function withoutForget(text: string, lang: Lang): string {
  let known = forgets.get(lang);
  if (!known) {
    const loose = dense(lang) || lang === "ko";
    const as = (x: string) => fold(x, lang).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, loose ? "\\s*" : "\\s+");
    // Without its mark "nhớ" is "nho", grapes.
    const all = NOT_WORDS[lang].forget.split("|").filter((x) => x !== "nhớ").sort((a, b) => b.length - a.length);
    const words = all.filter((x) => !x.includes("…")).map(as).join("|");
    const split = all.find((x) => x.includes("…"))?.split("…").map(as);
    known = {
      ends: new RegExp(`^(?:${words})(?:\\s*[:：,，]\\s*|${loose ? "\\s*" : "\\s+"})|${loose ? "[\\s、,，]*[をはも]?" : "[\\s,:]+(?:sakin\\s+)?"}(?:${words})$`, "u"),
      around: split ? new RegExp(`^${split[0]}\\s+(.+?)\\s+${split[1]}$`, "u") : null,
    };
    forgets.set(lang, known);
  }
  // Folded it is as long as it was, so that its places are those of the text.
  const folded = fold(text, lang);
  const inner = known.around?.exec(folded);
  if (inner) {
    const from = folded.length - folded.replace(/^\S+\s+/, "").length;
    return text.slice(from, from + inner[1].length);
  }
  const m = known.ends.exec(folded);
  const rest = m ? `${text.slice(0, m.index)}${text.slice(m.index + m[0].length)}`.trim() : "";
  return rest && !/^sak[ıi]n$/i.test(rest) ? rest : text;
}
