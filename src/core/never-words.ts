// An hour said so that it can be nothing else, with "#" where its number stands: "saat #", "# o'clock", "#時". With a
// number that no clock has, it is asked about (never.ts). "At 30" may be an age or a price, "25 saat" is a length, and
// "27'de" the day of a month: none of them stands here.
//
// Forms stand side by side with "|"; a space is any space.

import type { Lang } from "../i18n/core";

export const HOUR_WORDS: Record<Lang, string> = {
  en: "# o'clock|# oclock",
  tr: "saat #",
  de: "# uhr",
  es: "a las #",
  fr: "à # heures|à # h|à #h",
  id: "jam #|pukul #",
  it: "alle ore #|ore #",
  ja: "#時",
  ko: "#시",
  nl: "om # uur",
  pl: "o godzinie #|godz. #|godz #",
  "pt-BR": "às # horas|às # h|às #h",
  ru: "в # часов|в # часа|в # ч",
  uk: "о # годині|о # год",
  vi: "vào lúc # giờ|lúc # giờ",
  "zh-Hans": "#点钟|#点",
  "zh-Hant": "#點鐘|#點",
};
