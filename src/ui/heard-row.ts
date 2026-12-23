// On the card of a risky request: what its agent has read lately from outside the project (core/heard-from.ts).

import type { Source } from "../core/heard-from";
import { t } from "../i18n/island";
import { h } from "./dom";
import { reveal } from "./island-reveal";

/** So many have a place in the row; the mouse resting on it names them all, whole. */
const SHOWN = 3;
/** A longer name gives way where they don't all fit; “issue #812” stays whole. */
const SHORT = 16;

export function heardRow() {
  const el = h("p", { class: "appr-why appr-heard", hidden: true });
  return {
    el,
    paint(sources: readonly Source[]) {
      const names = sources.map((s) => s.name).reverse();
      const chips = names.slice(0, SHOWN).map((name) => {
        const chip = h("bdi", { class: name.length > SHORT ? "why-said" : "why-said short" });
        reveal(chip, name);
        return chip;
      });
      const more = names.length > SHOWN ? h("span", { class: "why-who", text: `+${names.length - SHOWN}` }) : null;
      el.hidden = !names.length;
      el.title = names.join(" · ");
      el.replaceChildren(h("span", { class: "why-who", text: `${t("ap.heard")}:` }), ...chips, ...(more ? [more] : []));
    },
  };
}
