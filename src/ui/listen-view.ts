// The view that is up while the island listens to a voice command: the mascot with
// a wing behind its ear, the voice as a wave, and then what was understood and what
// came of it. Over a card only the header says so (`hearingLine`).

import { WAVE, type Hearing } from "../core/listen";
import { State } from "../core/state";
import { t } from "../i18n/island";
import { h, refocus } from "./dom";
import type { ViewActions, ViewHost } from "./views";

/** Everything above and below the view itself (layout.ts HEADER_H, VIEW_GAP). */
const AROUND = 44 + 6;
/** The island is never lower than the mascot needs. */
const LOWEST = 186;

/** What the listening is at, in one line. */
export function hearingLine(now: Hearing): string {
  if (now.phase === "opening") return t("vo.opening");
  if (now.phase === "listening") return t("vo.listening");
  if (now.phase === "thinking") return t("vo.thinking");
  return [now.said && t("vo.said", { what: now.said }), now.answer].filter(Boolean).join(" ");
}

export function buildListen(actions: Pick<ViewActions, "dropListening">): ViewHost {
  const bars = Array.from({ length: WAVE }, () => h("i"));
  const wave = h("div", { class: "vo-wave", "aria-hidden": "true" }, ...bars);
  const title = h("h2", { class: "vo-title", role: "status" });
  const answer = h("p", { class: "vo-answer" });
  const choices = h("div", { class: "vo-choices" });
  const hints = h("div", { class: "vo-hints" });
  const el = h("div", { class: "view view-listen" }, title, wave, answer, choices, hints);
  // Esc: never mind.
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !el.isConnected || State.view !== "listen") return;
    e.preventDefault();
    actions.dropListening();
  });
  let drawn = "";
  return {
    el,
    height: () => Math.max(LOWEST, AROUND + el.offsetHeight),
    sync() {
      const now = State.hearing;
      if (!now) return;
      const live = now.phase === "listening";
      if (live) {
        const gap = WAVE - now.levels.length;
        bars.forEach((bar, i) => (bar.style.transform = `scaleY(${(0.07 + 0.93 * (now.levels[i - gap] ?? 0)).toFixed(3)})`));
      }
      const next = JSON.stringify([now.phase, now.said, now.answer, now.tone, now.hints, now.choices.map((c) => c.label)]);
      if (next === drawn) return;
      drawn = next;
      el.dataset.phase = now.phase;
      el.dataset.tone = now.tone;
      title.textContent =
        now.phase === "opening" ? t("vo.opening")
        : live ? t("vo.listening")
        : now.phase === "thinking" ? t("vo.thinking")
        : now.said ? t("vo.said", { what: now.said })
        : now.answer;
      answer.textContent = now.phase === "done" && now.said ? now.answer : "";
      answer.hidden = !answer.textContent;
      wave.hidden = now.phase === "done";
      refocus(
        choices,
        now.choices.map((choice, i) =>
          h("button", { class: `btn btn-small${i ? " btn-ghost" : " btn-primary"}`, "data-key": String(i), text: choice.label, onclick: () => choice.go() })),
      );
      choices.hidden = !now.choices.length;
      hints.replaceChildren(
        ...(now.hints.length ? [h("span", { class: "vo-hints-lead", text: t("vo.try") })] : []),
        ...now.hints.map((hint) => h("span", { class: "vo-hint", text: t("vo.said", { what: hint }) })),
      );
      hints.hidden = !now.hints.length;
    },
  };
}
