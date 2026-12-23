// Asistan: who answers what the mascot can't tell by itself.

import { MIND_THOUGHTS, MINDS, type Settings } from "../../core/settings-model";
import { h } from "../../ui/dom";
import { chatgptCard, loadChatgpt } from "../chatgpt";
import { t } from "../i18n";
import { go, type Tab } from "../nav";
import { settings, update } from "../store";
import { button, card, row, segmented, select } from "../ui";

/** Names that are the same in every language. */
const NAMES: Partial<Record<Settings["mind"], string>> = { chatgpt: "ChatGPT", claude: "Claude Code", codex: "Codex", ollama: "Ollama", openai: "OpenAI" };

function render(): HTMLElement {
  const s = settings();
  return h(
    "div",
    { class: "tab-body" },
    chatgptCard(),
    card(
      { title: t("asst.mascot"), icon: "assistant", desc: t("asst.mascotDesc") },
      row(
        t("asst.mind"),
        t("asst.mindHint"),
        select<Settings["mind"]>(
          MINDS.map((id) => [id, NAMES[id] ?? t(id === "off" ? "asst.mind.off" : "asst.mind.auto")] as const),
          s.mind,
          (v) => update((x) => (x.mind = v)),
          { label: t("asst.mind"), fk: "mind", cls: "select-weather" },
        ),
      ),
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
      row(t("asst.models"), t("asst.modelsHint"), button(t("asst.modelsGo"), { onClick: () => go("prompts") })),
    ),
  );
}

export const asistanTab: Tab = {
  id: "asistan",
  title: () => t("genel.assistant.title"),
  subtitle: () => t("asst.subtitle"),
  icon: "assistant",
  render,
  onShow: () => void loadChatgpt(),
};
