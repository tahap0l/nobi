// What a new version brings, said once on the island after an update: a few lines, not the
// changelog. They are about one version. The next one gets its own, or none, and then
// nothing is shown.

import type { MascotTheme } from "./mascot-theme";
import type { MsgKey } from "../i18n/island";

/** The version the lines are about, without its last number: 4.6.1 has nothing new to say. */
export const NEWS_OF = "4.6";

/** Drawn above the lines. */
export const NEWCOMERS: readonly MascotTheme[] = ["robot", "ghost", "astronaut", "lantern", "nazar", "cactus", "mushroom", "cloud"];

export interface NewsLine {
  /** What it is, and a sentence about it. */
  title: MsgKey;
  text: MsgKey;
}

export const NEWS: readonly NewsLine[] = [
  { title: "news.cards", text: "news.cardsText" },
  { title: "news.answers", text: "news.answersText" },
  { title: "news.kept", text: "news.keptText" },
];

const SEEN_KEY = "nobi.newsSeen";

/** Whether `version` has news that this island hasn't shown. */
export function newsDue(version: string, seen: string | null): boolean {
  return seen !== NEWS_OF && version.split(".").slice(0, 2).join(".") === NEWS_OF;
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
