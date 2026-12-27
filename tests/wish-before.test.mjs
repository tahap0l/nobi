// A length that is not counted from now on (src/core/before.ts with the words of src/core/before-words.ts): "5 minutes
// ago" is over, "10 minutes before the meeting at 3" is how early the meeting reminds, and "an hour after lunch"
// nobody can wait for. No timer comes of any of them. And beside it what looks alike and is counted from now.

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { countedBack } = await import("../src/core/before.ts");
const { BEFORE_WORDS } = await import("../src/core/before-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);

/** The likeliest reading, in short. */
function first(line, lang) {
  const [w] = understand(line, NOW, lang);
  if (w.do === "timer") return `timer ${w.ms / 60_000} ${w.text}`.trim();
  if (w.do !== "note") return w.do;
  return `note ${w.text}${w.when ? ` @${w.when.date.slice(5)}${w.when.time ? ` ${w.when.time}` : ""}` : ""}${w.early ? ` early ${w.early}` : ""}`;
}

/** Over, or before or after something that has no time: asked about, and never a timer, typed or said. */
const NONE = {
  en: [
    "5 minutes ago", "an hour ago", "remind me an hour ago", "10 minutes earlier", "I called Sam 20 minutes ago", "two hours ago", "half an hour ago", "10 minutes before the meeting",
    "remind me 10 minutes before the meeting", "an hour after lunch take the pill", "call me 20 minutes after you arrive", "he arrived 10 minutes early",
  ],
  tr: [
    "5 dk önce", "1 saat önce", "1 saat önce hatırlat", "yarım saat önce", "10 dakika evvel", "Ali'yi 20 dakika önce aradım", "toplantıdan 10 dk önce", "toplantıdan 10 dk önce hatırlat",
    "toplantıya 10 dk kala hatırlat", "toplantıdan 10 dk sonra ara", "yemekten 1 saat sonra ilaç",
  ],
  de: ["vor 5 Minuten", "vor einer Stunde", "vor 10 Minuten angerufen", "10 Minuten vorher", "erinnere mich vor einer Stunde", "eine Stunde nach dem Essen Tablette"],
  es: ["hace 5 minutos", "hace una hora", "5 minutos antes", "hace 10 minutos llamé", "una hora después del almuerzo pastilla"],
  fr: ["il y a 5 minutes", "il y a une heure", "5 minutes plus tôt", "il y a 10 minutes j'ai appelé", "une heure après le déjeuner comprimé"],
  id: ["5 menit yang lalu", "satu jam yang lalu", "5 menit lalu", "10 menit sebelumnya"],
  it: ["5 minuti fa", "un'ora fa", "10 minuti prima", "un'ora dopo il pranzo pastiglia"],
  ja: ["5分前", "1時間前", "10分前に電話した"],
  ko: ["5분 전", "1시간 전", "10분 전에 전화했어"],
  nl: ["5 minuten geleden", "een uur geleden", "10 minuten eerder"],
  pl: ["5 minut temu", "godzinę temu", "10 minut wcześniej"],
  "pt-BR": ["há 5 minutos", "5 minutos atrás", "uma hora atrás", "10 minutos antes"],
  ru: ["5 минут назад", "час назад", "10 минут тому назад", "на 10 минут раньше"],
  uk: ["5 хвилин тому", "годину тому", "10 хвилин раніше"],
  vi: ["5 phút trước", "một tiếng trước", "cách đây 10 phút"],
  "zh-Hans": ["5分钟前", "一小时前", "10分钟之前"],
  "zh-Hant": ["5分鐘前", "一小時前", "10分鐘之前"],
};

/** Before something that has a time, it is how early that reminds; after it, so much later. */
const FROM_IT = {
  en: [
    ["remind me 10 minutes before the meeting at 3", "note the meeting @12-27 15:00 early 10"], ["remind me an hour before my flight at 18:40 tomorrow", "note my flight @12-27 18:40 early 60"],
    ["15 minutes before the dentist at 9 tomorrow", "note the dentist @12-27 09:00 early 15"], ["remind me of the meeting at 3, 10 minutes beforehand", "note of the meeting @12-27 15:00 early 10"],
    ["10 minutes after the meeting at 3 call Sam", "note the meeting call Sam @12-27 15:10"],
  ],
  tr: [
    ["saat 3'teki toplantıdan 10 dk önce hatırlat", "note toplantı @12-27 15:00 early 10"], ["yarın 15:00 toplantıdan 10 dakika önce hatırlat", "note toplantı @12-27 15:00 early 10"],
    ["yarın 9'daki dişçiden yarım saat önce hatırlat", "note dişçi @12-27 09:00 early 30"], ["saat 3'teki toplantıdan 10 dk sonra ara", "note toplantı ara @12-27 15:10"],
  ],
  de: [["erinnere mich 10 Minuten vor dem Meeting um 15 Uhr", "note dem Meeting @12-27 15:00 early 10"], ["10 Minuten nach dem Meeting um 15 Uhr anrufen", "note dem Meeting anrufen @12-27 15:10"]],
  es: [["recuérdame 10 minutos antes de la reunión a las 15:00", "note la reunión @12-27 15:00 early 10"], ["recuérdame una hora antes del vuelo mañana a las 18:40", "note vuelo @12-27 18:40 early 60"]],
  fr: [["rappelle-moi 10 minutes avant la réunion à 15h", "note la réunion @12-27 15:00 early 10"], ["rappelle-moi une heure avant le vol demain à 18h40", "note le vol @12-27 18:40 early 60"]],
  id: [["ingatkan saya 10 menit sebelum rapat jam 3 sore", "note rapat @12-27 15:00 early 10"], ["10 menit setelah rapat jam 3 sore telepon", "note rapat telepon @12-27 15:10"]],
  it: [["ricordami 10 minuti prima della riunione alle 15", "note riunione @12-27 15:00 early 10"], ["ricordami un'ora prima del volo domani alle 18:40", "note volo @12-27 18:40 early 60"]],
  ja: [["15時の会議の10分前に教えて", "note 会議 @12-27 15:00 early 10"], ["明日15時の会議の10分前にリマインドして", "note 会議 @12-27 15:00 early 10"], ["15時の会議の10分後に電話", "note 会議電話 @12-27 15:10"]],
  ko: [["3시 회의 10분 전에 알려 줘", "note 회의 @12-27 15:00 early 10"], ["내일 3시 회의 10분 전에 알려 줘", "note 회의 @12-27 15:00 early 10"]],
  nl: [["herinner me 10 minuten voor de vergadering om 15 uur", "note de vergadering @12-27 15:00 early 10"]],
  pl: [["przypomnij mi 10 minut przed spotkaniem o 15", "note spotkaniem @12-27 15:00 early 10"], ["10 minut po spotkaniu o 15 zadzwonić", "note spotkaniu zadzwonić @12-27 15:10"]],
  "pt-BR": [["me lembre 10 minutos antes da reunião às 15h", "note reunião @12-27 15:00 early 10"]],
  ru: [["напомни за 10 минут до встречи в 15:00", "note встречи @12-27 15:00 early 10"], ["через 10 минут после встречи в 15:00 позвонить", "note встречи позвонить @12-27 15:10"]],
  uk: [["нагадай за 10 хвилин до зустрічі о 15:00", "note зустрічі @12-27 15:00 early 10"], ["через 10 хвилин після зустрічі о 15:00 подзвонити", "note зустрічі подзвонити @12-27 15:10"]],
  vi: [["nhắc tôi 10 phút trước cuộc họp lúc 3 giờ chiều", "note cuộc họp @12-27 15:00 early 10"]],
  "zh-Hans": [["下午3点开会前10分钟提醒我", "note 开会 @12-27 15:00 early 10"], ["提前10分钟提醒我下午3点开会", "note 开会 @12-27 15:00 early 10"], ["下午3点开会后10分钟打电话", "note 开会打电话 @12-27 15:10"]],
  "zh-Hant": [["下午3點開會前10分鐘提醒我", "note 開會 @12-27 15:00 early 10"], ["提前10分鐘提醒我下午3點開會", "note 開會 @12-27 15:00 early 10"]],
};

/** Counted from now, or a time of day: as it always was. */
const FROM_NOW = {
  en: [["in 5 minutes call", "timer 5 call"], ["remind me in an hour", "timer 60"], ["36 hours later call", "timer 2160 call"], ["after 10 minutes call", "timer 10 call"], ["ten to five call", "note call @12-26 16:50"]],
  tr: [
    ["5 dk sonra ara", "timer 5 ara"], ["1 saat sonra hatırlat", "timer 60"], ["10 dk sonra ara", "timer 10 ara"], ["5'e 10 kala ara", "note ara @12-26 16:50"], ["beşe on kala ara", "note ara @12-26 16:50"],
    ["8'den önce ara", "note ara @12-26 20:00"], ["8'den sonra ara", "note ara @12-26 20:00"], ["cumadan önce raporu bitir", "note raporu bitir @01-01"],
  ],
  de: [["in 5 Minuten Tee", "timer 5 Tee"], ["erinnere mich in einer Stunde", "timer 60"], ["nach 10 Minuten anrufen", "timer 10 anrufen"]],
  es: [["en 5 minutos té", "timer 5 té"], ["avísame en una hora", "timer 60"], ["10 minutos después llamar", "timer 10 llamar"]],
  fr: [["dans 5 minutes thé", "timer 5 thé"], ["préviens-moi dans une heure", "timer 60"], ["après 10 minutes appeler", "timer 10 appeler"], ["avant 17h appeler maman", "note appeler maman @12-26 17:00"]],
  id: [["5 menit lagi teh", "timer 5 teh"], ["ingatkan saya satu jam lagi", "timer 60"], ["setelah 10 menit telepon", "timer 10 telepon"], ["sebelum jam 5 telepon ibu", "note telepon ibu @12-26 17:00"]],
  it: [["tra 5 minuti tè", "timer 5 tè"], ["avvisami tra un'ora", "timer 60"], ["10 minuti dopo chiamare", "timer 10 chiamare"]],
  ja: [["5分後にお茶", "timer 5 お茶"], ["10分後に電話", "timer 10 電話"], ["9時15分前に電話", "note 電話 @12-26 20:45"], ["17時までに母に電話", "note 母に電話 @12-26 17:00"]],
  ko: [["5분 후에 차", "timer 5 차"], ["5시 전에 엄마한테 전화", "note 엄마한테 전화 @12-26 17:00"]],
  nl: [["over 5 minuten thee", "timer 5 thee"], ["waarschuw me over een uur", "timer 60"], ["na 10 minuten bellen", "timer 10 bellen"], ["voor 5 uur mama bellen", "note mama bellen @12-26 17:00"]],
  pl: [["za 5 minut herbata", "timer 5 herbata"], ["daj znać za godzinę", "timer 60"], ["po 10 minutach zadzwonić", "timer 10 zadzwonić"]],
  "pt-BR": [["em 5 minutos chá", "timer 5 chá"], ["me avisa em uma hora", "timer 60"], ["10 minutos depois ligar", "timer 10 ligar"]],
  ru: [["через 5 минут чай", "timer 5 чай"], ["скажи через час", "timer 60"], ["через 10 минут позвонить", "timer 10 позвонить"], ["до 17:00 позвонить маме", "note позвонить маме @12-26 17:00"]],
  uk: [["через 5 хвилин чай", "timer 5 чай"], ["за 10 хвилин чай", "timer 10 чай"], ["до 17:00 подзвонити мамі", "note подзвонити мамі @12-26 17:00"]],
  vi: [["5 phút nữa uống trà", "timer 5 uống trà"], ["trước 5 giờ chiều gọi mẹ", "note gọi mẹ @12-26 17:00"]],
  "zh-Hans": [["5分钟后喝茶", "timer 5 喝茶"], ["10分钟后打电话", "timer 10 打电话"], ["下午5点前给妈妈打电话", "note 给妈妈打电话 @12-26 17:00"]],
  "zh-Hant": [["5分鐘後喝茶", "timer 5 喝茶"], ["10分鐘後打電話", "timer 10 打電話"], ["下午5點前打電話給媽媽", "note 打電話給媽媽 @12-26 17:00"]],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: a length that is over, or counted from something without a time, makes no timer`, () => {
    for (const line of NONE[lang]) {
      const ways = understand(line, NOW, lang);
      assert.deepEqual(ways.map((w) => w.do), ["ask", "note", "search"], line);
      assert.deepEqual(ways[1], { do: "note", text: line, when: null }, line);
      assert.equal(plainWish(line, NOW, lang), null, line);
    }
  });
  test(`${lang}: before or after something that has a time, it is counted from that`, () => {
    assert.deepEqual(FROM_IT[lang].map(([line]) => [line, first(line, lang)]), FROM_IT[lang]);
    for (const [line] of FROM_IT[lang]) assert.ok(!understand(line, NOW, lang).some((w) => w.do === "timer"), line);
  });
  test(`${lang}: what is counted from now stays so`, () => {
    assert.deepEqual(FROM_NOW[lang].map(([line]) => [line, first(line, lang)]), FROM_NOW[lang]);
    for (const [line] of FROM_NOW[lang]) assert.equal(countedBack(line, NOW, lang), null, line);
  });
}

test("the brief's lines", () => {
  for (const [line, lang] of [["5 dk önce", "tr"], ["1 saat önce", "tr"], ["1 saat önce hatırlat", "tr"], ["5 minutes ago", "en"], ["an hour ago", "en"], ["vor 5 Minuten", "de"]]) {
    assert.ok(!understand(line, NOW, lang).some((w) => w.do === "timer"), line);
    assert.equal(understand(line, NOW, lang)[0].do, "ask", line);
  }
  assert.deepEqual(understand("toplantıdan 10 dk önce", NOW, "tr").map((w) => w.do), ["ask", "note", "search"]);
  const [early] = understand("remind me 10 minutes before the meeting at 3", NOW, "en");
  assert.deepEqual([early.do, early.text, early.when.date, early.when.time, early.early], ["note", "the meeting", "2026-12-27", "15:00", 10]);
});

test("the words of a length that is over stay in a reminder that has its own time", () => {
  const [note] = understand("remind me tomorrow at 9 that I called an hour ago", NOW, "en");
  assert.deepEqual([note.do, note.text, note.when.date, note.when.time, note.early], ["note", "I called an hour ago", "2026-12-27", "09:00", undefined]);
});

test("a reminder comes a week early at most, and what is later may be on the next day", () => {
  assert.equal(first("remind me 3 weeks before the trip tomorrow at 9", "en"), "ask");
  assert.equal(first("remind me 2 days before the trip tomorrow at 9", "en"), "note the trip @12-27 09:00 early 2880");
  assert.equal(first("an hour after the film at 23:30 call a taxi", "en"), "note the film call a taxi @12-27 00:30");
});

test("English is typed in every language, with its ago", () => {
  for (const lang of Object.keys(LANGS)) assert.deepEqual(understand("5 minutes ago", NOW, lang).map((w) => w.do), ["ask", "note", "search"], lang);
});

test("every language has its words, each once, and says where the length stands", () => {
  for (const lang of Object.keys(LANGS)) {
    const { hangs, ...lists } = BEFORE_WORDS[lang];
    const all = Object.values(lists).flatMap((list) => list.split("|"));
    assert.equal(new Set(all).size, all.length, `${lang}: ${all.filter((x, i) => all.indexOf(x) !== i)}`);
    assert.ok(all.every((x) => x.trim() === x && x.split("…").length === 2 && x.replace(/[…#]/g, "").trim()), lang);
    // "After 10 minutes" is from now: only what stands beside the thing it is counted from says more, "の" and "后" by hanging on it.
    assert.ok((lists.after ?? "").split("|").filter(Boolean).every((x) => /^#|#$/.test(x) || !x.startsWith("…")), `${lang}: only beside what it is counted from`);
    assert.ok(!hangs || !/\(\?<[=!]/.test(hangs.source), lang);
  }
});

test("Turkish: the one at that time is at that time, and the minutes to an hour may be figures", () => {
  for (const [line, want] of [
    ["saat 3'teki toplantı", "note toplantı @12-27 15:00"], ["15:00'teki toplantı", "note toplantı @12-27 15:00"], ["bugünkü toplantı 5'te", "note toplantı @12-26 17:00"], ["yarınki toplantı", "note toplantı @12-27"],
    ["5'i 10 geçe ara", "note ara @12-26 17:10"], ["3'ü 20 geçe toplantı", "note toplantı @12-27 15:20"], ["8'e 5 var çık", "note çık @12-26 19:55"], ["5'e 10 kala ara", "note ara @12-26 16:50"],
  ]) assert.equal(first(line, "tr"), want, line);
});
