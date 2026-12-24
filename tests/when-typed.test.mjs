// Times as they are typed (src/core/when.ts): with a dot for the colon, with a nought before them, in words, behind a part
// of the day, and further off than a day. In every language, and beside each what only looks like it: a date, a price, a
// version, "onda" (at his place) and "8 yumurta al" (eight eggs).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { lengthOf, readWhen } = await import("../src/core/when.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Thursday, 24 December 2026, one o'clock. */
const NOW = new Date(2026, 11, 24, 13, 0);

/** "12-25 08:00 breakfast", "2027-10-08 doktor", "day 12-25 07:00 run", "1500 min drink water", "nothing". */
function read(line, lang) {
  const w = readWhen(line, NOW, lang);
  if (!w) return "nothing";
  if (w.from != null) return `${w.from / 60_000} min ${w.text}`.trim();
  const often = w.repeat ? `${w.repeat.every}${w.repeat.on ? `:${w.repeat.on}` : ""} ` : "";
  return `${often}${w.date.replace(/^2026-|^2027-(?=0[1-3])/, "")}${w.time ? ` ${w.time}` : ""}${w.also ? ` +${w.also.map((x) => x.time)}` : ""} ${w.text}`.trim();
}
const right = (lines, lang) => assert.deepEqual(lines.map(([line]) => [line, read(line, lang)]), lines);

// ── With a dot ──

test("what was reported for 4.6.0", () => {
  right([
    ["Pazartesi 10.30 toplanti", "12-28 10:30 toplanti"], ["yarın 08.10 doktor", "12-25 08:10 doktor"], ["10.30 toplantı", "12-25 10:30 toplantı"], ["yarın saat 04.00", "12-25 04:00"], ["yarın saat 04.00 uçak", "12-25 04:00 uçak"],
    ["25 saat sonra su ic", "1500 min su ic"], ["1 gün 2 saat sonra ara", "12-25 15:00 ara"], ["200 saat sonra ara", "01-01 21:00 ara"],
    ["yarin sabah sekizde kahvalti", "12-25 08:00 kahvalti"], ["yarın sabah sekiz buçukta toplantı", "12-25 08:30 toplantı"], ["yarın akşam onda film", "12-25 22:00 film"], ["yarın sekizde kahvaltı", "12-25 08:00 kahvaltı"],
    ["yarın akşam on dokuzda film", "12-25 19:00 film"], ["yarın sabah 8 kahvaltı", "12-25 08:00 kahvaltı"], ["yarın akşam 8 film", "12-25 20:00 film"],
  ], "tr");
  right([["Montag 10.30 Besprechung", "12-28 10:30 Besprechung"]], "de");
  right([["in 25 hours drink water", "1500 min drink water"], ["tomorrow morning at eight breakfast", "12-25 08:00 breakfast"], ["tomorrow at eight thirty breakfast", "12-25 08:30 breakfast"]], "en");
  right([["domani mattina alle otto colazione", "12-25 08:00 colazione"]], "it");
  right([["amanhã de manhã às oito reunião", "12-25 08:00 reunião"]], "pt-BR");
  right([["jutro rano o ósmej śniadanie", "12-25 08:00 śniadanie"]], "pl");
  right([["завтра утром в восемь завтрак", "12-25 08:00 завтрак"], ["завтра в половине девятого завтрак", "12-25 08:30 завтрак"]], "ru");
});

/** A weekday, "tomorrow", what leads to an hour, and what it is about. */
const WORDS = {
  en: ["Monday", "tomorrow", "at", "meeting"], tr: ["Pazartesi", "yarın", "saat", "toplantı"], de: ["Montag", "morgen", "um", "Besprechung"], es: ["lunes", "mañana", "a las", "reunión"],
  fr: ["lundi", "demain", "à", "réunion"], id: ["Senin", "besok", "jam", "rapat"], it: ["lunedì", "domani", "alle", "riunione"], ja: ["月曜日", "明日", "@", "会議"], ko: ["월요일", "내일", "@", "회의"],
  nl: ["maandag", "morgen", "om", "vergadering"], pl: ["poniedziałek", "jutro", "o", "spotkanie"], "pt-BR": ["segunda", "amanhã", "às", "reunião"], ru: ["понедельник", "завтра", "в", "встреча"],
  uk: ["понеділок", "завтра", "о", "зустріч"], vi: ["thứ Hai", "ngày mai", "lúc", "họp"], "zh-Hans": ["周一", "明天", "@", "开会"], "zh-Hant": ["週一", "明天", "@", "開會"],
};
const PLACES = [
  ([day, , , about], t) => `${day} ${t} ${about}`, ([, tomorrow, , about], t) => `${about} ${tomorrow} ${t}`, ([, , at, about], t) => `${at} ${t} ${about}`,
  ([day, , at, about], t) => `${about} ${day} ${at} ${t}`, ([, tomorrow, , about], t) => `${t} ${about} ${tomorrow}`, ([day, , , about], t) => `${day} ${about} ${t}`,
];

