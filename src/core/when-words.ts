// The few words about time that a browser doesn't bring along. Days, months, spans and
// "tomorrow" come from Intl in every language (when.ts); these are the small ones round them.

import type { Lang } from "../i18n/core";

export interface TimeWords {
  /** Before a clock time without minutes: "at 3". */
  at: string;
  /** After its number: "15 Uhr". With one group: minutes after it ("15h30"). */
  oclock: string;
  /** Before or after a span that is counted from now: "in 10 min", "10 dk sonra". After it where `MoreWords.later` has no other word. */
  from: string;
  /** "one hour", "half an hour". */
  one: string;
  half: string;
  /** Before what comes again: "every Monday". */
  every: string;
  /** In one word: every day, week, month, year, and on working days. */
  daily: string;
  weekly: string;
  monthly: string;
  yearly: string;
  workdays: string;
  /** Parts of the day. */
  morning: string;
  noon: string;
  afternoon: string;
  evening: string;
  night: string;
  /** "tonight": today, and a part of it. */
  tonight: string;
  /** Before a day or a time that is cut out, and of no use without it. */
  loose: string;
  /** Between the days of "every Monday and Friday". */
  and: string;
  /** Between a beginning and its end: "from 2 to 3pm". */
  until: string;
}

// Words of one kind stand side by side with "|"; a space is any space.
export const TIME_WORDS: Record<Lang, TimeWords> = {
  en: {
    at: "at|@", oclock: "o'clock", from: "in|after|from now", one: "an|a|one", half: "half an|half a", every: "every|each|once every|once in",
    daily: "daily|once a day|once per day", weekly: "weekly|once a week|once per week|once every week", monthly: "monthly|once a month|once per month|once every month", yearly: "yearly|annually|once a year|once per year|once every year", workdays: "weekdays|workdays|on weekdays|every weekday|from Monday to Friday|Monday to Friday|Mon-Fri",
    morning: "in the morning|morning", noon: "at noon|noon|midday", afternoon: "in the afternoon|afternoon", evening: "in the evening|evening", night: "at night|night",
    tonight: "tonight|this evening", loose: "on|by|before|until|around|the|this|for|from|starting",
    and: "and|&", until: "to|until|till",
  },
  tr: {
    at: "saat|@", oclock: "'?[dt][ae]|'?y?[ae]|'?[dt][ae] ", from: "sonra|sonraya|sonraki|sonrakini|içinde|sonrasına", one: "bir", half: "yarım", every: "her",
    daily: "her gün|günlük|günde bir kez|günde bir kere|günde bir defa", weekly: "her hafta|haftalık|haftada bir kez|haftada bir kere|haftada bir defa", monthly: "her ay|aylık|ayda bir kez|ayda bir kere|ayda bir defa", yearly: "her yıl|her sene|yıllık|yılda bir kez|yılda bir kere|yılda bir defa", workdays: "hafta içi her gün|hafta içi|iş günleri|her iş günü|pazartesiden cumaya",
    morning: "sabahleyin|sabaha|sabah", noon: "öğleyin|öğlene|öğlen|öğle", afternoon: "öğleden sonra|ikindi", evening: "akşamleyin|akşama|akşam", night: "geceleyin|geceye|gece",
    tonight: "bu akşam|bu gece", loose: "için|gelecek|önümüzdeki|bu|itibaren",
    and: "ve|ile|&", until: "ile",
  },
  de: {
    at: "um|gegen|ab|@", oclock: "uhr|h", from: "in|nach", one: "einer|einem|eine|ein", half: "einer halben|einer halbe|eine halbe|halben|halbe", every: "jeden|jede|jedes|alle",
    daily: "täglich|jeden Tag|einmal am Tag|einmal pro Tag", weekly: "wöchentlich|jede Woche|einmal die Woche|einmal pro Woche|einmal in der Woche", monthly: "monatlich|jeden Monats|jeden Monat|einmal im Monat|einmal pro Monat", yearly: "jährlich|jedes Jahr|einmal im Jahr|einmal pro Jahr", workdays: "werktags|an Werktagen|unter der Woche|jeden Werktag|von Montag bis Freitag|Montag bis Freitag|Mo-Fr",
    morning: "am Morgen|morgens|früh|vormittags|am Vormittag", noon: "mittags|am Mittag|mittag", afternoon: "nachmittags|am Nachmittag|nachmittag", evening: "abends|am Abend|abend", night: "nachts|in der Nacht",
    tonight: "heute Abend|heute Nacht", loose: "am|den|der|bis|von|vom|nächsten|nächste|kommenden|kommende|diesen",
    and: "und|&", until: "bis",
  },
  es: {
    at: "a las|a la|sobre las|@", oclock: "en punto|h", from: "en|dentro de|después de", one: "una|un", half: "media", every: "cada|todos los|todas las",
    daily: "a diario|diariamente|todos los días|cada día|una vez al día|una vez por día", weekly: "semanalmente|cada semana|todas las semanas|una vez a la semana|una vez por semana", monthly: "mensualmente|cada mes|todos los meses|una vez al mes|una vez por mes", yearly: "anualmente|cada año|todos los años|una vez al año|una vez por año", workdays: "entre semana|días laborables|de lunes a viernes|lunes a viernes",
    morning: "por la mañana|de la mañana|de la madrugada|de madrugada|madrugada|temprano", noon: "al mediodía|a mediodía|mediodía", afternoon: "por la tarde|de la tarde|tarde", evening: "al anochecer", night: "por la noche|de la noche|noche",
    tonight: "esta noche", loose: "el|la|para|hasta|antes de|antes del|de|del|de las|desde las|próximo|próxima|este|esta|día",
    and: "y|e|&", until: "a las|a la|hasta las|al|a",
  },
  fr: {
    at: "à|vers|@", oclock: "heures|heure|h", from: "dans|après|d'ici", one: "une|un", half: "une demi-|une demi |demi-", every: "chaque|tous les|toutes les",
    daily: "tous les jours|chaque jour|quotidiennement|une fois par jour", weekly: "chaque semaine|toutes les semaines|une fois par semaine", monthly: "chaque mois|tous les mois|une fois par mois", yearly: "chaque année|tous les ans|une fois par an", workdays: "en semaine|les jours ouvrés|du lundi au vendredi|lundi au vendredi|lun-ven",
    morning: "du matin|le matin|matin", noon: "à midi|midi", afternoon: "de l'après-midi|l'après-midi|après-midi", evening: "du soir|le soir|soir", night: "la nuit|de la nuit",
    tonight: "ce soir|cette nuit", loose: "le|la|pour|jusqu'à|d'ici|de|du|avant|prochain|prochaine|ce|cette",
    and: "et|&", until: "jusqu'à|à|au",
  },
  id: {
    at: "jam|pukul|@", oclock: "tepat", from: "dalam|lagi|setelah", one: "satu|se", half: "setengah", every: "setiap|tiap",
    daily: "setiap hari|tiap hari|harian|sehari sekali|sekali sehari", weekly: "setiap minggu|tiap minggu|seminggu sekali|sekali seminggu", monthly: "setiap bulan|tiap bulan|sebulan sekali|sekali sebulan", yearly: "setiap tahun|tiap tahun|setahun sekali|sekali setahun", workdays: "hari kerja|setiap hari kerja|Senin sampai Jumat|Senin-Jumat",
    morning: "pagi", noon: "tengah hari|siang", afternoon: "sore", evening: "petang", night: "malam",
    tonight: "nanti malam|malam ini", loose: "pada|hari|tanggal|tgl|dari|sekitar|kira-kira|untuk|sebelum|depan|ini",
    and: "dan|&", until: "sampai|hingga|sd",
  },
  it: {
    at: "alle ore|alle|all'|verso le|ore|@", oclock: "in punto|h", from: "tra|fra|dopo", one: "un'|una|un", half: "una mezz'|una mezza|mezz'|mezza|mezzo", every: "ogni|tutti i|tutte le",
    daily: "ogni giorno|tutti i giorni|quotidianamente|una volta al giorno", weekly: "ogni settimana|tutte le settimane|una volta alla settimana|una volta a settimana", monthly: "ogni mese|tutti i mesi|una volta al mese", yearly: "ogni anno|tutti gli anni|una volta all'anno", workdays: "nei giorni feriali|giorni feriali|dal lunedì al venerdì|da lunedì a venerdì|lun-ven",
    morning: "di mattina|del mattino|mattina|stamattina", noon: "a mezzogiorno|mezzogiorno", afternoon: "di pomeriggio|del pomeriggio|pomeriggio", evening: "di sera|sera", night: "di notte|notte",
    tonight: "stasera|stanotte", loose: "il|la|per|del|dal|dalle|entro|prossimo|prossima|questo|questa",
    and: "e|ed|&", until: "alle ore|alle|al|a",
  },
  ja: {
    at: "@", oclock: "時", from: "後に|後|以内に", one: "一", half: "半", every: "毎週|毎",
    daily: "毎日|一日一回|1日1回|日に1回|日に一度|日に1度", weekly: "毎週|週に一回|週に1回|週一回|週1回|毎週一回|毎週1回|週に一度|週に1度", monthly: "毎月|月に一回|月に1回|月一回|月1回|月に一度|月に1度", yearly: "毎年|年に一回|年に1回|年一回|年1回|年に一度|年に1度", workdays: "平日毎日|平日|月曜日から金曜日|月曜から金曜|月〜金|月~金",
    morning: "午前|早朝の|早朝|明け方の|明け方|朝の|朝", noon: "正午|昼", afternoon: "午後", evening: "夕方", night: "深夜の|深夜|夜中の|夜中|夜の|夜",
    tonight: "今夜|今晩", loose: "から|までに|まで|ごろに|ごろ|頃に|頃|に|の|は|次の|今週の",
    and: "と|・|、", until: "から",
  },
  ko: {
    at: "@", oclock: "시", from: "후에|후|뒤에|뒤", one: "한", half: "반", every: "매주|매",
    daily: "매일|하루에 한 번|하루에 한번|하루 한 번|하루 한번", weekly: "매주|일주일에 한 번|일주일에 한번|주에 한 번|주에 한번|주 1회|매주 한 번", monthly: "매월|매달|한 달에 한 번|한 달에 한번|한달에 한 번|한달에 한번|월 1회", yearly: "매년|일 년에 한 번|일 년에 한번|연 1회", workdays: "평일마다|평일|월요일부터 금요일까지|월~금",
    morning: "오전|새벽|아침", noon: "정오|점심", afternoon: "오후", evening: "저녁", night: "밤",
    tonight: "오늘 밤|오늘 저녁", loose: "에|까지|이번 주|이번주|다음|이번",
    and: "와|과|하고|랑", until: "부터|에서",
  },
  nl: {
    at: "om|rond|@", oclock: "uur|u", from: "over|na|binnen", one: "een", half: "een half|half", every: "elke|elk|iedere|ieder|om de|eens per|eens in de|een keer per|een keer in de",
    daily: "dagelijks|elke dag|iedere dag|één keer per dag|een keer per dag|eens per dag", weekly: "wekelijks|elke week|iedere week|één keer per week|een keer per week|eens per week", monthly: "maandelijks|elke maand|één keer per maand|een keer per maand|eens per maand", yearly: "jaarlijks|elk jaar|één keer per jaar|een keer per jaar|eens per jaar", workdays: "op werkdagen|werkdagen|doordeweeks|elke werkdag|van maandag tot en met vrijdag|maandag tot en met vrijdag|maandag t/m vrijdag|ma t/m vr",
    morning: "'s ochtends|'s morgens|ochtend", noon: "tussen de middag", afternoon: "'s middags|middag", evening: "'s avonds|avond", night: "'s nachts|nacht",
    tonight: "vanavond|vannacht", loose: "op|'s|de|het|van|voor|volgende|aanstaande|deze",
    and: "en|&", until: "tot en met|t/m|tot",
  },
  pl: {
    at: "o godzinie|o godz.|godz.|godz|godzina|o|około|@", oclock: "h", from: "za|po", one: "jedną|jeden", half: "pół", every: "w każdy|w każdą|każdy|każdą|każde|co|raz na",
    daily: "codziennie|każdego dnia|co dzień|raz dziennie|raz na dzień", weekly: "co tydzień|każdego tygodnia|raz w tygodniu|raz na tydzień", monthly: "co miesiąc|każdego miesiąca|w każdym miesiącu|raz w miesiącu|raz na miesiąc", yearly: "co rok|co roku|każdego roku|raz w roku|raz na rok", workdays: "w dni robocze|dni robocze|od poniedziałku do piątku|pon-pt|pn-pt",
    morning: "rano", noon: "w południe|południe", afternoon: "po południu", evening: "wieczorem", night: "w nocy",
    tonight: "dziś wieczorem|dzisiaj wieczorem", loose: "w|we|na|od|do|w ten|w tę|w przyszły|w przyszłą|najbliższy|najbliższą",
    and: "i|oraz|&", until: "do",
  },
  "pt-BR": {
    at: "às|as|à|lá pelas|@", oclock: "horas|hora|h", from: "em|daqui a|dentro de|após", one: "uma|um", half: "meia", every: "todo|toda|todos os|todas as|a cada|cada",
    daily: "diariamente|todo dia|todos os dias|uma vez por dia|uma vez ao dia", weekly: "toda semana|semanalmente|uma vez por semana", monthly: "todo mês|mensalmente|uma vez por mês|uma vez ao mês", yearly: "todo ano|anualmente|uma vez por ano|uma vez ao ano", workdays: "em dias úteis|dias úteis|de segunda a sexta|segunda a sexta|seg a sex|seg-sex",
    morning: "de manhã|da manhã|pela manhã|da madrugada|de madrugada|madrugada|cedo", noon: "ao meio-dia|meio-dia", afternoon: "à tarde|da tarde|de tarde", evening: "no fim da tarde", night: "à noite|da noite|de noite",
    tonight: "hoje à noite|esta noite", loose: "na|no|em|para|de|das|por volta das|por volta de|até|próxima|próximo|esta|este|nesta|neste|dia",
    and: "e|&", until: "até as|até|às|as|ao|a",
  },
  ru: {
    at: "в|к|около|@", oclock: "часов|часа|час|ч", from: "через|спустя", one: "один|одну", half: "пол", every: "каждый|каждую|каждое|каждые|по|раз в",
    daily: "ежедневно|каждый день|раз в день|один раз в день", weekly: "еженедельно|каждую неделю|раз в неделю|один раз в неделю", monthly: "ежемесячно|каждый месяц|каждого месяца|раз в месяц|один раз в месяц", yearly: "ежегодно|каждый год|раз в год|один раз в год", workdays: "по будням|по рабочим дням|в будни|с понедельника по пятницу|пн-пт",
    morning: "утром|утра", noon: "в полдень|днём|днем", afternoon: "дня|после обеда", evening: "вечером|вечера", night: "ночью|ночи",
    tonight: "сегодня вечером|сегодня ночью", loose: "в|во|на|к|с|до|следующий|следующую|следующее|этот|эту",
    and: "и", until: "до|по",
  },
  uk: {
    at: "о|об|на|близько|@", oclock: "годині|годин|год|г", from: "через|за", one: "одну|один", half: "пів", every: "кожен|кожну|кожного|кожної|кожні|по|що|раз на|раз у",
    daily: "щодня|кожного дня|кожен день|раз на день|раз у день|один раз на день", weekly: "щотижня|кожного тижня|раз на тиждень|раз у тиждень|один раз на тиждень", monthly: "щомісяця|кожного місяця|раз на місяць|раз у місяць|один раз на місяць", yearly: "щороку|кожного року|раз на рік|раз у рік|один раз на рік", workdays: "по буднях|у будні|в будні|у робочі дні|з понеділка по п'ятницю|пн-пт",
    morning: "вранці|зранку|ранку", noon: "опівдні", afternoon: "дня|після обіду|вдень", evening: "ввечері|увечері|вечора", night: "вночі|ночі",
    tonight: "сьогодні ввечері|сьогодні вночі", loose: "в|у|на|з|до|наступний|наступну|наступної|наступного|цей|цю|цієї|цього",
    and: "і|й|та", until: "до|по",
  },
  vi: {
    at: "lúc|vào lúc|khoảng|@", oclock: "giờ|h|g", from: "sau|trong|nữa", one: "một", half: "nửa", every: "mỗi|hằng|hàng|mọi",
    daily: "hằng ngày|hàng ngày|mỗi ngày|mỗi ngày một lần|một lần mỗi ngày|ngày một lần", weekly: "hằng tuần|hàng tuần|mỗi tuần|mỗi tuần một lần|một lần mỗi tuần|tuần một lần", monthly: "hằng tháng|hàng tháng|mỗi tháng|mỗi tháng một lần|một lần mỗi tháng|tháng một lần", yearly: "hằng năm|hàng năm|mỗi năm|mỗi năm một lần|một lần mỗi năm|năm một lần", workdays: "ngày làm việc|các ngày trong tuần|từ thứ hai đến thứ sáu|từ thứ 2 đến thứ 6|thứ 2 đến thứ 6",
    morning: "buổi sáng|sáng", noon: "buổi trưa|trưa", afternoon: "buổi chiều|chiều", evening: "buổi tối|tối", night: "ban đêm|đêm",
    tonight: "tối nay|đêm nay", loose: "vào|từ|trước|ngày|tới|tuần này|này",
    and: "và", until: "đến|tới",
  },
  "zh-Hans": {
    at: "@", oclock: "点钟|点", from: "之后|以后|后", one: "一个|一", half: "半个|半", every: "每个|每",
    daily: "每天|每日|每天一次|一天一次", weekly: "每周|每星期|每周一次|一周一次", monthly: "每个月|每月|每月一次|每个月一次|一个月一次", yearly: "每年|每年一次|一年一次", workdays: "每个工作日|工作日|周一到周五|周一至周五",
    morning: "凌晨|早上|上午|早晨", noon: "中午", afternoon: "下午", evening: "傍晚|晚上", night: "夜里|半夜",
    tonight: "今晚|今天晚上", loose: "在|从|于|的|下个|这个|左右|之前|前",
    and: "和|跟|、", until: "到|至",
  },
  "zh-Hant": {
    at: "@", oclock: "點鐘|點", from: "之後|以後|後", one: "一個|一", half: "半個|半", every: "每個|每",
    daily: "每天|每日|每天一次|一天一次", weekly: "每週|每星期|每週一次|一週一次", monthly: "每個月|每月|每月一次|每個月一次|一個月一次", yearly: "每年|每年一次|一年一次", workdays: "每個工作日|工作日|平日|週一到週五|週一至週五",
    morning: "凌晨|早上|上午|早晨", noon: "中午", afternoon: "下午", evening: "傍晚|晚上", night: "夜裡|半夜",
    tonight: "今晚|今天晚上", loose: "在|從|於|的|下個|這個|左右|之前|前",
    and: "和|跟|、", until: "到|至",
  },
};

