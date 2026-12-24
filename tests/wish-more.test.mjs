// More lines as people type them to the mascot, in every language: what each asks for, and the many that ask
// for nothing here and go to the agent (src/core/wish.ts). Written by hand, most of them before the reader was.
// What is still read wrongly stands at the end, with what it should be.

import { test } from "node:test";
import assert from "node:assert/strict";

const { understand } = await import("../src/core/wish.ts");

/** Wednesday, five past ten in the morning. */
const NOW = new Date(2026, 11, 23, 10, 5, 0);

/** The likeliest reading, in short. */
function first(line, lang) {
  const [w] = understand(line, NOW, lang);
  switch (w.do) {
    case "timer": return `timer ${w.ms / 60_000} ${w.text}`.trim();
    case "note": return `note ${w.text}${w.when ? ` @${w.when.date.slice(5)}${w.when.time ? ` ${w.when.time}` : ""}` : ""}`;
    case "day": case "weather": return `${w.do}${w.date ? ` ${w.date.slice(5)}` : ""}`;
    case "deed": return w.deed;
    case "own": return `own ${w.what}`;
    case "open": return `open ${w.name}`;
    default: return w.do;
  }
}

const LINES = {
  en: [
    ["remind me in 20 minutes to check the oven", "timer 20 check the oven"], ["20 min tea", "timer 20 tea"], ["set a timer for 1 hour 15 minutes", "timer 75"], ["half an hour", "timer 30"],
    ["remind me to call mom at 3", "note call mom @12-23 15:00"], ["tomorrow at 9:30 dentist", "note dentist @12-24 09:30"], ["3pm stand-up", "note stand-up @12-23 15:00"], ["12.5*8", "sum"], ["what's 15% of 89.90", "sum"],
    ["20% of 350", "sum"], ["5 miles in km", "sum"], ["72 °F", "sum"], ["open Spotify", "open Spotify"], ["next song", "next"], ["do I need an umbrella?", "weather"], ["note: buy milk", "note buy milk"],
    ["remind me on Friday to pay the rent", "note pay the rent @12-25"], ["ping me in 45 min", "timer 45"], ["1h30m pasta sauce", "timer 90 pasta sauce"],
    ["two hours from now call back", "timer 120 call back"], ["at 17:45 leave for the train", "note leave for the train @12-23 17:45"], ["alarm 6:30 tomorrow", "note alarm @12-24 06:30"],
    ["(3+4)*2^3", "sum"], ["how much is 200 dollars in lira", "sum"], ["180 cm in feet", "sum"], ["launch Visual Studio Code", "open Visual Studio Code"], ["mute", "mute"], ["pause the music", "pause"], ["weather tomorrow", "weather 12-24"],
    ["pick up the kids at 4", "note pick up the kids @12-23 16:00"], ["tomorrow 8am gym with Sam", "note gym with Sam @12-24 08:00"], ["45 min laundry", "timer 45 laundry"],
    ["remind me tomorrow what to bring: charger", "note what to bring: charger @12-24"], ["what's the weather", "weather"], ["what do I have on Friday?", "day 12-25"],
  ],
  tr: [
    ["20 dakika sonra fırına bak", "timer 20 fırına bak"], ["yarım saat sonra çayı kapat diye hatırlat", "timer 30 çayı kapat"], ["bir buçuk saat", "timer 90"], ["10 dk sayaç kur", "timer 10"],
    ["saat 3'te annemi ara", "note annemi ara @12-23 15:00"], ["yarın 9:30'da dişçi", "note dişçi @12-24 09:30"], ["yarın saat 15'te bankayı aramayı hatırlat", "note bankayı aramayı @12-24 15:00"],
    ["5 buçukta toplantı", "note toplantı @12-23 17:30"], ["1.250,50 + 749,50", "sum"], ["200 dolar kaç lira", "sum"], ["350'nin %20'si", "sum"], ["89,90'ın yüzde 15'i", "sum"], ["%18 of 200", "sum"], ["5 mil kaç km", "sum"], ["100 pound kaç kilogram", "sum"],
    ["Spotify'ı aç", "open Spotify"], ["sonraki şarkı", "next"], ["sesi aç", "louder"], ["yarın hava nasıl?", "weather 12-24"], ["şemsiye lazım mı", "weather"], ["not: süt al", "note süt al"],
    ["cuma günü kirayı ödemeyi hatırlat", "note kirayı ödemeyi @12-25"], ["45 dk sonra haber ver", "timer 45"], ["iki saat sonra geri ara", "timer 120 geri ara"],
    ["1 saat 20 dakika makarna", "timer 80 makarna"], ["17:45'te trene çık", "note trene çık @12-23 17:45"], ["yarın 6:30 alarm", "note alarm @12-24 06:30"], ["(3+4)*2", "sum"],
    ["180 cm kaç inç", "sum"], ["Visual Studio Code'u aç", "open Visual Studio Code"], ["sesi kapat", "mute"], ["müziği durdur", "pause"], ["bugün yağmur var mı", "weather 12-23"],
    ["4'te çocukları al", "note çocukları al @12-23 16:00"], ["yarın 8'de Sam'le spor", "note Sam'le spor @12-24 08:00"], ["45 dk çamaşır", "timer 45 çamaşır"], ["hava nasıl", "weather"],
    ["cuma ne var?", "day 12-25"],
  ],
  de: [
    ["erinnere mich in 20 Minuten an den Ofen", "timer 20 den Ofen"], ["in einer halben Stunde Tee", "timer 30 Tee"], ["Timer 1 Stunde 15 Minuten", "timer 75"],
    ["in zwei Tagen Paket abholen", "note Paket abholen @12-25"], ["um 15 Uhr Zahnarzt", "note Zahnarzt @12-23 15:00"], ["morgen um 9:30 Uhr Besprechung", "note Besprechung @12-24 09:30"],
    ["1.250,50 + 749,50", "sum"], ["20% von 350", "sum"], ["5 Meilen in Kilometer", "sum"], ["öffne Firefox", "open Firefox"], ["nächstes Lied", "next"], ["lauter", "louder"],
    ["wie wird das Wetter morgen?", "weather 12-24"], ["Notiz: Milch kaufen", "note Milch kaufen"], ["sag mir in 45 min Bescheid", "timer 45"],
    ["in zwei Stunden zurückrufen", "timer 120 zurückrufen"], ["um 17:45 zum Zug", "note zum Zug @12-23 17:45"], ["morgen 6:30 Wecker", "note Wecker @12-24 06:30"], ["15% von 89,90", "sum"],
    ["180 cm in Fuß", "sum"], ["starte Visual Studio Code", "open Visual Studio Code"], ["stumm", "mute"], ["regnet es heute", "weather 12-23"],
    ["um 16 Uhr Kinder abholen", "note Kinder abholen @12-23 16:00"], ["wie wird das Wetter", "weather"],
  ],
  es: [
    ["recuérdame en 20 minutos mirar el horno", "timer 20 mirar el horno"], ["dentro de media hora té", "timer 30 té"], ["temporizador 10 minutos", "timer 10"],
    ["a las 3 llamar a mamá", "note llamar a mamá @12-23 15:00"], ["mañana a las 9:30 dentista", "note dentista @12-24 09:30"], ["20% de 350", "sum"], ["1.250,50 + 749,50", "sum"],
    ["5 millas a km", "sum"], ["abre Spotify", "open Spotify"], ["siguiente canción", "next"], ["¿va a llover mañana?", "weather 12-24"], ["nota: comprar leche", "note comprar leche"],
    ["avísame en 45 minutos", "timer 45"], ["en dos horas llamar", "timer 120 llamar"], ["a las 17:45 salir al tren", "note salir al tren @12-23 17:45"], ["15% de 89,90", "sum"],
    ["180 cm en pies", "sum"], ["abre Visual Studio Code", "open Visual Studio Code"], ["a las 4 recoger a los niños", "note recoger a los niños @12-23 16:00"],
  ],
  fr: [
    ["rappelle-moi dans 20 minutes de sortir le gâteau", "timer 20 sortir le gâteau"], ["dans une demi-heure thé", "timer 30 thé"], ["minuteur 10 minutes", "timer 10"],
    ["à 15h appeler maman", "note appeler maman @12-23 15:00"], ["demain à 9h30 dentiste", "note dentiste @12-24 09:30"], ["20 % de 350", "sum"], ["1 250,50 + 749,50", "sum"], ["5 miles en km", "sum"],
    ["ouvre Spotify", "open Spotify"], ["chanson suivante", "next"], ["il va pleuvoir demain ?", "weather 12-24"], ["note : acheter du lait", "note acheter du lait"],
    ["préviens-moi dans 45 minutes", "timer 45"], ["dans deux heures rappeler", "timer 120 rappeler"], ["à 17h45 partir au train", "note partir au train @12-23 17:45"], ["15 % de 89,90", "sum"],
    ["180 cm en pieds", "sum"], ["lance Visual Studio Code", "open Visual Studio Code"], ["à 16h chercher les enfants", "note chercher les enfants @12-23 16:00"],
  ],
  id: [
    ["ingatkan saya 20 menit lagi untuk cek oven", "timer 20 cek oven"], ["setengah jam lagi teh", "timer 30 teh"], ["timer 10 menit", "timer 10"],
    ["jam 3 telepon ibu", "note telepon ibu @12-23 15:00"], ["besok jam 9.30 dokter gigi", "note dokter gigi @12-24 09:30"], ["3 jam lagi rapat", "timer 180 rapat"], ["20% dari 350", "sum"],
    ["buka Spotify", "open Spotify"], ["lagu berikutnya", "next"], ["besok hujan?", "weather 12-24"], ["catat: beli susu", "note beli susu"],
  ],
  it: [
    ["ricordami tra 20 minuti di controllare il forno", "timer 20 controllare il forno"], ["tra mezz'ora tè", "timer 30 tè"], ["timer 10 minuti", "timer 10"],
    ["alle 15 chiamare la mamma", "note chiamare la mamma @12-23 15:00"], ["domani alle 9:30 dentista", "note dentista @12-24 09:30"], ["20% di 350", "sum"], ["5 miglia in km", "sum"],
    ["apri Spotify", "open Spotify"], ["canzone successiva", "next"], ["domani piove?", "weather 12-24"], ["nota: comprare il latte", "note comprare il latte"],
  ],
  ja: [
    ["20分後にオーブンを見る", "timer 20 オーブンを見る"], ["30分後にお茶をリマインドして", "timer 30 お茶"], ["10分タイマー", "timer 10"], ["15時に母に電話", "note 母に電話 @12-23 15:00"], ["明日9時半に歯医者", "note 歯医者 @12-24 09:30"],
    ["午後3時に会議", "note 会議 @12-23 15:00"], ["3時間後に会議", "timer 180 会議"], ["12*8", "sum"], ["180cmは何フィート", "sum"], ["Spotifyを開いて", "open Spotify"], ["次の曲", "next"], ["明日の天気", "weather 12-24"], ["メモ：牛乳を買う", "note 牛乳を買う"],
    ["45分後に教えて", "timer 45"], ["2時間後に折り返し電話", "timer 120 折り返し電話"], ["17時45分に電車", "note 電車 @12-23 17:45"],
  ],
  ko: [
    ["20분 후에 오븐 확인하라고 알려 줘", "timer 20 오븐 확인"], ["10분 타이머", "timer 10"], ["3시에 엄마한테 전화", "note 엄마한테 전화 @12-23 15:00"], ["내일 오전 9시 30분에 치과", "note 치과 @12-24 09:30"], ["3시간 뒤에 회의", "timer 180 회의"],
    ["1시간 반", "timer 90"], ["12*8", "sum"], ["스포티파이 열어 줘", "open 스포티파이"], ["다음 곡", "next"], ["내일 날씨", "weather 12-24"], ["메모: 우유 사기", "note 우유 사기"], ["45분 후에 알려 줘", "timer 45"],
    ["두 시간 뒤에 전화", "timer 120 전화"], ["17시 45분에 기차", "note 기차 @12-23 17:45"],
  ],
  nl: [
    ["herinner me over 20 minuten aan de oven", "timer 20 de oven"], ["over een half uur thee", "timer 30 thee"], ["timer 10 minuten", "timer 10"],
    ["om 3 uur mama bellen", "note mama bellen @12-23 15:00"], ["morgen om 9:30 tandarts", "note tandarts @12-24 09:30"], ["over 3 uur vergadering", "timer 180 vergadering"], ["20% van 350", "sum"],
    ["5 mijl in km", "sum"], ["open Spotify", "open Spotify"], ["volgend nummer", "next"], ["regent het morgen?", "weather 12-24"], ["notitie: melk kopen", "note melk kopen"],
  ],
  pl: [
    ["przypomnij mi za 20 minut o piekarniku", "timer 20 piekarniku"], ["za pół godziny herbata", "timer 30 herbata"], ["minutnik 10 minut", "timer 10"],
    ["za godzinę spotkanie", "timer 60 spotkanie"], ["o 15 zadzwonić do mamy", "note zadzwonić do mamy @12-23 15:00"], ["jutro o 9:30 dentysta", "note dentysta @12-24 09:30"], ["20% z 350", "sum"],
    ["5 mil w km", "sum"], ["otwórz Spotify", "open Spotify"], ["następna piosenka", "next"], ["czy jutro będzie padać?", "weather 12-24"], ["notatka: kupić mleko", "note kupić mleko"],
    ["daj znać za 45 minut", "timer 45"], ["za dwie godziny oddzwonić", "timer 120 oddzwonić"], ["o 17:45 na pociąg", "note na pociąg @12-23 17:45"], ["15% z 89,90", "sum"],
  ],
  "pt-BR": [
    ["me lembre em 20 minutos de olhar o forno", "timer 20 olhar o forno"], ["daqui a meia hora chá", "timer 30 chá"], ["timer 10 minutos", "timer 10"],
    ["às 15h ligar para a mãe", "note ligar para a mãe @12-23 15:00"], ["amanhã às 9:30 dentista", "note dentista @12-24 09:30"], ["20% de 350", "sum"], ["1.250,50 + 749,50", "sum"],
    ["5 milhas em km", "sum"], ["abra o Spotify", "open Spotify"], ["próxima música", "next"], ["vai chover amanhã?", "weather 12-24"], ["nota: comprar leite", "note comprar leite"],
  ],
  ru: [
    ["напомни через 20 минут проверить духовку", "timer 20 проверить духовку"], ["через полчаса чай", "timer 30 чай"], ["таймер 10 минут", "timer 10"], ["через час встреча", "timer 60 встреча"],
    ["в 15:00 позвонить маме", "note позвонить маме @12-23 15:00"], ["в 3 часа позвонить маме", "note позвонить маме @12-23 15:00"], ["завтра в 9:30 стоматолог", "note стоматолог @12-24 09:30"],
    ["20% от 350", "sum"], ["5 миль в км", "sum"], ["открой Spotify", "open Spotify"], ["следующая песня", "next"], ["завтра будет дождь?", "weather 12-24"],
    ["заметка: купить молоко", "note купить молоко"], ["скажи через 45 минут", "timer 45"], ["через два часа перезвонить", "timer 120 перезвонить"], ["в 17:45 на поезд", "note на поезд @12-23 17:45"],
    ["15% от 89,90", "sum"], ["запусти Visual Studio Code", "open Visual Studio Code"],
  ],
  uk: [
    ["нагадай через 20 хвилин перевірити духовку", "timer 20 перевірити духовку"], ["через пів години чай", "timer 30 чай"], ["таймер 10 хвилин", "timer 10"],
    ["через годину зустріч", "timer 60 зустріч"], ["о 15:00 подзвонити мамі", "note подзвонити мамі @12-23 15:00"], ["завтра о 9:30 стоматолог", "note стоматолог @12-24 09:30"],
    ["20% від 350", "sum"], ["відкрий Spotify", "open Spotify"], ["наступна пісня", "next"], ["завтра буде дощ?", "weather 12-24"], ["нотатка: купити молоко", "note купити молоко"],
  ],
  vi: [
    ["nhắc tôi sau 20 phút kiểm tra lò", "timer 20 kiểm tra lò"], ["nửa tiếng nữa uống trà", "timer 30 uống trà"], ["hẹn giờ 10 phút", "timer 10"],
    ["lúc 3 giờ chiều gọi mẹ", "note gọi mẹ @12-23 15:00"], ["ngày mai lúc 9:30 nha sĩ", "note nha sĩ @12-24 09:30"], ["20% của 350", "sum"], ["mở Spotify", "open Spotify"], ["bài tiếp theo", "next"],
    ["ngày mai có mưa không?", "weather 12-24"], ["ghi chú: mua sữa", "note mua sữa"],
  ],
  "zh-Hans": [
    ["20分钟后提醒我看烤箱", "timer 20 看烤箱"], ["半小时后喝茶", "timer 30 喝茶"], ["10分钟倒计时", "timer 10"], ["下午3点给妈妈打电话", "note 给妈妈打电话 @12-23 15:00"], ["明天早上9点半看牙医", "note 看牙医 @12-24 09:30"], ["3个小时后开会", "timer 180 开会"],
    ["一个半小时", "timer 90"], ["12×8", "sum"], ["89.9的15%", "sum"], ["打开微信", "open 微信"], ["下一首", "next"], ["明天天气怎么样", "weather 12-24"], ["记一下：买牛奶", "note 买牛奶"], ["45分钟后告诉我", "timer 45"], ["两个小时后回电话", "timer 120 回电话"],
    ["17:45去坐火车", "note 去坐火车 @12-23 17:45"],
  ],
  "zh-Hant": [
    ["20分鐘後提醒我看烤箱", "timer 20 看烤箱"], ["半小時後喝茶", "timer 30 喝茶"], ["10分鐘倒數", "timer 10"], ["下午3點打電話給媽媽", "note 打電話給媽媽 @12-23 15:00"], ["明天早上9點半看牙醫", "note 看牙醫 @12-24 09:30"], ["3個小時後開會", "timer 180 開會"],
    ["12×8", "sum"], ["打開 Spotify", "open Spotify"], ["下一首", "next"], ["明天天氣如何", "weather 12-24"], ["記一下：買牛奶", "note 買牛奶"],
  ],
};

