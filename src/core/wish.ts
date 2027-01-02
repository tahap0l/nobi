// What a line typed to the mascot asks for. What can be told without a doubt is done here, on
// the computer and at once: a sum, a reminder, a timer, the music, the weather, a program to
// open. The rest is a question for the user's own agent program (src/talk/). Whatever is
// understood is shown before Enter does it, with the other ways to take the line below it.
//
// Enter does the first of them, so a wish only comes first where it is likelier than a question:
// a line that asks something, or wants work for the head done, is no note because of a time in it.

import type { Lang } from "../i18n/core";
import { asksSomething, isForOneself, isTold, isWork } from "./asked";
import { countedBack } from "./before";
import { cancelOf, type Cancel } from "./cancel";
import { COMPUTER_ASKS, COMPUTER_WORDS, type ComputerAsk } from "./computer-words";
import { asName, LONGEST_NAME } from "./called";
import { CALLED_WORDS } from "./called-words";
import { ME_WORDS } from "./me-words";
import { neverIn } from "./never";
import { saysNot, withoutForget } from "./not";
import PHRASES from "./own-phrases.json";
import { pastIn, type Past } from "./past";
import { rather } from "./rather";
import { workOut, type Worked } from "./sum";
import { CODE_WORKS, TOLD_WORDS } from "./told-words";
import { oneIn, type OneSaid } from "./one-said";
import { awaitedIn, type Awaited } from "./until";
import { videoIn, type Video } from "./video";
import { dense, fold, lengthOf, lengthsIn, readWhen, wakes, withoutLength, type When } from "./when";
import { WISH_WORDS, type WishWords } from "./wish-words";

/** What the player and the computer are told in a word. */
const PLAYER_DEEDS = ["play", "pause", "next", "previous"] as const;
export const DEEDS = [
  ...PLAYER_DEEDS, "louder", "quieter", "mute", "micOff", "lock", "shot", "awake", "dark", "light",
] as const;
export type Deed = (typeof DEEDS)[number];
export type PlayerDeed = (typeof PLAYER_DEEDS)[number];
export const forPlayer = (deed: Deed): deed is PlayerDeed => (PLAYER_DEEDS as readonly string[]).includes(deed);

/**
 * What the mascot is told about itself and what it shows (own-phrases.json). What is said there to answer a
 * request, or to have an agent or Nobi itself stop, is none of the bubble's business.
 */
export const OWN = ["hide", "come", "dance", "trick", "quiet", "sound", "open", "waiting", "settings", "close"] as const;
export type Own = (typeof OWN)[number];

export type Wish =
  | { do: "sum"; worked: Worked }
  /** So long from now, to the second. */
  | { do: "timer"; ms: number; text: string }
  /** `early`: it reminds so many minutes before its time. */
  | { do: "note"; text: string; when: When | null; early?: number }
  /** What the day (YYYY-MM-DD; null: today) has in store. */
  | { do: "day"; date: string | null }
  | { do: "weather"; date: string | null }
  | { do: "song" }
  /** Why the computer is slow, and what it has left. */
  | { do: "computer"; what: ComputerAsk }
  /** `ms`: awake for so long. */
  | { do: "deed"; deed: Deed; ms?: number }
  /** To so many percent. */
  | { do: "level"; of: "volume" | "brightness"; to: number }
  /** One of its own commands; `said` is how it is said, to show it. `ms`: quiet for so long. */
  | { do: "own"; what: Own; said: string; ms?: number }
  | { do: "look"; text: string }
  /** A video that plays in Nobi's own window, and its page. */
  | { do: "watch"; video: Video; url: string }
  | { do: "site"; url: string }
  | { do: "open"; name: string }
  /** What they say of themselves: what to call them, or their birthday ("05-29"). */
  | { do: "me"; what: "name" | "birthday"; value: string }
  /** To be told of something once it is so (until.ts). */
  | { do: "until"; what: Awaited }
  /** Where something was done with an agent before (past.ts). */
  | ({ do: "past" } & Past)
  /** The one thing that today is for (one.ts): that is it, what it was, or that it is done. */
  | { do: "one"; said: OneSaid }
  /** What the mascot is called from now on (called.ts); "" is its own name again. */
  | { do: "called"; name: string }
  /** A time of day, or a day, that there is none of: `said` are its words in the line, to be typed anew. */
  | { do: "when"; of: "time" | "day"; said: string }
  | { do: "ask"; text: string }
  | { do: "search"; text: string };

/** What is done here, without anybody thinking about it. */
export type PlainWish = Exclude<Wish, { do: "ask" | "look" | "when" }>;

const SIGNS = /[\s.!…。！]+$/u;
/** A line this long isn't "the weather" any more, nor one that says so many words besides. */
const SHORT = 7;
const BESIDES = 4;
/** A program's name has so many words at most: "open questions about the design" opens none. */
const NAME = 3;
/** The computer is kept awake for a day at most (`LONGEST` in src-tauri/src/awake.rs): no more is offered. */
const AWAKE = 24 * 3_600_000;
/** And it is quiet for a day at most, and a minute at least (`until` in src-tauri/src/presence.rs). */
const QUIET = [60_000, 24 * 3_600_000] as const;
/** What rings at an hour. */
const RINGS = /alarm|wecker|wekker|budzik|despertador|sveglia|reveil|будильник|bao thuc|アラーム|알람|闹钟|鬧鐘/;