/** What only some languages need. */
export interface MoreWords {
  /** Beside what Intl says for "next week": puts a weekday into the week after this one. */
  nextWeek?: string;
  /** Days Intl has no word for, or another one, with how far off they are: "2 the day after tomorrow". */
  near?: string;
  /** Units by names Intl doesn't use: "hour tiếng". */
  units?: string;
  /** Behind a length that is counted from now, where that is another word than before it: "36 hours *later*". "48 hours in Lisbon" is a journey. */
  later?: string;
  /** Before an hour, "3:30" by its half: "0 half past" 3, "1 halb" 4, which counts from the hour to come. */
  halfHour?: string;
  /** One to twelve, as they stand behind a half or a quarter where they look different there: "в половине *девятого*", "za kwadrans *dziewiąta*". */
  halfOf?: string;
  /** So many minutes past an hour or before it: said before the hour ("*quarter past* 3"), or behind it ("a las tres *y cuarto*", "3 *rưỡi*"). */
  quarters?: string;
  /** Between any minutes and their hour, past it and to it: "ten *past* eight … ten *to* nine", "dez *para as* nove". */
  past?: string;
  /** Before a weekday: every one of them ("los lunes", "w piątki", "le mardi"). English, German and Turkish say it at its end. */
  onEach?: string;
  /** Behind a weekday, the coming one and nothing more: "lunes *que viene*", "lundi *prochain*". */
  coming?: string;
  /** Before one, where no space parts the words: "*这*周五", "*今週の*金曜". */
  this?: string;
  /** Behind a day or a time, and of no use without it: "cuma *için*", "금요일*까지*", "明日*の*". */
  trail?: string;
  /** Before the first of two hours, and nothing else: "*dalle* 14 alle 15". */
  since?: string;
  /** One to twenty-four o'clock, where the hour is the fifth of them and not five: "o *piątej*", "о *п'ятій*"; "_" is a space in one. */
  hours?: string;
  /** What begins at an hour and isn't counted, so that a bare number before it is one: "yarın sabah 8 *kahvaltı*", but 8 eggs. */
  begins?: string;
  /** What one does with so many of a thing, behind it: "yarın sabah 8 yumurta *al*". English says it by the plural. */
  counts?: string;
  /** Before the day on which something repeated begins, or behind it: "*starting* Monday", "pazartesiden *itibaren*". */
  start?: string;
  startBehind?: string;
  /** Before two hours that are one span, and not two times: "*between* 2 and 3pm"; or behind them: "14 ile 15 *arası*". */
  between?: string;
  betweenBehind?: string;
  /** What stands before two bare numbers and between them, where they are hours: "*from* 9 *to* 5". */
  span?: string;
  /** But of these the numbers count something else: "*pages* from 9 to 17", "*sayfa* 14'ten 15'e", "*version* 3.12". */
  numbered?: string;
  /** Names of days that Intl doesn't use, with their number: "5 礼拜五". */
  days?: string;
  /** Short ones, which count beside a time: "5 t6". */
  short?: string;
  /** Between "every" and the name of a day, or before one: "setiap *hari* Senin". Without it, that is every day. */
  dayWord?: string;
  /** Every second one: "#" is a weekday ("every other #"); a phrase for a unit stands behind that unit ("day gün aşırı"). */
  other?: string;
  /** "Once", as the phrases of `TIME_WORDS` have it, then what stands for it in them just as well: "1x", "1 fois". */
  once?: string;
  /** What a number of them follows after "a day there is one": "günde bir *bardak* su" is a glass of water each day. */
  measures?: string;
}

