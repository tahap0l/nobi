// Which of Nobi's languages a text is in, told by its letters and its commonest words. A guess, for
// the name on a button ("Translate: English"); whoever translates sees the text himself.

import { knownLang, type Lang } from "../i18n/core";

/** Words that nearly every text in a language has, and hardly one in another. */
const COMMON: Partial<Record<Lang, string>> = {
  en: "the and of is you that for with this are we your not",
  tr: "ve bir bu için ile çok daha değil olarak olan gibi ama kadar sizin",
  de: "der die und das nicht ist mit ein sie für auf wir ihnen den",
  es: "el los las que una por con para del usted pero está son",
  fr: "les des et est une vous pour dans que pas nous sur votre",
  id: "yang dan untuk dengan ini dari tidak anda akan pada kami adalah",
  it: "il che per una sono non con gli della questo anche nel lei",
  nl: "het een van en niet voor met dat zijn wij aan uw op",
  pl: "nie się jest że na do to jak przez oraz dla są",
  "pt-BR": "não uma com os você em do da seu mais para foi são",
  vi: "và của là không cho có được các một bạn trong với",
};
const words = Object.entries(COMMON).map(([lang, list]) => [lang as Lang, new Set(list.split(" "))] as const);
/** Letters that only one of them has: enough for a line that is too short for the words. */
const OWN: Partial<Record<Lang, RegExp>> = { tr: /[ğış]/, de: /ß/, es: /[ñ¿¡]/, "pt-BR": /[ãõ]/, pl: /[ąęłżźćńś]/, vi: /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđơư]/, fr: /[œêèû]/ };

export function languageOf(text: string): Lang | null {
  const start = text.slice(0, 4000);
  const many = (of: RegExp) => start.match(of)?.length ?? 0;
  const letters = many(/\p{L}/gu);
  if (letters < 12) return null;
  if (many(/[\u3040-\u30ff]/g) > letters / 10) return "ja";
  if (many(/[\uac00-\ud7af]/g) > letters / 5) return "ko";
  // Signs that were made simpler on the mainland, and the same ones as they were.
  if (many(/\p{Script=Han}/gu) > letters / 3) return many(/[们这国说个来时会为对应见关长门问东车书]/g) >= many(/[們這國說個來時會為對應見關長門問東車書]/g) ? "zh-Hans" : "zh-Hant";
  if (many(/\p{Script=Cyrillic}/gu) > letters / 3) return many(/[іїєґ]/gi) > 0 ? "uk" : "ru";
  const all = start.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}¿¡]+/gu) ?? [];
  let best: Lang | null = null;
  let most = Math.max(1, all.length * 0.05);
  for (const [lang, known] of words) {
    const n = all.filter((word) => known.has(word) || OWN[lang]?.test(word)).length;
    if (n > most) [best, most] = [lang, n];
  }
  return best;
}

/**
 * What a text is best translated into for somebody who reads `own`: into that, or if it is in that already
 * into the next of the languages his system knows, or English. Null: there is no other one.
 */
export function targetFor(text: string | null, own: Lang, system: readonly string[]): Lang | null {
  if (!text || languageOf(text) !== own) return own;
  const next = system.map((tag) => knownLang(tag)).find((lang) => lang && lang !== own);
  return next ?? (own === "en" ? null : "en");
}
