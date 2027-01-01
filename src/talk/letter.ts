// What stands in the letter the mascot brought (src/core/letter.ts): of one run what its agent said, and the button that
// leads there; of several a line each, and each leads to its own.

import { Bridge } from "../core/bridge";
import type { Letter, LetterRow, Seal } from "../core/letter";
import { k } from "../i18n/talk";
import { h } from "../ui/dom";
import { acts, button, say } from "./does";
import type { Hands } from "./says";

/** Its seal, as small as a full stop. */
const sealed = (seal: Seal) => h("i", { class: "sealed", "data-seal": seal });

export function letterView({ rows, more }: Letter, hands: Hands): HTMLElement | null {
  if (!rows.length) return null;
  const shows = ({ session }: LetterRow) => () => {
    hands.over(el);
    void Bridge.sessionShow(session);
  };
  const all = () => {
    hands.over(el);
    void Bridge.buddyOpenIsland();
  };
  // The switch for whatever ended meanwhile, in a letter or not.
  const never = button(k("k.nudge.never"), () => {
    void Bridge.nudgeSet("back", false);
    hands.over(el);
  });
  const one = rows.length === 1 && !more ? rows[0] : null;
  const line = (row: LetterRow) => {
    const press = h("button", { type: "button", class: "ended" },
      h("span", { class: "head" }, sealed(row.seal), h("b", { text: row.name }), row.is ? h("span", { class: "is", text: row.is }) : null),
      row.says ? h("span", { class: "says", text: row.says }) : null);
    press.addEventListener("click", shows(row));
    return h("li", {}, press);
  };
  const el: HTMLElement = h("div", { class: "turn-body letter" },
    ...(one
      ? [h("div", { class: "note from" }, sealed(one.seal), h("span", { text: [one.name, one.is].filter(Boolean).join(" · ") })), one.says ? say(one.says) : null]
      : [h("ul", { class: "all" }, ...rows.map(line)), more ? say(`+${more}`, "note") : null]),
    // What doesn't fit stands on the island.
    acts(one ? button(k("k.show"), shows(one), true) : more ? button(k("k.show"), all, true) : null, never));
  hands.onShut(el, () => hands.over(el));
  return el;
}
