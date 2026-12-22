// User-facing names for risk levels and mascots, shared by the island and the
// settings window.
// Read through getters, so they always follow the current language.

import type { RiskLevel } from "../core/bridge";
import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import { locale, ofPair } from "../i18n/core";

export const LEVELS: Record<RiskLevel, readonly [tr: string, en: string]> = {
  low: ["DÜŞÜK", "LOW"],
  medium: ["ORTA", "MEDIUM"],
  high: ["YÜKSEK", "HIGH"],
  critical: ["KRİTİK", "CRITICAL"],
};

export const LEVEL_LABEL = {} as Record<RiskLevel, string>;
for (const level of ["low", "medium", "high", "critical"] as const) {
  Object.defineProperty(LEVEL_LABEL, level, { get: () => ofPair(LEVELS[level]), enumerable: true });
}

/** A level as a word in a sentence's case ("Kritik"): the labels are written in capitals. */
export function levelWord(level: RiskLevel): string {
  const [first = "", ...rest] = LEVEL_LABEL[level];
  return first + rest.join("").toLocaleLowerCase(locale());
}

export function mascotName(theme: MascotTheme): string {
  const { tr, en } = MASCOT_THEMES[theme];
  return ofPair([tr, en]);
}
