// How people say that something is to be taken off: "cancel the meeting", "toplantıyı iptal et", "会議をキャンセルして".
// Read by cancel.ts, beside the things of not-words.ts ("cancel the timer" is said there already). A new language is a
// row here.

import type { Lang } from "../i18n/core";

export interface CancelWords {
  /** Taking off whatever is named, as it is told: "…" stands for what is taken off. What only tells of it ("… was cancelled") asks for nothing. */
  drop: string;
  /** Those of the things (not-words.ts) that count down and are stopped; the others may be a note as well. */
  timers: string;
  /** What says nothing of which one is meant, around it and in it: "please", "the", "my", "all". */
  small: string;
  /** With one of these in the line it is not taken off: "don't cancel …". Where the verb says so by its ending, it is no word of `drop`. */
  no: string;
  /**
   * How a time is said to be the thing's own, which makes the line a cancellation and no reminder to cancel: by the time's
   * own ending (`own`: "3'te|ki"), by a word before it ("la reunión *de* mañana"), by a mark behind it ("tomorrow*'s*",
   * "明日*の*"), or by standing between such a word and the thing ("*the* 3pm *meeting*").
   */
  its?: { own?: RegExp; before?: string; behind?: string; between?: string };
}

export const CANCEL_WORDS: Record<Lang, CancelWords> = {
  en: {
    drop: "cancel …|delete …|remove …|call off …|scrap …|erase …|get rid of …",
    timers: "timer|timers|countdown|countdowns|stopwatch",
    small: "the|a|an|my|our|your|this|that|these|those|all|every|any|please|pls|can|could|would|will|you|for|of|on|at|in|to|from|about|with|it|one|ones|now|just|next|scheduled|upcoming|existing",
    no: "don't|do not|dont|never|not|no",
    its: { behind: "'s", between: "the|my|our|this|that" },
  },
  tr: {
    drop: "… iptal et|… iptal edin|… iptal eder misin|… iptal edebilir misin|… iptal|… sil|… silin|… siler misin|… silebilir misin|… kaldır|… kaldırın|… kaldırır mısın",
    timers: "sayaç|zamanlayıcı|timer|kronometre|geri sayım",
    small: "lütfen|şu|bu|o|benim|bizim|tüm|bütün|hepsini|hepsi|olan|günkü|sonraki|için|ile|bir|tane|artık",
    no: "sakın|asla",
    // "3'te|ki", "yarın|ki", "bugün|kü"; "iki" is two.
    its: { own: /(?:[dt][ae]|gun|\p{L}{4,})k[iu](?:l[ae]r)?(?:n?[iu]|n?[dt][ae]n?|[yn]?[ae])?$/u },
  },
  de: {
    drop: "… absagen|… löschen|… streichen|… entfernen|… stornieren|sag … ab|sage … ab|lösch …|lösche …|streich …|streiche …|entferne …|storniere …",
    timers: "timer|countdown|stoppuhr|eieruhr",
    small: "der|die|das|den|dem|des|ein|eine|einen|einem|mein|meine|meinen|meinem|unser|unsere|unseren|alle|allen|bitte|von|vom|für|über|mit|zum|zur|am|im|um|mal|doch|nächste|nächsten|nächstes",
    no: "nicht|kein|keine|keinen|nie|niemals",
    its: { before: "von|vom" },
  },
  es: {
    drop: "cancela …|cancelar …|cancele …|borra …|borrar …|borre …|elimina …|eliminar …|elimine …|quita …|quitar …|anula …|anular …|suprime …",
    timers: "temporizador|temporizadores|timer|cronómetro|cuenta atrás|cuenta regresiva",
    small: "el|la|los|las|un|una|mi|mis|nuestro|nuestra|todos|todas|todo|toda|por|favor|porfa|de|del|para|sobre|con|al|que|ese|esa|este|esta|próximo|próxima|siguiente",
    no: "no|nunca|jamás",
    its: { before: "de|del" },
  },
  fr: {
    drop: "annule …|annuler …|annulez …|supprime …|supprimer …|supprimez …|efface …|effacer …|enlève …|enlever …|retire …|retirer …",
    timers: "minuteur|minuteurs|minuterie|compte à rebours|chronomètre|chrono|timer",
    small: "le|la|les|un|une|mon|ma|mes|notre|nos|tous|toutes|tout|toute|il|te|vous|plaît|stp|svp|de|du|des|pour|sur|avec|au|aux|ce|cette|ces|prochain|prochaine",
    no: "ne|pas|jamais",
    its: { before: "de|du|d'" },
  },
  id: {
    drop: "batalkan …|batal …|batalin …|hapus …|hapuskan …|hapusin …",
    timers: "timer|hitung mundur|stopwatch|pewaktu",
    small: "tolong|yang|itu|ini|semua|saya|aku|kami|kita|untuk|tentang|soal|dengan|dong|ya|si|berikutnya",
    no: "jangan|tidak|tak|nggak|gak|ga|enggak",
  },
  it: {
    drop: "annulla …|annullare …|annulli …|cancella …|cancellare …|elimina …|eliminare …|togli …|togliere …|rimuovi …|rimuovere …|disdici …|disdire …",
    timers: "timer|conto alla rovescia|cronometro",
    small: "il|lo|la|i|gli|le|un|una|uno|mio|mia|miei|mie|nostro|nostra|tutti|tutte|tutto|per|favore|di|del|della|dei|delle|dello|su|sul|sulla|con|al|alla|quel|quella|questo|questa|prossimo|prossima",
    no: "non|mai",
    its: { before: "di|del|della|delle|dei|d'" },
  },
  ja: {
    drop: "…をキャンセルしてください|…をキャンセルして|…をキャンセル|…キャンセルして|…キャンセル|…を取り消してください|…を取り消して|…を取り消し|…取り消して|…取り消し|…を削除してください|…を削除して|…を削除|…削除して|…削除|…を消してください|…を消して|…消して|…を中止して|…を中止|…中止",
    timers: "タイマー|カウントダウン",
    small: "してください|お願いします|お願い|ください|下さい|して|全部|すべて|全て|私の|僕の|その|あの|この|次の",
    no: "ないで|するな",
    its: { behind: "の" },
  },
  ko: {
    drop: "… 취소해 주세요|… 취소해주세요|… 취소해 줘|… 취소해줘|… 취소해|… 취소|… 삭제해 주세요|… 삭제해주세요|… 삭제해 줘|… 삭제해줘|… 삭제해|… 삭제|… 지워 주세요|… 지워 줘|… 지워줘|… 지워|… 없애 줘|… 없애줘",
    timers: "타이머|카운트다운|스톱워치",
    small: "제발|좀|그|이|저|내|제|우리|모든|전부|다|해 주세요|해주세요|해 줘|해줘|주세요|해|줘|다음",
    no: "하지 마|하지마|하지 말",
    its: { behind: "의" },
  },
  nl: {
    drop: "annuleer …|… annuleren|verwijder …|… verwijderen|schrap …|… schrappen|wis …|… wissen|zeg … af|… afzeggen",
    timers: "timer|timers|kookwekker|aftelling|stopwatch",
    small: "de|het|een|mijn|onze|ons|alle|alsjeblieft|alstublieft|aub|van|voor|over|met|op|die|dat|deze|dit|even|volgende",
    no: "niet|geen|nooit",
    its: { before: "van" },
  },
  pl: {
    drop: "anuluj …|anulować …|odwołaj …|odwołać …|usuń …|usunąć …|skasuj …|skasować …|wykreśl …|wykreślić …",
    timers: "minutnik|odliczani|stoper|timer",
    small: "proszę|ten|ta|to|tę|te|moje|moja|mój|moją|nasze|nasz|naszą|wszystkie|wszystkich|na|z|o|w|do|dla|następny|następne|następną",
    no: "nie|nigdy",
  },
  "pt-BR": {
    drop: "cancela …|cancele …|cancelar …|apaga …|apague …|apagar …|exclui …|exclua …|excluir …|remove …|remova …|remover …|desmarca …|desmarque …|desmarcar …|tira …|tire …|tirar …|deleta …|delete …|deletar …",
    timers: "timer|timers|temporizador|temporizadores|contagem regressiva|cronômetro",
    small: "o|a|os|as|um|uma|meu|minha|meus|minhas|nosso|nossa|todos|todas|todo|toda|por|favor|de|da|do|das|dos|para|pra|sobre|com|ao|esse|essa|este|esta|próximo|próxima",
    no: "não|nunca|jamais",
    its: { before: "de|da|do" },
  },
  ru: {
    drop: "отмени …|отменить …|отмените …|удали …|удалить …|удалите …|убери …|убрать …|сотри …|стереть …|вычеркни …",
    timers: "таймер|отсчёт|секундомер",
    small: "пожалуйста|этот|эту|это|эти|мой|мою|моё|мои|наш|нашу|все|всё|на|в|о|об|у|с|про|для|следующий|следующую|следующее",
    no: "не|никогда",
  },
  uk: {
    drop: "скасуй …|скасувати …|скасуйте …|відміни …|відмінити …|видали …|видалити …|видаліть …|прибери …|прибрати …|викресли …|зітри …",
    timers: "таймер|відлік|секундомір",
    small: "будь|ласка|цей|цю|це|ці|мій|мою|моє|мої|наш|нашу|всі|усі|все|на|в|о|об|у|з|про|для|наступний|наступну|наступне",
    no: "не|ніколи",
  },
  vi: {
    drop: "hủy bỏ …|huỷ bỏ …|hủy …|huỷ …|xóa bỏ …|xoá bỏ …|xóa …|xoá …",
    timers: "hẹn giờ|đếm ngược|bấm giờ|timer",
    small: "làm ơn|giúp|cái|của|tôi|mình|tất cả|các|những|về|với|đi|nhé|giùm|hộ|tiếp theo",
    no: "đừng|không",
  },
  "zh-Hans": {
    drop: "取消…|删除…|删掉…|去掉…|撤销…|把…取消掉|把…取消|把…删除|把…删掉|…取消掉|…取消|…删除|…删掉",
    timers: "计时器|倒计时|定时器|计时|秒表",
    small: "请|帮我|把|我的|那个|这个|所有|全部|关于|有关|下一个|下个|的|了|吧|掉|一下",
    no: "别|不要|不用|不能|勿",
    its: { behind: "的" },
  },
  "zh-Hant": {
    drop: "取消…|刪除…|刪掉…|去掉…|撤銷…|把…取消掉|把…取消|把…刪除|把…刪掉|…取消掉|…取消|…刪除|…刪掉",
    timers: "計時器|倒數計時|倒數|定時器|計時|碼錶",
    small: "請|幫我|把|我的|那個|這個|所有|全部|關於|有關|下一個|下個|的|了|吧|掉|一下",
    no: "別|不要|不用|不能|勿",
    its: { behind: "的" },
  },
};
