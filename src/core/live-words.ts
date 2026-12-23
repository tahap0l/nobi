// How people end a talk (src/core/live.ts `farewell`), in every language somebody may talk to the mascot in.
//
// `bye`: what ends one. A word that is as often said in the middle of a talk isn't here: "kapat" may mean the
// music, "bis morgen" when something is due. `greets`: what ends one and begins one: no goodbye in the very
// first line. `with`: what people say around it, so that nothing else is left of the line.

import type { Lang } from "../i18n/core";

export const FAREWELLS: Record<Lang, { bye: string; greets: string; with: string }> = {
  en: {
    bye: "bye|bye bye|bye-bye|goodbye|good bye|see you|see ya|see you later|see you soon|see you tomorrow|talk to you later|talk later|good night|take care|that's all|that is all|that's all for now|hang up|end the call|end the talk|gotta go|i have to go",
    greets: "",
    with: "ok|okay|alright|all right|well|then|now|so|thanks|thank you|thanks a lot|thank you very much|cheers|great|perfect|no|for now|for today|have a nice day|have a good day|nobi",
  },
  tr: {
    bye: "görüşürüz|sonra görüşürüz|görüşmek üzere|hoşça kal|hoşçakal|hoşça kalın|güle güle|bay bay|baybay|kendine iyi bak|iyi geceler|sonra konuşuruz|bu kadar yeter|hepsi bu|konuşmayı bitir|konuşmayı kapat|görüşmeyi bitir|görüşmeyi kapat|telefonu kapat|allahaısmarladık",
    greets: "iyi günler|iyi akşamlar",
    with: "tamam|tamamdır|peki|teşekkürler|teşekkür ederim|çok teşekkürler|çok teşekkür ederim|sağ ol|sağol|sağ olun|eyvallah|hadi|haydi|o zaman|şimdilik|bugünlük|yok|hayır|oldu|neyse|süper|harika|iyi|canım|nobi",
  },
  de: {
    bye: "tschüss|tschüs|tschüssi|tschau|auf wiedersehen|auf wiederhören|bis bald|bis später|bis dann|mach's gut|machs gut|gute nacht|schönen tag noch|schönen abend noch|das war's|das wars|das war alles|leg auf|ich muss los",
    greets: "ciao",
    with: "ok|okay|gut|alles klar|danke|danke schön|danke dir|vielen dank|na dann|dann|also|so|super|prima|nein|erstmal|für heute|nobi",
  },
  es: {
    bye: "adiós|hasta luego|hasta pronto|hasta la próxima|hasta la vista|nos vemos|chao|chau|cuídate|eso es todo|eso era todo|cuelga|me tengo que ir",
    greets: "buenas noches",
    with: "vale|ok|bueno|bien|muy bien|gracias|muchas gracias|pues|perfecto|genial|nada más|por ahora|por hoy|no|listo|nobi",
  },
  fr: {
    bye: "au revoir|à bientôt|à plus|à plus tard|à tout à l'heure|à la prochaine|bonne nuit|bonne journée|bonne soirée|c'est tout|raccroche|je dois y aller",
    greets: "salut|ciao",
    with: "ok|d'accord|merci|merci beaucoup|bon|bien|allez|alors|voilà|super|parfait|pour l'instant|pour aujourd'hui|non|nobi",
  },
  id: {
    bye: "sampai jumpa|sampai nanti|sampai jumpa lagi|dadah|selamat tinggal|selamat tidur|itu saja|cukup sekian|tutup telepon|akhiri percakapan",
    greets: "selamat malam",
    with: "ok|oke|baik|baiklah|ya|terima kasih|makasih|terima kasih banyak|sudah|dulu|untuk hari ini|tidak|nobi",
  },
  it: {
    bye: "arrivederci|a presto|a dopo|alla prossima|ci vediamo|ci sentiamo|buonanotte|buona notte|buona giornata|buona serata|è tutto|riattacca|devo andare",
    greets: "ciao|ciao ciao",
    with: "ok|va bene|bene|grazie|grazie mille|allora|perfetto|ottimo|per ora|per oggi|no|dai|nobi",
  },
  ja: {
    bye: "さようなら|さよなら|バイバイ|じゃあね|じゃね|またね|じゃあまた|また後で|また明日|またあとで|おやすみ|おやすみなさい|失礼します|以上です|電話を切って|通話を終了して",
    greets: "",
    with: "ありがとう|ありがとうございます|ありがとうございました|どうも|はい|うん|じゃあ|では|それでは|もう|大丈夫|大丈夫です|了解|ノビ|nobi",
  },
  ko: {
    bye: "안녕히 계세요|안녕히 가세요|잘 있어|잘 있어요|잘 가|다음에 봐|다음에 봐요|나중에 봐|나중에 봐요|또 봐|또 봐요|바이바이|잘 자|잘 자요|안녕히 주무세요|끊을게|끊을게요|이만 끊을게|그게 다야|전화 끊어",
    greets: "안녕",
    with: "네|응|그래|그럼|고마워|고마워요|감사합니다|알겠어|알겠습니다|좋아|이제|됐어|오늘은|노비|nobi",
  },
  nl: {
    bye: "doei|doeg|doei doei|tot ziens|tot straks|tot later|tot snel|tot de volgende keer|welterusten|slaap lekker|fijne dag|fijne avond|dat was het|dat is alles|hang op|ik moet gaan",
    greets: "dag",
    with: "ok|oké|goed|prima|top|bedankt|dank je|dank je wel|dankjewel|nou|dan|nee|voor nu|voor vandaag|nog|nobi",
  },
  pl: {
    bye: "do widzenia|do zobaczenia|do usłyszenia|na razie|pa|pa pa|papa|trzymaj się|dobranoc|miłego dnia|to wszystko|to tyle|rozłącz się|muszę lecieć",
    greets: "cześć",
    with: "ok|okej|dobra|dobrze|dzięki|dziękuję|dziękuję bardzo|no|no to|to|super|świetnie|nie|już|na dziś|nobi",
  },
  "pt-BR": {
    bye: "tchau|tchau tchau|até logo|até mais|até breve|até a próxima|até mais tarde|se cuida|é só isso|era só isso|encerra a ligação|encerrar a conversa|tenho que ir",
    greets: "boa noite",
    with: "ok|tá|tá bom|beleza|bom|obrigado|obrigada|muito obrigado|muito obrigada|valeu|então|legal|perfeito|por enquanto|por hoje|não|nobi",
  },
  ru: {
    bye: "пока|пока-пока|пока пока|до свидания|до встречи|до связи|увидимся|всего доброго|всего хорошего|спокойной ночи|это всё|это все|на этом всё|положи трубку|мне пора",
    greets: "",
    with: "ок|окей|хорошо|ладно|спасибо|большое спасибо|спасибо большое|ну|всё|все|давай|тогда|отлично|нет|на сегодня|ноби|nobi",
  },
  uk: {
    bye: "бувай|па-па|па па|до побачення|до зустрічі|до зв'язку|побачимось|побачимося|на все добре|усього найкращого|на добраніч|добраніч|це все|поклади слухавку|мені пора",
    greets: "",
    with: "ок|окей|добре|гаразд|дякую|дуже дякую|ну|все|давай|тоді|чудово|ні|на сьогодні|нобі|nobi",
  },
  vi: {
    bye: "tạm biệt|hẹn gặp lại|gặp lại sau|chúc ngủ ngon|ngủ ngon|vậy thôi|thế thôi|cúp máy|cúp máy nhé|bai bai|kết thúc cuộc gọi",
    greets: "chào nhé",
    with: "ok|được rồi|cảm ơn|cảm ơn nhé|cám ơn|cảm ơn nhiều|vâng|ừ|nhé|thôi|rồi|tốt|không|hôm nay|nobi",
  },
  "zh-Hans": {
    bye: "再见|拜拜|回头见|回见|下次聊|下次见|改天聊|明天见|晚安|就这样|就这些|挂了|挂断|挂电话",
    greets: "",
    with: "好的|好吧|好|谢谢你|谢谢|多谢|行|嗯|那|没事了|没有了|先|了|吧|啊|诺比|nobi",
  },
  "zh-Hant": {
    bye: "再見|掰掰|拜拜|回頭見|下次聊|下次見|改天聊|明天見|晚安|就這樣|就這些|掛了|掛斷|掛電話",
    greets: "",
    with: "好的|好吧|好|謝謝你|謝謝|多謝|行|嗯|那|沒事了|沒有了|先|了|吧|啊|諾比|nobi",
  },
};
