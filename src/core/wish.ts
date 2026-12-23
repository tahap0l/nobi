// What a line typed to the mascot asks for. What can be told without a doubt is done here, on
// the computer and at once: a sum, a reminder, a timer, the music, the weather, a program to
// open. The rest is a question for the user's own agent program (src/talk/). Whatever is
// understood is shown before Enter does it, with the other ways to take the line below it.

import type { Lang } from "../i18n/core";
import { workOut, type Worked } from "./sum";
import { dense, fold, readWhen, type When } from "./when";
import { WISH_WORDS, type WishWords } from "./wish-words";

/** What the player and the computer are told in a word. */
const PLAYER_DEEDS = ["play", "pause", "next", "previous"] as const;
export const DEEDS = [
  ...PLAYER_DEEDS, "louder", "quieter", "mute", "micOff", "lock", "shot", "awake", "dark", "light",
] as const;
export type Deed = (typeof DEEDS)[number];
export type PlayerDeed = (typeof PLAYER_DEEDS)[number];
export const forPlayer = (deed: Deed): deed is PlayerDeed => (PLAYER_DEEDS as readonly string[]).includes(deed);

export type Wish =
  | { do: "sum"; worked: Worked }
  /** So long from now, to the second. */
  | { do: "timer"; ms: number; text: string }
  | { do: "note"; text: string; when: When | null }
  /** What the day (YYYY-MM-DD; null: today) has in store. */
  | { do: "day"; date: string | null }
  | { do: "weather"; date: string | null }
  | { do: "song" }
  /** `ms`: awake for so long. */
  | { do: "deed"; deed: Deed; ms?: number }
  /** To so many percent. */
  | { do: "level"; of: "volume" | "brightness"; to: number }
  | { do: "look"; text: string }
  | { do: "site"; url: string }
  | { do: "open"; name: string }
  | { do: "ask"; text: string }
  | { do: "search"; text: string };

const SIGNS = /[\s.!…。！]+$/u;
/** A line this long isn't "the weather" any more. */
const SHORT = 7;

interface Shape {
  before: string;
  after: string;
}
interface Shapes {
  whole: Map<string, keyof WishWords>;
  parts: Record<"open" | "remind" | "timer" | "note" | "volume" | "brightness", Shape[]>;
  asks: Record<"weather" | "day", string[]>;
}
const shapes = new Map<Lang, Shapes>();

function shapesOf(lang: Lang): Shapes {
  const known = shapes.get(lang);
  if (known) return known;
  const words = WISH_WORDS[lang];
  const f = (text: string) => fold(text, lang);
  const whole = new Map<string, keyof WishWords>();
  for (const name of [...DEEDS, "song", "look"] as const) for (const phrase of words[name].split("|")) whole.set(f(phrase), name);
  const parts = (name: keyof Shapes["parts"]) =>
    words[name].split("|").map((p) => {
      const [before, after = ""] = f(p).split("…");
      return { before, after };
      // The longest first: "remind me to …" before "remind me …".
    }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length);
  const made: Shapes = {
    whole,
    parts: { open: parts("open"), remind: parts("remind"), timer: parts("timer"), note: parts("note"), volume: parts("volume"), brightness: parts("brightness") },
    asks: { weather: words.weather.split("|").map(f), day: words.day.split("|").map(f) },
  };
  shapes.set(lang, made);
  return made;
}

/** What stands in the place of "…", as it was typed; null when the line isn't of that shape. */
function inside(line: string, folded: string, all: Shape[], lang: Lang): string | null {
  const loose = dense(lang) || lang === "ko";
  for (const { before, after } of all) {
    const [a, b] = [before.trimEnd(), after.trimStart()];
    if (!folded.startsWith(a) || !folded.endsWith(b) || folded.length <= a.length + b.length) continue;
    const middle = line.slice(a.length, line.length - b.length);
    // "openly" doesn't open anything: a word ends where the rest begins. "'i aç" sticks to it.
    if (a && !loose && /[\p{L}\p{N}]$/u.test(a) && /^[\p{L}\p{N}]/u.test(middle)) continue;
    if (b && !loose && /^[\p{L}\p{N}]/u.test(b) && /[\p{L}\p{N}]$/u.test(middle)) continue;
    if (middle.trim()) return middle.trim();
  }
  return null;
}

