// What a new version brings, said once on the island after an update: a few lines, not the
// changelog. Each line is about the version it came with, and is shown to whoever comes from
// an older one. The next 4.x gets its own, or none, and then nothing is shown.

import type { MascotTheme } from "./mascot-theme";
import type { MsgKey } from "../i18n/island";

/** The newest version with something to say. */
export const NEWS_OF = "4.6.5";

/** Drawn above the lines of the version that brought them. */
export const NEWCOMERS: readonly MascotTheme[] = ["robot", "ghost", "astronaut", "lantern", "nazar", "cactus", "mushroom", "cloud"];
const THEY_CAME_WITH = "4.6.0";

export interface NewsLine {
  /** The version that brought it. */
  of: string;
  /** What it is, and a sentence about it. */
  title: MsgKey;
  text: MsgKey;
  /** What it does is the user's to choose, there and then. */
  asks?: "over";
  /** In a Wayland session it is something else, or nothing at all. */
  wayland?: MsgKey | null;
}

export const NEWS: readonly NewsLine[] = [
  { of: "4.6.0", title: "news.talk", text: "news.talkText" },
  { of: "4.6.0", title: "news.day", text: "news.dayText" },
  { of: "4.6.0", title: "news.cards", text: "news.cardsText" },
  { of: "4.6.5", title: "news.place", text: "news.placeText", wayland: "news.placeMenu" },
  { of: "4.6.5", title: "news.tabs", text: "news.tabsText", asks: "over", wayland: null },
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

/** What `version` has to say to an island that has seen the news of `seen`: the newest first of all, then what fits. */
export function newsFor(version: string, seen: string | null, wayland = false): NewsLine[] {
  // Another 4.x brings its own.
  if (parts(version)[0] !== parts(NEWS_OF)[0] || parts(version)[1] !== parts(NEWS_OF)[1]) return [];
  const told = wayland ? NEWS.filter((line) => line.wayland !== null).map((line) => ({ ...line, text: line.wayland ?? line.text })) : NEWS;
  const fresh = told.filter((line) => compared(line.of, seen ?? "0") > 0 && compared(line.of, version) <= 0);
  const newest = fresh.filter((line) => line.of === fresh[fresh.length - 1]?.of);
  const older = fresh.filter((line) => !newest.includes(line)).slice(0, Math.max(0, MOST - newest.length));
  return [...older, ...newest];
}

/** Whether `version` has news that this island hasn't shown. */
export const newsDue = (version: string, seen: string | null): boolean => newsFor(version, seen).length > 0;

/** Whether the mascots that came with it are news as well. */
export const meetsNewcomers = (lines: readonly NewsLine[]): boolean => lines.some((line) => line.of === THEY_CAME_WITH);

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