test("a dot is as good as a colon, at every hour, before the words and behind them", () => {
  const wrong = [];
  for (const [lang, words] of Object.entries(WORDS)) for (const place of PLACES) for (let h = 0; h < 24; h++) for (const m of ["00", "15", "30", "45"]) for (const hour of h < 10 ? [`0${h}`, `${h}`] : [`${h}`]) {
    const [dot, colon] = [".", ":"].map((sign) => place(words, `${hour}${sign}${m}`));
    const [got, want] = [read(dot, lang), read(colon, lang)];
    if (got !== want || !/\d\d:\d\d/.test(want)) wrong.push(`${lang}: ${dot} → ${got}, and not ${want}`);
  }
  assert.deepEqual(wrong.slice(0, 10), []);
});

const DATES = {
  tr: [
    ["24.12 hediyeler", "12-24 hediyeler"], ["08.10 doktor", "2027-10-08 doktor"], ["05.01 doktor", "01-05 doktor"], ["Cuma 25.12 yemek", "12-25 yemek"], ["yarın 25.12 yemek", "12-25 yemek"], ["25.12'de yemek", "12-25 yemek"], ["25.12 10.30 toplantı", "12-25 10:30 toplantı"],
    ["Cuma 25.12 saat 10.30 toplantı", "12-25 10:30 toplantı"], ["24.12-26.12 Berlin", "12-24 26.12 Berlin"], ["10.30.2027 toplantı", "2027-10-30 toplantı"], ["30.10.2027 toplantı", "2027-10-30 toplantı"], ["yarın 26.12 yemek", "12-25 26.12 yemek"],
  ],
  de: [
    ["24.12 Geschenke", "12-24 Geschenke"], ["24.12. Geschenke", "12-24 Geschenke"], ["08.10 Arzt", "2027-10-08 Arzt"], ["Freitag 25.12 Essen", "12-25 Essen"], ["Freitag, 25.12. Essen", "12-25 Essen"], ["morgen 25.12 Essen", "12-25 Essen"], ["am 25.12 um 10.30 Arzt", "12-25 10:30 Arzt"], ["30.10.2027 Arzt", "2027-10-30 Arzt"],
  ],
  pl: [["24.12 prezenty", "12-24 prezenty"], ["08.10 dentysta", "2027-10-08 dentysta"], ["piątek 25.12 kolacja", "12-25 kolacja"], ["jutro 25.12 kolacja", "12-25 kolacja"], ["25.12 o 10.30 lekarz", "12-25 10:30 lekarz"]],
  ru: [["24.12 подарки", "12-24 подарки"], ["05.01 врач", "01-05 врач"], ["пятница 25.12 ужин", "12-25 ужин"], ["завтра 25.12 ужин", "12-25 ужин"], ["25.12 в 10.30 врач", "12-25 10:30 врач"]],
  uk: [["24.12 подарунки", "12-24 подарунки"], ["05.01 лікар", "01-05 лікар"], ["п'ятниця 25.12 вечеря", "12-25 вечеря"], ["завтра 25.12 вечеря", "12-25 вечеря"], ["25.12 о 10.30 лікар", "12-25 10:30 лікар"]],
};
for (const [lang, lines] of Object.entries(DATES)) test(`${lang}: a day and a month with a dot are a date, where they can be that day`, () => right(lines, lang));

