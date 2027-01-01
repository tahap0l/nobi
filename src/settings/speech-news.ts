// What each kind of news that can be said in words is called (settings-model.ts SPEAK_NEWS): as its sound and its
// notification are called, where it has those. For the card on the page Voice and for the search.

import type { SpeakNews } from "../core/settings-model";
import type { MsgKey } from "./i18n";

export const NEWS_NAMES: Record<SpeakNews, MsgKey> = {
  request: "toastEv.approval",
  question: "toastEv.waiting",
  done: "toastEv.finished",
  failed: "toastEv.error",
  timer: "speech.news.timer",
  meeting: "speech.news.meeting",
  morning: "speech.news.morning",
};
