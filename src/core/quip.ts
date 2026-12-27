// One line of the mascot's own where a sentence for all of them stood: over the empty island, over the empty bubble.
// The same for the whole hour, so that a page which draws itself anew ten times a minute doesn't talk.

import { getLang, onLangChange, type Lang } from "../i18n/core";
import { familyOf } from "./character";
import { mark } from "./chat";
import { candidates, linesOf, slotsIn, type Lines } from "./chat-lines";
import type { MascotTheme } from "./mascot-theme";

let known: { lang: Lang; lines: Lines } | null = null;
/** The lines of the language that is spoken; null until they are read. */
export const linesHere = (): Lines | null => (known?.lang === getLang() ? known.lines : null);

/** Reads them now, and again when another language is chosen; `then` once they are there. */
export function learnLines(then: () => void): () => void {
  const read = () => {
    const lang = getLang();
    void linesOf(lang).then((lines) => {
      if (lang !== getLang()) return;
      known = { lang, lines };
      then();
    }, () => {});
  };
  read();
  return onLangChange(read);
}

/** The line of `pool` that `theme` has for this hour, or "" while there is none. */
export function quip(pool: string, theme: MascotTheme, now = new Date()): string {
  const lines = linesHere();
  if (!lines) return "";
  const all = candidates(lines, theme, familyOf(theme), pool, { hour: now.getHours(), mood: "calm" }).filter(({ line }) => !slotsIn(line).length);
  if (!all.length) return "";
  // A number between 0 and 1 that stands for the hour, the day and who it is.
  let at = (mark(`${pool} ${theme} ${now.toDateString()} ${now.getHours()}`) / 2 ** 32) * all.reduce((sum, { weight }) => sum + weight, 0);
  return (all.find(({ weight }) => (at -= weight) < 0) ?? all[all.length - 1]).line;
}
