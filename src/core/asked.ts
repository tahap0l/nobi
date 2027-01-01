// Whether a line is meant for somebody who can think: a question, or work for the head ("translate …",
// "write …"). A time in such a line is part of it ("how do I say see you tomorrow in Italian"), and
// no wish for a note at that time.
//
// Told by few words: `asks` stand anywhere in the line, `first` only ask at its beginning (elsewhere they
// join two halves of it), `work` is what one tells a helper to do, where the verb stands in that language.

import type { Lang } from "../i18n/core";
import { TOLD_WORDS } from "./told-words";
import { dense, fold } from "./when";

interface AskWords {
  asks: string;
  first: string;
  work: string;
  /** The verb stands at the end. */
  last?: true;
  /** Of `work`, what one tells oneself with the same words: "yarın raporu yaz". */
  oneself?: string;
}

const ASK_WORDS: Record<Lang, AskWords> = {
  en: { asks: "what|what's|how|why|who|which|whose|should i|can i|could i", first: "is|are|do|does|did|was|were|will|would|where|when|can|could|should", work: "write|rewrite|translate|explain|summarize|summarise|give me|tell me|make this|make me|make a|plan a|plan my|turn this|convert|compare|suggest|find me|find a|list|describe|help me|correct|draft|shorten|improve|create|generate|show me" },
  tr: { asks: "ne|neler|neyi|neye|neden|niye|niçin|nasıl|kim|kimin|nerede|nereye|hangi|hangileri|kaç|nedir|mı|mi|mu|mü|mıyım|miyim|muyum|müyüm|mısın|misin", first: "", work: "yaz|çevir|açıkla|özetle|anlat|planla|öner|karşılaştır|düzelt|kısalt|planı yap|oluştur|hazırla|listele|değiştir|düzenle", last: true, oneself: "yaz|planla|planı yap|oluştur|hazırla|listele|değiştir|düzenle" },
  de: { asks: "was|warum|wieso|wer|welche|welcher|welches|wohin|woher|soll ich|kann ich", first: "wie|wo|wann|ist|sind|gibt|kann|darf|soll|muss|hat|war", work: "schreib|schreibe|übersetze|übersetz|erkläre|erklär|fasse|gib mir|sag mir, w|mach aus|mach daraus|plane|vergleiche|verbessere|korrigiere|hilf mir|zeig mir|nenne|erstelle|kürze" },
  es: { asks: "qué|cómo|por qué|quién|cuál|cuáles|dónde|cuánto|cuántos|cuántas|cuánta", first: "que|como|quien|cual|donde|cuanto|cuantos|es|hay|debo|debería|puedo", work: "escribe|escríbeme|traduce|explica|explícame|resume|dame|dime|haz un|haz una|planea|planifica|compara|corrige|mejora|ayúdame a|convierte|sugiere|muéstrame|crea|acorta" },
  fr: { asks: "comment|pourquoi|quel|quelle|quels|quelles|combien|est-ce que|qu'est-ce|ce qu'est|ce que c'est|c'est quoi|dois-je|puis-je", first: "que|quoi|qui|où|quand|est-il|est-ce|peut-on", work: "écris|écris-moi|traduis|explique|explique-moi|résume|donne-moi|dis-moi|fais un|fais une|planifie|compare|corrige|améliore|aide-moi à|convertis|propose|montre-moi|crée|raccourcis" },
  id: { asks: "bagaimana|kenapa|mengapa|siapa|berapa|apakah|apa|ngapain|di mana", first: "kapan|haruskah|bisakah", work: "tulis|tuliskan|terjemahkan|jelaskan|ringkas|beri|berikan|buatkan|rencanakan|bandingkan|perbaiki|bantu|ubah|sarankan|tunjukkan" },
  it: { asks: "che cosa|cosa|cos'è|cos'era|perché|quale|quali|quanto|quanti|quante|qual è", first: "come|chi|dove|quando|che|è|c'è|devo|posso", work: "scrivi|scrivimi|traduci|spiega|spiegami|riassumi|dammi|dimmi|fai un|fai una|pianifica|confronta|correggi|migliora|aiutami a|converti|suggerisci|mostrami|crea|accorcia" },
  ja: { asks: "何|なに|なぜ|どうして|どうやって|誰|どこ|どの|どれ|いくら|いくつ|ですか|ますか|でしょうか", first: "", work: "書いて|訳して|翻訳して|説明して|要約して|まとめて|比べて|比較して|直して|作って|提案して|考えて|フランス語で|英語で|英語にして|日本語にして|フランス語にして", last: true },
  ko: { asks: "뭐|뭔지|뭔가요|무엇|왜|어떻게|누구|어디|어느|얼마|인가요|나요|을까|할까", first: "몇", work: "써 줘|써줘|번역해 줘|번역해줘|설명해 줘|설명해줘|요약해 줘|요약해줘|비교해 줘|비교해줘|고쳐 줘|고쳐줘|만들어 줘|만들어줘|추천해 줘|추천해줘", last: true },
  nl: { asks: "hoe|waarom|welke|welk|hoeveel|moet ik|kan ik", first: "wat|wie|waar|wanneer|is|zijn|kan|mag", work: "schrijf|vertaal|leg uit|vat samen|geef me|vertel me|maak een|plan een|vergelijk|verbeter|corrigeer|help me|zet dit om|toon me|noem|verkort" },
  pl: { asks: "dlaczego|czemu|który|która|które|jaki|jaka|jakie|co to|co się", first: "jak|kto|gdzie|ile|kiedy|czy|czym|co jest|co mam|co robić|co zrobić|co zjeść|co ugotować|co obejrzeć", work: "napisz|przetłumacz|wyjaśnij|streść|podsumuj|daj mi|powiedz mi|zrób|zaplanuj|porównaj|popraw|pomóż mi|zamień|zaproponuj|pokaż|stwórz|skróć" },
  "pt-BR": { asks: "por que|quem|qual|quais|quanto|quantos|quantas|o que é", first: "o que|que|como|onde|quando|é|devo|posso|tem", work: "escreva|escreve|traduza|traduz|explique|explica|resuma|me dê|me dá|me diga|faça|planeje|compare|corrija|melhore|me ajude a|converta|sugira|mostre|crie|encurte" },
  ru: { asks: "почему|зачем|какой|какая|какие|какое|сколько|можно ли|нужно ли", first: "что|чем|чего|как|кто|где|куда|когда|чей", work: "напиши|переведи|объясни|перескажи|дай мне|расскажи|скажи мне|сделай|составь|спланируй|сравни|исправь|улучши|помоги|преобразуй|предложи|покажи|создай|сократи" },
  uk: { asks: "чому|навіщо|який|яка|які|яке|скільки", first: "що|чим|чого|як|хто|де|куди|коли|чий|чи", work: "напиши|переклади|поясни|перекажи|дай мені|розкажи|скажи мені|зроби|склади|сплануй|порівняй|виправ|покращ|допоможи|перетвори|запропонуй|покажи|створи|скороти" },
  vi: { asks: "gì|mấy giờ|tại sao|vì sao|thế nào|như thế nào|bao nhiêu|có nên|ở đâu", first: "ai|sao|nào|mấy|khi nào", work: "viết|dịch|giải thích|tóm tắt|cho tôi|kể|làm một|lập|so sánh|sửa|giúp tôi viết|chuyển|gợi ý|tạo|rút gọn" },
  "zh-Hans": { asks: "什么|怎么|怎样|为什么|谁|哪|多少|几个|吗|呢|如何|翻译成|译成", first: "", work: "写|翻译|解释|总结|给我|告诉我|帮我写|做一个|计划|比较|修改|改写|转换|推荐|列出|用法语|用英语" },
  "zh-Hant": { asks: "什麼|怎麼|怎樣|為什麼|誰|哪|多少|幾個|嗎|呢|如何|翻譯成|譯成", first: "", work: "寫|翻譯|解釋|總結|給我|告訴我|幫我寫|做一個|計劃|比較|修改|改寫|轉換|推薦|列出|用法語|用英語" },
};

