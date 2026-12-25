// Konuşma: talking with the mascot (settings/live.ts), and the voice in which Nobi says something in words.

import type { Settings } from "../../core/settings-model";
import { Speech } from "../../core/speech";
import { getLang, LANGS } from "../../i18n/core";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { t } from "../i18n";
import { liveCard, loadLive } from "../live";
import type { Tab } from "../nav";
import { settings, update } from "../store";
import { button, card, select } from "../ui";
import { voicesHere } from "../voices";

/** Which of the computer's voices is Nobi's, wherever it says something in words; or how to get one. */
function voiceCard(s: Settings): HTMLElement {
  const lang = getLang();
  const voices = voicesHere();
  if (!voices?.length) return card({ title: t("speech.voice"), icon: "speaker", desc: voices ? t("speech.none", { language: LANGS[lang] }) : null });
  return card({
    title: t("speech.voice"),
    icon: "speaker",
    actions: [
      select(
        [["", t("speech.auto")] as const, ...voices.map((v) => [v.name, v.name] as const)],
        voices.some((v) => v.name === s.speakVoice) ? s.speakVoice : "",
        (v) => update((x) => (x.speakVoice = v)),
        { fk: "speakVoice", label: t("speech.voice") },
      ),
      button(t("speech.try"), {
        kind: "ghost",
        icon: "play",
        small: true,
        fk: "speakTry",
        onClick: () => {
          Speech.apply(settings(), lang);
          Speech.preview(islandText("toast.approval", { name: "shop-web" }));
        },
      }),
    ],
  });
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, liveCard(s), voiceCard(s));
}

export const sesliTab: Tab = {
  id: "sesli",
  title: () => t("voice.title"),
  subtitle: () => t("voice.subtitle"),
  icon: "mic",
  render,
  onShow: loadLive,
};
