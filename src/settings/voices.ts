// The computer's own voices, as far as they speak the window's language: which of them is
// Nobi's (page Voice), and whether there is one at all (page Notifications).

import { speechVoices, type SpeechVoice } from "../core/speech";
import { getLang } from "../i18n/core";
import { rerenderSoon } from "./nav";
import { same } from "./store";

let known: { lang: string; list: SpeechVoice[] } | null = null;

/** The voices there are; null until the engine has listed them, and the pages that show them are drawn again. */
export function voicesHere(): SpeechVoice[] | null {
  const lang = getLang();
  if (known?.lang === lang) return known.list;
  void speechVoices(lang).then((list) => {
    if (known?.lang === lang && same(known.list, list)) return;
    known = { lang, list };
    rerenderSoon("sesli");
    rerenderSoon("bildirimler");
  });
  return null;
}