interface Shape {
  before: string;
  after: string;
}
interface Shapes {
  whole: Map<string, keyof WishWords>;
  own: Map<string, { what: Own; said: string }>;
  parts: Record<"open" | "remind" | "link" | "timer" | "note" | "volume" | "brightness" | "quiet" | "name" | "maybe" | "birthday" | "called", Shape[]>;
  weather: string[];
  /** What may stand beside a word for the weather or the day. */
  beside: string[];
  /** `alone`: with nothing but a day beside it. */
  day: { phrase: string; alone: boolean }[];
  call: Set<string>;
  noName: string[];
  /** Lines that take the mascot's name back, and what is said of a name and is none. */
  uncalled: Set<string>;
  notCalled: string[];
  /** Words of a text or a program: what is added to those is no note. */
  text: string[];
  /** What says that something goes into a work of one's own: "to my report", "raporuma". Null: nobody adds to it by a word for a note. */
  into: RegExp | null;
  /** The words for one of them, and the plainest. */
  things: { word: string; thing: string }[];
}
const shapes = new Map<Lang, Shapes>();

function shapesOf(lang: Lang): Shapes {
  const known = shapes.get(lang);
  if (known) return known;
  const words = WISH_WORDS[lang];
  const f = (text: string) => fold(text, lang);
  const all = (name: keyof WishWords) => words[name].split("|").map(f);
  const whole = new Map<string, keyof WishWords>();
  for (const name of [...DEEDS, "song", "look", "hello"] as const) for (const phrase of all(name)) whole.set(phrase, name);
  const own: Shapes["own"] = new Map();
  for (const what of OWN) for (const phrase of PHRASES[lang][what]) own.set(f(phrase), { what, said: phrase });
  const mine = ME_WORDS[lang];
  const its = CALLED_WORDS[lang];
  const parts = (name: keyof Shapes["parts"]) =>
    (name === "called" ? its.give.split("|").map(f) : name === "name" || name === "maybe" || name === "birthday" ? mine[name].split("|").filter(Boolean).map(f) : all(name)).map((p) => {
      const [before, after = ""] = p.split("…");
      return { before, after };
      // The longest first: "remind me to …" before "remind me …".
    }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length);
  const made: Shapes = {
    whole, own,
    parts: {
      open: parts("open"), remind: parts("remind"), link: parts("link"), timer: parts("timer"), note: parts("note"),
      volume: parts("volume"), brightness: parts("brightness"), quiet: parts("quiet"), name: parts("name"), maybe: parts("maybe"), birthday: parts("birthday"), called: parts("called"),
    },
    weather: all("weather"),
    // The longest first: "会不会" before "会".
    beside: TOLD_WORDS[lang].beside.split("|").map(f).sort((a, b) => b.length - a.length),
    day: all("day").map((p) => ({ phrase: p.replace("…", "").trim(), alone: p.includes("…") })),
    call: new Set(all("call")),
    noName: mine.noName.split("|").map(f),
    uncalled: new Set(its.drop.split("|").map(f)), notCalled: its.not.split("|").map(f),
    text: TOLD_WORDS[lang].text.split("|").map(f),
    into: intoWork(lang),
    // "E-mails" before "e-mail": the longer one says it all.
    things: mine.things.split("; ").flatMap((all) => all.split("|").map((word, _, [thing]) => ({ word: f(word), thing }))).sort((a, b) => b.word.length - a.word.length),
  };
  shapes.set(lang, made);
  return made;
}

/** What makes a note by adding to it, as the table has it folded; "note the mistake in the letter" does not. */
const ADDS = /^(?:add|anade|ajoute|tambah|aggiungi|dodaj|adiciona|добавь|додаи|them|添加|新增)|(?:ekle|追加|추가)$/;
/** Between "to" and the work it goes into: any two words but those that begin something else ("in town *with* the book club") … */
const FREE = "(?:(?!(?:with|for|from|by|at|about|and|or|before|after|con|por|para|y|o|e|antes|despues|avec|pour|par|et|ou|avant|apres|chez|per|prima|dopo|com|depois)\\s)\\p{L}+\\s+){0,2}(?:\\p{L}{1,4}')?";
/** … or only what points at it: "в *мой* отчёт", but "купить в магазине книгу" buys a book. */
const POINTS: Partial<Record<Lang, string>> = {
  pl: "(?:(?:mo\\p{L}{1,4}|t(?:ego|ej|ym)|nasz\\p{L}{0,3}|konca|poczatku)\\s+)?",
  ru: "(?:(?:мо\\p{L}{1,3}|эт\\p{L}{1,3}|т(?:от|у|о)|наш\\p{L}{0,3}|конец|начало|концу|началу)\\s+)?",
  uk: "(?:(?:мі\\p{L}|мо\\p{L}{1,3}|ц(?:е|ю|еи|ього|іеі|ьому)|наш\\p{L}{0,3}|кінець|кінця|початок|початку)\\s+)?",
};
/** What says that something goes into a work: "add a chart | to my report", "raporum|a | grafik ekle", "メール|に | 署名を追加". */
function intoWork(lang: Lang): RegExp | null {
  const { works: own, into, mine } = TOLD_WORDS[lang];
  if (!own || !into) return null;
  // A file or a format is called the same everywhere: "to the README", "README'ye", "READMEに".
  const works = `${own}|${CODE_WORKS}`;
  const any = (words = "", behind = "") => `(?:${words.split("|").map((x) => fold(x, lang)).sort((a, b) => b.length - a.length)
    .map((x) => x.replace(/~/g, "\\p{L}{0,4}").replace(/ /g, "\\s+") + (x.endsWith("'") ? "" : behind)).join("|")})`;
  const ours = mine ? any(mine) : "(?!)";
  const end = "(?![\\p{L}\\p{N}])";
  // "Mesaj|a", "raporum|a", "mektub|un sonuna", "README'|ye"; but "mesaja cevap ver" is one's own to do.
  if (lang === "tr") return new RegExp(`(?:^|[^\\p{L}\\p{N}])${any(works)}'?(?:l[ae]r)?(?:[iu]?m(?:[iu]z)?|[iu]n(?:[iu]z)?|s?[iu])?(?:[ny]?[ae]|n?[iu]n\\s+${any(into)})${end}(?!\\s+${ours})`, "u");
  if (lang === "ja" || lang === "ko") return new RegExp(`${lang === "ko" ? "(?:^|\\s)" : ""}${any(works)}\\s*${any(into)}(?!\\s*${ours})`, "u");
  // "到这条消息", "到我的报告": only what points at it stands between them.
  if (dense(lang)) return new RegExp(`${any(into)}(?:[这這那我你他她的条條则則封份篇个個张張段本首]|最后|最後|末尾)*${any(works)}`, "u");
  const between = /^(en|es|fr|it|pt-BR)$/.test(lang) ? FREE : POINTS[lang] ?? "";
  // "Di laporan|ku": Indonesian hangs the owner on it.
  return new RegExp(`^(?!${ours}${end})(?:.*[^\\p{L}\\p{N}])?${any(into, "\\s+")}${between}${any(works)}(?:s|ku|mu|nya)?${end}`, "u");
}

