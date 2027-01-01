// "That's not what I meant", under what the mascot has done by itself with a line it read wrongly: it takes that back where
// it can, asks what was wanted, and does that instead. What the line was, what came of it and what was wanted is written
// down on this computer, without what is somebody's own in it (misread.rs); it goes nowhere from there.

import { Bridge } from "../core/bridge";
import type { Wish } from "../core/wish";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { acts, button, say, type Row } from "./does";

/** What the bubble does at once with a line, and may have got wrong. What only shows something needs no taking back. */
const DOES: ReadonlySet<Wish["do"]> = new Set(["timer", "note", "computer", "level", "deed", "own", "open", "site", "watch", "me", "called", "until", "one"]);

/** The deed's own way back: its button to undo or to stop, wherever it stands in what was said. */
export const BACK = "back";

/**
 * The button for it, under `said`; null where there is nothing to have got wrong. `others`: the other ways to take the
 * line, without the one that was taken. `again`: the line is to be typed anew.
 */
export function notMeant(wish: Wish, line: string, said: HTMLElement, others: () => { wish: Wish["do"]; row: Row }[], again: () => void): HTMLElement | null {
  // What the day is for was only asked.
  if (!DOES.has(wish.do) || (wish.do === "one" && wish.said.is === "asked") || !line.trim()) return null;
  const note = (wanted: Wish["do"] | "other") => void Bridge.misreadAdd(line, getLang(), wish.do, wanted).catch(() => {});
  const box = h("div", { class: "not-meant" });
  const first = h("button", { class: "not-meant-button", type: "button", text: k("k.notMeant") });
  first.addEventListener("click", () => {
    // Taken back first of all: whoever only wants that has it.
    const back = said.matches?.(`[data-${BACK}]`) ? said : said.querySelector<HTMLButtonElement>(`[data-${BACK}]`);
    back?.click();
    if (wish.do === "own" && wish.what === "quiet") void Bridge.setDnd(false);
    box.replaceChildren(
      say(k("k.notMeant.what"), "answer dim"),
      acts(
        ...others().map(({ wish: wanted, row }) => button(row.text, () => {
          note(wanted);
          box.remove();
          row.press();
        })),
        button(k("k.notMeant.other"), () => {
          note("other");
          box.remove();
          again();
        }),
      ),
    );
  });
  box.append(first);
  return box;
}
