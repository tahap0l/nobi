// A line that says NOT to do what we could (src/core/wish.ts with the words of src/core/not-words.ts): no timer, alarm,
// reminder or note comes of it by itself, typed or said, whatever time is in it. And beside it what looks alike and is a
// wish: "don't forget the meeting at 3", "remind me not to eat at 5", "yarın 9'da yüzme".

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { NOT_WORDS } = await import("../src/core/not-words.ts");
const { orderIn } = await import("../src/core/aloud.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Thursday, 24 December 2026, one o'clock. */
const NOW = new Date(2026, 11, 24, 13, 0);

/** Not to set, start, add, note or remind; to cancel, stop or delete; and to do nothing. */
const NOT = {
  en: [
    "don't set a timer for 5 minutes", "do not start a timer for 20 minutes", "dont set an alarm for 7", "never set a timer for 5 minutes", "please don't set another timer for 5 minutes",
    "don't remind me at 5 to call", "do not remind me tomorrow at 9", "you don't have to remind me at 5", "no need to remind me at 5", "don't wake me at 7", "don't add a reminder for tomorrow at 5",
    "don't note the meeting at 3", "no timer for 5 minutes", "I don't need a reminder at 5", "I don't want an alarm at 7", "cancel the 5 minute timer", "cancel my alarm at 7", "stop the 10 minute timer",
    "delete the reminder at 5", "turn off the alarm at 7", "turn the alarm off at 7", "remove my 3pm reminder", "delete all reminders for tomorrow", "clear the timer for 5 minutes", "do nothing in 5 minutes",
    "don't do anything in 5 minutes", "in 5 minutes do nothing", "don't start it in 5 minutes", "stop reminding me every day at 9", "quit reminding me at 5", "don't bother reminding me at 5",
    "you shouldn't remind me at 5", "please do not remind me about the meeting at 5", "disable the alarm at 7", "silence the alarm at 7", "shut off the alarm at 7", "forget the reminder at 5",
    "never mind the 5 minute timer", "cancel tomorrow's alarm", "delete tomorrow's 9 am reminder", "no alarm tomorrow", "5 min timer cancel", "cancel timer 5 min", "timer off in 5 minutes", "undo the reminder at 5",
    "skip the alarm at 7 tomorrow", "I said don't set a timer for 5 minutes", "can you not remind me at 5", "please cancel my 7 am alarm", "cancel the reminder for tomorrow at 9", "stop my 25 minute timer",
    "don't put it in my notes tomorrow",
  ],
  tr: [
    "5 dk sayac kurma", "5 dk sayaç kurma", "5 dakikalık sayaç başlatma", "sayaç kurma 5 dk", "yarın 7'ye alarm kurma", "5 dk sonra kurma", "5'te bana hatırlatma", "bana yarın 9'da hatırlatma",
    "yarın 5'te aramayı hatırlatma", "toplantıyı 3'te hatırlatma", "beni 7'de uyandırma", "yarın 9'da hatırlatmana gerek yok", "yarına hatırlatma ekleme", "5 dk sayacı iptal et", "5 dakikalık sayacı durdur",
    "7 alarmını kapat", "alarmı 7'de kapat", "yarın 9'daki hatırlatmayı sil", "5 dk sayaç iptal", "yarınki hatırlatmaları sil", "5 dakika sonra hiçbir şey yapma", "5 dk sonra hiç bir şey yapma",
    "7'de alarm istemiyorum", "5 dk sayaca gerek yok", "yarın 9'da haber verme", "artık bana 9'da hatırlatma", "lütfen yarın 9'da hatırlatma yapma", "sakın 5 dakikaya alarm kurma", "yarın sabah 7 alarmını iptal et",
    "7 alarmını sil", "yarınki alarmı kaldır", "5 dakikalık sayacı kapat", "sayacı durdur 5 dk", "5 dk timer kurma", "5 dakika kurma", "alarm kurma yarın 7'ye", "yarın 9'daki hatırlatmayı iptal eder misin",
    "bana 5'te haber verme", "5 dk sonra uyandırma beni", "hatırlatıcı ekleme yarın 9'a", "yarın 9'a not alma", "7'deki alarmı istemiyorum", "5 dakikalık alarmı boşver", "hatırlatma kurma yarın 9'a",
    "saat 7'ye alarm koyma",
  ],
  de: [
    "stell keinen Timer für 5 Minuten", "stelle keinen Wecker um 7", "keinen Timer für 5 Minuten", "starte den Timer für 5 Minuten nicht", "Timer für 5 Minuten nicht starten", "erinnere mich nicht um 5 an den Anruf",
    "erinnere mich um 5 nicht an den Anruf", "erinnere mich morgen um 9 nicht", "du brauchst mich um 5 nicht zu erinnern", "weck mich nicht um 7", "notiere das Treffen um 3 nicht", "lösch den Wecker um 7",
    "lösche die Erinnerung um 5", "Wecker um 7 löschen", "Wecker um 7 ausschalten", "brich den Timer für 5 Minuten ab", "stoppe den Timer für 5 Minuten", "Timer für 5 Minuten abbrechen", "schalte den Wecker um 7 aus",
    "mach in 5 Minuten nichts", "in 5 Minuten nichts tun", "kein Wecker um 7", "bitte nicht um 7 wecken", "ich will keinen Timer für 5 Minuten", "stell den Wecker um 7 ab", "Wecker 7 Uhr aus", "Timer 5 Minuten stopp",
    "lass den Timer für 5 Minuten", "vergiss den Wecker um 7", "Erinnerung um 5 weg", "erinner mich nicht um 5", "nicht erinnern um 5", "Erinnerung morgen um 9 löschen", "Alarm um 7 deaktivieren",
    "setz keinen Alarm um 7", "füge keine Notiz für morgen hinzu", "schreib das nicht auf morgen um 9", "Timer abbrechen 5 Minuten",
  ],
  es: [
    "no pongas un temporizador de 5 minutos", "no pongas una alarma a las 7", "no me recuerdes a las 5 que llame", "no me avises en 5 minutos", "no me despiertes a las 7",
    "no añadas un recordatorio para mañana a las 5", "cancela el temporizador de 5 minutos", "cancela la alarma de las 7", "borra el recordatorio de las 5", "apaga la alarma de las 7",
    "elimina el recordatorio de mañana", "sin alarma a las 7", "no quiero una alarma a las 7", "no hagas nada en 5 minutos", "por favor no pongas ningún temporizador de 5 minutos", "quita la alarma de las 7",
    "no quiero que me despiertes a las 7", "ya no me recuerdes a las 5", "cancela el recordatorio de mañana a las 9", "temporizador de 5 minutos no", "desactiva el despertador de las 7", "no me lo recuerdes a las 5",
    "5 minutos sin temporizador",
  ],
  fr: [
    "ne mets pas de minuteur de 5 minutes", "mets pas d'alarme à 7h", "ne me rappelle pas à 17h d'appeler", "ne me réveille pas à 7h", "ne me préviens pas dans 5 minutes", "n'ajoute pas de rappel pour demain à 17h",
    "ne note pas la réunion à 15h", "annule le minuteur de 5 minutes", "annule l'alarme de 7h", "supprime le rappel de 17h", "arrête le minuteur de 5 minutes", "éteins l'alarme de 7h", "pas d'alarme à 7h",
    "ne fais rien dans 5 minutes", "s'il te plaît ne mets pas de minuteur de 5 minutes", "enlève le réveil de 7h", "je ne veux pas de réveil à 7h", "ne me réveille pas demain à 7h",
    "supprime le rappel de demain à 9h", "minuteur de 5 minutes annulé", "plus de rappel à 17h", "ne m'avertis pas à 17h", "ne lance pas le minuteur de 5 minutes", "désactive l'alarme de demain à 7h",
  ],
  id: [
    "jangan pasang timer 5 menit", "jangan pasang alarm jam 7", "jangan ingatkan aku jam 5", "tidak usah ingatkan saya besok jam 9", "jangan bangunkan aku jam 7", "batalkan timer 5 menit", "batalkan alarm jam 7",
    "hapus pengingat jam 5", "matikan alarm jam 7", "hentikan timer 5 menit", "tanpa alarm jam 7", "jangan lakukan apa-apa 5 menit lagi", "tolong jangan pasang timer 5 menit", "hapus alarm jam 7",
    "aku tidak mau alarm jam 7", "besok jam 7 jangan bangunkan aku", "hapus pengingat besok jam 9", "jangan catat ini besok jam 5", "matikan alarm besok jam 7", "timer 5 menit batalkan", "gak usah ingetin aku jam 5",
  ],
  it: [
    "non impostare un timer di 5 minuti", "non mettere la sveglia alle 7", "non ricordarmi alle 5 di chiamare", "non mi svegliare alle 7", "non avvisarmi tra 5 minuti",
    "non aggiungere un promemoria per domani alle 5", "annulla il timer di 5 minuti", "cancella la sveglia delle 7", "elimina il promemoria delle 5", "spegni la sveglia alle 7", "ferma il timer di 5 minuti",
    "niente sveglia alle 7", "non fare niente tra 5 minuti", "per favore non mettere nessun timer di 5 minuti", "togli la sveglia delle 7", "non voglio la sveglia alle 7", "domani alle 7 non svegliarmi",
    "cancella il promemoria di domani alle 9", "non segnare niente alle 5", "disattiva la sveglia di domani alle 7", "timer di 5 minuti no", "non avviare il timer di 5 minuti",
  ],
  ja: [
    "5分のタイマーをかけないで", "5分タイマーをセットしないで", "7時のアラームを設定しないで", "5時にリマインドしないで", "明日9時に知らせないで", "7時に起こさないで", "5分のタイマーを止めて", "7時のアラームをキャンセル", "5時のリマインダーを削除", "7時のアラームを消して", "5分のタイマーはいらない", "5分後に何もしないで", "5分のタイマーはセットしなくていいです",
    "明日7時のアラームを消してください", "7時の目覚ましはいりません", "明日7時に起こさなくていい", "明日9時のリマインダーを消して", "5時にメモしないで", "明日7時のアラームをオフにして", "タイマー5分は中止", "5時に通知しないでください",
  ],
  ko: [
    "5분 타이머 맞추지 마", "7시 알람 맞추지 마", "5시에 알려 주지 마", "내일 9시에 알려주지 마", "7시에 깨우지 마", "5분 타이머 취소해 줘", "7시 알람 꺼 줘", "5시 알림 삭제해 줘", "5분 타이머를 멈춰 줘", "5분 타이머 필요 없어", "5분 뒤에 아무것도 하지 마", "5분 타이머 설정하지 마세요", "내일 7시 알람 지워 줘",
    "7시 알람은 필요 없어요", "내일 7시에 깨우지 마세요", "내일 9시 알림을 삭제해 줘", "5시에 메모하지 마", "내일 7시 알람 끄기", "타이머 5분 취소", "5시에 안 알려 줘도 돼",
  ],
  nl: [
    "zet geen timer voor 5 minuten", "zet geen wekker om 7 uur", "geen timer voor 5 minuten", "herinner me niet om 5 uur aan het bellen", "herinner me om 5 uur niet aan het bellen", "maak me niet wakker om 7 uur",
    "waarschuw me niet over 5 minuten", "annuleer de timer van 5 minuten", "verwijder de herinnering van 5 uur", "zet de wekker van 7 uur uit", "stop de timer van 5 minuten", "wekker van 7 uur uitzetten",
    "doe niets over 5 minuten", "zet alsjeblieft geen timer van 5 minuten", "haal de wekker van 7 uur weg", "ik wil geen wekker om 7 uur", "maak me morgen om 7 uur niet wakker",
    "verwijder de herinnering voor morgen om 9 uur", "noteer dat niet om 5 uur", "schakel de wekker van 7 uur uit", "timer van 5 minuten stoppen", "je hoeft me om 5 uur niet te herinneren",
  ],
  pl: [
    "nie ustawiaj minutnika na 5 minut", "nie ustawiaj budzika na 7:00", "nie przypominaj mi o 5 o telefonie", "nie musisz mi przypominać jutro o 9", "nie budź mnie o 7", "nie dodawaj przypomnienia na jutro o 5",
    "anuluj minutnik na 5 minut", "wyłącz budzik o 7", "usuń przypomnienie o 5", "zatrzymaj minutnik na 5 minut", "bez budzika o 7", "nic nie rób za 5 minut", "proszę nie ustawiaj minutnika na 5 minut",
    "usuń budzik na 7:00", "nie chcę budzika o 7", "jutro o 7 mnie nie budź", "usuń przypomnienie na jutro o 9", "nie zapisuj tego na jutro o 5", "wyłącz jutrzejszy budzik o 7", "minutnik na 5 minut anuluj",
    "nie musisz mnie budzić o 7",
  ],
  "pt-BR": [
    "não coloque um timer de 5 minutos", "nao coloca um alarme às 7", "não me lembre às 5 de ligar", "não me acorde às 7", "não me avise em 5 minutos", "não adicione um lembrete para amanhã às 5",
    "cancela o timer de 5 minutos", "cancele o alarme das 7", "apaga o lembrete das 5", "desliga o alarme das 7", "pare o timer de 5 minutos", "sem alarme às 7", "não faça nada em 5 minutos",
    "por favor não coloque nenhum timer de 5 minutos", "tira o alarme das 7", "não quero alarme às 7", "amanhã às 7 não me acorde", "apaga o lembrete de amanhã às 9", "não anota nada às 5",
    "desativa o alarme de amanhã às 7", "não inicie o timer de 5 minutos", "não precisa me lembrar às 5",
  ],
  ru: [
    "не ставь таймер на 5 минут", "не ставь будильник на 7", "не напоминай мне в 5 позвонить", "не надо напоминать завтра в 9", "не буди меня в 7", "не добавляй напоминание на завтра в 5", "отмени таймер на 5 минут",
    "отмени будильник на 7", "удали напоминание в 5", "выключи будильник в 7", "останови таймер на 5 минут", "без будильника в 7", "таймер на 5 минут не нужен", "ничего не делай через 5 минут",
    "пожалуйста, не ставь таймер на 5 минут", "убери будильник на 7", "не хочу будильник на 7", "завтра в 7 меня не буди", "удали напоминание на завтра в 9", "не записывай это на завтра в 5",
    "выключи завтрашний будильник в 7", "таймер на 5 минут отмени", "можешь не будить меня в 7",
  ],
  uk: [
    "не став таймер на 5 хвилин", "не став будильник на 7", "не нагадуй мені о 5 подзвонити", "не треба нагадувати завтра о 9", "не буди мене о 7", "не додавай нагадування на завтра о 5", "скасуй таймер на 5 хвилин",
    "вимкни будильник о 7", "видали нагадування о 5", "зупини таймер на 5 хвилин", "без будильника о 7", "таймер на 5 хвилин не потрібен", "нічого не роби через 5 хвилин", "будь ласка, не став таймер на 5 хвилин",
    "прибери будильник на 7", "не хочу будильник на 7", "завтра о 7 мене не буди", "видали нагадування на завтра о 9", "не записуй це на завтра о 5", "вимкни завтрашній будильник о 7", "таймер на 5 хвилин скасуй",
    "можеш не будити мене о 7",
  ],
  vi: [
    "đừng đặt hẹn giờ 5 phút", "đừng đặt báo thức lúc 7 giờ", "đừng nhắc tôi lúc 5 giờ", "không cần nhắc tôi ngày mai lúc 9 giờ", "đừng đánh thức tôi lúc 7 giờ", "hủy hẹn giờ 5 phút", "tắt báo thức lúc 7 giờ",
    "xóa lời nhắc lúc 5 giờ", "dừng hẹn giờ 5 phút", "đừng làm gì sau 5 phút", "dung dat hen gio 5 phut", "dung nhac toi luc 5 gio", "làm ơn đừng đặt hẹn giờ 5 phút", "xóa báo thức lúc 7 giờ",
    "tôi không muốn báo thức lúc 7 giờ", "ngày mai lúc 7 giờ đừng gọi tôi dậy", "xóa lời nhắc ngày mai lúc 9 giờ", "đừng ghi lại ngày mai lúc 5 giờ", "tắt báo thức ngày mai lúc 7 giờ", "không cần nhắc tôi lúc 5 giờ",
  ],
  "zh-Hans": [
    "不要设置5分钟的计时器", "别设7点的闹钟", "5点不要提醒我", "别提醒我5点打电话", "明天9点不用提醒我", "7点别叫我", "取消5分钟的计时器", "取消7点的闹钟", "删除5点的提醒", "关掉7点的闹钟", "把7点的闹钟关掉", "停止5分钟的计时器", "5分钟后什么都不要做", "请不要设置5分钟的倒计时", "把明天7点的闹钟取消", "我不要7点的闹钟", "明天7点别叫醒我",
    "删掉明天9点的提醒", "5点不用通知我", "关闭明天7点的闹钟", "5分钟倒计时取消", "不需要5点提醒我",
  ],
  "zh-Hant": [
    "不要設置5分鐘的計時器", "別設7點的鬧鐘", "5點不要提醒我", "別提醒我5點打電話", "明天9點不用提醒我", "7點別叫我", "取消5分鐘的計時器", "取消7點的鬧鐘", "刪除5點的提醒", "關掉7點的鬧鐘", "把7點的鬧鐘關掉", "5分鐘後什麼都不要做", "請不要設置5分鐘的倒數", "把明天7點的鬧鐘取消", "我不要7點的鬧鐘", "明天7點別叫醒我", "刪掉明天9點的提醒",
    "5點不用通知我", "關閉明天7點的鬧鐘", "5分鐘倒數取消", "不需要5點提醒我",
  ],
};

/** "@": its day and time; "min": a timer. What is left of the line stands behind them. */
const WISH = {
  en: [
    ["don't forget the meeting tomorrow at 3", "@12-25 15:00 don't forget the meeting"], ["remind me not to eat at 5", "@12-24 17:00 not to eat"], ["don't be late tomorrow at 9", "@12-25 09:00 don't be late"], ["remind me to cancel the alarm contract tomorrow at 9", "@12-25 09:00 cancel the alarm contract"],
    ["tomorrow at 9 remind me to cancel the timer app", "@12-25 09:00 cancel the timer app"], ["don't forget to cancel the alarm at 9", "@12-24 21:00 don't forget to cancel the alarm"], ["cancel the gym membership tomorrow", "@12-25 cancel the gym membership"], ["stop the music in 10 minutes", "10 min stop the music"],
    ["note: don't set the alarm tomorrow", "@12-25 don't set the alarm"], ["set a timer for 5 minutes", "5 min"], ["set an alarm at 7 to stop working", "@12-24 19:00 set an alarm to stop working"], ["no sugar tomorrow at 9", "@12-25 09:00 no sugar"], ["remind me at 5 to turn off the oven", "@12-24 17:00 turn off the oven"],
    ["tell mum not to worry tomorrow at 9", "@12-25 09:00 tell mum not to worry"], ["don't let me forget the keys at 5", "@12-24 17:00 don't let me forget the keys"], ["add milk, no sugar", "milk, no sugar"],
  ],
  tr: [
    ["yarın 9'da geç kalma", "@12-25 09:00 geç kalma"], ["ilacı unutma 5'te", "@12-24 17:00 ilacı unutma"], ["yarın 9'da yüzme", "@12-25 09:00 yüzme"], ["10 dk sonra hatırlatma", "10 min hatırlatma"], ["yarın 9'da toplantı hatırlatma", "@12-25 09:00 toplantı hatırlatma"],
    ["cumartesi 10'da çadır kurma", "@12-26 10:00 çadır kurma"], ["yarın alarmı iptal etmeyi hatırlat", "@12-25 alarmı iptal etmeyi"], ["5 dk sayaç kur", "5 min"], ["10 dk sonra müziği durdur", "10 min müziği durdur"], ["yarın spor üyeliğini iptal et", "@12-25 spor üyeliğini iptal et"],
    ["bana 5'te hatırlatma kur", "@12-24 17:00 bana hatırlatma kur"], ["yarın 9'da alarmı iptal etmeyi unutma", "@12-25 09:00 alarmı iptal etmeyi unutma"], ["yarın 10'da turşu kurma", "@12-25 10:00 turşu kurma"], ["5'te şeker yeme", "@12-24 17:00 şeker yeme"], ["not: yarın alarm kurma", "@12-25 alarm kurma"],
  ],
  de: [
    ["erinnere mich morgen um 8, nicht zu rauchen", "@12-25 08:00 nicht zu rauchen"], ["erinnere mich morgen um 8 nicht zu rauchen", "@12-25 08:00 nicht zu rauchen"], ["erinnere mich um 5 daran, nicht so viel zu essen", "@12-24 17:00 nicht so viel zu essen"], ["vergiss das Treffen morgen um 3 nicht", "@12-25 15:00 vergiss das Treffen nicht"],
    ["Milch nicht vergessen morgen um 9", "@12-25 09:00 Milch nicht vergessen"], ["morgen um 9 nicht zu spät kommen", "@12-25 09:00 nicht zu spät kommen"], ["Timer 5 Minuten", "5 min"], ["erinnere mich morgen um 9, den Timer zu löschen", "@12-25 09:00 den Timer zu löschen"], ["Wecker um 7", "@12-24 19:00 Wecker"],
    ["morgen Fitnessvertrag kündigen", "@12-25 Fitnessvertrag kündigen"],
  ],
  es: [
    ["no olvides la reunión de mañana a las 3", "@12-25 15:00 no olvides la reunión"], ["recuérdame no fumar a las 8", "@12-24 20:00 no fumar"], ["no llegues tarde mañana a las 9", "@12-25 09:00 no llegues tarde"], ["recuérdame cancelar la alarma mañana a las 9", "@12-25 09:00 cancelar la alarma"], ["mañana cancelar el gimnasio", "@12-25 cancelar el gimnasio"],
    ["temporizador de 5 minutos", "5 min"],
  ],
  fr: [
    ["n'oublie pas la réunion demain à 15h", "@12-25 15:00 n'oublie pas la réunion"], ["rappelle-moi de ne pas fumer à 20h", "@12-24 20:00 ne pas fumer"], ["ne sois pas en retard demain à 9h", "@12-25 09:00 ne sois pas en retard"], ["rappelle-moi demain à 9h d'annuler l'alarme", "@12-25 09:00 annuler l'alarme"], ["demain annuler le dentiste", "@12-25 annuler le dentiste"],
    ["minuteur de 5 minutes", "5 min"],
  ],
  id: [["jangan lupa rapat besok jam 3 sore", "@12-25 15:00 jangan lupa rapat"], ["ingatkan aku jam 8 malam jangan merokok", "@12-24 20:00 jangan merokok"], ["besok jam 9 jangan terlambat", "@12-25 09:00 jangan terlambat"], ["ingatkan saya besok jam 9 untuk batalkan alarm", "@12-25 09:00 batalkan alarm"], ["timer 5 menit", "5 min"]],
  it: [["non dimenticare la riunione domani alle 3", "@12-25 15:00 non dimenticare la riunione"], ["ricordami di non fumare alle 20", "@12-24 20:00 non fumare"], ["non fare tardi domani alle 9", "@12-25 09:00 non fare tardi"], ["ricordami domani alle 9 di cancellare la sveglia", "@12-25 09:00 cancellare la sveglia"], ["timer di 5 minuti", "5 min"]],
  ja: [["明日3時の会議を忘れないで", "@12-25 15:00 会議を忘れないで"], ["5時に食べないようにリマインドして", "@12-24 17:00 食べない"], ["明日9時に遅れないで", "@12-25 09:00 遅れないで"], ["明日9時にアラームを止めるのをリマインドして", "@12-25 09:00 アラームを止めるの"], ["5分タイマー", "5 min"]],
  ko: [["내일 3시 회의 잊지 마", "@12-25 15:00 회의 잊지 마"], ["5시에 야식 먹지 말기 알려 줘", "@12-24 17:00 야식 먹지 말기"], ["내일 9시에 늦지 마", "@12-25 09:00 늦지 마"], ["내일 9시에 알람 꺼야 한다고 알려 줘", "@12-25 09:00 알람 꺼야 한다고"], ["5분 타이머", "5 min"]],
  nl: [["vergeet de vergadering morgen om 3 uur niet", "@12-25 15:00 vergeet de vergadering niet"], ["herinner me eraan om 20 uur niet te roken", "@12-24 20:00 niet te roken"], ["herinner me morgen om 8 uur niet te roken", "@12-25 08:00 niet te roken"], ["kom morgen om 9 uur niet te laat", "@12-25 09:00 kom niet te laat"], ["timer van 5 minuten", "5 min"]],
  pl: [["nie zapomnij o spotkaniu jutro o 15", "@12-25 15:00 nie zapomnij o spotkaniu"], ["przypomnij mi o 20, żeby nie palić", "@12-24 20:00 nie palić"], ["nie spóźnij się jutro o 9", "@12-25 09:00 nie spóźnij się"], ["przypomnij mi jutro o 9, żeby wyłączyć budzik", "@12-25 09:00 wyłączyć budzik"], ["minutnik na 5 minut", "5 min"]],
  "pt-BR": [["não esqueça a reunião amanhã às 15h", "@12-25 15:00 não esqueça a reunião"], ["me lembre de não fumar às 20h", "@12-24 20:00 não fumar"], ["não se atrase amanhã às 9", "@12-25 09:00 não se atrase"], ["me lembre amanhã às 9 de cancelar o alarme", "@12-25 09:00 cancelar o alarme"], ["timer de 5 minutos", "5 min"]],
  ru: [["не забудь про встречу завтра в 15", "@12-25 15:00 не забудь про встречу"], ["напомни не курить в 20", "@12-24 20:00 не курить"], ["не опоздай завтра в 9", "@12-25 09:00 не опоздай"], ["напомни завтра в 9 отменить будильник", "@12-25 09:00 отменить будильник"], ["таймер на 5 минут", "5 min"]],
  uk: [["не забудь про зустріч завтра о 15", "@12-25 15:00 не забудь про зустріч"], ["нагадай не курити о 20", "@12-24 20:00 не курити"], ["не запізнись завтра о 9", "@12-25 09:00 не запізнись"], ["нагадай завтра о 9 скасувати будильник", "@12-25 09:00 скасувати будильник"], ["таймер на 5 хвилин", "5 min"]],
  vi: [["đừng quên cuộc họp ngày mai lúc 15 giờ", "@12-25 15:00 đừng quên cuộc họp"], ["nhắc tôi lúc 20 giờ đừng hút thuốc", "@12-24 20:00 đừng hút thuốc"], ["ngày mai lúc 9 giờ đừng đến muộn", "@12-25 09:00 đừng đến muộn"], ["đúng 5 giờ chiều họp", "@12-24 17:00 đúng họp"], ["hẹn giờ 5 phút", "5 min"]],
  "zh-Hans": [["别忘了明天3点的会议", "@12-25 15:00 别忘了 会议"], ["晚上8点提醒我不要抽烟", "@12-24 20:00 不要抽烟"], ["明天9点别迟到", "@12-25 09:00 别迟到"], ["明天9点提醒我取消闹钟", "@12-25 09:00 取消闹钟"], ["倒计时5分钟", "5 min"]],
  "zh-Hant": [["別忘了明天3點的會議", "@12-25 15:00 別忘了 會議"], ["晚上8點提醒我不要抽菸", "@12-24 20:00 不要抽菸"], ["明天9點別遲到", "@12-25 09:00 別遲到"], ["明天9點提醒我取消鬧鐘", "@12-25 09:00 取消鬧鐘"], ["倒數5分鐘", "5 min"]],
};

/** Whatever is made of them, it is a timer or a note. */
const KEPT = {
  en: [
    "remind me tomorrow at 9 to not forget the keys", "do not forget dentist tomorrow 9am", "don't miss the train at 7", "never eat sugar at night tomorrow at 9", "cancel subscription tomorrow at 9",
    "cancel gym at 5", "delete old photos tomorrow", "turn off the lights at 7", "tomorrow at 9 stop smoking", "don't call Sam at 5", "timer 5 minutes for the no bake cake", "add no sugar cookies",
    "remind me to delete the notes tomorrow", "note to self tomorrow 9am: no coffee",
  ],
  tr: [
    "yarın 9'da alarm kur", "yarın 9'da doktora gitmeyi unutma", "5'te ilaç alma hatırlatması", "yarın 10'da ders çalışma", "yarın 9'da kahve içme", "yarın 9'da koşma", "cuma 10'da ev taşıma",
    "10 dk sonra çayı kapat", "yarın 9'da internet aboneliğini iptal et", "20 dk sonra fırını kapat", "yarın 9'da arabayı yıkatma", "yarın 9'da sakın geç kalma", "yarın 9'da hatırlatma: ilaç", "5 dk sonra dinlenme",
    "yarın 14:00 kahve molası verme", "30 dk yürüme", "2 saat ders çalışma", "yarın 9'da Ayşe'yi arama",
  ],
  de: [
    "morgen um 9 nicht verschlafen", "um 5 Licht ausschalten", "in 10 Minuten Herd ausmachen", "morgen Abo kündigen", "morgen um 9 kein Kaffee", "nicht zu spät ins Bett um 23 Uhr",
    "erinnere mich um 5, dass ich nicht rauche", "Wecker um 7 Heizung ausschalten", "Timer 10 Minuten Nudeln", "vergiss nicht morgen um 9 Arzt", "morgen um 9 Müll nicht vergessen", "um 20 Uhr Handy aus",
  ],
  es: [
    "mañana a las 9 no desayunar", "recuérdame mañana a las 9 quitar la nota de la nevera", "cancelar la cita mañana a las 9", "mañana a las 7 apagar el riego", "avísame en 5 minutos",
    "no olvidar pasaporte mañana a las 9", "alarma a las 7",
  ],
  fr: [
    "demain à 9h ne pas manger", "rappelle-moi à 9h d'éteindre l'alarme", "annuler le rendez-vous demain à 9h", "demain à 7h couper l'eau", "préviens-moi dans 5 minutes", "ne pas oublier le passeport demain à 9h",
    "alarme à 7h",
  ],
  id: [
    "besok jam 9 jangan makan", "ingatkan aku jam 9 matikan kompor", "batalkan janji besok jam 9", "besok jam 7 matikan gas", "kabari aku 5 menit lagi", "jangan lupa paspor besok jam 9", "alarm jam 7",
  ],
  it: [
    "domani alle 9 non fare colazione", "ricordami alle 9 di spegnere la sveglia", "annullare la visita domani alle 9", "domani alle 7 spegnere il gas", "avvisami tra 5 minuti",
    "non dimenticare il passaporto domani alle 9", "sveglia alle 7",
  ],
  ja: [
    "明日9時 朝食を食べない", "9時にコンロを消すのをリマインドして", "明日9時に予約をキャンセル", "明日7時にガスを止める", "5分後に教えて", "明日9時 パスポート忘れないで", "7時 アラーム",
  ],
  ko: [
    "내일 9시 아침 안 먹기", "9시에 가스 끄라고 알려 줘", "내일 9시 예약 취소하기", "내일 7시 보일러 끄기", "5분 뒤에 알려 줘", "내일 9시 여권 잊지 말기", "7시 알람",
  ],
  nl: [
    "morgen om 9 uur niet eten", "herinner me om 9 uur de wekker uit te zetten", "afspraak afzeggen morgen om 9 uur", "morgen om 7 uur gas uitzetten", "waarschuw me over 5 minuten",
    "paspoort niet vergeten morgen om 9 uur", "wekker om 7 uur",
  ],
  pl: [
    "jutro o 9 nie jeść", "przypomnij mi o 9, żeby wyłączyć piekarnik", "odwołać wizytę jutro o 9", "jutro o 7 wyłączyć gaz", "daj mi znać za 5 minut", "nie zapomnieć paszportu jutro o 9", "alarm o 7",
  ],
  "pt-BR": [
    "amanhã às 9 não comer", "me lembra às 9 de desligar o alarme", "cancelar a consulta amanhã às 9", "amanhã às 7 desligar o gás", "me avisa em 5 minutos", "não esquecer o passaporte amanhã às 9", "alarme às 7",
  ],
  ru: [
    "завтра в 9 не есть", "напомни в 9 выключить духовку", "отменить визит завтра в 9", "завтра в 7 выключить газ", "дай знать через 5 минут", "не забыть паспорт завтра в 9", "будильник на 7",
  ],
  uk: [
    "завтра о 9 не їсти", "нагадай о 9 вимкнути духовку", "скасувати візит завтра о 9", "завтра о 7 вимкнути газ", "дай знати через 5 хвилин", "не забути паспорт завтра о 9", "будильник на 7",
  ],
  vi: [
    "ngày mai lúc 9 giờ không ăn sáng", "nhắc tôi lúc 9 giờ tắt bếp", "hủy lịch khám ngày mai lúc 9 giờ", "ngày mai lúc 7 giờ tắt gas", "báo tôi sau 5 phút", "đừng quên hộ chiếu ngày mai lúc 9 giờ",
    "báo thức lúc 7 giờ",
  ],
  "zh-Hans": [
    "明天9点不吃早饭", "9点提醒我关火", "明天9点取消预约", "明天7点关煤气", "5分钟后告诉我", "明天9点别忘了护照", "7点的闹钟",
  ],
  "zh-Hant": [
    "明天9點不吃早餐", "9點提醒我關火", "明天9點取消預約", "明天7點關瓦斯", "5分鐘後告訴我", "明天9點別忘了護照", "7點的鬧鐘",
  ],
};

const read = (line, lang) => {
  const [w] = understand(line, NOW, lang);
  if (w.do === "timer") return `${w.ms / 60_000} min ${w.text}`.trim();
  return w.do === "note" ? `${w.when ? `@${w.when.date.slice(5)} ${w.when.time ?? ""}`.trim() + " " : ""}${w.text}`.trim() : w.do;
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: what is not to be done is asked first, and nothing is done by itself`, () => {
    const wrong = NOT[lang].flatMap((line) => {
      // The other ways to take it stand behind it, as with every line, and each once.
      const ways = understand(line, NOW, lang).map((w) => w.do);
      return ways[0] === "ask" && ways.includes("note") && new Set(ways).size === ways.length && !plainWish(line, NOW, lang) ? [] : [[line, ways]];
    });
    assert.deepEqual(wrong, []);
  });
  test(`${lang}: what looks alike and is a wish stays one`, () => {
    assert.deepEqual(WISH[lang].map(([line]) => [line, read(line, lang)]), WISH[lang]);
    assert.deepEqual(KEPT[lang].map((line) => [line, understand(line, NOW, lang)[0].do]).filter(([, first]) => first !== "timer" && first !== "note"), []);
  });
}

test("said out loud, none of it is an order", () => {
  for (const [lang, lines] of Object.entries(NOT)) for (const line of lines) {
    const order = orderIn(line, NOW, lang);
    assert.ok(order?.do !== "wish" || !["timer", "note"].includes(order.wish.do), `${lang}: ${line}`);
  }
  // The voice hands it on in English, whatever is spoken.
  assert.equal(orderIn("don't set a timer for 5 minutes", NOW, "en", "tr"), null);
  assert.equal(orderIn("cancel the 5 minute timer", NOW, "en", "tr"), null);
  assert.equal(orderIn("timer 5 minutes", NOW, "en", "tr").wish.do, "timer");
});

test("English is typed in every language, with its don't as well", () => {
  for (const lang of Object.keys(LANGS)) for (const line of ["don't set a timer for 5 minutes", "cancel the 5 minute timer", "don't remind me at 5 to call"]) assert.equal(read(line, lang), "ask", `${lang}: ${line}`);
});

test("every language has its words for no, each once", () => {
  for (const lang of Object.keys(LANGS)) {
    const { dont, but, ends, ...lists } = NOT_WORDS[lang];
    for (const [name, list] of Object.entries({ ...lists, ...(dont ? { dont } : {}) })) {
      const all = list.split("|");
      assert.ok(all.every((x) => x.trim() === x && x), `${lang} ${name}`);
      assert.equal(new Set(all).size, all.length, `${lang} ${name}: ${all.filter((x, i) => all.indexOf(x) !== i)}`);
    }
    assert.ok(lists.off.split("|").every((x) => x.includes("#")), lang);
    for (const re of [but, ends?.[1]]) assert.ok(!re || !/\(\?<[=!]/.test(re.source), lang);
  }
});
