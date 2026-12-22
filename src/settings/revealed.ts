// Text an agent chose, as the settings window shows it: a bidi override or a run
// of blank lines could make a recorded command read as another one, so it gets
// the approval card's markers (src/ui/reveal.ts).

import { appendRevealed, type RevealWords } from "../ui/reveal";
import { t } from "./i18n";

export const REVEAL_WORDS: RevealWords = {
  get hidden() {
    return t("hist.hiddenChar");
  },
  get bidi() {
    return t("hist.bidiChar");
  },
  get control() {
    return t("hist.controlChar");
  },
  get oddSpace() {
    return t("hist.oddSpace");
  },
  blankLines: (n) => t("hist.blankLines", { n }),
  spaces: (n) => t("hist.spaces", { n }),
};

export function revealed<E extends HTMLElement>(el: E, text: string): E {
  appendRevealed(el, text, REVEAL_WORDS);
  return el;
}
