// What says of a length that it is not counted from now on: "5 minutes ago", "vor einer Stunde", "10 dk önce", "10
// minutes before the meeting", "an hour after lunch". Such a length is nothing to wait for, so no timer comes of it
// (before.ts).
//
// Forms stand side by side with "|"; a space is any space. "…" is the length, and "#" stands where the thing it is
// counted from must stand: a word behind it, or what `hangs` finds before it.

import type { Lang } from "../i18n/core";

export interface BeforeWords {
  /** Counted back from now, and so over: "… *ago*", "*vor* …", "*il y a* …". */
  ago?: string;
  /**
   * Counted back from something else, which stands beside it or elsewhere in the line: "… *before* the meeting", "…
   * *önce*", "*提前*…". Where the same word says "ago" as well, it stands here: with nothing to count from, both come to
   * the same.
   */
  before: string;
  /**
   * Counted on from something else: "… *after* lunch", "toplantıdan … *sonra*". Only with that thing beside it, as the
   * same words say "from now" without one: "after 10 minutes", "10 dk sonra".
   */
  after?: string;
  /**
   * What the word before such a length ends with, where the length is counted from that word: "toplantı|dan 10 dk önce".
   * Its first group is the word, its second what hangs on it and goes with the length.
   */
  hangs?: RegExp;
}

export const BEFORE_WORDS: Record<Lang, BeforeWords> = {
  en: { ago: "… ago", before: "… before|… ahead of|… prior to|… earlier|… beforehand|… in advance|… early|… ahead", after: "… after #" },
  tr: { before: "… önce|… evvel|… önceden|… öncesinde|… erken|… kala", after: "# … sonra", hangs: /(\p{L}{3,})('?[dt][ae]n)\s*$/u },
  de: { ago: "vor …", before: "… vor|… vorher|… davor|… zuvor|… früher|… eher|… im Voraus", after: "… nach #" },
  es: { ago: "hace …|… atrás", before: "con … de antelación|con … de anticipación|… de antelación|… de anticipación|… antes del|… antes de|… antes", after: "… después del #|… después de #|… tras #" },
  fr: { ago: "il y a …", before: "… avant|… plus tôt|… auparavant|… à l'avance|… en avance", after: "… après #" },
  id: { ago: "… yang lalu|… lalu", before: "… sebelumnya|… sebelum|… lebih awal|… lebih cepat", after: "… setelah #|… sesudah #" },
  it: { ago: "… fa", before: "… prima della|… prima dello|… prima dell'|… prima del|… prima di|… prima|… in anticipo", after: "… dopo la #|… dopo il #|… dopo lo #|… dopo l'#|… dopo le #|… dopo i #|… dopo gli #" },
  ja: { before: "の…前に|の…前|…前に|…前", after: "の…後に|の…後" },
  ko: { before: "… 전에|… 전|… 일찍" },
  nl: { ago: "… geleden", before: "… voor|… van tevoren|… vooraf|… eerder|… ervoor", after: "… na #" },
  pl: { ago: "… temu", before: "… przed|… wcześniej|… przedtem|… zawczasu", after: "… po #" },
  "pt-BR": { ago: "há …|… atrás", before: "com … de antecedência|… de antecedência|… antes da|… antes do|… antes de|… antes", after: "… depois da #|… depois do #|… depois de #|… após #" },
  ru: { ago: "… тому назад|… назад", before: "за … до|… раньше|… заранее", after: "через … после #|спустя … после #|… после #" },
  uk: { ago: "… тому", before: "за … до|… раніше|… заздалегідь", after: "через … після #|… після #" },
  vi: { ago: "cách đây …|… trước đây", before: "… trước" },
  "zh-Hans": { before: "…之前|…以前|…前|提前…|前…", after: "之后…|以后…|后…" },
  "zh-Hant": { before: "…之前|…以前|…前|提前…|前…", after: "之後…|以後…|後…" },
};
