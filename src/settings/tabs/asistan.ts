// Asistan: what a click on the mascot opens, who answers in it, and the island's own box for a prompt.

import { MIND_THOUGHTS, MINDS, SEARCHES, type Settings } from "../../core/settings-model";
import { t as islandText } from "../../i18n/island";
import { ASSISTANT_TARGETS } from "../../ui/assistant-targets";
import { h } from "../../ui/dom";
import { chatgptCard, loadChatgpt } from "../chatgpt";
import { t } from "../i18n";
import { go, type Tab } from "../nav";
import { settings, update } from "../store";
import { button, card, row, segmented, select, toggle } from "../ui";

/** Names that are the same in every language. */
const NAMES: Partial<Record<Settings["mind"], string>> = { chatgpt: "ChatGPT", claude: "Claude Code", codex: "Codex", ollama: "Ollama", openai: "OpenAI" };
const SEARCH_NAMES: Record<Settings["search"], string> = {
  google: "Google", duckduckgo: "DuckDuckGo", bing: "Bing", yandex: "Yandex", ecosia: "Ecosia", startpage: "Startpage",
};

function render(): HTMLElement {
  const s = settings();
  return h(
    "div",
    { class: "tab-body" },
    chatgptCard(),
    card(
      { title: t("asst.mascot"), icon: "assistant", desc: t("asst.mascotDesc") },
      row(
        t("asst.click"),
        t("asst.clickHint"),
        toggle(s.buddyClick === "talk", (on) => update((x) => (x.buddyClick = on ? "talk" : "poke")), { label: t("asst.click"), fk: "buddyClick" }),
      ),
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
      row(
        t("asst.search"),
        t("asst.searchHint"),
        select<Settings["search"]>(
          SEARCHES.map((id) => [id, SEARCH_NAMES[id]] as const),
          s.search,
          (v) => update((x) => (x.search = v)),
          { label: t("asst.search"), fk: "search", cls: "select-weather" },
        ),
      ),
      row(t("asst.models"), t("asst.modelsHint"), button(t("asst.modelsGo"), { onClick: () => go("prompts") })),
    ),
    card(
      { title: t("asst.box"), icon: "island", desc: t("ada.assistantDesc") },
      row(
        t("ada.assistantTo"),
        t("ada.assistantToHint"),
        select<string>(
          ASSISTANT_TARGETS.map(({ id, label }) => [id, label || islandText("as.here")] as const),
          s.assistantTarget,
          (v) => update((x) => (x.assistantTarget = v)),
          { label: t("ada.assistantTo"), fk: "assistantTarget", cls: "select-weather" },
        ),
      ),
      row(
        t("genel.assistant.apps"),
        t("genel.assistant.appsHint"),
        toggle(s.assistantUseApps, (v) => update((x) => (x.assistantUseApps = v)), {
          label: t("genel.assistant.apps"),
          fk: "assistantUseApps",
        }),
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
  onShow: () => void loadChatgpt(),
};
