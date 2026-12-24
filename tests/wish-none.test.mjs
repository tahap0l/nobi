// What is no wish of ours, though a word or a time in it looks like one (src/core/wish.ts): what Enter does with it
// is to ask the agent, as a wrong name, note or timer is worse than a question. And beside it the wishes that look alike.

import { test } from "node:test";
import assert from "node:assert/strict";

const { understand } = await import("../src/core/wish.ts");

// Wednesday, 23 December 2026, 10:00.
const NOW = new Date(2026, 11, 23, 10, 0, 0);

/** The first row, in short: "name Ada", "note dentist @12-25 09:00", "timer 5 tea", "weather 12-24", "ask". */
function first(line, lang) {
  const [w] = understand(line, NOW, lang);
  const at = (when) => (when ? ` @${when.date.slice(5)}${when.time ? ` ${when.time}` : ""}` : "");
  switch (w.do) {
    case "note": return `note ${w.text}${at(w.when)}`;
    case "timer": return `timer ${w.ms / 60_000} ${w.text}`.trim();
    case "day": case "weather": return `${w.do}${w.date ? ` ${w.date.slice(5)}` : ""}`;
    case "me": return `${w.what} ${w.value}`;
    case "open": return `open ${w.name}`;
    default: return w.do;
  }
}

