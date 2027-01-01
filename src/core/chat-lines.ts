// What the mascot has to say in small talk, and which of it fits just now. The words themselves are written for
// each language on their own (src/i18n/chat/<lang>.json): a joke isn't translated, and "eline sağlık" has an answer
// of its own. A file has them by who says them, and by what they answer:
//
//   { "all": { "how": ["Fine. You?"], "how@night": ["…"] }, "dry": { … }, "owl": { … } }
//
// `all` is everybody's; then come the six ways to talk (`Family`), and the characters. "@" says when a line fits:
// an hour, a mood, something that was said before. A line with a slot ("{song}") is there only while there is
// something to put into it: nothing is ever made up. What a language hasn't got yet for a character is said in
// that language's own `all`, never in English.

import type { Mood } from "../baykus/temper";
import type { Lang } from "../i18n/core";
import { learnWords } from "./chat-words";
import type { MascotTheme } from "./mascot-theme";

/** The six ways to talk. Which character has which stands in character.ts. */
export const FAMILIES = ["dry", "warm", "vain", "plain", "shy", "bright"] as const;
export type Family = (typeof FAMILIES)[number];

/** When a line fits. Hours, moods, and what came before. */
export const WHENS = ["morning", "day", "evening", "night", "sleepy", "playful", "bored", "fond", "shaken", "first", "again", "was-tired", "was-sad"] as const;
export type When = (typeof WHENS)[number];

interface Pool {
  /** Everybody has at least so many of these lines, so that nobody hears the same again soon. */
  least: number;
  /** What may stand in them. */
  slots?: string;
  /** So long at most; 140 where nothing is said. */
  most?: number;
}

const a = (least: number, slots?: string, most?: number): Pool => ({ least, slots, most });

/** Everything it may be answering, or saying of its own accord. */
export const POOLS = {
  // What somebody says to it.
  hi: a(6, "name"), bye: a(5, "name"), night: a(5, "name"), back: a(4, "name"), wishes: a(3),
  how: a(6), doing: a(5), who: a(3), can: a(3), real: a(2, "", 260), knowme: a(3), knowname: a(3, "name"),
  love: a(5), loveme: a(4), miss: a(3), friend: a(3), marry: a(3), praise: a(5), thanks: a(6), enjoy: a(3), sorry: a(4), insult: a(5), laugh: a(4),
  bored: a(5), tired: a(5), late: a(4), hungry: a(4), drink: a(4), ill: a(3), sad: a(5), more: a(5), lonely: a(3), angry: a(4), glad: a(5), busy: a(5), rest: a(4),
  monday: a(3), friday: a(3), luck: a(4),
  joke: a(10, "", 200), tell: a(8, "", 220), sing: a(3), secret: a(3), age: a(3), home: a(3), eat: a(3), fav: a(3), afraid: a(3), sleeps: a(3), boredq: a(3),
  there: a(4), time: a(4, "time"), date: a(3, "date"), shush: a(3), less: a(3), talkative: a(3), ok: a(3),
  // Something it can't take for small talk, and something for the head while nobody is connected.
  listen: a(6), needs: a(5),
  // It asks back, and what it says to the answer.
  "ask.how": a(5, "", 60), "ask.day": a(3, "", 70), "ask.what": a(4, "", 70), good: a(5), okay: a(5), bad: a(4), work: a(4), wellyes: a(3), wellno: a(3),
  // Games.
  "game.which": a(3), "coin.ask": a(3), coin: a(3, "side"), "coin.won": a(3, "side"), "coin.lost": a(3, "side"), dice: a(4, "n"),
  "rps.ask": a(3), "rps.won": a(3, "mine yours"), "rps.lost": a(3, "mine yours"), "rps.draw": a(3, "mine"),
  "number.ask": a(3), "number.lower": a(3), "number.higher": a(3), "number.right": a(3, "n"), "game.over": a(2),
  // What is so just now: said after an answer, or as one ("what's going on", "what are you doing").
  "fact.works": a(3, "session"), "fact.many": a(3, "n"), "fact.done": a(3, "session"), "fact.dones": a(3, "sessions"), "fact.failed": a(3, "session"),
  "fact.waits": a(3, "session time"), "fact.calm": a(4), "fact.long": a(3, "time"), "fact.decided": a(2, "asked allowed denied"), "fact.song": a(3, "song"),
  "fact.timer": a(2, "timer left"), "fact.timers": a(2, "left"), "fact.next": a(3, "what when"),
  "fact.rain": a(3), "fact.snow": a(2), "fact.hot": a(2, "degrees"), "fact.cold": a(2, "degrees"), "fact.clear": a(2),
  "fact.hat": a(2, "n"), "fact.thrown": a(3), "fact.stroked": a(3), "fact.quiet": a(3),
  // A day of theirs (occasion.ts): they have mentioned it, it is there, it is over, and how it was; or it is off.
  "day.told": a(4), "day.luck": a(4), "day.trip": a(3), "day.birthday": a(3), "day.party": a(3), "day.move": a(3), "day.went": a(3, "", 60),
  "went.good": a(3), "went.okay": a(3), "went.bad": a(3), "day.off": a(3),
  // It is given a name of its own (called.ts), and gives it back.
  "called.new": a(4, "mine"), "called.off": a(3),
  // Without a bubble, two or three words beside it, when it is touched.
  "touch.stroke": a(6, "", 34), "touch.tickle": a(3, "", 34), "touch.poke": a(5, "", 34), "touch.lift": a(4, "", 34), "touch.setdown": a(4, "", 34),
  "touch.throw": a(4, "", 34), "touch.catch": a(3, "", 34), "touch.shake": a(3, "", 34),
  // Of its own accord.
  "self.hello": a(4, "", 90), "self.back": a(4, "", 90), "self.calm": a(3, "", 90), "self.done": a(3, "session", 110), "self.midnight": a(3, "", 90), "self.friday": a(3, "", 90),
  "self.hat": a(3, "", 90), "self.woke": a(3, "", 90),
  // Over the empty bubble, over the empty island, and once when it is chosen.
  welcome: a(3, "", 44), head: a(3, "", 34), intro: a(2, "", 170),
  // What it did a moment ago: `did.stretch`. Those everybody does stand in `all`, a character's own with the character.
  did: a(0, "", 150),
} as const satisfies Record<string, Pool>;
export type PoolName = keyof typeof POOLS;

