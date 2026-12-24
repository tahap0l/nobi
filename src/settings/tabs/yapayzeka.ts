// Yapay zekâ: who answers when an AI is asked: in the mascot's bubble, on the island and in Prompt Studio.

import { h } from "../../ui/dom";
import { t } from "../i18n";
import { leaveMind, meetMind, mindRows, restMind, showMind } from "../mind";
import type { Tab } from "../nav";

export const yapayzekaTab: Tab = {
  id: "yapayzeka",
  title: () => t("ai.title"),
  subtitle: () => t("ai.subtitle"),
  icon: "assistant",
  instead: {
    "mind-key": "mind-change", "mind-change": "mind-others", "mind-others": "mind",
    "mind-address": "mind-own", "mind-model": "mind", mindThought: "mind", "gpt-usage": "mind-chatgpt",
  },
  // Whoever wants to talk with a key needs one of OpenAI's (live.ts).
  meant: (fk) => {
    if (fk === "mind-openai") meetMind("openai");
  },
  render: () => h("div", { class: "tab-body" }, h("section", { class: "card mind-card" }, h("h2", { class: "card-title sr-only", text: t("asst.mind") }), ...mindRows())),
  onShow: showMind,
  onHide: leaveMind,
  onAway: () => (restMind(), false),
};
