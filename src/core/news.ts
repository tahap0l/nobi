// What a new version brings, said once on the island after an update: a few lines, not the
// changelog. Each line is about the version it came with, and is shown to whoever comes from
// an older one. The next 4.x gets its own, or none, and then nothing is shown.

import type { MascotTheme } from "./mascot-theme";
import type { MsgKey } from "../i18n/island";

/** The newest version with something to say. */
export const NEWS_OF = "4.9.1";

/** Drawn above the lines of the version that brought them, and what is said of them. */
export const NEWCOMERS: Readonly<Record<string, { who: readonly MascotTheme[]; text: MsgKey }>> = {
  "4.6.0": { who: ["robot", "ghost", "astronaut", "lantern", "nazar", "cactus", "mushroom", "cloud"], text: "news.mascots" },
  "4.7.0": { who: ["tea", "stag", "paperboat", "stork", "goldfish", "tortoise", "squirrel", "phoenix"], text: "news.cast" },
  "4.9.0": { who: ["hedgehog", "seal", "bee", "lokum", "balloon", "simit"], text: "news.six" },
};

export interface NewsLine {
  /** The version that brought it. */
  of: string;
  /** What it is, and a sentence about it. */
  title: MsgKey;
  text: MsgKey;
  /** What it does is the user's to choose, there and then, or a press away. */
  asks?: "over" | "mind";
  /** In a Wayland session it is something else, or nothing at all. */
  wayland?: MsgKey | null;
  /** Only for whoever could give Nobi spoken commands until now. */
  voice?: true;
}

export const NEWS: readonly NewsLine[] = [
  { of: "4.6.0", title: "news.talk", text: "news.talkText" },
  { of: "4.6.0", title: "news.day", text: "news.dayText" },
  { of: "4.6.0", title: "news.cards", text: "news.cardsText" },
  { of: "4.6.4", title: "news.place", text: "news.placeText", wayland: "news.placeMenu" },
  { of: "4.6.4", title: "news.tabs", text: "news.tabsText", asks: "over", wayland: null },
  { of: "4.6.5", title: "news.start", text: "news.startText", wayland: "news.startOpen" },
  { of: "4.6.5", title: "news.voice", text: "news.voiceText", voice: true },
  { of: "4.6.5", title: "news.left", text: "news.leftText" },
  { of: "4.6.5", title: "news.scripts", text: "news.scriptsText" },
  { of: "4.7.0", title: "news.chat", text: "news.chatText" },
  { of: "4.7.0", title: "news.proof", text: "news.proofText" },
  { of: "4.7.0", title: "news.race", text: "news.raceText" },
  { of: "4.8.0", title: "news.mind", text: "news.mindText", asks: "mind" },
  { of: "4.8.0", title: "news.about", text: "news.aboutText" },
  { of: "4.9.0", title: "news.round", text: "news.roundText" },
  { of: "4.9.0", title: "news.letter", text: "news.letterText" },
  { of: "4.9.0", title: "news.friday", text: "news.fridayText" },
  { of: "4.9.1", title: "news.finish", text: "news.finishText" },
  { of: "4.9.1", title: "news.later", text: "news.laterText" },
  { of: "4.9.1", title: "news.phone", text: "news.phoneText" },
];
/** So many beside each other can be read. */
const MOST = 3;

const SEEN_KEY = "nobi.newsSeen";

const parts = (version: string) => version.split(".").map((part) => Number.parseInt(part, 10) || 0);

/** Below 0: `a` is older than `b`. "4.6" is 4.6.0. */
function compared(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const by = (x[i] ?? 0) - (y[i] ?? 0);
    if (by) return by;
  }
  return 0;
}

/**
 * What `version` has to say to an island that has seen the news of `seen`: the newest first of all, with room for one line
 * of what came before. `voice`: the spoken commands that went with 4.6.5 were in use here.
 */
export function newsFor(version: string, seen: string | null, wayland = false, voice = false): NewsLine[] {
  // One after that brings its own.
  if (parts(version)[0] !== parts(NEWS_OF)[0] || parts(version)[1] > parts(NEWS_OF)[1]) return [];
  const told = wayland ? NEWS.filter((line) => line.wayland !== null).map((line) => ({ ...line, text: line.wayland ?? line.text })) : NEWS;
  const fresh = told.filter((line) => (voice || !line.voice) && compared(line.of, seen ?? "0") > 0 && compared(line.of, version) <= 0);
  const older = fresh.filter((line) => line.of !== fresh[fresh.length - 1]?.of);
  const newest = fresh.slice(older.length, fresh.length).slice(0, older.length ? MOST - 1 : MOST);
  return [...older.slice(0, MOST - newest.length), ...newest];
}

/** Whether `version` has news that this island hasn't shown. */
export const newsDue = (version: string, seen: string | null): boolean => newsFor(version, seen).length > 0;

/** The mascots that are news as well: those of the newest version that `lines` are about and that brought some. */
export function newcomersOf(lines: readonly NewsLine[]): (typeof NEWCOMERS)[string] | null {
  const of = lines.map((line) => line.of).filter((version) => version in NEWCOMERS).sort(compared).pop();
  return of ? NEWCOMERS[of] : null;
}

export function seenNews(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    // Storage is off, and nothing could be marked as seen: better never than at every start.
    return NEWS_OF;
  }
}

export function markNewsSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, NEWS_OF);
  } catch {
    /* as above */
  }
}