/** Names and birthdays, words for the weather and the day, times that are told, work on a text or a program. */
const NONE = {
  en: [
    "my name is on the list", "my name is spelled wrong", "my name is wrong here", "my name is not John", "call me when you get home", "call me old fashioned but i like paper", "what is my name?",
    "my birthday is next week", "my birthday is coming up", "how does rain form", "what's the temperature on the sun", "best umbrella brands", "calendar app ideas", "my schedule is a mess help",
    "the meeting was at 3 yesterday", "my train was 20 minutes late today", "we waited 40 minutes for the bus yesterday", "24 hours in paris itinerary", "he arrived 10 minutes early",
    "add error handling to this function", "add type hints to utils.py", "note the difference between affect and effect", "remind me how closures work", "start with the introduction", "start over",
    "TypeError: undefined is not a function",
  ],
  tr: [
    "adım adım anlat", "adım adım ne yapacağım", "adım sayacı", "adim adim anlat", "adım listede yok", "bana günaydın de", "bana iyi geceler de", "bana sus de", "bana nasılsın de", "adım ne?",
    "doğum günüm haftaya", "hava kirliliği nedir", "yağmur nasıl oluşur", "hava yastığı nasıl çalışır", "işlerim çok yoğun", "takvim uygulaması öner",
    "toplantı dün saat 3'teydi", "dün 5 saat uyudum", "otobüs yarım saat gecikti", "sabah 7'de kalktım", "saat 5'te geleceğini söyledi ama gelmedi",
    "bu fonksiyona hata kontrolü ekle", "tabloya yeni bir sütun ekle", "bana bir şaka anlat",
  ],
  de: [
    "mein name ist falsch geschrieben", "ich heiße euch willkommen", "nenn mir drei städte", "mein geburtstag ist nächste woche", "wie entsteht regen", "wetterfeste farbe", "kalender für 2027 als tabelle",
    "das meeting war gestern um 3", "ich habe um 8 gegessen", "ich bin um 3 aufgewacht", "der zug hatte heute 20 minuten verspätung", "24 stunden in berlin",
    "notiere den unterschied zwischen das und dass", "füge eine spalte für den preis hinzu", "starte mit der einleitung",
  ],
  es: [
    "llámame un taxi", "llámame cuando llegues", "mi nombre es muy común", "mi cumpleaños es la semana que viene", "no tengo tiempo para esto", "tiempo de cocción del arroz", "cómo se forma la lluvia",
    "anoche dormí solo 4 horas", "me desperté a las 3", "la película duró 3 horas", "cada día te quiero más", "24 horas en madrid", "añade una columna con el precio", "nota media de selectividad",
  ],
  fr: [
    "mon nom est mal écrit", "je m'appelle comment", "appelle-moi quand tu arrives", "mon anniversaire est la semaine prochaine", "le temps passe vite", "température de cuisson du poulet", "agenda culturel de paris",
    "la réunion était hier à 15h", "je me suis réveillé à 3h", "le film a duré 3 heures", "24 heures à paris", "ajoute la gestion des erreurs à cette fonction", "rappelle-moi ce qu'est une monade", "note de frais modèle",
  ],
  it: [
    "il mio nome è scritto male", "chiamami quando arrivi", "mi chiamo fuori", "il mio compleanno è la prossima settimana", "da quanto tempo non corro", "tempo libero idee", "tempo di cottura della pasta",
    "la riunione era ieri alle 3", "mi sono svegliato alle 3", "ho dormito solo 4 ore", "aggiungi una colonna per il prezzo", "ricordami cos'è una monade", "nota spese modello",
  ],
  "pt-BR": [
    "meu nome é escrito errado", "me chama quando chegar", "meu aniversário é semana que vem", "faz tempo que não corro", "clima organizacional", "tarefas domésticas por idade",
    "a reunião foi ontem às 3", "acordei às 3", "o trem atrasou 20 minutos", "todo dia te amo mais", "24 horas em são paulo", "adiciona tratamento de erro nessa função",
  ],
  nl: [
    "noem me drie redenen", "mijn naam is verkeerd gespeld", "ik heet je welkom", "mijn verjaardag is volgende week", "ik doe het nooit weer", "tot de volgende keer weer", "taken verdelen in huis",
    "de vergadering was gisteren om 3 uur", "ik werd om 3 uur wakker", "de film duurde 3 uur", "24 uur in amsterdam", "noteer het verschil tussen hun en hen",
  ],
  pl: [
    "mów mi prawdę", "mów do mnie po polsku", "moje imię to problem w formularzu", "moje urodziny są w przyszłym tygodniu", "pada mi komputer", "jak powstaje deszcz", "kalendarz szkolny 2027",
    "spotkanie było wczoraj o 15", "obudziłem się o 3", "czekaliśmy wczoraj 2 godziny", "24 godziny w krakowie", "dodaj obsługę błędów do tej funkcji",
  ],
  ru: [
    "меня зовут на собеседование", "моё имя написано неправильно", "мой день рождения на следующей неделе", "мой день рождения прошёл отлично", "как дела", "как образуется дождь", "температура запекания курицы",
    "встреча была вчера в 3", "я проснулся в 3", "поезд опоздал на 20 минут", "24 часа в москве", "добавь обработку ошибок в эту функцию",
  ],
  uk: [
    "мене звати на співбесіду", "моє ім'я є у списку", "мій день народження наступного тижня", "як справи", "як утворюється дощ", "план на 5 км для початківців",
    "зустріч була вчора о 3", "я прокинувся о 3", "потяг запізнився на 20 хвилин", "24 години у києві", "додай обробку помилок у цю функцію",
  ],
  vi: ["tên tôi bị viết sai hai lần", "gọi tôi khi bạn về", "sinh nhật tôi là tuần sau", "nhiệt độ nướng gà", "lịch nghỉ tết 2027", "mua sữa", "đêm qua tôi chỉ ngủ 4 tiếng", "cuộc họp hôm qua lúc 3 giờ", "24 giờ ở hà nội", "thêm xử lý lỗi vào hàm này"],
  id: ["panggil aku apa saja", "namaku susah diucapkan", "nama saya ada di daftar", "ulang tahunku minggu depan", "bagaimana hujan terbentuk", "kalender sekolah 2027", "rapat kemarin jam 3", "keretanya terlambat 20 menit", "24 jam di jakarta", "tambah penanganan error di fungsi ini"],
  ja: ["私の名前は何ですか", "名前は大事です", "名前はまだ無い", "ちょっと呼んで", "誕生日は来週です", "雨ニモマケズ", "天気の子のあらすじ", "予定調和の意味", "昨日の会議は3時だった", "3時に目が覚めた", "24時間営業のコンビニ", "また明日5時に会いましょうを英語にして", "この関数にテストを追加"],
  ko: ["내 이름은 목록에 없어", "내 이름은 두 번 나와", "내 생일은 다음 주야", "날씨의 아이 줄거리", "할 일이 너무 많아서 힘들어", "3시에 잠이 깼어", "24시간 편의점", "10분 늦는다고 메일 써 줘", "80일간의 세계 일주", "모나드가 뭔지 알려 줘"],
  "zh-Hans": ["叫我喝水", "叫我开会", "叫我买牛奶", "叫我别忘了买牛奶", "叫我怎么说呢", "我叫了外卖", "我叫什么名字", "我的名字是谁起的", "我的生日是下周", "天气之子讲了什么", "昨天的会议是3点", "我3点醒了", "火车晚点了20分钟", "24小时便利店", "把明天5点见翻译成英文", "添加一列价格"],
  "zh-Hant": ["叫我喝水", "叫我開會", "叫我買牛奶", "叫我別忘了買牛奶", "我叫了外送", "我叫什麼名字", "我的生日是下週", "天氣之子在講什麼", "昨天的會議是3點", "我3點醒了", "火車誤點了20分鐘", "24小時便利商店", "把明天5點見翻譯成英文", "新增一欄價格"],
};

