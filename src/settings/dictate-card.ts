// Konuşma › Sesle yazma: who listens when somebody speaks instead of typing into one of Nobi's boxes
// (src-tauri/src/dictate.rs). The system's own dictation, which Nobi never hears, or OpenAI, for whoever has
// stored a key for it and said yes to it. The key that begins it is set in Shortcuts: here it is a chip that
// leads there.

import { recordsSound } from "../core/audio-devices";
import { DICTATE_BY, type Settings } from "../core/settings-model";
import { getPlatform } from "../i18n/core";
import { t } from "./i18n";
import { go, rerender } from "./nav";
import { update } from "./store";
import { card, row, segmented } from "./ui";
import { keyChip } from "./voice-head";

type By = (typeof DICTATE_BY)[number];

/** Whether the system has a dictation of its own that Nobi can start. */
const hasSystem = (): boolean => getPlatform() !== "linux";

/** Whether somebody can be spoken to instead of typing here: where nobody can, there is neither card, button nor key. */
export const hearsDictation = (): boolean => hasSystem() || recordsSound();

/** The user has a key at OpenAI and has said yes to it (`mindTold`): only then may what is said go there. */
const hasOpenAi = (s: Settings): boolean => s.mindTold.includes("openai");

/** Who listens as things stand: OpenAI only with its key, the system's own only where there is one. */
export function listensNow(s: Settings): By {
  return (s.dictateBy === "openai" && hasOpenAi(s) && recordsSound()) || !hasSystem() ? "openai" : "system";
}

/** Null where nobody can listen. */
export function dictateCard(s: Settings): HTMLElement | null {
  if (!hearsDictation()) return null;
  const ways = DICTATE_BY.filter((by) => (by === "system" ? hasSystem() : recordsSound()));
  const name = (by: By) => (by === "system" ? t("dictate.by.system") : "OpenAI");
  return card(
    { title: t("dictate.card"), icon: "mic", actions: [keyChip(s, "dictate")] },
    row(
      t("dictate.by"),
      null,
      segmented<By>(
        ways.map((by) => [by, name(by)] as const),
        listensNow(s),
        (by) => {
          // Without a key nothing is sent there: the way to one is the page where it is kept.
          if (by === "openai" && !hasOpenAi(s)) {
            rerender("sesli");
            return go("yapayzeka/mind-openai");
          }
          update((x) => (x.dictateBy = by));
        },
        { fk: "dictateBy", label: t("dictate.by") },
      ),
    ),
  );
}
