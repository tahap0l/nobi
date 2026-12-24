// The "+" of the line: what the mascot can be given besides words. One list; whoever has something to add
// puts a row into it (main.ts).

import { k, type TalkKey } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import type { Row } from "./does";
import { ICONS } from "./icons";

/** `changed`: its rows are wanted above the line, or not any more. */
export function plusButton(changed: () => void, all: readonly { icon: string; text: TalkKey; by?(): string; press(): void }[]) {
  const el = h("button", { type: "button", class: "tool plus", "aria-expanded": "false" }, icon(ICONS.plus, 19));
  let open = false;
  const turn = (to: boolean) => {
    open = to;
    el.classList.toggle("on", open);
    el.setAttribute("aria-expanded", String(open));
  };
  el.addEventListener("click", () => { turn(!open); changed(); });
  return {
    el,
    get open() { return open; },
    close: () => turn(false),
    rows: (): Row[] => all.map(({ icon, text, by, press }) => ({ icon, text: k(text), by: by?.(), press: () => { turn(false); changed(); press(); } })),
    /** What it is called, in the language of now. */
    name() {
      el.title = k("k.plus");
      el.setAttribute("aria-label", el.title);
    },
  };
}