/** They have the same words, and are meant. */
const MEANT = {
  en: [
    ["call me taha", "name taha"], ["my name is grace hopper", "name grace hopper"], ["My name is An", "name An"], ["my birthday is tomorrow", "birthday 12-24"], ["my birthday is june 3rd", "birthday 06-03"],
    ["show me my calendar for friday", "day 12-25"], ["whats on tomorrow", "day 12-24"], ["will it rain tomorrow", "weather 12-24"], ["feed the cat at 5", "note feed the cat @12-23 17:00"],
    ["late lunch tomorrow at 2", "note late lunch @12-24 14:00"], ["add eggs and bread", "note eggs and bread"], ["open To Do", "open To Do"],
  ],
  tr: [
    ["bana hoca de", "name hoca"], ["adım zeynep", "name zeynep"], ["benim adım elif su", "name elif su"], ["doğum günüm yarın", "birthday 12-24"], ["hafta sonu hava nasıl olacak", "weather"],
    ["yarın kahvaltı 9da", "note kahvaltı @12-24 09:00"], ["cuma eğitim 10da", "note eğitim @12-25 10:00"], ["akşam 9da komedi filmi", "note komedi filmi @12-23 21:00"], ["süt ve ekmek ekle", "note süt ve ekmek"],
    ["24 saat sonra bileti yenile", "timer 1440 bileti yenile"],
  ],
  de: [["ich heisse taha", "name taha"], ["mein geburtstag ist am 3. juni", "birthday 06-03"], ["ich habe um 3 einen termin", "note ich habe einen termin @12-23 15:00"], ["ich habe morgen um 12 geschäftsessen", "note ich habe geschäftsessen @12-24 12:00"]],
  es: [["llámame leo", "name leo"], ["mi cumpleaños es el 3 de junio", "birthday 06-03"], ["viernes a las 3 de la tarde reunión", "note reunión @12-25 15:00"], ["cena con sharon mañana a las 9", "note cena con sharon @12-24 09:00"]],
  fr: [["appelle moi léo", "name léo"], ["rappelle moi dans 20 minutes de sortir le gateau", "timer 20 sortir le gateau"], ["j'ai rendez-vous demain à 15h", "note j'ai rendez-vous @12-24 15:00"], ["ajoute du lait", "note du lait"]],
  it: [["mi chiamo anna", "name anna"], ["ho visita medica domani alle 9", "note ho visita medica @12-24 09:00"], ["meteo del weekend", "weather"]],
  "pt-BR": [["meu nome é ana", "name ana"], ["todo dia às 9h remédio", "note remédio @12-24 09:00"], ["jogo de vôlei às 19h", "note jogo de vôlei @12-23 19:00"]],
  nl: [["ik heet anna", "name anna"], ["zaterdag de was doen", "note de was doen @12-26"], ["regent het morgen", "weather 12-24"]],
  pl: [["mam na imię anna", "name anna"], ["spotkanie z pawłem o 15", "note spotkanie z pawłem @12-23 15:00"], ["co mam jutro", "day 12-24"]],
  ru: [["меня зовут анна", "name анна"], ["какие дела на завтра", "day 12-24"], ["завтра будет дождь", "weather 12-24"], ["добавь молоко и яйца", "note молоко и яйца"]],
  uk: [["мене звати анна", "name анна"], ["які справи на завтра", "day 12-24"], ["додай молоко і яйця", "note молоко і яйця"]],
  vi: [["tên tôi là lan", "name lan"], ["ngày mai có mưa không", "weather 12-24"], ["đem quà cho mẹ lúc 5 giờ", "note đem quà cho mẹ @12-23 17:00"], ["đón trẻ lúc 5 giờ chiều", "note đón trẻ @12-23 17:00"]],
  id: [["namaku anna", "name anna"], ["besok hujan nggak", "weather 12-24"], ["tambah susu dan telur", "note susu dan telur"]],
  ja: [["私の名前は健太です", "name 健太"], ["ゆいって呼んで", "name ゆい"], ["明日雨降る？", "weather 12-24"], ["24時間後にチケットを更新", "timer 1440 チケットを更新"]],
  ko: [["내 이름은 지은이야", "name 지은"], ["3시에 회의 있어", "note 회의 있어 @12-23 15:00"], ["내일 비 와?", "weather 12-24"], ["80일은 몇 주", "sum"]],
  "zh-Hans": [["叫我小明", "name 小明"], ["我叫小明", "name 小明"], ["叫我阿杰吧", "name 阿杰"], ["下午3点叫我开会", "note 开会 @12-23 15:00"], ["明天会下雨吗", "weather 12-24"]],
  "zh-Hant": [["叫我小明", "name 小明"], ["我叫小明", "name 小明"], ["下午3點叫我開會", "note 開會 @12-23 15:00"], ["明天會下雨嗎", "weather 12-24"]],
};