/** What stands in the place of "…", as it was typed; null when the line isn't of that shape. `ok`: only what passes counts, where several shapes fit. */
function inside(line: string, all: Shape[], lang: Lang, ok: (said: string) => boolean = () => true): string | null {
  // "Rappelle moi" is typed for "rappelle-moi".
  const folded = fold(line, lang).replace(/-/g, " ");
  const loose = dense(lang) || lang === "ko";
  for (const { before, after } of all) {
    const [a, b] = [before.trimEnd().replace(/-/g, " "), after.trimStart().replace(/-/g, " ")];
    if (!folded.startsWith(a) || !folded.endsWith(b) || folded.length <= a.length + b.length) continue;
    // "記一下：買牛奶": the colon belongs to neither.
    const middle = line.slice(a.length, line.length - b.length);
    // "openly" doesn't open anything: a word ends where the rest begins. "'i aç" sticks to it.
    if (a && !loose && /[\p{L}\p{N}]$/u.test(a) && /^[\p{L}\p{N}]/u.test(middle)) continue;
    if (b && !loose && /^[\p{L}\p{N}]/u.test(b) && /[\p{L}\p{N}]$/u.test(middle)) continue;
    const said = middle.replace(/^[\s:：,，]+|[\s,，]+$/gu, "");
    if (said && ok(said)) return said;
  }
  return null;
}