/**
 * Whoever wants to be woken, or to get up, means the morning: "*wake* me at 6". In small letters without their marks; Vietnamese also with
 * them, as "dạy" is to teach. A clock that wakes is one of them ("Wecker"), and an alarm may be for anything.
 */
export const WAKES: Record<Lang, RegExp> = {
  en: /(?:^|[^\p{L}])(?:wake|waking|woken|get (?:me |us )?up|getting up)(?!\p{L})/u,
  // But "uyanık" is awake.
  tr: /(?:^|[^\p{L}])(?:uyan(?!ik)\p{L}*|kalk(?!\p{L}))/u,
  de: /(?:^|[^\p{L}])(?:(?:auf|ge)?weck\p{L}*|aufwachen|aufstehen)(?!\p{L})/u,
  es: /(?:^|[^\p{L}])(?:desp(?:ier|er)t\p{L}*|levantar(?:me|se|nos)|levantate)(?!\p{L})/u,
  fr: /(?:^|[^\p{L}])(?:reveil\p{L}*|(?:me|se|te|nous) lever)(?!\p{L})/u,
  id: /(?:^|[^\p{L}])(?:(?:mem)?bangunkan|bangunin|bangun|weker)(?!\p{L})/u,
  it: /(?:^|[^\p{L}])(?:svegli\p{L}*|alzar(?:mi|si|ci))(?!\p{L})/u,
  ja: /起こ|起き|起床|目覚/u,
  ko: /깨워|깨우|자명종|일어나/u,
  nl: /(?:^|[^\p{L}])(?:wakker|wek(?:ker|ken)?|opstaan)(?!\p{L})/u,
  pl: /(?:^|[^\p{L}])(?:obudz\p{L}*|budz|budzic|budzik\p{L}*|pobudk\p{L}*|wstac|wstaj)(?!\p{L})/u,
  "pt-BR": /(?:^|[^\p{L}])(?:acord(?:a|e|ar|em)|despert\p{L}*|me levantar)(?!\p{L})/u,
  ru: /(?:^|[^\p{L}])(?:разбуд\p{L}*|будить|будильник\p{L}*|проснуться|встать|подъем)(?!\p{L})/u,
  uk: /(?:^|[^\p{L}])(?:розбуд\p{L}*|будити|будильник\p{L}*|прокинутис[яь]|встати|підиом)(?!\p{L})/u,
  vi: /đánh thức|báo thức|dậy|(?:^|[^\p{L}])(?:danh thuc|bao thuc|goi (?:toi|minh) day)(?!\p{L})/iu,
  "zh-Hans": /叫醒|唤醒|起床/u,
  "zh-Hant": /叫醒|喚醒|起床/u,
};

