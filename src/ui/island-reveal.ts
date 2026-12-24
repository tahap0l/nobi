// How the island reveals text a prompt may have chosen (src/ui/reveal.ts), in
// the island's own words: the approval card's boxes, the question form and the
// plan.

import { t } from "../i18n/island";
import { appendRevealed, revealedText, type RevealMode, type RevealWords } from "./reveal";

/** The island's words for revealed characters. */
const WORDS: RevealWords = {
  get hidden() {
    return t("ap.hiddenChar");
  },
  get bidi() {
    return t("ap.bidiChar");
  },
  get control() {
    return t("ap.controlChar");
  },
  get oddSpace() {
    return t("ap.oddSpace");
  },
  blankLines: (n) => t("ap.blankLines", { n }),
  spaces: (n) => t("ap.spaces", { n }),
};

/** Appends `text` to `parent` with whatever would hide something in it made visible. */
export function reveal(parent: Node, text: string, mode: RevealMode = "code"): void {
  appendRevealed(parent, text, WORDS, mode);
}

/** `text`, revealed, where only a string will do. */
export const plainly = (text: string): string => revealedText(text, WORDS, "prose");

/** `text`, revealed, as a fragment to append anywhere. */
export function revealed(text: string, mode: RevealMode = "code"): DocumentFragment {
  const out = document.createDocumentFragment();
  reveal(out, text, mode);
  return out;
}