/** The words of the games, as the user may type them and as they are said. */
export const WORDS = ["heads", "tails", "rock", "paper", "scissors"] as const;
export type Word = (typeof WORDS)[number];

/** Who says it → what it answers, with its "@" → the lines. `words`: those of the games; `crisis`: the one text for that. */
export interface Lines {
  words: Record<Word, string>;
  crisis: string[];
  all: Record<string, string[]>;
  [who: string]: Record<string, string[]> | Record<Word, string> | string[];
}

/** What is so just now, as far as a line may go by it. */
export interface Now {
  hour: number;
  mood: Mood;
  /** The first word of the day; the same was asked in this talk already; what was said before in it. */
  first?: boolean;
  again?: boolean;
  was?: "tired" | "sad";
}

const HOURS: readonly [until: number, when: When][] = [[5, "night"], [12, "morning"], [18, "day"], [23, "evening"], [24, "night"]];
export const partOfDay = (hour: number): When => HOURS.find(([until]) => hour < until)![1];

const MOODS: Partial<Record<Mood, When>> = {
  sleepy: "sleepy", tired: "sleepy", playful: "playful", curious: "playful", bored: "bored", fond: "fond", shaken: "shaken", sulky: "shaken",
};

/** Every "@" that holds now. */
export function whensOf(now: Now): When[] {
  const mood = MOODS[now.mood];
  return [
    ...(now.first ? ["first" as const] : []), ...(now.again ? ["again" as const] : []),
    ...(now.was ? [`was-${now.was}` as const] : []), ...(mood ? [mood] : []), partOfDay(now.hour),
  ];
}

const SLOT = /\{(\w+)\}/g;
export const slotsIn = (line: string): string[] => Array.from(line.matchAll(SLOT), ([, name]) => name);

/** One line that may be said: its text with what stands in its slots, who says it, and how gladly. */
export interface Candidate {
  /** The line as the file has it: the same line isn't said again whatever stood in it. */
  line: string;
  weight: number;
}

/**
 * What a character's own line, one of its family's and everybody's count for beside each other, and one that fits this
 * very moment: heard often enough to know who speaks, and never so often that it says its three things in turn.
 */
const WHO = { own: 5, family: 3, all: 1 } as const;
const FITS = 3;

/** All that `theme` may say to `pool` now, with everything its slots want in `vars`. */
export function candidates(lines: Lines, theme: MascotTheme, family: Family, pool: string, now: Now, vars: Readonly<Record<string, unknown>> = {}): Candidate[] {
  const whens = whensOf(now);
  const found: Candidate[] = [];
  const add = (who: string, weight: number) => {
    const own = lines[who] as Record<string, string[]> | undefined;
    const take = (key: string, times: number) => {
      const all = (own?.[key] ?? []).filter((line) => slotsIn(line).every((slot) => vars[slot] !== undefined && vars[slot] !== ""));
      // Three lines of the owl's are not said three times as often as one.
      for (const line of all) found.push({ line, weight: (weight * times) / Math.sqrt(all.length) });
    };
    take(pool, 1);
    for (const when of whens) take(`${pool}@${when}`, FITS);
  };
  add(theme, WHO.own);
  add(family, WHO.family);
  add("all", WHO.all);
  return found;
}

export const filled = (line: string, vars: Readonly<Record<string, unknown>> = {}): string =>
  line.replace(SLOT, (all, name: string) => (vars[name] === undefined ? all : String(vars[name])));

const loaded = new Map<Lang, Promise<Lines>>();
/** The lines of a language, and what is said to it there, read once somebody has something to say. */
export function linesOf(lang: Lang): Promise<Lines> {
  let lines = loaded.get(lang);
  if (!lines) {
    lines = Promise.all([import(`../i18n/chat/${lang}.json`) as Promise<{ default: Lines }>, learnWords(lang)]).then(([file]) => file.default);
    // Tried again another time: a file may not have been read for once.
    lines.catch(() => loaded.delete(lang));
    loaded.set(lang, lines);
  }
  return lines;
}