export const MORE_WORDS: Partial<Record<Lang, MoreWords>> = {
  en: {
    span: "from … to|until|till",
    numbered: "page|pages|chapter|chapters|question|questions|line|lines|row|rows|step|steps|level|levels|room|rooms|size|sizes|age|ages|aged|scale|count|rate|number|numbers|version|versions|release|build",
    begins: "breakfast|brunch|lunch|dinner|supper|film|movie|cinema|concert|theatre|theater|show|party|game|match|meeting|call|stand-up|standup|class|lesson|course|lecture|exam|school|work|shift|gym|yoga|pilates|training|practice|run|swim|walk|jog|doctor|dentist|physio|hairdresser|haircut|appointment|interview|flight|train|bus|church|mass|choir",
    start: "starting from|starting on|starting|beginning on|beginning|from|as of", between: "between",
    once: "once|1x|one time", nextWeek: "next", near: "2 the day after tomorrow|2 day after tomorrow|1 tmrw|1 tmr|7 a week from today|7 a week from now|8 a week from tomorrow", units: "second secs|minute mins|hour hrs", later: "from now|later", halfHour: "0 half past",
    quarters: "15 quarter past|15 a quarter past|-15 quarter to|-15 a quarter to", past: "past|after … to|before|till",
    other: "every other #|every second #|every 2nd #|day every second day|week every second week|week every fortnight|week fortnightly|week biweekly|month every second month|year every second year",
  },
  tr: {
    betweenBehind: "arası|arasında",
    numbered: "sayfa|sayfalar|sayfaları|bölüm|bölümler|madde|soru|sorular|satır|satırlar|adım|kat|oda|numara|no|sıra|ünite|yaş|puan|derece|fiyat|sürüm|sürümü|versiyon",
    begins: "kahvaltı|yemek|akşam yemeği|öğle yemeği|brunch|film|sinema|konser|tiyatro|maç|parti|düğün|toplantı|görüşme|ders|kurs|sınav|okul|iş|mesai|nöbet|spor|yoga|pilates|antrenman|koşu|yürüyüş|yüzme|doktor|dişçi|kuaför|berber|randevu|muayene|mülakat|uçuş|uçak|tren|otobüs|vapur",
    counts: "al|satın al|getir|götür|sipariş et|ısmarla|haşla|pişir|ye|iç|yaz|yazdır|gönder|at|bas",
    startBehind: "itibaren|başlayarak",
    once: "bir kez|1 kez|1 kere|1 defa", near: "7 haftaya|7 haftaya bugün|7 önümüzdeki hafta|7 öbür hafta", units: "minute dakka|minute dakikalık|hour saatlik|second saniyelik|year sene",
    trail: "için|itibaren|kadar", quarters: "15 çeyrek geçe|15 çeyrek geçiyor|-15 çeyrek kala|-15 çeyrek var|5 beş geçe|-5 beş kala|-5 beş var|10 on geçe|-10 on kala|-10 on var|20 yirmi geçe|-20 yirmi kala|-20 yirmi var|25 yirmi beş geçe|-25 yirmi beş kala|-25 yirmi beş var|5 5 geçe|-5 5 kala|-5 5 var|10 10 geçe|-10 10 kala|-10 10 var|15 15 geçe|-15 15 kala|-15 15 var|20 20 geçe|-20 20 kala|-20 20 var|25 25 geçe|-25 25 kala|-25 25 var",
    measures: "saat|dakika|dk|buçuk|yarım|bardak|fincan|kupa|şişe|kaşık|tane|adet|hap|tablet|kapsül|doz|damla|sayfa|bölüm|litre|kilo|paket|dilim|porsiyon|avuç|tur|set|veya|ya da",
    other: "day gün aşırı|day günaşırı|week hafta aşırı",
  },
  de: {
    span: "von … bis",
    numbered: "Seite|Seiten|Kapitel|Frage|Fragen|Zeile|Zeilen|Aufgabe|Aufgaben|Zimmer|Nummer|Nummern|Skala|Alter|zähle|Version|Release",
    begins: "Frühstück|Brunch|Mittagessen|Abendessen|Essen|Film|Kino|Konzert|Theater|Party|Feier|Spiel|Training|Sport|Yoga|Laufen|Joggen|Schwimmen|Meeting|Besprechung|Termin|Arzt|Zahnarzt|Friseur|Unterricht|Kurs|Vorlesung|Prüfung|Schule|Arbeit|Schicht|Flug|Zug|Bus|Chor|Gottesdienst",
    counts: "kaufen|besorgen|holen|mitbringen|bestellen|kochen|backen|essen|trinken|schreiben|schicken|drucken",
    start: "ab dem|ab|beginnend am|beginnend mit|von", between: "zwischen",
    once: "einmal|1x|1 mal|1mal", nextWeek: "nächster Woche", later: "später", halfHour: "1 halb", quarters: "15 viertel nach|-15 viertel vor", past: "nach … vor",
    other: "jeden zweiten #|jeden 2. #|day jeden zweiten Tag|day jeden 2. Tag|week jede zweite Woche|week jede 2. Woche|week zweiwöchentlich|month jeden zweiten Monat|year jedes zweite Jahr",
  },
  es: {
    span: "de|desde … a|hasta",
    numbered: "página|páginas|capítulo|capítulos|pregunta|preguntas|línea|líneas|ejercicio|ejercicios|escala|edad|edades|cuenta|contar|versión",
    begins: "desayuno|almuerzo|comida|cena|brunch|película|cine|concierto|teatro|fiesta|partido|reunión|clase|curso|examen|colegio|trabajo|turno|gimnasio|yoga|correr|natación|entrenamiento|médico|dentista|peluquería|cita|entrevista|vuelo|tren|autobús|misa",
    start: "a partir del|a partir de|desde el|desde", between: "entre las|entre",
    once: "una vez|1 vez", near: "7 la semana que viene", later: "después|más tarde", onEach: "los", since: "de las|desde las", coming: "que viene|próximo|próxima", dayWord: "días|día", quarters: "15 y cuarto|-15 menos cuarto|5 y cinco|-5 menos cinco|-10 menos diez|-20 menos veinte|-25 menos veinticinco",
    other: "cada dos #|un # sí y otro no|un # sí, un # no|# por medio|day un día sí y otro no|day un día sí, un día no|day día por medio|day cada tercer día|week una semana sí y otra no|week semana por medio",
  },
  fr: {
    span: "de … à",
    numbered: "page|pages|chapitre|chapitres|question|questions|ligne|lignes|exercice|exercices|échelle|âge|compte|compter|version",
    begins: "petit-déjeuner|petit déjeuner|déjeuner|dîner|brunch|film|ciné|cinéma|concert|théâtre|fête|soirée|match|réunion|cours|examen|école|travail|sport|gym|yoga|course|footing|natation|entraînement|médecin|dentiste|kiné|coiffeur|rendez-vous|rdv|entretien|vol|train|bus|messe",
    start: "à partir du|à partir de|à compter du|dès le|dès", between: "entre",
    once: "une fois|1 fois", nextWeek: "en huit", later: "plus tard", onEach: "le|les", coming: "prochain|prochaine", quarters: "15 et quart|-15 moins le quart|-15 moins quart|-5 moins cinq|-10 moins dix|-20 moins vingt|-25 moins vingt-cinq",
    other: "un # sur deux|tous les deux #|chaque deuxième #|day un jour sur deux|week une semaine sur deux|month un mois sur deux|year un an sur deux|year une année sur deux",
  },
  id: {
    span: "dari … sampai|hingga",
    numbered: "halaman|bab|soal|nomor|baris|lantai|kamar|umur|skala|hitung|versi",
    begins: "sarapan|makan|makan siang|makan malam|film|nonton|bioskop|konser|pesta|pertandingan|rapat|kelas|les|kursus|ujian|sekolah|kerja|gym|olahraga|yoga|lari|renang|latihan|dokter|dokter gigi|potong rambut|janji|wawancara|terbang|kereta|bus",
    start: "mulai dari|mulai hari|mulai|sejak|dari", between: "antara",
    quarters: "15 lewat seperempat|15 lebih seperempat|-15 kurang seperempat|5 lewat lima|-5 kurang lima|10 lewat sepuluh|-10 kurang sepuluh|15 lewat lima belas|-15 kurang lima belas|20 lewat dua puluh|-20 kurang dua puluh",
    halfHour: "1 setengah", dayWord: "hari", trail: "ini|depan",
  },
  it: {
    start: "a partire da|a partire dal|dal|dalla|da", between: "tra le|fra le|tra|fra", numbered: "pagina|pagine|capitolo|capitoli|domanda|domande|riga|righe|esercizio|esercizi|scala|età|conta|contare|versione",
    begins: "colazione|pranzo|cena|brunch|film|cinema|concerto|teatro|festa|partita|riunione|lezione|corso|esame|scuola|lavoro|turno|palestra|yoga|corsa|nuoto|allenamento|medico|dentista|parrucchiere|appuntamento|colloquio|volo|treno|autobus|messa",
    once: "una volta|1 volta", onEach: "il|la", later: "dopo|più tardi", since: "dalle ore|dalle", coming: "prossimo|prossima", near: "7 la prossima settimana|7 prossima settimana", quarters: "15 e un quarto|15 e quarto|-15 meno un quarto|5 e cinque|-5 meno cinque|-10 meno dieci|-20 meno venti|-25 meno venticinque",
    other: "un # sì e uno no|una # sì e una no|un # sì e un # no|ogni due #|ogni secondo #|day a giorni alterni|day un giorno sì e uno no|day un giorno sì e un giorno no|week a settimane alterne|week una settimana sì e una no|month a mesi alterni",
  },
  ja: {
    betweenBehind: "の間に|の間",
    startBehind: "から",
    this: "今週の|今度の", trail: "から|までに|まで|ごろに|ごろ|頃に|頃|に|の|は", near: "0 きょう|1 あした|1 あす|2 あさって",
    other: "day 隔日|day 1日おき|day 一日おき|week 隔週|week 1週間おき|week 一週間おき|month 隔月|month 1か月おき|year 隔年|year 1年おき",
  },
  ko: {
    betweenBehind: "사이에|사이",
    startBehind: "부터",
    once: "한 번|1번|1회", trail: "에|까지|부터", near: "7 다음주|2 내일모레|2 내일 모레|1 하루 뒤|1 하루 후|2 이틀 뒤|2 이틀 후|3 사흘 뒤|3 사흘 후|7 일주일 뒤|7 일주일 후", units: "month 달",
    other: "day 격일|day 하루 걸러|day 이틀에 한 번|day 이틀에 한번|day 이틀마다|week 격주|week 한 주 걸러|month 격월|month 두 달에 한 번|month 두 달에 한번|year 격년",
  },
  nl: {
    span: "van … tot",
    numbered: "pagina|pagina's|hoofdstuk|vraag|vragen|regel|regels|opgave|schaal|leeftijd|tel|versie",
    begins: "ontbijt|brunch|lunch|diner|avondeten|eten|film|bioscoop|concert|theater|feest|wedstrijd|vergadering|overleg|les|cursus|examen|school|werk|dienst|sporten|sport|yoga|hardlopen|zwemmen|training|dokter|huisarts|tandarts|kapper|afspraak|sollicitatie|vlucht|trein|bus|koor",
    counts: "kopen|halen|meenemen|bestellen|koken|bakken|eten|drinken|schrijven|sturen",
    start: "met ingang van|vanaf", between: "tussen",
    once: "een keer|1 keer|1x", halfHour: "1 half", later: "later", quarters: "15 kwart over|-15 kwart voor", past: "over … voor",
    other: "elke tweede #|iedere tweede #|om de #|om de andere #|day om de dag|day om de andere dag|week om de week|week om de andere week|week tweewekelijks|month om de maand|year om het jaar",
  },
  pl: {
    span: "od … do",
    numbered: "strona|strony|stron|rozdział|rozdziały|pytanie|pytania|zadanie|zadania|wiersze|skala|skali|wiek|policz|wersja|wersji|wersję",
    begins: "śniadanie|obiad|kolacja|lunch|film|kino|koncert|teatr|impreza|mecz|spotkanie|zebranie|lekcja|lekcje|kurs|egzamin|szkoła|praca|dyżur|siłownia|joga|basen|bieganie|trening|lekarz|dentysta|fryzjer|wizyta|rozmowa|lot|samolot|pociąg|autobus|msza",
    start: "począwszy od|od", between: "między|pomiędzy",
    once: "raz|1 raz|1x", near: "0 dziś|1 jutra", later: "później", onEach: "w|we", halfHour: "1 wpół do", quarters: "15 kwadrans po|-15 za kwadrans|5 pięć po|-5 za pięć|10 dziesięć po|-10 za dziesięć|20 dwadzieścia po|-20 za dwadzieścia",
    halfOf: "pierwsza druga trzecia czwarta piąta szósta siódma ósma dziewiąta dziesiąta jedenasta dwunasta",
    hours: "pierwszej drugiej trzeciej czwartej piątej szóstej siódmej ósmej dziewiątej dziesiątej jedenastej dwunastej trzynastej czternastej piętnastej szesnastej siedemnastej osiemnastej dziewiętnastej dwudziestej dwudziestej_pierwszej dwudziestej_drugiej dwudziestej_trzeciej dwudziestej_czwartej",
    other: "co drugi #|co drugą #|co drugie #|co druga #|day co drugi dzień|week co drugi tydzień|month co drugi miesiąc|year co drugi rok",
  },
  "pt-BR": {
    span: "de … a|até",
    numbered: "página|páginas|capítulo|capítulos|pergunta|perguntas|linha|linhas|exercício|exercícios|escala|idade|conte|contar|versão",
    begins: "café da manhã|almoço|jantar|brunch|filme|cinema|show|teatro|festa|jogo|reunião|aula|curso|prova|escola|trabalho|plantão|academia|ioga|yoga|corrida|natação|treino|médico|dentista|cabeleireiro|consulta|entrevista|voo|trem|ônibus|missa",
    start: "a partir de|a partir da|a partir do|desde", between: "entre as|entre", past: "… para as|para às|para a|para à|pras",
    once: "uma vez|1 vez", near: "7 a semana que vem|7 semana que vem", later: "depois|mais tarde", onEach: "às|nas|aos|nos", since: "das", coming: "que vem",
    other: "# sim, # não|# sim # não|uma # sim e outra não|um # sim e outro não|a cada duas #|a cada dois #|cada duas #|day dia sim, dia não|day dia sim dia não|day um dia sim e outro não|week semana sim, semana não|week semana sim semana não|week quinzenalmente|day de dois em dois dias|day de 2 em 2 dias|week de duas em duas semanas|week de quinze em quinze dias|week de 15 em 15 dias|month de dois em dois meses",
  },
  ru: {
    span: "с|со … до",
    numbered: "страница|страницы|страниц|глава|главы|вопрос|вопросы|строки|задание|задания|шкала|шкале|возраст|посчитай|версия|версии|версию",
    begins: "завтрак|обед|ужин|фильм|кино|концерт|театр|вечеринка|матч|встреча|совещание|планёрка|собрание|урок|занятие|курс|экзамен|школа|работа|смена|спортзал|тренировка|йога|бассейн|пробежка|врач|стоматолог|парикмахер|приём|собеседование|рейс|поезд|автобус",
    quarters: "-5 без пяти|-10 без десяти|-15 без четверти|-15 без пятнадцати|-20 без двадцати|-25 без двадцати пяти|-45 четверть",
    halfHour: "1 половине|половина|половину|пол", halfOf: "первого второго третьего четвёртого пятого шестого седьмого восьмого девятого десятого одиннадцатого двенадцатого",
    near: "1 завтрашнего дня|0 сегодняшнего дня",
    start: "начиная с|начиная со|с|со", between: "между",
    once: "раз|1 раз|один раз",
    other: "каждый второй #|каждую вторую #|каждое второе #|day каждый второй день|week каждую вторую неделю|month каждый второй месяц|year каждый второй год",
  },
  uk: {
    span: "з|із|зі|від … до",
    numbered: "сторінка|сторінки|розділ|розділи|питання|рядки|завдання|шкала|шкалі|вік|порахуй|версія|версії|версію",
    begins: "сніданок|обід|вечеря|фільм|кіно|концерт|театр|вечірка|матч|зустріч|нарада|збори|урок|заняття|курс|іспит|школа|робота|зміна|спортзал|тренування|йога|басейн|пробіжка|лікар|стоматолог|перукар|прийом|співбесіда|рейс|потяг|поїзд|автобус",
    quarters: "-5 за п'ять|-10 за десять|-15 за чверть|-15 за п'ятнадцять|-20 за двадцять|-45 чверть на|15 чверть по|10 десять по",
    halfHour: "1 пів на|пів до|пів|половині", halfOf: "перша|першу|першої друга|другу|другої третя|третю|третьої четверта|четверту|четвертої п'ята|п'яту|п'ятої шоста|шосту|шостої сьома|сьому|сьомої восьма|восьму|восьмої дев'ята|дев'яту|дев'ятої десята|десяту|десятої одинадцята|одинадцяту|одинадцятої дванадцята|дванадцяту|дванадцятої",
    near: "1 завтрашнього дня|0 сьогоднішнього дня",
    start: "починаючи з|починаючи зі|з|із|зі|від", between: "між",
    once: "раз|1 раз|один раз",
    hours: "першій другій третій четвертій п'ятій шостій сьомій восьмій дев'ятій десятій одинадцятій дванадцятій тринадцятій чотирнадцятій п'ятнадцятій шістнадцятій сімнадцятій вісімнадцятій дев'ятнадцятій двадцятій двадцять_першій двадцять_другій двадцять_третій двадцять_четвертій",
    other: "кожен другий #|кожну другу #|кожної другої #|кожного другого #|day кожен другий день|day кожного другого дня|week кожен другий тиждень|week кожного другого тижня|month кожен другий місяць",
  },
  vi: {
    span: "từ … đến|tới",
    numbered: "trang|chương|câu|bài|dòng|tầng|phòng|tuổi|đếm|phiên bản",
    begins: "ăn|xem|họp|học|thi|đi|làm việc|tập|chạy bộ|bơi|khám|gặp|cắt tóc|hẹn|phỏng vấn|bay",
    start: "bắt đầu từ|kể từ|từ", between: "giữa",
    once: "một lần|1 lần", near: "7 tuần tới|1 mai|2 ngày mốt|2 ngày kia", units: "hour tiếng", quarters: "30 rưỡi|-5 kém năm|-5 kém 5|-10 kém mười|-10 kém 10|-15 kém mười lăm|-15 kém 15|-20 kém hai mươi|-20 kém 20", trail: "tới|tuần này|này",
    days: "1 thứ 2|2 thứ 3|3 thứ 4|4 thứ 5|5 thứ 6|6 thứ 7", short: "1 t2|2 t3|3 t4|4 t5|5 t6|6 t7|0 cn",
    other: "day cách ngày|week cách tuần|month cách tháng",
  },
  "zh-Hans": {
    betweenBehind: "之间",
    startBehind: "开始|起",
    once: "一次|1次", nextWeek: "下下个|下下|下个|下", near: "7 下礼拜|7 下个礼拜", units: "hour 钟头",
    this: "这个|这|本|从", trail: "的|左右|之前|前", days: "1 礼拜一|2 礼拜二|3 礼拜三|4 礼拜四|5 礼拜五|6 礼拜六|0 礼拜天|0 礼拜日|0 周天|0 星期天",
    other: "隔#|day 隔天|day 隔日|day 每隔一天|week 隔周|week 每隔一周|week 每隔一个星期|month 隔月|month 每隔一个月|year 隔年",
  },
  "zh-Hant": {
    betweenBehind: "之間",
    startBehind: "開始|起",
    once: "一次|1次", nextWeek: "下下個|下下|下個|下", near: "7 下禮拜|7 下個禮拜", units: "hour 鐘頭",
    this: "這個|這|本|從", trail: "的|左右|之前|前", days: "1 禮拜一|2 禮拜二|3 禮拜三|4 禮拜四|5 禮拜五|6 禮拜六|0 禮拜天|0 禮拜日|0 週天|0 星期天",
    other: "隔#|day 隔天|day 隔日|day 每隔一天|week 隔週|week 每隔一週|week 每隔一個星期|month 隔月|month 每隔一個月|year 隔年",
  },
};

