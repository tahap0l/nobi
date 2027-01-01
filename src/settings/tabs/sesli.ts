// Konuşma: everything spoken. The head that lives (voice-head.ts), talking with the mascot (live.ts), what Nobi
// says in words (speech-card.ts), and speaking instead of typing (dictate-card.ts).

import { h } from "../../ui/dom";
import { devicesHidden } from "../devices";
import { dictateCard } from "../dictate-card";
import { t } from "../i18n";
import { liveCard, loadLive, whoTakes } from "../live";
import type { Tab } from "../nav";
import { canSpeak, hearSample, speechCard } from "../speech-card";
import { settings } from "../store";
import { headShown, headSpeaks, voiceHead } from "../voice-head";

/** "Listen", wherever it stands on the page: the sentence is read out, and the mascot in the head says it along. */
function hear(): void {
  headSpeaks(hearSample());
}

function render(): HTMLElement {
  const s = settings();
  return h("div", { class: "tab-body" }, voiceHead(s, { hear: canSpeak() ? hear : null, who: whoTakes() }), liveCard(s), speechCard(s, hear), dictateCard(s));
}

export const sesliTab: Tab = {
  id: "sesli",
  title: () => t("voice.title"),
  subtitle: () => t("voice.subtitle"),
  icon: "mic",
  render,
  onShow: () => {
    headShown(true);
    loadLive();
  },
  // Whoever leaves the page has closed what was tried on it.
  onHide: () => {
    devicesHidden();
    headShown(false);
  },
  onAway: () => {
    devicesHidden();
    return false;
  },
};
