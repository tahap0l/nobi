// How somebody says, in the seventeen languages, when an agent is to begin that isn't to begin now, for send-later.ts. Times
// and days are read by when.ts; these are the words round a plan's limit and round another session.
//
// Patterns, whatever the letters' size. What stands behind the one that is waited for ("is done") is `done` in until-words.ts.

import type { Lang } from "../i18n/core";

export interface LaterWords {
  /** "when my limit resets": the whole phrase. */
  limit: string;
  /** Before the one that is waited for: "when shop-web is done"; "" where nothing stands there. */
  when: string;
  /** In front of a time, or behind it where a language has it there: then something is to be over by it, or lasts as long. */
  not: string;
}

export const LATER_WORDS: Record<Lang, LaterWords> = {
  en: {
    limit: "(?:when|once|after|as soon as) (?:my |the |your |its )?(?:(?:usage|plan|rate|token|weekly|(?:5|five)[- ]hour|claude(?: code)?|codex)(?:['’]s)? )*(?:limits?|quota|plan|usage)(?: (?:has|have|is|are|gets?))?(?: been)? (?:resets?|renews?|renewed|refresh(?:es|ed)?|back|over|lifted)|after (?:my |the )?(?:limit |usage )?reset",
    when: "when|once|after|as soon as", not: "by|before|until|till|since|from|for|within",
  },
  tr: {
    limit: "(?:(?:kullanım|plan|haftalık|(?:5|beş) saatlik|claude(?: code)?|codex)(?:['’]?n?[ıiuü]n)? )*(?:limit|kota)(?:im|in|i|iniz|imiz|m|n|sı|lar|ler)? ?(?:yenilen(?:ince|diğinde|dikten sonra)|sıfırlan(?:ınca|dığında|dıktan sonra)|geri gel(?:ince|diğinde)|aç(?:ılınca|ıldığında))",
    when: "", not: "kadar|önce|içinde|boyunca|için|beri",
  },
  de: {
    limit: "(?:wenn|sobald|nachdem) (?:mein |das |dein |sein )?(?:(?:nutzungs|plan|wochen|claude|codex)[- ]?)?(?:limit|kontingent) (?:wieder (?:da|frei|verfügbar) ist|zurückgesetzt (?:wird|ist|wurde)|sich (?:zurücksetzt|erneuert)|erneuert (?:wird|ist|wurde)|vorbei ist)|nach dem (?:limit-?)?reset",
    when: "wenn|sobald|nachdem", not: "bis|vor|seit|für|innerhalb",
  },
  es: {
    limit: "(?:cuando|en cuanto|una vez que|después de que) (?:(?:mi |el |tu |la )?(?:límite|cuota|plan)(?: de uso)? )?(?:se )?(?:renueven?|reinicien?|restablezcan?|restauren?|vuelvan?)(?: (?:mi |el |tu |la )?(?:límite|cuota|plan)(?: de uso)?)?",
    when: "cuando|en cuanto|una vez que|después de que", not: "hasta|antes|desde|durante|por|para",
  },
  fr: {
    limit: "(?:quand|dès que|lorsque|une fois que|après que) (?:ma |mon |la |le )?(?:limite|quota|forfait)(?: d['’]utilisation)? (?:se |sera |est |a été |aura été )?(?:réinitialis(?:e|é|ée)|renouvel(?:le|é|ée)|de retour|reven(?:u|ue))",
    when: "quand|dès que|lorsque|une fois que|après que", not: "avant|jusqu|depuis|d['’]ici|pendant|pour",
  },
  it: {
    limit: "(?:quando|appena|non appena|una volta che|dopo che) (?:(?:il mio |il |la mia |la )?(?:limite|quota|piano)(?: di utilizzo)? )?(?:si )?(?:è )?(?:rinnova|azzera|ripristina|resetta)(?:to|ta)?(?: (?:il mio |il |la mia |la )?(?:limite|quota|piano)(?: di utilizzo)?)?",
    when: "quando|appena|non appena|una volta che|dopo che", not: "entro|prima|fino|da|dal|dalle|per",
  },
  "pt-BR": {
    limit: "(?:quando|assim que|depois que|logo que) (?:(?:o meu |a minha |o |a |meu |minha )?(?:limite|cota|plano)(?: de uso)? )?(?:se )?(?:for )?(?:renovar|renovado|renovada|resetar|resetado|reiniciar|redefinido|redefinida|voltar|zerar)(?: (?:o meu |a minha |o |a |meu |minha )?(?:limite|cota|plano)(?: de uso)?)?",
    when: "quando|assim que|depois que|logo que", not: "até|antes|desde|durante|por|para",
  },
  nl: {
    limit: "(?:als|wanneer|zodra|nadat) (?:mijn |de |het |je )?(?:gebruiks|plan|week)?(?:limiet|quotum|tegoed) (?:weer )?(?:is |wordt )?(?:gereset|vernieuwd|hersteld|terug|voorbij|vrij|reset|zich vernieuwt)(?: (?:is|wordt))?",
    when: "als|wanneer|zodra|nadat", not: "voor|tot|sinds|uiterlijk|gedurende|binnen",
  },
  pl: {
    limit: "(?:jak|kiedy|gdy|jak tylko|gdy tylko) (?:(?:mój |mi )?(?:limit|pakiet|plan)(?: użycia)? )?(?:mi )?(?:się )?(?:odnowi|zresetuje|wróci|odświeży)(?: się)?(?: (?:mój |mi )?(?:limit|pakiet|plan))?|po (?:odnowieniu|resecie) limitu",
    when: "jak|kiedy|gdy|jak tylko|gdy tylko", not: "do|przed|od|przez|na",
  },
  ru: {
    limit: "(?:когда|как только|после того как) (?:(?:мой |у меня )?(?:лимит|квота)(?: использования)? )?(?:обновится|сбросится|восстановится|вернётся|вернется)(?: (?:мой |моя )?(?:лимит|квота))?|после (?:сброса|обновления) лимита",
    when: "когда|как только|после того как", not: "до|к|с|со|на|в течение",
  },
  uk: {
    limit: "(?:коли|щойно|як тільки|після того як) (?:(?:мій |моя )?(?:ліміт|квота)(?: використання)? )?(?:оновиться|скинеться|відновиться|повернеться)(?: (?:мій |моя )?(?:ліміт|квота))?|після (?:скидання|оновлення) ліміту",
    when: "коли|щойно|як тільки|після того як", not: "до|к|з|із|на|протягом",
  },
  vi: {
    limit: "(?:khi nào|khi|sau khi|ngay khi) (?:giới hạn|hạn mức)(?: sử dụng)?(?: của (?:tôi|mình))? (?:được )?(?:đặt lại|làm mới|reset|khôi phục)",
    when: "khi nào|khi|sau khi|ngay khi", not: "trước|đến|tới|từ|trong",
  },
  id: {
    limit: "(?:kalau|saat|ketika|begitu|setelah) (?:batas|limit|kuota)(?: penggunaan)?(?:ku|nya| saya| aku)? (?:sudah |udah )?(?:direset|reset|diperbarui|pulih|kembali)",
    when: "kalau|saat|ketika|begitu|setelah", not: "sebelum|sampai|hingga|dari|sejak|selama",
  },
  ja: {
    limit: "(?:利用|使用)?(?:上限|制限|リミット|枠)が?(?:リセットされたら|リセット後に?|回復したら|戻ったら|更新されたら|解除されたら)",
    when: "", not: "まで|までに|から|以内に?|間",
  },
  ko: {
    limit: "(?:사용 ?)?(?:한도|제한|리밋)(?:가|이)? ?(?:초기화되면|리셋되면|재설정되면|갱신되면|풀리면|돌아오면)",
    when: "", not: "까지|부터|전에?|동안|이내에?",
  },
  "zh-Hans": {
    limit: "(?:等到|等|当)?(?:我的)?(?:使用|用量)?(?:额度|限额|限制|配额)(?:重置|恢复|刷新)(?:了|之后|以后|后|的时候|时)?",
    when: "等到|等|当", not: "之前|以前|前|为止|之内|以内|内",
  },
  "zh-Hant": {
    limit: "(?:等到|等|當)?(?:我的)?(?:使用|用量)?(?:額度|限額|限制|配額)(?:重置|重設|恢復|重新整理)(?:了|之後|以後|後|的時候|時)?",
    when: "等到|等|當", not: "之前|以前|前|為止|之內|以內|內",
  },
};