const ADDRESS = /^(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/iu;
/** Not a site: a file's ending. */
const FILE = /\.(?:txt|md|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|zip|csv|json|js|ts|py|rs|html?|css|exe|dmg|sh|log)$/i;
/** Opens the page; one with a video in it can be watched here, which comes first. */
function site(address: string): Wish[] {
  const url = /^https?:/i.test(address) ? address : `https://${address}`;
  const video = videoIn(url);
  return [...(video ? [{ do: "watch", video, url } as const] : []), { do: "site", url }];
}

/** The endings a word takes on where a language bends it: "havası", "ajandamda", but no "havale" and no "havalimanı". */
const BENDS: Partial<Record<Lang, RegExp>> = {
  tr: /^(?:l[ae]r)?(?:[iu]?m|[iu]n|s?[iu])?(?:y?[ae]|y?[iu]|n?[iu]n|n?[dt][ae]n?|l[iu])?$/,
  ru: /^(?!ть|ти)\p{L}{0,2}$/u,
  uk: /^(?!ти|ть)\p{L}{0,2}$/u,
  pl: /^\p{L}{0,2}$/u,
};

/** As a text or a part of a program is bent that something goes into: "dosya|sına", "sayfa|sındaki", "proje|mize". */
const INTO_BENDS: Partial<Record<Lang, RegExp>> = {
  tr: /^(?:l[ae]r)?(?:[iu]?m(?:[iu]z)?|[iu]n(?:[iu]z)?|s?[iu]n?)?(?:[yn]?[ae]|[yn]?[iu]|n?[iu]n|n?[dt][ae]n?|[dt][ae]ki|l[iu])?$/,
};

/** What `text` says besides `phrase`; null when that doesn't stand in it. `bends`: the endings it may take on. */
function besides(text: string, phrase: string, lang: Lang, bends = BENDS[lang]): string | null {
  const at = text.indexOf(phrase);
  if (at < 0) return null;
  const [before, after] = [text.slice(0, at), text.slice(at + phrase.length)];
  if (dense(lang) || lang === "ko") return `${before} ${after}`.trim();
  const end = /^[\p{L}\p{N}]*/u.exec(after)![0];
  if (/[\p{L}\p{N}]$/u.test(before) || (end && !bends?.test(end))) return null;
  return `${before} ${after.slice(end.length)}`.trim();
}

/** Whether `word`, as the table has it folded, is in `line` with its marks: Vietnamese "mưa" is rain, "mua" is to buy. A line without any may mean either. */
const isMarked = (line: string, word: string, lang: Lang) =>
  lang !== "vi" || line === fold(line, lang) || WISH_WORDS.vi.weather.split("|").some((own) => fold(own, lang) === word && line.toLowerCase().normalize("NFC").includes(own));

/** Nothing but words that may stand beside a word for the weather or the day: "will it", "show me my". */
function isBare(rest: string, lang: Lang): boolean {
  const { beside } = shapesOf(lang);
  // Without spaces between the words, each is taken out of the rest.
  if (dense(lang) || lang === "ko") return beside.reduce((left, word) => left.split(word).join(" "), rest).replace(/[\s\p{P}]+/gu, "") === "";
  return rest.split(/[\s,]+/).filter(Boolean).every((word) => beside.includes(word));
}

/** What the line asks about the computer itself, when it says nothing else (computer-words.ts). */
function aboutComputer(line: string, folded: string, lang: Lang): ComputerAsk | undefined {
  const words = COMPUTER_WORDS[lang];
  if (!words) return undefined;
  const beside = words.beside.split("|").map((word) => fold(word, lang));
  /** Nothing but what may stand beside it. */
  const bare = (rest: string | null) =>
    rest != null && fold(rest, lang).split(/\s+/).filter(Boolean).every((word) => beside.some((may) => word.startsWith(may) && besides(word, may, lang) === ""));
  /** The line, and without what stands behind it: "… so slow today", "… so slow right now". */
  const lines = [line];
  for (let at = line.lastIndexOf(" "); at > 0 && lines.length < 5 && bare(line.slice(at)); at = line.lastIndexOf(" ", at - 1)) lines.push(line.slice(0, at));
  const says = (phrase: string) => {
    const [before, after] = phrase.split("…");
    if (after == null) return bare(besides(folded, fold(phrase, lang), lang));
    return lines.some((line) => bare(inside(line, [{ before: fold(before, lang), after: fold(after, lang) }], lang)));
  };
  return COMPUTER_ASKS.find((what) => words[what].split("|").some(says));
}

const lineOf = (raw: string) => raw.replace(/\s+/g, " ").trim().replace(SIGNS, "");
/** English is typed in every language: "volume 40", "remind me at 3 to …". */
const said = (raw: string, line: string, now: Date, lang: Lang) =>
  careful(byWords(raw.trim(), line, now, lang) ?? (lang === "en" ? null : byWords(raw.trim(), line, now, "en")), raw, line, now, lang);

/**
 * `found`, but for a line that says not to: that is asked about, and the timer or the note it forbids is not offered
 * beside it, as nobody may be there to ask. And "don't forget milk" is about milk.
 */
function careful<T extends Wish[] | null>(found: T, raw: string, line: string, now: Date, lang: Lang): T | Wish[] {
  if (!found?.length) return found;
  const all = found.map((w): Wish => (w.do === "timer" || w.do === "note" ? { ...w, text: isAbout(w.text, lang) } : w));
  // Also where it stands behind a question already: "schreib mir morgen um 9 nicht".
  const makes = all.some((w) => w.do === "timer" || w.do === "note") && (all[0].do === "timer" || all[0].do === "note" || all[0].do === "ask");
  return makes && (forbids(line, now, lang) || (lang !== "en" && forbids(line, now, "en"))) ? [{ do: "ask", text: raw.trim() }] : all;
}

/** `text` without "don't forget", and without what only joined the two: "don't forget *to* call", "n'oublie pas *d'*appeler". */
function isAbout(text: string, lang: Lang): string {
  const tongue = lang !== "en" && withoutForget(text, lang) === text ? "en" : lang;
  const rest = withoutForget(text, tongue);
  // Only behind it: at the end of the line nothing joins them.
  if (rest === text || !text.endsWith(rest)) return rest;
  return inside(rest, shapesOf(tongue).parts.link.filter((x) => x.before), tongue) ?? rest;
}

/**
 * "Don't set a timer for 5 minutes", "cancel the alarm at 7", "5 dakika sonra hiçbir şey yapma". But "remind me to cancel the alarm" and
 * "note: don't set the alarm" say themselves what is wanted.
 */
function forbids(line: string, now: Date, lang: Lang): boolean {
  const plain = unasked(line);
  const { parts } = shapesOf(lang);
  const wants = (text: string) => !!inside(text, parts.remind, lang) || !!inside(text, parts.note, lang);
  if (/^[^:：]{1,20}[:：]/.test(plain) && wants(plain)) return false;
  let rest: string | undefined;
  const without = () => (rest ??= readWhen(plain, now, lang)?.text ?? withoutLength(plain, lang));
  // "Yarın saat 3'teki toplantıyı iptal et" takes a meeting off, and is no reminder to do so at three.
  return saysNot(plain, without, wants, lang) || !!cancelOf(plain, now, lang, wants)?.sure;
}

/**
 * What `raw` says to take off the agenda or the timers (cancel.ts), by the words of its language or the English ones; null
 * where it says no such thing. It is looked up in what there is by whoever shows it, and comes before these ways then:
 * what is `sure` whatever is found, the rest only where something is.
 */
export function cancelIn(raw: string, now: Date, lang: Lang): Cancel | null {
  const line = lineOf(raw);
  if (!line || line.length > LONGEST) return null;
  const plain = unasked(line);
  const by = (tongue: Lang) => {
    const { parts } = shapesOf(tongue);
    return cancelOf(plain, now, tongue, (text) => !!inside(text, parts.remind, tongue) || !!inside(text, parts.note, tongue));
  };
  return by(lang) ?? (lang === "en" ? null : by("en"));
}

/** What `raw` asks for by its words, and not only because there is a time in it: that much is certain. Null: nothing, or something for the head. */
export function plainWish(raw: string, now: Date, lang: Lang): PlainWish | null {
  const line = lineOf(raw);
  const wish = line.length > LONGEST ? null : weighed(raw, line, now, lang, true)[0];
  return wish && wish.do !== "ask" && wish.do !== "look" && wish.do !== "when" ? wish : null;
}

/** A line that is longer is told to somebody, and read anew with every key it takes too long. */
const LONGEST = 500;

/** Everything `raw` may ask for, what it most likely means first. Never empty for a line with something in it. */
export function understand(raw: string, now: Date, lang: Lang): Wish[] {
  const line = lineOf(raw);
  if (!line) return [];
  const found = line.length > LONGEST ? [] : weighed(raw, line, now, lang, false);
  // The other ways to take it, each once.
  const rest: Wish[] = [{ do: "ask", text: raw.trim() }, { do: "note", text: line, when: null }, { do: "search", text: line }];
  return [...found, ...rest.filter((w) => !found.some((f) => f.do === w.do))];
}

/** A note reminds a week before its time at the earliest (`MAX_EARLY` in src-tauri/src/agenda.rs). */
const EARLIEST = 7 * 24 * 60;
/** Stands in a line for words that are no time of its own: so many of it as those words were long. */
const KEPT = "\uE100";
const KEPT_RUN = /\uE100+/g;

/**
 * What the words and the times of `line` make of it, once what stands against them is weighed: a time that is taken
 * back for another (rather.ts), a length that is not counted from now (before.ts), and a time that can't be
 * (never.ts). `sure`: only what its words say, and not what a time alone would make of it. Empty: nothing, or nothing
 * that is certain enough to be done here.
 */
function weighed(raw: string, line: string, now: Date, lang: Lang, sure: boolean): Wish[] {
  // "Not at 3 but at 4": the line as it is meant. Where it takes its time back and names no other, nothing is set.
  const other = rather(line, now, lang);
  if (other && !("line" in other)) return [];
  const meant = other?.line ?? line;
  const found = counted(raw, meant, now, lang, sure);
  // "Tomorrow at 10:75": what would be a note without its time asks for one that there is. A question, work for the
  // head and "note: the code is 25:99" mean no time by it.
  const [first] = found;
  if (first && first.do !== "timer" && first.do !== "note" && first.do !== "day") return found;
  if (asksSomething(line, lang) || isWork(line, lang) || (/^[^:：]{1,20}[:：]/.test(meant) && inside(unasked(meant), shapesOf(lang).parts.note, lang))) return found;
  const never = neverIn(meant, now, lang);
  return never ? [{ do: "when", ...never }] : found;
}

/** What `meant` asks for, with a length in it that is not counted from now on weighed (before.ts). */
function counted(raw: string, meant: string, now: Date, lang: Lang, sure: boolean): Wish[] {
  const read = (text: string): Wish[] => said(raw, text, now, lang) ?? (sure ? [] : careful(byTime(raw.trim(), text, now, lang), raw, text, now, lang));
  const back = countedBack(meant, now, lang);
  if (!back) return read(meant);
  if (back.what === "ago") {
    // "5 minutes ago" is over: its words stay words, and whatever else the line says is read without them.
    const found = read(`${meant.slice(0, back.from)}${KEPT.repeat(back.to - back.from)}${meant.slice(back.to)}`);
    const words = (text: string) => text.replace(KEPT_RUN, meant.slice(back.from, back.to));
    const [first] = found;
    // A reminder without a time of its own, "remind me an hour ago", is none.
    if (first?.do === "note" && !first.when) return [];
    return found.map((w): Wish => (w.do === "timer" || w.do === "note" ? { ...w, text: words(w.text) } : w));
  }
  // "10 minutes before the meeting at 3": that is how early the meeting reminds. Before or after nothing that has a time, it is asked about.
  const [first, ...more] = read(`${meant.slice(0, back.from)}${dense(lang) ? "" : " "}${meant.slice(back.to)}`.replace(/\s+/g, " ").trim());
  const minutes = Math.round(back.ms / 60_000);
  if (first?.do !== "note" || !first.when?.time || first.when.from != null || !(minutes >= 1 && minutes <= EARLIEST)) return [];
  const text = withoutCall(first.text, lang);
  if (back.what === "before") return [{ ...first, text, early: minutes }, ...more];
  // "10 minutes after the meeting at 3" is at ten past three, and on the day that is then.
  const at = new Date(`${first.when.date}T${first.when.time}`);
  at.setMinutes(at.getMinutes() + minutes);
  const pad = (n: number) => String(n).padStart(2, "0");
  const when = { ...first.when, date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
  return first.when.repeat || first.when.also ? [] : [{ ...first, text, when }, ...more];
}

/** `text` without the words that only ask to be told, which the length stood before: "下午3点开会前10分钟 | 提醒我" is about the meeting. */
function withoutCall(text: string, lang: Lang): string {
  const folded = fold(text, lang);
  const loose = dense(lang) || lang === "ko";
  for (const phrase of [...shapesOf(lang).call].sort((a, b) => b.length - a.length)) {
    if (folded.length > phrase.length && folded.endsWith(phrase) && (loose || !/[\p{L}\p{N}]/u.test(folded[folded.length - phrase.length - 1]))) {
      return text.slice(0, -phrase.length).replace(/[\s,，、に]+$/u, "") || text;
    }
  }
  return text;
}

/** Without the marks of a question or a call, which Spanish also has in front. */
const unasked = (line: string) => line.replace(/^[¿¡\s]+|[?？!！\s]+$/g, "");

/** What `line` asks for by the words of that language, the likeliest first; null when there are none in it. */
function byWords(raw: string, line: string, now: Date, lang: Lang): Wish[] | null {
  const plain = unasked(line);
  const folded = fold(plain, lang);
  const ask: Wish = { do: "ask", text: raw };
  const { whole, own, parts, weather, day, call, noName } = shapesOf(lang);

  // As it stands first: "3!" is a sum with its mark.
  const worked = workOut(line, lang) ?? workOut(plain, lang);
  if (worked) return [{ do: "sum", worked }];
  if (ADDRESS.test(plain) && !(FILE.test(plain) && !/^https?:/i.test(plain))) return site(plain);
  const named = whole.get(folded);
  if (named === "hello") return [{ do: "day", date: null }];
  if (named === "song") return [{ do: "song" }];
  if (named === "look") return [{ do: "look", text: raw }];
  if (named) return [{ do: "deed", deed: named as Deed }];
  for (const level of ["volume", "brightness"] as const) {
    const to = /^%?\s*(\d{1,3})\s*%?$/.exec(inside(plain, parts[level], lang) ?? "");
    if (to) return [{ do: "level", of: level, to: Math.min(100, Number(to[1])) }];
  }
  const command = own.get(folded);
  if (command) return [{ do: "own", ...command }];
  // "Be quiet for an hour", "beni 10 dakika rahatsız etme": so long, and no reminder of it.
  const hush = inside(plain, parts.quiet, lang, (said) => !!howLong(said, now, lang));
  if (hush) return [{ do: "own", what: "quiet", said: plain, ms: Math.min(Math.max(howLong(hush, now, lang)!, QUIET[0]), QUIET[1]) }];
  const called = aboutIt(plain, now, lang);
  if (called) return called;
  const one = oneIn(line, now, lang);
  if (one) return [{ do: "one", said: one }];
  const awaited = awaitedIn(line, lang);
  // Whether there is such a program nobody knows by its words.
  if (awaited) return awaited.of === "end" ? [{ do: "until", what: awaited }, ...(asksSomething(line, lang) ? [ask] : [])] : [{ do: "until", what: awaited }];
  const me = aboutMe(plain, line, now, lang);
  if (me) return me === "asked" ? [ask] : me.doubt ? [ask, me.wish] : [me.wish];
  const computer = aboutComputer(plain, folded, lang);
  if (computer) return [{ do: "computer", what: computer }];
  // "Where did we fix the login test last week": the time in it is a part of it.
  const past = pastIn(plain, lang);
  if (past) return [{ do: "past", ...past }, ask];

  const when = readWhen(plain, now, lang);
  // "Stay awake for two hours": the words of a deed, and how long.
  if (when?.from != null && whole.get(fold(when.text, lang)) === "awake") return [{ do: "deed", deed: "awake", ms: Math.min(when.from, AWAKE) }];
  /** Something to be told, at its time if it has one. */
  const told = (text: string, at = readWhen(text, now, lang), rest = at?.text ?? text): Wish => {
    // "in 20 minutes to check the oven", "yarın bana bankayı aramayı"
    for (let less: string | null = rest; less; less = inside(less, parts.link, lang)) rest = less;
    if (at?.from != null) return { do: "timer", ms: at.from, text: rest };
    return { do: "note", text: rest || plain, when: at };
  };
  const remind = inside(plain, parts.remind, lang);
  // "Przypomnij mi o 20, żeby zadzwonić": the "o" belongs to the hour, and what it is about stands behind that.
  const behind = remind && when?.time && !readWhen(remind, now, lang) ? inside(when.text, parts.remind, lang) : null;
  if (behind) return [told(behind, when, behind)];
  // "Remind me what a monad is" wants to know it, not a bell; "… to ask who comes" wants one.
  // Chinese "tell me to …" is said to a bell, and of somebody who did: "叫我加班".
  const doubt = remind && inside(plain, parts.maybe, lang) === remind;
  if (remind) return (doubt || asksSomething(remind, lang)) && !readWhen(remind, now, lang) ? [ask, told(remind)] : [told(remind)];
  // "In 10 minutes remind me to call", "20分钟后提醒我看烤箱": the time stands in front.
  const later = when?.text ? inside(when.text, parts.remind, lang) : null;
  if (later) return [told(later, when, later)];
  // "In 45 min let me know", "10 dk sayaç kur": that is all of it.
  if (when?.text && call.has(fold(when.text, lang))) {
    if (when.from != null) return [{ do: "timer", ms: when.from, text: "" }];
    if (when.time) return [{ do: "note", text: when.text, when }];
  }

  const timer = inside(plain, parts.timer, lang);
  if (timer) {
    // "alarm at 7" names a time of day by a word that belongs to the shape; "timer 10" is ten minutes.
    const bare = readWhen(timer, now, lang);
    if (bare?.from) return [told(timer, bare)];
    if (when?.from) return [{ do: "timer", ms: when.from, text: "" }];
    // "10'a kadar say" only counts: the whole line has no hour in it.
    // And only the whole line says that it is to wake somebody: "báo thức lúc 7 giờ".
    const at = when?.time ? (bare?.time && !wakes(plain, lang) ? bare : when) : null;
    if (at) return [{ do: "note", text: bare?.text || when?.text || plain, when: at }];
    // "Alarm 7", "set an alarm for 8 tomorrow": it rings at an hour, where "timer 7" is seven minutes.
    const hour = RINGS.test(folded) ? readWhen(plain.replace(/(^|[^\d.,:])(?=\d{1,2}(?![\d:]|[.,]\d))/, "$1@"), now, lang) : null;
    if (hour?.time) return [{ do: "note", text: hour.text || plain, when: hour }];
    // "Timer 3 days", "3 günlük sayaç kur": by themselves days are no time.
    const long = lengthOf(timer, lang);
    if (long) return [{ do: "timer", ms: long, text: "" }];
    if (/^\d{1,3}$/.test(timer)) return [{ do: "timer", ms: Number(timer) * 60_000, text: "" }];
  }
  const work = isWork(line, lang);
  const note = inside(plain, parts.note, lang);
  // "Note: write to Sam" says itself what it is; "add a test to this function" is for the agent.
  if (note && /^[^:：]{1,20}[:：]/.test(plain)) return [told(note)];
  if (note && !work) return isForText(note, lang, ADDS.test(folded)) || (asksSomething(note, lang) && !when) ? [ask, told(note)] : [told(note)];

  const size = dense(lang) ? Math.ceil(plain.length / 2) : plain.split(" ").length;
  // "Rain at 3", with a time of day, is something to be told of, unless it is asked.
  if (size <= SHORT && !(when?.time && !/[?？]$/.test(line))) {
    const date = when?.date ?? null;
    const left = when ? fold(when.text, lang) : folded;
    const few = (rest: string | null): rest is string => rest != null && !/[,;，、]/.test(rest) && (dense(lang) ? rest.length <= 2 * BESIDES : rest.split(/\s+/).filter(Boolean).length <= BESIDES);
    const sky = weather.filter((word) => isMarked(line, word, lang)).map((word) => besides(left, word, lang)).filter(few);
    // "Will it rain", but "how does rain form" wants to know something.
    if (sky.some((rest) => isBare(rest, lang))) return [{ do: "weather", date }];
    if (sky.length && !work) return [ask, { do: "weather", date }];
    /** Nothing or a day: "what's on", "what's on Friday", "was steht am Freitag an". */
    const bare = (rest: string | null) => rest === "" || (rest != null && readWhen(rest, now, lang)?.text === "");
    const about = day.map(({ phrase, alone }) => ({ alone, rest: besides(left, phrase, lang), whole: besides(folded, phrase, lang) }))
      .filter(({ alone, rest, whole }) => (alone ? rest === "" || bare(whole) : rest != null));
    // "Plan my day" is for the agent, and the notes go along with it (`dayAlong` in src/talk/main.ts).
    if (about.length) return about.some(({ alone, rest }) => alone || (few(rest) && isBare(rest, lang))) ? [{ do: "day", date }] : [ask, { do: "day", date }];
  }

  const open = inside(plain, parts.open, lang);
  if (open && !work && !asksSomething(line, lang)) {
    if (ADDRESS.test(open)) return site(open);
    const words = open.split(" ");
    if (words.length > NAME) return null;
    // "Start with the introduction", "start over": hardly a program, unless it is written like one ("To Do").
    const doubt = !dense(lang) && !/^\p{Lu}/u.test(open) && noName.includes(fold(words[0], lang));
    return doubt ? [ask, { do: "open", name: open }] : [{ do: "open", name: open }];
  }
  return null;
}

/** How long `text` says, if it says that and nothing else: "10 minutes", "an hour", "in 10 minutes", "10 dakika sonra". */
function howLong(text: string, now: Date, lang: Lang): number | null {
  const [length] = lengthsIn(text, lang);
  if (length && !length.from && length.to === text.length && length.ms > 0) return length.ms;
  const when = readWhen(text, now, lang);
  return when && !when.text ? when.from : null;
}

/** Names have three words at most, and letters. */
const NAMES = /^\p{L}[\p{L}\p{M}'’.-]*(?: \p{L}[\p{L}\p{M}'’.-]*){0,2}$/u;
/** Written like one: "Ada", "Ana de Armas". */
const CAPITALS = /^\p{Lu}\p{Ll}[^ ]*(?: \p{L}[^ ]*)?(?: \p{Lu}[^ ]*)?$/u;
/** "5 May 1990", "5 de mayo de 1990", "1990年5月5日": the year is nobody's business. */
const YEAR = /(?:,|\s+del?)?\s*(?:19|20)\d\d\s*(?:年|년|года|року|г\.?)?/u;

/**
 * "Call me Taha", "my birthday is 5 May". A wrong name is worse than a question to the agent: one that is
 * doubtful stands behind it, and what can be none ("call me a taxi", "my name is on the list") is not offered.
 */
function aboutMe(plain: string, line: string, now: Date, lang: Lang): { wish: Wish; doubt: boolean } | "asked" | null {
  const { parts } = shapesOf(lang);
  if (/[?？]\s*$/.test(line)) return null;
  const sure = inside(plain, parts.name, lang);
  const name = (sure ?? inside(plain, parts.maybe, lang))?.replace(/["“”„«»「」]/g, "").trim();
  const like = name && NAMES.test(name) ? likeName(name, plain, sure != null, now, lang) : "none";
  if (name && like !== "none") return { wish: { do: "me", what: "name", value: name }, doubt: like === "doubt" };
  const day = inside(plain, parts.birthday, lang)?.replace(YEAR, " ").replace(/\s+/g, " ").trim();
  const when = day ? readWhen(day, now, lang) : null;
  if (!day || !when || when.text || when.time || when.from != null || when.repeat) return null;
  // "Next week" is no birthday: one is the same day whenever it is told, or today or tomorrow.
  const later = readWhen(day, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 100), lang);
  const near = [0, 1].some((days) => new Date(when.date + "T00:00").getTime() === new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).getTime());
  return near || later?.date.slice(5) === when.date.slice(5) ? { wish: { do: "me", what: "birthday", value: when.date.slice(5) }, doubt: false } : "asked";
}

/** "Your name is Boncuk", "sana Pamuk diyeceğim", "forget your name"; null: none of it. */
function aboutIt(plain: string, now: Date, lang: Lang): Wish[] | null {
  const { parts, uncalled, notCalled } = shapesOf(lang);
  // "Can I call you Boncuk?" wants nothing else.
  const line = plain.replace(/[\s?？]+$/u, "");
  const folded = fold(line, lang);
  if (uncalled.has(folded)) return [{ do: "called", name: "" }];
  const name = inside(line, parts.called, lang)?.replace(/["“”„«»「」]/g, "").trim();
  if (!name || !NAMES.test(name) || Array.from(name).length > LONGEST_NAME) return null;
  const said = fold(name, lang);
  const loose = dense(lang) || lang === "ko";
  if (loose ? notCalled.some((word) => said.startsWith(word)) : said.split(/[ -]/).some((word) => notCalled.includes(word))) return null;
  const like = likeName(name, line, true, now, lang);
  const wish: Wish = { do: "called", name: asName(name) };
  return like === "none" ? null : like === "doubt" ? [{ do: "ask", text: plain }, wish] : [wish];
}

/** Whether `name` can be one, said in `line`; `sure`: by words that are said for nothing else. */
function likeName(name: string, line: string, sure: boolean, now: Date, lang: Lang): "name" | "doubt" | "none" {
  const { noName } = shapesOf(lang);
  const folded = fold(name, lang);
  const loose = dense(lang) || lang === "ko";
  // Typed like a name, in a line that isn't all "Like This": "my name is An". German writes every noun so.
  if (sure && lang !== "de" && CAPITALS.test(name) && line.split(" ").some((word) => /^\p{Ll}/u.test(word) && !name.includes(word))) return "name";
  if (loose ? noName.some((word) => folded.startsWith(word)) : folded.split(/[ -]/).some((word) => noName.includes(word))) return "none";
  // What the reader knows as something else: "bana hava durumu de", "call me at five".
  if (readWhen(name, now, lang) || asksSomething(name, lang) || isWork(name, lang)) return "none";
  // Four signs are a name there, more are a sentence. Two small words are one only behind words for nothing else.
  if (loose && !/\p{Lu}/u.test(name)) return name.replace(/ /g, "").length <= 4 && !(lang === "ko" && name.includes(" ")) ? "name" : "doubt";
  return CAPITALS.test(name) || name.split(" ").length <= (sure ? 2 : 1) ? "name" : "doubt";
}

/** "utils.py", "main()", "max_width". */
const IN_CODE = /\p{L}\.\p{Ll}{1,4}(?!\p{L})|\(\)|[{}<>_=]/u;
/** Something for a text or a program, and none of one's own notes: "the difference between affect and effect"; `added`: "a smiley to the message". */
function isForText(note: string, lang: Lang, added: boolean): boolean {
  // "À mensagem" is to the message, "a mensagem" only the message.
  const folded = fold(lang === "pt-BR" ? note.replace(/à/gi, "ao") : note, lang);
  const { text, into } = shapesOf(lang);
  if (IN_CODE.test(note) || (added && into?.test(folded))) return true;
  if (dense(lang) || lang === "ko") return text.some((word) => folded.includes(word));
  return folded.split(/[^\p{L}\p{N}]+/u).some((word) => text.some((of) => besides(word, of, lang, INTO_BENDS[lang] ?? BENDS[lang]) === ""));
}

/** What everybody has a program for, by its plainest word, if `name` says nothing else: "maillerimi", "postamı" are the "mail". */
export function thingOf(name: string, lang: Lang): string | null {
  const folded = fold(name, lang);
  return shapesOf(lang).things.find(({ word }) => besides(folded, word, lang) === "")?.thing ?? null;
}

/** "24 hours in Paris", "24時間営業": a day or more at the beginning, and no word that says "in" so long. "1 gün 11 saat sonra" may end at midnight. */
const isTitle = ({ from, time }: When, line: string) =>
  (from != null ? from >= 86_400_000 : time === "00:00") && /^\d+\s*(?:\p{L}{2,}|h(?!\p{L}))/iu.test(line)
  && !/^(?:\d+\s*\p{L}+[\s,]*(?:\p{L}{1,3}\s+(?=\d))?)+?(?:[後后후뒤]|(?:sonra|içinde|later|from now|später|después|más tarde|dopo|più tardi|depois|mais tarde|plus tard|nữa|sau|lagi|później|спустя|потому|потім)(?!\p{L}))/iu.test(line);

/** What a time in `line` makes of it. */
function byTime(raw: string, line: string, now: Date, lang: Lang): Wish[] {
  const when = readWhen(unasked(line), now, lang);
  if (!when) return [];
  // A day and nothing else: what is on it.
  if (!when.text && when.from == null && !when.time && !when.repeat) return [{ do: "day", date: when.date }];
  const wish: Wish = when.from != null ? { do: "timer", ms: when.from, text: when.text } : { do: "note", text: when.text, when };
  // A question, something told, or work for the head: the time in it is a part of it.
  const thinks = asksSomething(line, lang) || isTold(line, lang) || isTitle(when, line) || (isWork(line, lang) && !isForOneself(line, when.text, lang));
  return when.text && thinks ? [{ do: "ask", text: raw }, wish] : [wish];
}
