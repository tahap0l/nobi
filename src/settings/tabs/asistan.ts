// Asistan: who answers when an AI is asked: in the mascot's bubble, on the island and in Prompt Studio.

import { MIND_THOUGHTS } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { chatgptCard, loadChatgpt } from "../chatgpt";
import { t } from "../i18n";
import { loadMind, mindRows } from "../mind";
import type { Tab } from "../nav";
import { settings, update } from "../store";
import { card, row, segmented } from "../ui";

function render(): HTMLElement {
  const s = settings();
  return h(
    "div",
    { class: "tab-body" },
    chatgptCard(),
    card(
      { title: t("asst.mascot"), icon: "assistant", desc: t("asst.mascotDesc") },
      ...mindRows(),
      row(
        t("asst.thought"),
        t("asst.thoughtHint"),
        segmented(
          MIND_THOUGHTS.map((id) => [id, t(`asst.thought.${id}`)] as const),
          s.mindThought,
          (v) => update((x) => (x.mindThought = v)),
          { fk: "mindThought", label: t("asst.thought") },
        ),
      ),
    ),
  );
}

export const asistanTab: Tab = {
  id: "asistan",
  title: () => t("genel.assistant.title"),
  subtitle: () => t("asst.subtitle"),
  icon: "assistant",
  render,
  onShow: () => {
    void loadChatgpt();
    void loadMind();
  },
};