const esc = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ready = new Map<Lang, { question: RegExp; work: RegExp; oneself: RegExp; past: RegExp }>();

function rules(lang: Lang) {
  const known = ready.get(lang);
  if (known) return known;
  const w = ASK_WORDS[lang];
  const loose = dense(lang) || lang === "ko";
  const any = (list: string, f: (x: string) => string) => list.split("|").filter(Boolean).map((x) => esc(f(x))).join("|") || "(?!)";
  // Whole words, without look-behind: the web views of macOS 11 to 13.2 refuse it.
  const [l, r] = loose ? ["", ""] : ["(?:^|[^\\p{L}\\p{N}])", "(?![\\p{L}\\p{N}])"];
  const f = (x: string) => fold(x, lang);
  const made = {
    // Anywhere with its marks, as "qué" asks and "que" doesn't; at the beginning also without them.
    question: new RegExp(`${l}(?:${any(w.asks, (x) => own(x, lang))})${r}|^(?:${any(`${w.asks}|${w.first}`, f)})${r}`, "u"),
    work: w.last
      ? new RegExp(`${l}(?:${any(w.work, f)})(?:ar misin|er misin|ir misin|sana|sene|ください|下さい|요)?(?:$|\\s*:)`, "u")
      : new RegExp(`^(?:请|請)?(?:${any(w.work, f)})${r}`, "u"),
    oneself: new RegExp(w.oneself ? `${l}(?:${any(w.oneself, f)})$` : "(?!)", "u"),
    past: new RegExp(`${l}(?:${any(TOLD_WORDS[lang].past, lang === "vi" ? (x) => own(x, lang) : f)})${r}`, "u"),
  };
  ready.set(lang, made);
  return made;
}