/** A part of the day that says which day it is, or that it is every one. Each phrase stands behind its part. */
export interface DayParts {
  /** "jeden Morgen", "akşamları", "毎朝": a line that is read as once where it says so is the worst mistake there is. */
  every: string;
  today?: string;
  tomorrow?: string;
  /** What stands behind a day, glued to it or not: "Freitagnachmittag", "Montag Morgen", "morgenavond". */
  behind?: string;
  /** What says when by itself, at either end of a line: "akşama ekmek al", "à midi", "晚上看电影". A bare "evening" may be a dress. */
  alone?: string;
}

export const DAY_PARTS: Record<Lang, DayParts> = {
  en: {
    every: "morning every morning|morning each morning|noon every noon|afternoon every afternoon|evening every evening|evening each evening|night every night|night each night",
    today: "morning this morning|afternoon this afternoon",
    alone: "morning in the morning|noon at noon|noon at midday|afternoon in the afternoon|evening in the evening",
  },
  tr: {
    every: "morning her sabah|morning sabahları|noon her öğlen|noon öğlenleri|afternoon her öğleden sonra|evening her akşam|evening akşamları|night her gece|night geceleri",
    today: "morning bu sabah|noon bu öğlen|afternoon bu öğleden sonra|afternoon bu ikindi", behind: "morning sabahı|evening akşamı|night gecesi",
    alone: "morning sabaha|morning sabahleyin|noon öğlen|noon öğlene|noon öğleyin|afternoon öğleden sonra|evening akşama|evening akşamleyin|night geceye",
  },
  de: {
    every: "morning jeden Morgen|morning jeden Vormittag|noon jeden Mittag|afternoon jeden Nachmittag|evening jeden Abend|night jede Nacht",
    behind: "morning morgen|morning früh|morning vormittag|noon mittag|afternoon nachmittag|evening abend|night nacht",
    alone: "morning am Vormittag|noon mittags|noon am Mittag|afternoon nachmittags|afternoon am Nachmittag|evening abends|evening am Abend",
  },
  es: {
    every: "morning cada mañana|morning todas las mañanas|noon cada mediodía|afternoon cada tarde|afternoon todas las tardes|night cada noche|night todas las noches",
    today: "morning esta mañana|afternoon esta tarde|noon este mediodía", alone: "morning por la mañana|noon al mediodía|noon a mediodía|afternoon por la tarde|night por la noche",
  },
  fr: {
    every: "morning tous les matins|morning chaque matin|noon tous les midis|noon chaque midi|afternoon tous les après-midi|evening tous les soirs|evening chaque soir|night toutes les nuits|night chaque nuit",
    today: "morning ce matin|noon ce midi|afternoon cet après-midi|afternoon cette après-midi", alone: "morning dans la matinée|noon à midi|afternoon dans l'après-midi|evening dans la soirée",
  },
  id: {
    every: "morning setiap pagi|morning tiap pagi|noon setiap siang|noon tiap siang|afternoon setiap sore|afternoon tiap sore|night setiap malam|night tiap malam",
    today: "morning pagi ini|noon siang ini|noon nanti siang|afternoon sore ini|afternoon nanti sore",
  },
  it: {
    every: "morning ogni mattina|morning tutte le mattine|afternoon ogni pomeriggio|afternoon tutti i pomeriggi|evening ogni sera|evening tutte le sere|night ogni notte|night tutte le notti",
    today: "morning stamattina|morning questa mattina|afternoon questo pomeriggio|evening questa sera", alone: "morning in mattinata|noon a mezzogiorno|afternoon nel pomeriggio|evening in serata",
  },
  ja: { every: "morning 毎朝|noon 毎昼|evening 毎夕|night 毎晩|night 毎夜", today: "morning 今朝", tomorrow: "morning 明朝|night 明晩", alone: "noon 正午に|noon 正午|noon お昼に|evening 夕方に|evening 夕方|night 夜に" },
  ko: { every: "morning 아침마다|noon 점심마다|evening 저녁마다|night 밤마다", today: "morning 오늘아침|evening 오늘저녁", alone: "morning 아침에|morning 오전에|noon 정오에|noon 정오|noon 점심에|afternoon 오후에|evening 저녁에|night 밤에" },
  nl: {
    every: "morning elke ochtend|morning iedere ochtend|morning elke morgen|morning iedere morgen|afternoon elke middag|afternoon iedere middag|evening elke avond|evening iedere avond|night elke nacht|night iedere nacht",
    today: "morning vanochtend|morning vanmorgen|afternoon vanmiddag",
    behind: "morning ochtend|morning morgen|morning vroeg|afternoon middag|evening avond|night nacht",
    alone: "morning 's ochtends|morning 's morgens|noon tussen de middag|afternoon 's middags|evening 's avonds",
  },
  pl: {
    every: "morning co rano|morning każdego ranka|morning każdego poranka|evening co wieczór|evening każdego wieczoru|evening każdego wieczora|night co noc|night każdej nocy",
    alone: "morning rano|noon w południe|afternoon po południu|evening wieczorem",
  },
  "pt-BR": {
    every: "morning toda manhã|morning todas as manhãs|afternoon toda tarde|afternoon todas as tardes|night toda noite|night todas as noites",
    today: "morning esta manhã|afternoon esta tarde", alone: "morning de manhã|noon ao meio-dia|afternoon à tarde|afternoon de tarde|night à noite|night de noite",
  },
  ru: {
    every: "morning каждое утро|morning по утрам|noon каждый полдень|evening каждый вечер|evening по вечерам|night каждую ночь|night по ночам",
    alone: "morning утром|noon в полдень|noon днём|noon днем|afternoon после обеда|evening вечером",
  },
  uk: {
    every: "morning щоранку|morning щоранок|morning кожного ранку|morning кожен ранок|evening щовечора|evening кожного вечора|evening кожен вечір|night щоночі|night кожної ночі",
    alone: "morning вранці|morning зранку|noon опівдні|afternoon після обіду|afternoon вдень|evening ввечері|evening увечері",
  },
  vi: {
    every: "morning mỗi sáng|morning mỗi buổi sáng|morning hằng sáng|noon mỗi trưa|noon mỗi buổi trưa|afternoon mỗi chiều|afternoon mỗi buổi chiều|evening mỗi tối|evening mỗi buổi tối|evening hằng tối|night mỗi đêm|night hằng đêm",
    today: "morning sáng nay|noon trưa nay|afternoon chiều nay", tomorrow: "morning sáng mai|noon trưa mai|afternoon chiều mai|evening tối mai|night đêm mai",
    alone: "morning buổi sáng|noon buổi trưa|afternoon buổi chiều|evening buổi tối",
  },
  "zh-Hans": { every: "morning 每早|evening 每晚", today: "morning 今早", tomorrow: "morning 明早|evening 明晚", alone: "morning 早上|morning 上午|noon 中午|afternoon 下午|evening 晚上" },
  "zh-Hant": { every: "morning 每早|evening 每晚", today: "morning 今早", tomorrow: "morning 明早|evening 明晚", alone: "morning 早上|morning 上午|noon 中午|afternoon 下午|evening 晚上" },
};