const NO_WISH = {
  en: [
    "what is the capital of Peru?", "why did my build take 20 minutes yesterday when it usually takes 3?", "open questions about the design", "next week's plan", "5 reasons to learn Rust",
    "explain the second law of thermodynamics", "how long is a day on Mars?", "write a haiku about rain", "is 3 a prime number", "start a new project in Python",
    "translate good morning to French", "what happened in 1989", "compare M4 and M5", "12 angry men review", "make this sound friendlier: we need the report by Friday",
    "write an email to my landlord about the broken heating", "how do I say see you tomorrow in Italian", "what should I cook tonight", "summarize the French Revolution in 5 sentences",
    "why does my wifi drop every evening", "how many days until Easter", "give me 3 names for a cat", "what's a good present for a 10 year old", "explain compound interest",
    "how do I open a jar that is stuck", "start with the budget and then the plan", "how long should I boil an egg", "what time is it in Tokyo", "best way to remove a wine stain",
    "should I bring a jacket to Lisbon in March", "write a birthday wish for my boss", "is it safe to take ibuprofen every day", "play devil's advocate on remote work",
    "what does the rain symbolize in this poem", "translate: the meeting is on Monday at 9", "plan a 3 day trip to Rome", "turn this list into a table",
    "my calendar app is slow, what can I do", "how do I turn off dark mode in Word", "convert this sentence to passive voice", "pause for thought: a title for my blog",
    "what happened on this day in history", "every morning I wake up tired, why", "remind me what a monad is", "timer in JavaScript: how do I stop one", "umbrella term for cats and dogs",
    "what do people wear to a wedding in June", "write a reminder for the team about Monday's deadline", "how did the war end in 1945", "I slept only 4 hours, how do I get through the day",
    "compare flights on 3 May and 5 May", "is Friday the 13th really unlucky", "my train leaves in 20 minutes, what can I eat quickly", "draft a message: I will be 10 min late",
    "tell me about the weather on Venus", "open letter to my neighbours, make it funny",
  ],
  tr: [
    "Peru'nun başkenti neresi?", "tasarımla ilgili açık sorular", "Rust öğrenmek için 5 neden", "Mars'ta bir gün ne kadar sürer?", "yağmur hakkında bir haiku yaz bana lütfen şimdi",
    "1989'da ne oldu", "günaydın Fransızca nasıl denir", "bu hafta neler yaptım", "bana bir fıkra anlat", "3 asal sayı mı", "yeni bir Python projesi başlat",
    "şunu daha kibar yaz: raporu cumaya kadar istiyoruz", "ev sahibime bozuk kombi hakkında e-posta yaz", "yarın görüşürüz İtalyanca nasıl denir", "bu akşam ne pişirsem",
    "Fransız Devrimi'ni 5 cümlede özetle", "wifi neden her akşam kopuyor", "bayrama kaç gün kaldı", "bir kedi için 3 isim öner", "10 yaşındaki çocuğa ne hediye alınır", "bileşik faizi açıkla",
    "sıkışmış kavanoz nasıl açılır", "yumurta kaç dakika haşlanır", "Tokyo'da saat kaç", "şarap lekesi nasıl çıkar", "martta Lizbon'a mont götürmeli miyim", "patronum için doğum günü mesajı yaz",
    "çevir: toplantı pazartesi saat 9'da", "Roma için 3 günlük gezi planla", "bu listeyi tabloya çevir", "Word'de koyu modu nasıl kapatırım",
    "2 hafta sonra sınavım var, çalışma planı yap", "her sabah yorgun uyanıyorum, neden", "bana monad nedir hatırlat", "JavaScript'te sayaç nasıl durdurulur",
    "açık kaynak lisanslarını karşılaştır", "çal fiilinin geniş zamanı", "takvim uygulamam yavaş, ne yapabilirim", "günaydın mesajı yaz", "sessiz harfler hangileri",
    "not ortalaması nasıl hesaplanır", "alarm sistemi tavsiyesi", "yarın için kıyafet öner", "haziranda düğüne ne giyilir", "ekibe pazartesi son gün diye bir mesaj hazırla",
    "savaş 1945'te nasıl bitti", "4 saat uyudum, günü nasıl geçiririm", "3 Mayıs ile 5 Mayıs uçuşlarını karşılaştır", "ayın 13'ü cuma neden uğursuz sayılır",
    "20 dakika sonra tren var, hızlıca ne yiyebilirim", "10 dakika gecikeceğim diye mesaj yaz", "komşularıma açık mektup, komik olsun",
  ],
  de: [
    "Was ist die Hauptstadt von Peru?", "offene Fragen zum Entwurf", "5 Gründe, Rust zu lernen", "Wie lang ist ein Tag auf dem Mars?", "was war 1989",
    "schreib ein Haiku über Regen und den Herbst bitte", "übersetze guten Morgen ins Französische", "ist 3 eine Primzahl", "was zieht man im Juni zur Hochzeit an",
    "schreib dem Team, dass Montag Schluss ist", "wie endete der Krieg 1945", "vergleiche Flüge am 3. Mai und 5. Mai", "ist Freitag der 13. wirklich ein Unglückstag",
    "wie ist das Wetter auf der Venus",
  ],
  es: [
    "¿cuál es la capital de Perú?", "preguntas abiertas sobre el diseño", "5 razones para aprender Rust", "¿cuánto dura un día en Marte?", "¿qué pasó en 1989?",
    "escribe un haiku sobre la lluvia de otoño en Madrid", "qué se pone uno para una boda en junio", "escribe al equipo que el lunes es el último día",
    "compara vuelos del 3 de mayo y del 5 de mayo", "dormí solo 4 horas, cómo aguanto el día",
  ],
  fr: [
    "quelle est la capitale du Pérou ?", "questions ouvertes sur le design", "5 raisons d'apprendre Rust", "combien dure un jour sur Mars ?", "que s'est-il passé en 1989",
    "il est temps de partir", "que porter à un mariage en juin", "écris à l'équipe que lundi est le dernier jour", "compare les vols du 3 mai et du 5 mai",
    "comment finir la journée après 4 heures de sommeil",
  ],
  id: [
    "apa ibu kota Peru?",
  ],
  it: [
    "qual è la capitale del Perù?",
  ],
  ja: [
    "ペルーの首都は？", "Rustを学ぶ5つの理由", "火星の一日はどのくらい？", "1989年に何があった", "おはようをフランス語で", "雨についての俳句を書いてくださいお願いします",
  ],
  ko: [
    "페루의 수도는?", "Rust를 배워야 하는 5가지 이유", "화성의 하루는 얼마나 길어?", "1989년에 무슨 일이 있었어",
  ],
  nl: [
    "wat is de hoofdstad van Peru?",
  ],
  pl: [
    "jaka jest stolica Peru?", "5 powodów, żeby uczyć się Rusta", "ile trwa dzień na Marsie?", "co się stało w 1989",
  ],
  "pt-BR": [
    "qual é a capital do Peru?",
  ],
  ru: [
    "какая столица Перу?", "5 причин выучить Rust", "сколько длится день на Марсе?", "что было в 1989", "переведи доброе утро на французский",
  ],
  uk: [
    "яка столиця Перу?",
  ],
  vi: [
    "thủ đô của Peru là gì?",
  ],
  "zh-Hans": [
    "秘鲁的首都是哪里？", "学习Rust的5个理由", "火星上一天有多长？", "1989年发生了什么", "用法语说早上好",
  ],
  "zh-Hant": [
    "祕魯的首都是哪裡？",
  ],
};