const ADDRESS = /^(?:https?:\/\/)?(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/iu;
/** Not a site: a file's ending. */
const FILE = /\.(?:txt|md|pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|zip|csv|json|js|ts|py|rs|html?|css|exe|dmg|sh|log)$/i;

/** Everything `line` may ask for, what it most likely means first. Never empty for a line with something in it. */
export function understand(raw: string, now: Date, lang: Lang): Wish[] {
  const line = raw.replace(/\s+/g, " ").trim().replace(SIGNS, "");
  if (!line) return [];
  const asks = /[?？]$/.test(line);
  const plain = line.replace(/[?？]+$/, "").trim();
  const folded = fold(plain, lang);
  const { parts, asks: about } = shapesOf(lang);
  const out: Wish[] = [];
  const rest: Wish[] = [{ do: "ask", text: raw.trim() }, { do: "note", text: line, when: null }, { do: "search", text: line }];
  const with_ = (...first: Wish[]) => {
    out.push(...first);
    // The other ways to take it, each once.
    for (const w of rest) if (!out.some((o) => o.do === w.do)) out.push(w);
    return out;
  };

  const worked = workOut(line, lang);
  if (worked) return with_({ do: "sum", worked });
  if (ADDRESS.test(plain) && !(FILE.test(plain) && !/^https?:/i.test(plain))) return with_({ do: "site", url: /^https?:/i.test(plain) ? plain : `https://${plain}` });
  // "mute" and "volume 40" are typed in every language.
  for (const by of lang === "en" ? [lang] : [lang, "en" as const]) {
    const { whole, parts } = shapesOf(by);
    const line = fold(plain, by);
    const named = whole.get(line);
    if (named === "song") return with_({ do: "song" });
    if (named === "look") return with_({ do: "look", text: raw.trim() });
    if (named) return with_({ do: "deed", deed: named as Deed });
    for (const level of ["volume", "brightness"] as const) {
      const to = /^%?\s*(\d{1,3})\s*%?$/.exec(inside(plain, line, parts[level], by) ?? "");
      if (to) return with_({ do: "level", of: level, to: Math.min(100, Number(to[1])) });
    }
    // "stay awake for two hours": the words of a deed, and how long.
    const long = readWhen(plain, now, by);
    if (long?.from && whole.get(fold(long.text, by)) === "awake") return with_({ do: "deed", deed: "awake", ms: long.from });
  }

  const told = (text: string): Wish => {
    const when = readWhen(text, now, lang);
    if (when?.from != null) return { do: "timer", ms: when.from, text: when.text };
    return { do: "note", text: when?.text || text, when };
  };
  // "remind me to call at 3", "in 10 minutes remind me to call": the time may stand outside.
  const remind = inside(plain, folded, parts.remind, lang);
  if (remind) return with_(told(remind));
  const timer = inside(plain, folded, parts.timer, lang);
  if (timer) {
    // "alarm at 7" names a time of day by a word that belongs to the shape; "timer 10" is ten minutes.
    const clock = readWhen(plain, now, lang);
    const bare = readWhen(timer, now, lang) ?? clock;
    if (bare?.from) return with_({ do: "timer", ms: bare.from, text: bare === clock ? "" : bare.text });
    if (bare?.time) return with_({ do: "note", text: bare === clock ? plain : bare.text || plain, when: bare });
    if (/^\d{1,3}$/.test(timer)) return with_({ do: "timer", ms: Number(timer) * 60_000, text: "" });
  }
  const note = inside(plain, folded, parts.note, lang);
  if (note) return with_(told(note));

  const when = readWhen(plain, now, lang);
  const size = dense(lang) ? Math.ceil(plain.length / 2) : plain.split(" ").length;
  const says = (list: string[]) =>
    list.some((word) => {
      const at = folded.indexOf(word);
      if (at < 0) return false;
      if (dense(lang) || lang === "ko") return true;
      const [a, b] = [folded[at - 1], folded[at + word.length]];
      // Turkish and its like bend a word at its end: "havası", "ajandamda".
      return !(a && /[\p{L}\p{N}]/u.test(a)) && !(b && /[\p{L}\p{N}]/u.test(b) && lang !== "tr" && lang !== "ru" && lang !== "uk" && lang !== "pl");
    });
  if (size <= SHORT && says(about.weather) && !(when?.time && !asks)) return with_({ do: "weather", date: when?.date ?? null });
  if (size <= SHORT && says(about.day) && !(when?.time && !asks)) return with_({ do: "day", date: when?.date ?? null });

  const open = inside(plain, folded, parts.open, lang);
  if (open && !asks) {
    if (ADDRESS.test(open)) return with_({ do: "site", url: /^https?:/i.test(open) ? open : `https://${open}` });
    return with_({ do: "open", name: open });
  }

  if (when) {
    if (when.from != null) return with_({ do: "timer", ms: when.from, text: when.text });
    // A day and nothing else: what is on it.
    if (!when.text) return with_(when.time ? { do: "note", text: "", when } : { do: "day", date: when.date });
    const wish: Wish = { do: "note", text: when.text, when };
    return asks ? with_({ do: "ask", text: raw.trim() }, wish) : with_(wish);
  }
  return with_();
}