/** The numbers somebody says a length with, or an hour, in the order `LengthWords.numbers` has them: every one up to 24, and then the round ones. */
export const COUNTED = [...Array.from({ length: 24 }, (_, i) => i + 1), 25, 30, 40, 45, 50, 60, 90];

/** A length said in words: "two hours", "bir buçuk saat", "una hora y media". */
export interface LengthWords {
  /** The numbers of `COUNTED`, a space between two of them; "_" is a space in one. Chinese and Japanese signs: `HAN` in when.ts. */
  numbers?: string;
  /** Half of one more, said before the unit ("two and a half hours") or after it ("an hour and a half"). */
  halfBefore?: string;
  halfAfter?: string;
  /** Lengths with a name of their own, in minutes: "15 a quarter of an hour". */
  named?: string;
}

export const LENGTH_WORDS: Record<Lang, LengthWords> = {
  en: {
    numbers: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty twenty-one|twenty_one twenty-two|twenty_two twenty-three|twenty_three twenty-four|twenty_four twenty-five|twenty_five thirty forty forty-five|forty_five fifty sixty ninety",
    halfBefore: "and a half", halfAfter: "and a half", named: "15 a quarter of an hour|15 quarter of an hour|45 three quarters of an hour|30 a half hour|30 half hour",
  },
  tr: {
    numbers: "bir iki üç dört beş altı yedi sekiz dokuz on on_bir|onbir on_iki|oniki on_üç|onüç on_dört|ondört on_beş|onbeş on_altı|onaltı on_yedi|onyedi on_sekiz|onsekiz on_dokuz|ondokuz yirmi yirmi_bir|yirmibir yirmi_iki|yirmiiki yirmi_üç|yirmiüç yirmi_dört|yirmidört yirmi_beş|yirmibeş otuz kırk kırk_beş|kırkbeş elli altmış doksan",
    halfBefore: "buçuk", named: "15 çeyrek saat",
  },
  de: {
    numbers: "ein|eins|eine|einer|einem zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn zwanzig einundzwanzig zweiundzwanzig dreiundzwanzig vierundzwanzig fünfundzwanzig dreißig|dreissig vierzig fünfundvierzig fünfzig sechzig neunzig",
    named: "15 einer Viertelstunde|15 eine Viertelstunde|15 Viertelstunde|45 einer Dreiviertelstunde|45 Dreiviertelstunde|90 anderthalb Stunden|90 eineinhalb Stunden|150 zweieinhalb Stunden",
  },
  es: {
    numbers: "un|una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno|veintiún|veintiuna veintidós veintitrés veinticuatro veinticinco treinta cuarenta cuarenta_y_cinco cincuenta sesenta noventa",
    halfAfter: "y media", named: "15 un cuarto de hora|45 tres cuartos de hora",
  },
  fr: {
    numbers: "un|une deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept|dix_sept dix-huit|dix_huit dix-neuf|dix_neuf vingt vingt-et-un|vingt_et_un|vingt-et-une|vingt_et_une vingt-deux|vingt_deux vingt-trois|vingt_trois vingt-quatre|vingt_quatre vingt-cinq trente quarante quarante-cinq cinquante soixante quatre-vingt-dix",
    halfAfter: "et demie|et demi", named: "15 un quart d'heure|45 trois quarts d'heure",
  },
  id: {
    numbers: "satu dua tiga empat lima enam tujuh delapan sembilan sepuluh sebelas dua_belas tiga_belas empat_belas lima_belas enam_belas tujuh_belas delapan_belas sembilan_belas dua_puluh dua_puluh_satu dua_puluh_dua dua_puluh_tiga dua_puluh_empat dua_puluh_lima tiga_puluh empat_puluh empat_puluh_lima lima_puluh enam_puluh sembilan_puluh",
    halfBefore: "setengah", named: "60 sejam|1 semenit|15 seperempat jam",
  },
  it: {
    numbers: "un|una due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove venti ventuno|ventun ventidue ventitré ventiquattro venticinque trenta quaranta quarantacinque cinquanta sessanta novanta",
    halfAfter: "e mezza|e mezzo", named: "15 un quarto d'ora|45 tre quarti d'ora",
  },
  ja: { halfAfter: "半" },
  ko: {
    numbers: "한 두 세 네 다섯 여섯 일곱 여덟 아홉 열|십 열한|십일 열두|십이 열세|십삼 열네|십사 열다섯|십오 열여섯|십육 열일곱|십칠 열여덟|십팔 열아홉|십구 스무|이십 스물한|이십일 스물두|이십이 스물세|이십삼 스물네|이십사 스물다섯|이십오 서른|삼십 마흔|사십 마흔다섯|사십오 쉰|오십 육십 구십",
    halfAfter: "반",
  },
  nl: {
    numbers: "een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien twintig eenentwintig tweeëntwintig drieëntwintig vierentwintig vijfentwintig dertig veertig vijfenveertig vijftig zestig negentig",
    halfBefore: "en een half|en een halve", named: "15 een kwartier|15 kwartier|45 drie kwartier|90 anderhalf uur|150 tweeënhalf uur",
  },
  pl: {
    numbers: "jeden|jedną|jedna dwa|dwie trzy cztery pięć sześć siedem osiem dziewięć dziesięć jedenaście dwanaście trzynaście czternaście piętnaście szesnaście siedemnaście osiemnaście dziewiętnaście dwadzieścia dwadzieścia_jeden dwadzieścia_dwa|dwadzieścia_dwie dwadzieścia_trzy dwadzieścia_cztery dwadzieścia_pięć trzydzieści czterdzieści czterdzieści_pięć pięćdziesiąt sześćdziesiąt dziewięćdziesiąt",
    halfBefore: "i pół", named: "15 kwadrans|90 półtorej godziny",
  },
  "pt-BR": {
    numbers: "um|uma dois|duas três quatro cinco seis sete oito nove dez onze doze treze quatorze|catorze quinze dezesseis dezessete dezoito dezenove vinte vinte_e_um|vinte_e_uma vinte_e_dois|vinte_e_duas vinte_e_três vinte_e_quatro vinte_e_cinco trinta quarenta quarenta_e_cinco cinquenta sessenta noventa",
    halfAfter: "e meia", named: "15 um quarto de hora",
  },
  ru: {
    numbers: "один|одну|одна два|две три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать двадцать двадцать_один|двадцать_одну|двадцать_одна двадцать_два|двадцать_две двадцать_три двадцать_четыре двадцать_пять тридцать сорок сорок_пять пятьдесят шестьдесят девяносто",
    halfBefore: "с половиной", named: "15 четверть часа|90 полтора часа",
  },
  uk: {
    numbers: "один|одну|одна два|дві три чотири п'ять шість сім вісім дев'ять десять одинадцять дванадцять тринадцять чотирнадцять п'ятнадцять шістнадцять сімнадцять вісімнадцять дев'ятнадцять двадцять двадцять_один|двадцять_одну|двадцять_одна двадцять_два|двадцять_дві двадцять_три двадцять_чотири двадцять_п'ять тридцять сорок сорок_п'ять п'ятдесят шістдесят дев'яносто",
    halfBefore: "з половиною", named: "15 чверть години|90 півтори години",
  },
  vi: {
    numbers: "một hai ba bốn năm sáu bảy tám chín mười mười_một mười_hai mười_ba mười_bốn mười_lăm mười_sáu mười_bảy mười_tám mười_chín hai_mươi hai_mươi_mốt hai_mươi_hai hai_mươi_ba hai_mươi_tư|hai_mươi_bốn hai_mươi_lăm|hai_lăm ba_mươi bốn_mươi bốn_mươi_lăm năm_mươi sáu_mươi chín_mươi",
    halfAfter: "rưỡi",
  },
  "zh-Hans": { halfBefore: "半", halfAfter: "半", named: "15 一刻钟" },
  "zh-Hant": { halfBefore: "半", halfAfter: "半", named: "15 一刻鐘" },
};

