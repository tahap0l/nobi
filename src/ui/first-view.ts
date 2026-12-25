// What has the island to itself in the first days, once each (core/first.ts): after the first request the question
// whether to watch the user's agents, and, once one of them is connected, how its first request comes here.

import { First } from "../core/first";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { h } from "./dom";
import { accelText } from "./keys";
import type { ViewActions, ViewHost } from "./views";

/** Everything above and below the view itself (layout.ts HEADER_H, VIEW_GAP). */
const AROUND = 44 + 6;

export function buildFirst(actions: Pick<ViewActions, "openSettings" | "newSession">): ViewHost {
  const title = h("h2", { class: "empty-title" });
  const line = h("p", { class: "first-line" });
  const key = h("p", { class: "first-key" });
  let asks = false;
  // The keys begin at the one thing there is to press.
  const go = h("button", {
    class: "btn btn-primary",
    type: "button",
    "data-keys-first": "",
    onclick: () => (asks ? actions.openSettings("hosgeldin") : actions.newSession()),
  });
  // Out of sight: what a screen reader says when it comes up.
  const aloud = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const el = h("div", { class: "view view-first" }, h("div", { class: "first-says" }, title, line, key), go, aloud);
  let said = "";

  return {
    el,
    height: () => Math.max(180, AROUND + el.offsetHeight),
    sync() {
      const word = State.firstWord;
      First.shows(word === "next" ? word : null);
      const opens = State.shortcut("toggle");
      if (!word || said === word + opens) return;
      said = word + opens;
      asks = word === "asks";
      title.textContent = t(asks ? "first.title" : "empty.title");
      line.textContent = t(asks ? "first.ask" : "first.next");
      key.hidden = asks || !opens;
      key.replaceChildren(h("kbd", { text: opens && accelText(opens, true) }), ` ${t("first.key")}`);
      go.textContent = t(asks ? "first.connect" : "empty.start");
      go.title = asks ? "" : t("empty.startTitle");
      aloud.textContent = "";
      requestAnimationFrame(() => (aloud.textContent = `${title.textContent} ${line.textContent}`));
    },
  };
}
