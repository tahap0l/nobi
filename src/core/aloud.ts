// What is asked for out loud: how it is read, and what of it is done for a voice (by src/talk/aloud.ts).
//
// A voice may as well come out of a video. What another word takes back is done at once; what leads out of here lies
// ready as a button. And what an agent asks for, Nobi's watch, messages to agents and the settings are not to be had
// here at all: there is no wish for them, and whoever says so is told that it takes a click.

import type { Lang } from "../i18n/core";
import PHRASES from "./own-phrases.json";
import { fold } from "./when";
import { plainWish, type PlainWish } from "./wish";

/**
 * What the computer does by itself, as one types it to the mascot in English. The voice is told to hand a wish on in
 * these lines, and whoever answers for it to say them: the reader of the line understands each of them, whatever
 * language is spoken.
 */
export const LINES = [
  "timer 10 minutes tea", "remind me tomorrow at 15:00 to call Ada", "remind me every Friday at 9:00 to water the plants", "note: the key is under the mat",
  "timers", "time", "what's on today", "what's on Friday", "weather", "weather tomorrow",
  "what's playing", "play", "pause", "next song", "previous song", "volume 40", "louder", "quieter", "mute", "brightness 60",
  "open Spotify", "12% of 340", "100 usd in try", "30 miles in km",
  "stay awake for 2 hours", "dark mode", "light mode", "take a screenshot", "lock the screen",
  "why is my computer slow", "how much space is left", "how much battery is left", "wifi name",
  "today: finish the offer", "what was I going to do today", "tell me when the download is done", "tell me when port 3000 is free",
  "be quiet", "come here", "go away", "do a trick", "open the island",
] as const;

/** What a line asks for. "timers": those that run. "time": what time it is. "click": it is nothing for a voice. */
export type Order = { do: "wish"; wish: PlainWish } | { do: "timers" } | { do: "time" } | { do: "click" };

/** What of own-phrases.json is not to be had in a talk. */
const CLICKS = ["stop", "stopAll", "deny", "allow", "pause", "resume", "write"] as const;

/** Whether it is done as soon as it is said. If not, it lies ready as a button. */
export function atOnce(wish: PlainWish): boolean {
  switch (wish.do) {
    // What it is called is a setting, and nothing heard wrongly is to change one. And what was said to an agent is for the
    // user to read: whoever speaks here hears of it no more than that there is a button.
    case "site": case "search": case "called": case "past": return false;
    // The bubble has to be gone for that, and with it the talk.
    case "deed": return wish.deed !== "shot";
    case "own": return wish.what !== "settings";
    default: return true;
  }
}

/** What only tells something. */
export const reads = (wish: PlainWish): boolean => ["sum", "day", "weather", "song", "computer"].includes(wish.do) || readsNotes(wish);
/** And that out of the user's own notes. */
export const readsNotes = (wish: PlainWish): boolean => wish.do === "day" || (wish.do === "one" && wish.said.is === "asked");

/** The little words around a wish that one says and doesn't type. */
const LITTLE: Partial<Record<Lang, RegExp>> = {
  en: /(^|\s)(?:please|just|now|hey|okay|ok|a bit|a little|for me|can you|could you|would you|will you)(?=[\s,?]|$),?/giu,
  tr: /(^|\s)(?:lütfen|hadi|haydi|şimdi|hemen|biraz|azıcık|bir|bi|şu|benim için|bana)(?=[\s,?]|$),?/giu,
};
/** "Zamanlayıcı kurar mısın": without the "would you", it ends as one types it. */
const WOULD_YOU = /([aeıiuü]?r)\s+m[ıiuü]s[ıiuü]n(?:[ıiuü]z)?$/iu;

/** `said` as it is, and as somebody would have typed it. */
function typed(said: string, lang: Lang): string[] {
  const plain = said.replace(/\s+/g, " ").trim().replace(/[.!…。！]+$/u, "");
  const less = LITTLE[lang] ? plain.replace(LITTLE[lang], "$1").replace(/\s+/g, " ").trim() : plain;
  const all = [plain, less];
  if (lang === "tr") {
    for (const line of [plain, less].map((line) => line.replace(/\?+$/, "").trim())) {
      const asks = WOULD_YOU.exec(line);
      // "kurar" is "kur", "başlar" is "başla".
      if (asks) all.push(line.slice(0, asks.index), line.slice(0, asks.index) + asks[1].slice(0, -1));
    }
  }
  return [...new Set(all)].filter(Boolean);
}

/** What `said` asks for in one of these languages, as far as that is plain; null: it is for somebody who can think. */
export function orderIn(said: string, now: Date, ...langs: Lang[]): Order | null {
  for (const lang of langs) {
    for (const line of typed(said, lang)) {
      if (/^(?:the |my )?timers?$/i.test(line)) return { do: "timers" };
      if (/^(?:the )?time$/i.test(line)) return { do: "time" };
      const wish = plainWish(line, now, lang);
      if (wish) return { do: "wish", wish };
    }
  }
  const clicks = (lang: Lang) => CLICKS.some((what) => PHRASES[lang][what].some((phrase) => typed(said, lang).some((line) => fold(phrase, lang) === fold(line, lang))));
  return langs.some(clicks) || clicks("en") ? { do: "click" } : null;
}