/**
 * "The 15th", as a pattern on folded text (`fold` in when.ts); "#" is its number. What the first
 * group finds makes it the one of every month: "her ayın 1'i", "todo dia 10".
 */
export const MONTH_DAY: Record<Lang, string> = {
  en: "()(?:on )?the #(?:st|nd|rd|th)(?: of(?= every| each)| of the month)?",
  tr: "(her )?ayin #(?:'?s?[iu](?:nd[ae]|n[ae])?)?",
  de: "()(?:am|zum) #\\.",
  es: "()(?:el dia|dia|el) #(?: de(?= cada))?",
  fr: "()le #(?:er)?(?: de(?= chaque))?",
  id: "((?:setiap|tiap) )?(?:tanggal|tgl) #",
  it: "()il (?:giorno )?#(?: di(?= ogni))?",
  ja: "()#日(?![間後前])に?",
  ko: "()#일(?! ?(?:후|뒤|간|동안))(?:에|마다)?",
  nl: "()(?:op )?de #(?:e|ste|de)(?: van(?= elke))?",
  pl: "()#(?:-?go(?: dnia)?(?: miesiaca)?|\\.(?: dnia(?: miesiaca)?)?(?= kazdego| miesiaca|$))",
  "pt-BR": "(todo )?(?:no )?dia #(?: de(?= cada))?",
  ru: "()#(?:-?го)? числа",
  uk: "()#(?:-?го)? числа",
  vi: "()(?:ngay|mung) #(?! ?thang)",
  "zh-Hans": "()#[号日]",
  "zh-Hant": "()#[號日]",
};