/** Its own commands, typed: the phrases are the voice commands' (`ears/phrases.json`). */
const OWN = {
  en: [["go away", "own hide"], ["Come here!", "own come"], ["where are you?", "own come"], ["dance", "own dance"], ["do your trick", "own trick"], ["be quiet", "own quiet"], ["you can talk", "own sound"], ["who's waiting?", "own waiting"], ["settings", "own settings"], ["close", "own close"]],
  tr: [["saklan", "own hide"], ["buraya gel", "own come"], ["Neredesin?", "own come"], ["dans et", "own dance"], ["numaranı yap", "own trick"], ["bir numara yap", "own trick"], ["sus", "own quiet"], ["ayarlar", "own settings"], ["adayı aç", "own open"]],
  de: [["versteck dich", "own hide"], ["Komm her", "own come"]],
  ja: [["こっち来て", "own come"], ["踊って", "own dance"], ["芸を見せて", "own trick"]],
  "zh-Hans": [["过来", "own come"], ["躲起来", "own hide"]],
};

/** An answer to a request, or a word that stops an agent or the watch: typed here it is talk, whatever the voice may do with it. */
const NEVER = { en: ["allow", "yes", "approve it", "deny", "no", "stop", "stop everything", "take a break", "carry on"], tr: ["izin ver", "evet", "reddet", "hayır", "durdur", "hepsini durdur", "mola ver"], de: ["erlauben", "ja", "ablehnen", "nein"], es: ["permitir", "sí", "denegar", "no"] };