/** Its number stays in the text, and is no time. */
const NUMBERS = {
  en: [["tomorrow update to Python 3.12", "12-25 update to Python 3.12"], ["tomorrow release version 2.10", "12-25 release version 2.10"], ["pay $12.50 tomorrow", "12-25 pay $12.50"], ["tomorrow buy 1.50 l milk", "12-25 buy 1.50 l milk"], ["tomorrow read chapter 3.15", "12-25 read chapter 3.15"], ["Monday 12.50 € parking", "12-28 12.50 € parking"]],
  tr: [["yarın Python 3.12 kur", "12-25 Python 3.12 kur"], ["yarın 12.50 TL öde", "12-25 12.50 TL öde"], ["yarın sürüm 2.10 çıkar", "12-25 sürüm 2.10 çıkar"], ["yarın 1.50 kg elma al", "12-25 1.50 kg elma al"], ["yarın sayfa 10.30 oku", "12-25 sayfa 10.30 oku"]],
  de: [["morgen Version 2.10 veröffentlichen", "12-25 Version 2.10 veröffentlichen"], ["morgen 12.50 € zahlen", "12-25 12.50 € zahlen"], ["morgen Kapitel 3.15 lesen", "12-25 Kapitel 3.15 lesen"]],
  es: [["mañana versión 2.10", "12-25 versión 2.10"], ["mañana pagar 12.50 €", "12-25 pagar 12.50 €"], ["mañana leer página 10.30", "12-25 leer página 10.30"]],
  fr: [["demain version 2.10", "12-25 version 2.10"], ["demain payer 12.50 €", "12-25 payer 12.50 €"], ["demain lire page 10.30", "12-25 lire page 10.30"]],
  id: [["besok versi 2.10", "12-25 versi 2.10"], ["besok bayar Rp 12.50", "12-25 bayar Rp 12.50"], ["besok baca halaman 10.30", "12-25 baca halaman 10.30"]],
  it: [["domani versione 2.10", "12-25 versione 2.10"], ["domani pagare 12.50 €", "12-25 pagare 12.50 €"], ["domani leggere pagina 10.30", "12-25 leggere pagina 10.30"]],
  ja: [["明日 Python 3.12 を入れる", "12-25 Python 3.12 を入れる"], ["明日 12.50ドル払う", "12-25 12.50ドル払う"]],
  ko: [["내일 Python 3.12 설치", "12-25 Python 3.12 설치"], ["내일 $12.50 내기", "12-25 $12.50 내기"]],
  nl: [["morgen versie 2.10", "12-25 versie 2.10"], ["morgen € 12.50 betalen", "12-25 € 12.50 betalen"], ["morgen pagina 10.30 lezen", "12-25 pagina 10.30 lezen"]],
  pl: [["jutro wersja 2.10", "12-25 wersja 2.10"], ["jutro zapłacić 12.50 zł", "12-25 zapłacić 12.50 zł"]],
  "pt-BR": [["amanhã versão 2.10", "12-25 versão 2.10"], ["amanhã pagar R$ 12.50", "12-25 pagar R$ 12.50"], ["amanhã ler página 10.30", "12-25 ler página 10.30"]],
  ru: [["завтра версия 2.10", "12-25 версия 2.10"], ["завтра заплатить 12.50 ₽", "12-25 заплатить 12.50 ₽"]],
  uk: [["завтра версія 2.10", "12-25 версія 2.10"], ["завтра заплатити 12.50 ₴", "12-25 заплатити 12.50 ₴"]],
  vi: [["ngày mai phiên bản 2.10", "12-25 phiên bản 2.10"], ["ngày mai trả $12.50", "12-25 trả $12.50"]],
  "zh-Hans": [["明天 Python 3.12 安装", "12-25 Python 3.12 安装"], ["明天付 $12.50", "12-25 付 $12.50"]],
  "zh-Hant": [["明天 Python 3.12 安裝", "12-25 Python 3.12 安裝"], ["明天付 $12.50", "12-25 付 $12.50"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a price, a version or a page is no time`, () => right(NUMBERS[lang], lang));

// ── The hour ──

/** With a nought before it the night's or the morning's; without, the afternoon's where that is likelier. */
const NOUGHT = {
  en: [["tomorrow at 04:00 flight", "12-25 04:00 flight"], ["tomorrow at 04.00 flight", "12-25 04:00 flight"], ["tomorrow at 04 flight", "12-25 04:00 flight"], ["tomorrow at 4 flight", "12-25 16:00 flight"], ["tomorrow at 4:00 flight", "12-25 16:00 flight"]],
  tr: [["yarın saat 04.00 uçak", "12-25 04:00 uçak"], ["yarın saat 04'te uçak", "12-25 04:00 uçak"], ["yarın 04'te uçak", "12-25 04:00 uçak"], ["yarın 4'te uçak", "12-25 16:00 uçak"], ["yarın saat 4.00 uçak", "12-25 16:00 uçak"]],
  de: [["morgen um 04.00 Flug", "12-25 04:00 Flug"], ["morgen um 04 Uhr Flug", "12-25 04:00 Flug"], ["morgen um 4 Uhr Flug", "12-25 16:00 Flug"]],
  es: [["mañana a las 04.00 vuelo", "12-25 04:00 vuelo"], ["mañana a las 04 vuelo", "12-25 04:00 vuelo"], ["mañana a las 4 vuelo", "12-25 16:00 vuelo"]],
  fr: [["demain à 04.00 vol", "12-25 04:00 vol"], ["demain à 04h vol", "12-25 04:00 vol"], ["demain à 4h vol", "12-25 16:00 vol"]],
  id: [["besok jam 04.00 pesawat", "12-25 04:00 pesawat"], ["besok jam 04 pesawat", "12-25 04:00 pesawat"], ["besok jam 4 pesawat", "12-25 16:00 pesawat"]],
  it: [["domani alle 04.00 volo", "12-25 04:00 volo"], ["domani alle 04 volo", "12-25 04:00 volo"], ["domani alle 4 volo", "12-25 16:00 volo"]],
  ja: [["明日04.00 飛行機", "12-25 04:00 飛行機"], ["明日04時 飛行機", "12-25 04:00 飛行機"], ["明日4時 飛行機", "12-25 16:00 飛行機"]],
  ko: [["내일 04.00 비행기", "12-25 04:00 비행기"], ["내일 04시 비행기", "12-25 04:00 비행기"], ["내일 4시 비행기", "12-25 16:00 비행기"]],
  nl: [["morgen om 04.00 vlucht", "12-25 04:00 vlucht"], ["morgen om 04 uur vlucht", "12-25 04:00 vlucht"], ["morgen om 4 uur vlucht", "12-25 16:00 vlucht"]],
  pl: [["jutro o 04.00 samolot", "12-25 04:00 samolot"], ["jutro o 04 samolot", "12-25 04:00 samolot"], ["jutro o 4 samolot", "12-25 16:00 samolot"]],
  "pt-BR": [["amanhã às 04.00 voo", "12-25 04:00 voo"], ["amanhã às 04h voo", "12-25 04:00 voo"], ["amanhã às 4h voo", "12-25 16:00 voo"]],
  ru: [["завтра в 04.00 рейс", "12-25 04:00 рейс"], ["завтра в 04 рейс", "12-25 04:00 рейс"], ["завтра в 4 рейс", "12-25 16:00 рейс"]],
  uk: [["завтра о 04.00 рейс", "12-25 04:00 рейс"], ["завтра о 04 рейс", "12-25 04:00 рейс"], ["завтра о 4 рейс", "12-25 16:00 рейс"]],
  vi: [["ngày mai lúc 04.00 bay", "12-25 04:00 bay"], ["ngày mai lúc 04 giờ bay", "12-25 04:00 bay"], ["ngày mai lúc 4 giờ bay", "12-25 16:00 bay"]],
  "zh-Hans": [["明天04.00 飞机", "12-25 04:00 飞机"], ["明天04点飞机", "12-25 04:00 飞机"], ["明天4点飞机", "12-25 16:00 飞机"]],
  "zh-Hant": [["明天04.00 飛機", "12-25 04:00 飛機"], ["明天04點飛機", "12-25 04:00 飛機"], ["明天4點飛機", "12-25 16:00 飛機"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a nought before the hour says which half of the day it is`, () => right(NOUGHT[lang], lang));

const HOURS = {
  en: [
    ["tomorrow evening at nine film", "12-25 21:00 film"], ["tomorrow at half past eight breakfast", "12-25 08:30 breakfast"], ["tomorrow morning eight thirty run", "12-25 08:30 run"], ["tonight at ten film", "12-24 22:00 film"], ["tomorrow at quarter past nine call", "12-25 09:15 call"],
    ["every morning at seven run", "day 12-25 07:00 run"], ["tomorrow morning 8 breakfast", "12-25 08:00 breakfast"], ["Friday at eight breakfast", "12-25 08:00 breakfast"], ["lunch tomorrow at one", "12-25 13:00 lunch"], ["tomorrow at eight pm dinner", "12-25 20:00 dinner"], ["tomorrow eight thirty am run", "12-25 08:30 run"], ["meet at one of the cafes tomorrow", "12-25 meet at one of the cafes"], ["tomorrow at eight ten people come", "12-25 08:00 ten people come"],
  ],
  tr: [
    ["yarın sabah 8'de kahvaltı", "12-25 08:00 kahvaltı"], ["saat sekizde kahvaltı", "12-24 20:00 kahvaltı"], ["yarın saat sekiz buçukta kahvaltı", "12-25 08:30 kahvaltı"], ["yarın yirmi otuzda film", "12-25 20:30 film"], ["yarın on dokuzda film", "12-25 19:00 film"], ["yarın yirmi üçte film", "12-25 23:00 film"],
    ["bu akşam dokuzda film", "12-24 21:00 film"], ["her sabah yedide koşu", "day 12-25 07:00 koşu"], ["cuma akşamı sekizde yemek", "12-25 20:00 yemek"], ["yarın sekize kadar rapor", "12-25 08:00 rapor"], ["yarın dokuzdan sonra ara", "12-25 09:00 ara"], ["yarın dokuza çeyrek kala ara", "12-25 08:45 ara"],
    ["yarın sabah sekiz kahvaltı", "12-25 08:00 kahvaltı"], ["yarın 8 de kahvaltı", "12-25 08:00 kahvaltı"], ["yarın 10:30 da toplantı", "12-25 10:30 toplantı"], ["yarın saat yarımda yemek", "12-25 12:30 yemek"], ["Saat: 10.30 toplantı", "12-25 10:30 toplantı"],
    ["yarın sabahın sekizinde kalk", "12-25 08:00 kalk"], ["gecenin üçünde uçak", "12-25 03:00 uçak"], ["yarın sekize doğru çık", "12-25 08:00 çık"], ["yarın yirmi birde maç", "12-25 21:00 maç"], ["yarın on iki buçukta yemek", "12-25 12:30 yemek"], ["cuma 3 te doktor", "12-25 15:00 doktor"],
  ],
  de: [["morgen früh um acht Frühstück", "12-25 08:00 Frühstück"], ["morgen um halb neun Frühstück", "12-25 08:30 Frühstück"], ["morgen Abend um neun Film", "12-25 21:00 Film"], ["morgen um acht Uhr dreißig laufen", "12-25 08:30 laufen"], ["jeden Morgen um sieben laufen", "day 12-25 07:00 laufen"], ["morgen früh acht Uhr Frühstück", "12-25 08:00 Frühstück"], ["morgen um Viertel nach acht Frühstück", "12-25 08:15 Frühstück"], ["morgen um eins Mittagessen", "12-25 13:00 Mittagessen"], ["morgen um halb eins Mittagessen", "12-25 12:30 Mittagessen"], ["Lisa morgen um ein Angebot bitten", "12-25 Lisa um ein Angebot bitten"]],
  es: [["mañana por la mañana a las ocho desayuno", "12-25 08:00 desayuno"], ["mañana a las ocho y media desayuno", "12-25 08:30 desayuno"], ["mañana por la noche a las nueve película", "12-25 21:00 película"], ["mañana a las ocho y cuarto desayuno", "12-25 08:15 desayuno"], ["mañana a las veinte horas concierto", "12-25 20:00 concierto"], ["no llegues tarde mañana a las 9", "12-25 09:00 no llegues tarde"], ["todos los días a las siete correr", "day 12-25 07:00 correr"]],
  fr: [["demain matin à huit heures petit-déjeuner", "12-25 08:00 petit-déjeuner"], ["demain à huit heures et demie petit-déjeuner", "12-25 08:30 petit-déjeuner"], ["demain soir à neuf heures film", "12-25 21:00 film"], ["demain à huit heures trente petit-déjeuner", "12-25 08:30 petit-déjeuner"], ["chaque matin à sept heures courir", "day 12-25 07:00 courir"], ["demain à midi et demi déjeuner", "12-25 12:30 déjeuner"]],
  id: [["besok pagi jam delapan sarapan", "12-25 08:00 sarapan"], ["besok jam setengah sembilan sarapan", "12-25 08:30 sarapan"], ["besok malam jam sembilan film", "12-25 21:00 film"], ["setiap pagi jam tujuh lari", "day 12-25 07:00 lari"]],
  it: [["domani alle otto e mezza colazione", "12-25 08:30 colazione"], ["domani sera alle nove film", "12-25 21:00 film"], ["ogni mattina alle sette correre", "day 12-25 07:00 correre"], ["domani alle otto e trenta colazione", "12-25 08:30 colazione"], ["domani alle otto e un quarto colazione", "12-25 08:15 colazione"], ["domani a mezzogiorno e mezzo pranzo", "12-25 12:30 pranzo"]],
  ja: [["明日の朝八時 朝食", "12-25 08:00 朝食"], ["明日八時半 朝食", "12-25 08:30 朝食"], ["明日の夜九時 映画", "12-25 21:00 映画"], ["毎朝七時 ジョギング", "day 12-25 07:00 ジョギング"], ["31日21時 パーティー", "12-31 21:00 パーティー"], ["明日の朝8時15分前 バス", "12-25 07:45 バス"]],
  ko: [["내일 아침 여덟 시 식사", "12-25 08:00 식사"], ["내일 여덟 시 반 회의", "12-25 08:30 회의"], ["내일 밤 아홉 시 영화", "12-25 21:00 영화"], ["매일 아침 일곱 시 운동", "day 12-25 07:00 운동"], ["이틀 뒤에 전화", "12-26 전화"], ["48시간 세일", "2880 min 세일"]],
  nl: [["morgenochtend om acht uur ontbijt", "12-25 08:00 ontbijt"], ["morgenochtend om acht ontbijt", "12-25 08:00 ontbijt"], ["morgen om half negen ontbijt", "12-25 08:30 ontbijt"], ["morgenavond om negen uur film", "12-25 21:00 film"], ["elke ochtend om zeven uur hardlopen", "day 12-25 07:00 hardlopen"]],
  pl: [["jutro o wpół do dziewiątej śniadanie", "12-25 08:30 śniadanie"], ["jutro wieczorem o dziewiątej film", "12-25 21:00 film"], ["codziennie o siódmej bieganie", "day 12-25 07:00 bieganie"], ["jutro o ósmej trzydzieści śniadanie", "12-25 08:30 śniadanie"]],
  "pt-BR": [["amanhã às oito e meia reunião", "12-25 08:30 reunião"], ["amanhã à noite às nove filme", "12-25 21:00 filme"], ["todo dia às sete correr", "day 12-25 07:00 correr"], ["amanhã às oito e trinta reunião", "12-25 08:30 reunião"], ["amanhã à uma almoço", "12-25 13:00 almoço"], ["dar flores a uma amiga amanhã", "12-25 dar flores a uma amiga"], ["amanhã ao meio-dia e meia almoço", "12-25 12:30 almoço"]],
  ru: [["завтра вечером в девять фильм", "12-25 21:00 фильм"], ["каждое утро в семь пробежка", "day 12-25 07:00 пробежка"], ["завтра в восемь тридцать завтрак", "12-25 08:30 завтрак"], ["завтра в полдевятого завтрак", "12-25 08:30 завтрак"], ["завтра в четверть девятого завтрак", "12-25 08:15 завтрак"], ["завтра в час обед", "12-25 13:00 обед"], ["завтра в час пик не ехать", "12-25 в час пик не ехать"], ["завтра ехать 100 км в час", "12-25 ехать 100 км в час"]],
  uk: [["завтра вранці о восьмій сніданок", "12-25 08:00 сніданок"], ["завтра о пів на дев'яту сніданок", "12-25 08:30 сніданок"], ["завтра ввечері о дев'ятій фільм", "12-25 21:00 фільм"], ["щоранку о сьомій пробіжка", "day 12-25 07:00 пробіжка"], ["завтра о восьмій тридцять сніданок", "12-25 08:30 сніданок"], ["п'ятниця 19.30 столик на 6 осіб", "12-25 19:30 столик на 6 осіб"]],
  vi: [["sáng mai lúc tám giờ họp", "12-25 08:00 họp"], ["ngày mai lúc tám giờ rưỡi họp", "12-25 08:30 họp"], ["tối mai lúc chín giờ xem phim", "12-25 21:00 xem phim"], ["mỗi sáng lúc bảy giờ chạy bộ", "day 12-25 07:00 chạy bộ"], ["đánh thức tôi lúc 6 giờ sáng mai", "12-25 06:00 đánh thức tôi"], ["bây giờ đi chợ", "nothing"]],
  "zh-Hans": [["明天早上八点早餐", "12-25 08:00 早餐"], ["明天早上八点半早餐", "12-25 08:30 早餐"], ["明天晚上九点电影", "12-25 21:00 电影"], ["每天早上七点跑步", "day 12-25 07:00 跑步"], ["明天八点三十分开会", "12-25 08:30 开会"], ["明天早上差一刻八点公交", "12-25 07:45 公交"], ["31号21点聚会", "12-31 21:00 聚会"]],
  "zh-Hant": [["明天早上八點早餐", "12-25 08:00 早餐"], ["明天早上八點半早餐", "12-25 08:30 早餐"], ["明天晚上九點電影", "12-25 21:00 電影"], ["每天早上七點跑步", "day 12-25 07:00 跑步"], ["明天八點三十分開會", "12-25 08:30 開會"], ["明天早上差一刻八點公車", "12-25 07:45 公車"], ["31號21點聚會", "12-31 21:00 聚會"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: an hour in words is one, behind a part of the day as well`, () => right(HOURS[lang], lang));

test("tr: what looks like an hour and is none", () => right([
  ["yarın onda kalacağım", "12-25 onda kalacağım"], ["yarın birde süt al", "12-25 birde süt al"], ["yarın bir de süt al", "12-25 bir de süt al"], ["yarın ondan sonra ara", "12-25 ondan sonra ara"], ["yarın üçte bir indirim", "12-25 üçte bir indirim"], ["yarın ikide bir arama", "12-25 ikide bir arama"],
  ["yarın beşte biri gelir", "12-25 beşte biri gelir"], ["yarın 10 da 9 indirim", "12-25 10 da 9 indirim"], ["yarın ikiden fazla kişi gelir", "12-25 ikiden fazla kişi gelir"], ["pastayı sekize böl", "nothing"], ["yarın film yarımda kaldı", "12-25 film yarımda kaldı"], ["yarın doğru dürüst çalış", "12-25 doğru dürüst çalış"], ["onda kalacağım", "nothing"], ["üçte bir", "nothing"], ["ikide bir arama", "nothing"], ["1'den 10'a kadar say", "nothing"],
], "tr"));

test("a number behind a part of the day that may count something stays in the text", () => {
  right([["yarın sabah 8 yumurta al", "12-25 09:00 8 yumurta al"], ["yarın sabah 3 yumurta al", "12-25 09:00 3 yumurta al"], ["yarın akşam 5 kişi gelecek", "12-25 19:00 5 kişi gelecek"], ["yarın akşam 8 fizik tedavi", "12-25 20:00 8 fizik tedavi"]], "tr");
  right([["yarın sabah on şınav", "12-25 10:00 on şınav"], ["yarın gece iki film", "12-25 21:00 iki film"]], "tr");
  right([["besok malam dua film", "12-25 21:00 dua film"]], "id");
  right([["tomorrow morning 8 eggs", "12-25 09:00 8 eggs"], ["tomorrow evening 6 people come", "12-25 19:00 6 people come"], ["tomorrow morning 2 km run", "12-25 09:00 2 km run"]], "en");
  right([["morgen früh 6 Leute abholen", "12-25 09:00 6 Leute abholen"]], "de");
});

// ── Further off than a day ──

/** "In 25 hours drink water", "in a day and two hours call", "in 200 hours call". */
const FAR = {
  en: [["in 25 hours drink water", "1500 min drink water"], ["in 1 day 2 hours call", "12-25 15:00 call"], ["in 200 hours call", "01-01 21:00 call"], ["call in 1 day and 2 hours", "12-25 15:00 call"], ["in 36 hours check", "2160 min check"], ["in 3 days call", "12-27 call"], ["in 1 week call", "12-31 call"], ["in a day and a half call", "12-26 01:00 call"], ["in twenty-five hours call", "1500 min call"], ["in 168 hours call", "10080 min call"], ["25 minutes of yoga", "25 min yoga"]],
  tr: [["25 saat sonra su iç", "1500 min su iç"], ["1 gün 2 saat sonra ara", "12-25 15:00 ara"], ["200 saat sonra ara", "01-01 21:00 ara"], ["2 gün 11 saat sonra ara", "12-27 00:00 ara"], ["3 gün sonra ara", "12-27 ara"], ["bir buçuk gün sonra ara", "12-26 01:00 ara"], ["1 gün 2 saat 30 dakika sonra ara", "12-25 15:30 ara"], ["2 sa. 15 dk. sonra otopark", "135 min otopark"]],
  de: [["in 25 Stunden Wasser trinken", "1500 min Wasser trinken"], ["in 1 Tag und 2 Stunden anrufen", "12-25 15:00 anrufen"], ["in 200 Stunden anrufen", "01-01 21:00 anrufen"], ["in 2 Std. 15 Min. Zug", "135 min Zug"]],
  es: [["en 25 horas beber agua", "1500 min beber agua"], ["en 1 día y 2 horas llamar", "12-25 15:00 llamar"], ["en 200 horas llamar", "01-01 21:00 llamar"]],
  fr: [["dans 25 heures boire de l'eau", "1500 min boire de l'eau"], ["dans 1 jour et 2 heures appeler", "12-25 15:00 appeler"], ["dans 200 heures appeler", "01-01 21:00 appeler"]],
  id: [["25 jam lagi minum air", "1500 min minum air"], ["1 hari 2 jam lagi telepon", "12-25 15:00 telepon"], ["200 jam lagi telepon", "01-01 21:00 telepon"]],
  it: [["tra 25 ore bere acqua", "1500 min bere acqua"], ["tra 1 giorno e 2 ore chiamare", "12-25 15:00 chiamare"], ["tra 200 ore chiamare", "01-01 21:00 chiamare"]],
  ja: [["25時間後に水を飲む", "1500 min 水を飲む"], ["1日2時間後に電話", "12-25 15:00 電話"], ["200時間後に電話", "01-01 21:00 電話"]],
  ko: [["25시간 후에 물 마시기", "1500 min 물 마시기"], ["1일 2시간 후에 전화", "12-25 15:00 전화"], ["200시간 후에 전화", "01-01 21:00 전화"]],
  nl: [["over 25 uur water drinken", "1500 min water drinken"], ["over 1 dag en 2 uur bellen", "12-25 15:00 bellen"], ["over 200 uur bellen", "01-01 21:00 bellen"]],
  pl: [["za 25 godzin wypić wodę", "1500 min wypić wodę"], ["za 1 dzień i 2 godziny zadzwonić", "12-25 15:00 zadzwonić"], ["za 200 godzin zadzwonić", "01-01 21:00 zadzwonić"]],
  "pt-BR": [["em 25 horas beber água", "1500 min beber água"], ["em 1 dia e 2 horas ligar", "12-25 15:00 ligar"], ["em 200 horas ligar", "01-01 21:00 ligar"]],
  ru: [["через 25 часов выпить воды", "1500 min выпить воды"], ["через 1 день и 2 часа позвонить", "12-25 15:00 позвонить"], ["через 200 часов позвонить", "01-01 21:00 позвонить"]],
  uk: [["через 25 годин випити води", "1500 min випити води"], ["через 1 день і 2 години подзвонити", "12-25 15:00 подзвонити"], ["через 200 годин подзвонити", "01-01 21:00 подзвонити"]],
  vi: [["sau 25 giờ uống nước", "1500 min uống nước"], ["sau 1 ngày 2 giờ gọi điện", "12-25 15:00 gọi điện"], ["sau 200 giờ gọi điện", "01-01 21:00 gọi điện"]],
  "zh-Hans": [["25小时后喝水", "1500 min 喝水"], ["1天2小时后打电话", "12-25 15:00 打电话"], ["200小时后打电话", "01-01 21:00 打电话"]],
  "zh-Hant": [["25小時後喝水", "1500 min 喝水"], ["1天2小時後打電話", "12-25 15:00 打電話"], ["200小時後打電話", "01-01 21:00 打電話"]],
};
for (const lang of Object.keys(LANGS)) test(`${lang}: a timer runs up to a week, and what is further off has its day and time`, () => right(FAR[lang], lang));

test("the longest timer is as long here as where it runs", () => {
  const rust = /^const LONGEST: u64 = (.+);$/m.exec(readFileSync(new URL("../src-tauri/src/timers.rs", import.meta.url), "utf8"))[1];
  const longest = rust.split("*").map((x) => Number(x.replace(/_/g, ""))).reduce((a, b) => a * b, 1);
  assert.equal(longest, 7 * 24 * 3_600_000);
  assert.equal(readWhen("in 168 hours call", NOW, "en").from, longest);
  assert.equal(readWhen("in 169 hours call", NOW, "en").from, null);
});

test("a length by itself", () => {
  const hours = (line, lang) => { const ms = lengthOf(line, lang); return ms && ms / 3_600_000; };
  assert.deepEqual(["3 days", "1 day and 2 hours", "a week", "8 days", "3 days off", "tomorrow"].map((x) => hours(x, "en")), [72, 26, null, null, null, null]);
  assert.deepEqual(["3 gün", "3 günlük", "1 gün 2 saat", "bir hafta", "2 saatlik", "3 gün izin"].map((x) => hours(x, "tr")), [72, 72, 26, 168, 2, null]);
});
