// What people say to the mascot that is no wish and no question for the head: hello, how are you, I'm bored, I
// love you, tell me a joke. A file for each language (src/i18n/hears/<lang>.json), for `chat.ts`, which says how the
// words are read.
//
// A phrase stands for the whole line, with nothing beside it but the words in `beside` ("ya", "so", "today").
// "…" is any one word or more; "~" at the end of a word is any ending: "yorgun~" is yorgun, yorgunum, yorgunuz.
// `feels` are words that say how somebody is wherever they stand in a short line that isn't a question.
//
// A phrase belongs to one of them only, and is no wish of `wish-words.ts` or `own-phrases.json`, but for good
// morning, which gets an answer and the day (tests/chat-words.test.mjs).

import type { Lang } from "../i18n/core";
import type { DayWords } from "./occasion";
import ENGLISH from "../i18n/hears/en.json";

export const INTENTS = [
  "hi", "bye", "night", "back", "wishes", "how", "doing", "who", "can", "real", "knowme", "knowname",
  "love", "loveme", "miss", "friend", "marry", "praise", "thanks", "enjoy", "sorry", "insult", "laugh",
  "bored", "tired", "late", "hungry", "drink", "ill", "sad", "lonely", "angry", "glad", "busy", "rest", "monday", "friday", "luck",
  "joke", "tell", "play", "coin", "dice", "rps", "number", "sing", "secret", "age", "home", "eat", "fav", "afraid", "sleeps", "boredq",
  "there", "time", "date", "news", "long", "decided", "less", "talkative", "again", "yes", "no", "ok",
] as const;
export type Intent = (typeof INTENTS)[number];

/** Those that a word alone may stand for, in a line that says more. */
export const FEELS = ["bored", "tired", "hungry", "ill", "sad", "lonely", "angry", "glad"] as const;
export type Feel = (typeof FEELS)[number];

export type ChatWords = Record<Intent, string> & {
  /** Said beside any of them, and changes nothing. */
  beside: string;
  /** Says that it isn't so: "I'm not tired". */
  not: string;
  /** Says that it is about themselves, where the words of `feels` don't: "a happy ending" is nobody's mood. Empty: they do. */
  mine: string;
  feels: Record<Feel, string>;
  /** What is said to "and you?". */
  good: string;
  okay: string;
  bad: string;
  /** Somebody who doesn't want to live, or wants to hurt themselves: wherever it stands, in a line of any length. `alone`: only as the whole line. */
  crisis: string;
  crisisAlone: string;
  /** What sounds like it and isn't: "bu hata beni öldürecek". */
  figure: string;
  /**
   * Where nothing but its marks tells it from an everyday word, and they were typed. `crisisTyped` is meant then, and wherever
   * it stands: "tự vẫn"; `crisisUnlike` isn't: "từ từ" (slowly) beside "tự tử". Without its marks such a word is in `crisis`
   * or it isn't.
   */
  crisisTyped?: string;
  crisisUnlike?: string;
  /** A day of theirs, mentioned in passing (occasion.ts). */
  days: DayWords;
};

/** English is typed in every language: it is always there. The others come with the lines of their language (chat-lines.ts). */
const known = new Map<Lang, ChatWords>([["en", ENGLISH]]);

/** What people say in `lang`; undefined until somebody has asked for it (`learnWords`). */
export const wordsIn = (lang: Lang): ChatWords | undefined => known.get(lang);

export async function learnWords(lang: Lang): Promise<void> {
  if (known.has(lang)) return;
  known.set(lang, ((await import(`../i18n/hears/${lang}.json`)) as { default: ChatWords }).default);
}