/** English is typed in every language. */
const ENGLISH = [["next song", "next"], ["open Spotify", "open Spotify"], ["remind me in 10 minutes to call Ada", "timer 10 call Ada"], ["set a timer for 5 minutes", "timer 5"], ["weather tomorrow", "weather 12-24"], ["what is a monad", "ask"]];

/** Read wrongly: [the line, what it should be]. Those that want a "sum" are for src/core/sum.ts. */
const KNOWN = {
  en: [["add a joke to this speech", "ask"], ["note the difference between affect and effect", "ask"], ["in 2 weeks I have an exam, make a study plan", "ask"], ["weather vs climate difference", "ask"]],
  tr: [["bu konuşmaya bir espri ekle", "ask"], ["hava durumu ile iklim farkı", "ask"], ["bu şiirde yağmur neyi simgeliyor", "ask"], ["Venüs'te hava nasıl", "ask"], ["yarın 10'da patronla ne konuşacağımı düşün", "note patronla ne konuşacağımı düşün @12-24 10:00"]],
};

const wrong = (all, lang) => all.flatMap(([line, want]) => (first(line, lang) === want ? [] : [`${line}\n    want ${want}\n    got  ${first(line, lang)}`]));
const right = (all, lang) => assert.equal(wrong(all, lang).length, 0, `\n  ${wrong(all, lang).join("\n  ")}`);