for (const [lang, lines] of Object.entries(NONE)) {
  test(`${lang}: what only looks like a wish goes to the agent`, () => {
    assert.deepEqual(lines.map((line) => [line, first(line, lang)]).filter(([, got]) => got !== "ask"), []);
  });
}
for (const [lang, lines] of Object.entries(MEANT)) {
  test(`${lang}: what looks alike and is meant is done`, () => {
    assert.deepEqual(lines.map(([line]) => [line, first(line, lang)]), lines);
  });
}

test("what may be meant stands behind the question", () => {
  const second = (line, lang) => understand(line, NOW, lang)[1];
  assert.deepEqual(second("my name is mary ann evans", "en"), { do: "me", what: "name", value: "mary ann evans" });
  assert.deepEqual(second("叫我喝水", "zh-Hans"), { do: "note", text: "喝水", when: null });
  assert.equal(second("the meeting was at 3 yesterday", "en").do, "note");
  assert.equal(second("weather in berlin", "en").do, "weather");
  // A wrong name is not offered at all.
  assert.ok(!understand("my name is on the list", NOW, "en").some((w) => w.do === "me"));
});

test("a whole letter is no wish, whatever stands in it, and is not read for one", () => {
  const letter = `remind me tomorrow at 3 to call mum ${"and tell her that all is well here ".repeat(20)}`;
  assert.deepEqual(understand(letter, NOW, "en").map((w) => w.do), ["ask", "note", "search"]);
  assert.equal(understand(letter.slice(0, 200), NOW, "en")[0].do, "note");
});
