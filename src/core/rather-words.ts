// What takes a time back for another one: "not in 5 minutes, in 10", "5 dk sonra değil 10 dk sonra", "nicht um 3,
// sondern um 4". The time that is taken back counts for nothing; the line is read as it is meant (rather.ts).
//
// Words of one kind stand side by side with "|"; a space is any space.

import type { Lang } from "../i18n/core";

export interface RatherWords {
  /**
   * Says of a time that it is not meant, with "…" where that time stands: "*not* at 3", "3'te *değil*", "*instead of*
   * tomorrow". The one that is meant may stand anywhere else in the line. Where there is none, the time is only taken back.
   */
  not: string;
  /**
   * Said between two times by whoever mistyped the first: "at 3, *no*, at 4", "5 dakika, *pardon*, 3 dakika". It counts
   * only where a time stands right before it and right behind it.
   */
  oops: string;
  /** What leads to the time that is meant, behind the one that isn't, and goes with it: "not at 3 *but* at 4". */
  but?: string;
}

export const RATHER_WORDS: Record<Lang, RatherWords> = {
  en: { not: "not …|and not …|instead of …|rather than …", oops: "no|no wait|i mean|sorry|or rather|scratch that|make that|make it|correction", but: "but rather|but|rather" },
  tr: { not: "… değil de|… değil|… yerine", oops: "yok yok|yok|pardon|hayır|yanlış|daha doğrusu|aslında" },
  de: { not: "nicht …|und nicht …|statt …|anstatt …|anstelle von …", oops: "nein|ich meine|ich meinte|sorry|oder besser|besser gesagt|vielmehr|korrektur", but: "sondern" },
  es: { not: "no …|no es …|no será …|y no …|en vez de …|en lugar de …", oops: "no|perdón|mejor dicho|quiero decir|digo", but: "sino que|sino|pero" },
  fr: { not: "pas …|non pas …|et pas …|et non …|au lieu de …|plutôt que …", oops: "non|pardon|je veux dire|plutôt|enfin", but: "mais" },
  id: { not: "bukan …|bukannya …|alih-alih …|daripada …", oops: "eh bukan|eh|maksudku|maksud saya|maaf|ralat", but: "tetapi|tapi|melainkan" },
  it: { not: "non …|non è …|non sarà …|e non …|invece di …|invece che …|anziché …", oops: "no|anzi|scusa|volevo dire|cioè", but: "bensì|ma" },
  ja: { not: "…ではなくて|…ではなく|…じゃなくて|…じゃなく|…でなく|…ではない|…じゃない|…の代わりに|…のかわりに", oops: "いや|間違えた|ごめん" },
  ko: { not: "… 말고|…가 아니라|…이 아니라|… 아니라|… 아니고|…가 아니야|…이 아니야|…가 아니에요|…이 아니에요|… 대신", oops: "아니다|아니|미안" },
  nl: { not: "niet …|en niet …|in plaats van …", oops: "nee|ik bedoel|sorry|of beter|beter gezegd", but: "maar" },
  pl: { not: "nie …|nie jest …|a nie …|zamiast …", oops: "nie|przepraszam|to znaczy|znaczy|raczej|a właściwie|właściwie", but: "tylko|ale|lecz|a" },
  "pt-BR": { not: "não …|não é …|não será …|e não …|em vez de …|ao invés de …", oops: "não|desculpa|quer dizer|ou melhor|digo", but: "mas sim|e sim|mas" },
  ru: { not: "не …|а не …|вместо …", oops: "нет|то есть|точнее|вернее|извини|ой", but: "а|но" },
  uk: { not: "не …|а не …|замість …", oops: "ні|тобто|точніше|вірніше|вибач|ой", but: "а|але" },
  vi: { not: "chứ không phải là …|chứ không phải …|không phải là …|không phải …|thay vì …", oops: "à không|nhầm|ý tôi là|ý mình là|xin lỗi", but: "mà là|mà" },
  "zh-Hans": { not: "而不是…|并不是…|不是…", oops: "不对|错了|说错了|应该是", but: "而是|是" },
  "zh-Hant": { not: "而不是…|並不是…|不是…", oops: "不對|錯了|說錯了|應該是", but: "而是|是" },
};