for (const [lang, all] of Object.entries(LINES)) test(`${lang}: what a line asks for`, () => right(all, lang));
for (const [lang, all] of Object.entries(NO_WISH)) test(`${lang}: a question, or work for the head, goes to the agent`, () => right(all.map((line) => [line, "ask"]), lang));
for (const [lang, all] of Object.entries(OWN)) test(`${lang}: its own commands can be typed`, () => right(all, lang));

test("nothing typed here answers a request or stops an agent", () => {
  for (const [lang, all] of Object.entries(NEVER)) for (const line of all) assert.ok(!understand(line, NOW, lang).some((w) => w.do === "own"), `${lang}: ${line}`);
});

test("English is understood in every language", () => {
  for (const lang of ["tr", "de", "fr", "ja", "ru", "zh-Hans"]) right(ENGLISH, lang);
});

test("“open …” of a few words may be a program: the bubble asks whether there is one before it offers that first", () => {
  assert.equal(first("open source licences compared", "en"), "open source licences compared");
  assert.equal(first("open questions about the design", "en"), "ask");
});

for (const [lang, all] of Object.entries(KNOWN)) for (const [line, want] of all) {
  test(`${lang}: “${line}”`, { todo: "read wrongly" }, () => assert.equal(first(line, lang), want));
}

test("no look-behind: the web view of macOS 11 to 13.2 refuses it", async () => {
  const { readFileSync } = await import("node:fs");
  for (const file of ["wish.ts", "asked.ts", "told-words.ts", "not.ts", "not-words.ts", "when.ts", "when-words.ts"]) assert.ok(!/\(\?<[=!]/.test(readFileSync(new URL(`../src/core/${file}`, import.meta.url), "utf8")), file);
});
