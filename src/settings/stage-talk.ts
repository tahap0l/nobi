// The mascot in the picture speaks: who it is, once somebody is chosen, and an answer to whatever is typed to it.
// The same mind as in its bubble (src/core/chat.ts), without anything it could know of the day.

import { mascot as self } from "../baykus/temper-link";
import type { EmbeddedMascot } from "../baykus/embed";
import { BORN, calledBy } from "../core/called";
import { Chat } from "../core/chat";
import { NO_FACTS } from "../core/chat-facts";
import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import { Me } from "../core/me";
import { learnLines, linesHere } from "../core/quip";
import { dateFormat, getLang, ofPair } from "../i18n/core";
import { h } from "../ui/dom";
import { t } from "./i18n";
import { settings } from "./store";

export interface StageTalk {
  el: HTMLElement;
  /** Somebody else stands there: it says who it is. */
  meet(theme: MascotTheme): void;
}

/** So long a line takes to say, in seconds. */
const lasts = (text: string) => Math.min(6, Math.max(1.1, text.length / 15));

export function stageTalk(first: MascotTheme, mascot: () => EmbeddedMascot | null): StageTalk {
  let theme = first;
  let chat = new Chat();
  const said = h("p", { class: "mascot-stage-said", "aria-live": "polite" });
  const line = h("input", { type: "text", class: "input mascot-stage-line", maxlength: "120", spellcheck: "false", autocomplete: "off", placeholder: t("genel.stage.say"), "aria-label": t("genel.stage.say") });

  const around = () => {
    const lines = linesHere();
    if (!lines) return null;
    const at = new Date();
    return {
      lang: getLang(), lines, theme, at, mood: self().read().mood, did: null, felt: null, name: Me.known().name, called: settings().mascotName, asks: false,
      clock: dateFormat({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, getLang()).format(at),
      day: dateFormat({ weekday: "long", day: "numeric", month: "long" }, getLang()).format(at),
      facts: { ...NO_FACTS, longMs: null, longText: "", waitsText: "", song: null, timer: null, next: null, hasDay: false, sky: null, degrees: "", hats: 0 },
      listed: (names: readonly string[]) => names.join(", "),
    };
  };
  const says = (text: string) => {
    said.textContent = text;
    said.hidden = !text;
  };
  function meet(next: MascotTheme) {
    if (next !== theme) chat = new Chat();
    theme = next;
    const now = around();
    says((now && chat.line("intro", now)) || "");
  }
  line.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || !line.value.trim()) return;
    e.preventDefault();
    const now = around();
    if (!now) return;
    const { tr, en } = MASCOT_THEMES[theme];
    const { parts, gesture, does } = chat.answer(line.value, now, [...new Set([calledBy(settings().mascotName), BORN]), ofPair([tr, en]), en]);
    line.value = "";
    const text = parts.join(" ");
    says(text);
    mascot()?.say(gesture, lasts(text));
    if (does === "trick") mascot()?.trick();
  });
  Me.load();
  learnLines(() => { if (!said.textContent) meet(theme); });
  meet(theme);
  return { el: h("div", { class: "mascot-stage-talk" }, said, line), meet };
}
