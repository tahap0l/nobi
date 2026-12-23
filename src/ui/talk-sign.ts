// While somebody talks with the mascot out loud (src/talk/live.ts), the island says so all the while: that the
// microphone is open, or that it is closed for the moment. On the pill beside whatever else it has to say, and
// in the header as the button that ends the talk.

import { Bridge } from "../core/bridge";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { MIC_ICON } from "./assistant";
import { h, icon } from "./dom";

export interface TalkSign {
  el: HTMLElement;
  sync(): void;
}

const CLOSE = "M18 6 6 18M6 6l12 12";
const SLASH = "M4 4l16 16";
/** What it says, in words. */
export const talkLine = () => (State.talk ? t(State.talk.state === "muted" ? "lv.muted" : "lv.on") : "");

const glyphOf = () => h("span", { class: "talk-mic", "aria-hidden": "true" });

function sign(el: HTMLElement, glyph: HTMLElement, words: HTMLElement | null): TalkSign {
  let shown = "";
  return {
    el,
    sync() {
      const now = State.talk ? (State.talk.state === "muted" ? "muted" : "open") : "";
      if (now === shown) return;
      shown = now;
      el.hidden = !now;
      if (!now) return;
      el.dataset.mic = now;
      glyph.replaceChildren(icon(now === "muted" ? `${MIC_ICON}${SLASH}` : MIC_ICON, 13));
      if (words) words.textContent = talkLine();
      else el.title = talkLine();
    },
  };
}

export function pillSign(): TalkSign {
  const glyph = glyphOf();
  return sign(h("span", { class: "talk-sign", hidden: true }, glyph), glyph, null);
}

/** A press ends the talk. */
export function headerSign(): TalkSign {
  const [glyph, words] = [glyphOf(), h("span")];
  const end = () => State.talk && void Bridge.liveEnd(State.talk.id, "user");
  return sign(h("button", { type: "button", class: "talk-sign talk-end", hidden: true, title: t("lv.end"), onclick: end }, glyph, words, icon(CLOSE, 11)), glyph, words);
}