/** Small letters, their marks kept. */
const own = (text: string, lang: Lang) => text.toLocaleLowerCase(lang).replace(/[’`´]/g, "'");

/** A question: by its sign, or by its words. */
export function asksSomething(line: string, lang: Lang): boolean {
  // "Do not forget the dentist" asks nothing.
  const said = own(line.trim(), lang).replace(lang === "en" ? /^do not\s/ : /^[¿¡]+/, "");
  return /[?？]\s*$/.test(line) || rules(lang).question.test(said) || rules(lang).question.test(fold(said, lang));
}

/** What a question says before the first word that asks: "yarın görüşmem var | ne giysem"; all of it where only its sign asks. */
export function beforeAsking(line: string, lang: Lang): string {
  const said = own(line, lang);
  const at = rules(lang).question.exec(said)?.index ?? line.length;
  // A letter that has become two in small ones would move the place.
  return said.length === line.length ? line.slice(0, at).trimEnd() : "";
}

/** Something that has been, or a feeling, and no wish: "the meeting was at 3 yesterday", "every day I love you more". */
export function isTold(line: string, lang: Lang): boolean {
  const said = fold(line.trim(), lang);
  // In Vietnamese the marks make the word: "đêm qua" is last night, "đem quà" brings a present.
  const { past } = rules(lang);
  const { ends, yet } = TOLD_WORDS[lang];
  // "Kom morgen niet te laat" is said before it, "de trein was 10 minuten te laat" after.
  if (yet?.test(said)) return false;
  return past.test(lang === "vi" ? own(line.trim(), lang) : said) || !!ends && (ends.test(said) || ends.test(own(line.trim(), lang)));
}

/** Work for the head. */
export function isWork(line: string, lang: Lang): boolean {
  return rules(lang).work.test(fold(line.trim().replace(/[?？!.。！]+$/, ""), lang));
}

/**
 * Work, but the user's own: "cuma sunumu hazırla". `line` begins with its time, `about` is the rest of it.
 * "Cuma için davet yaz" and "geç kalacağım diye mesaj yaz" are still for a helper.
 */
export function isForOneself(line: string, about: string, lang: Lang): boolean {
  const [whole, rest] = [fold(line, lang), fold(about, lang)];
  return !whole.startsWith(rest.split(" ")[0]) && rest.split(" ").length <= 4 && !/[,;]|: |(?:^| )(?:icin|diye) /.test(whole) && rules(lang).oneself.test(rest);
}
