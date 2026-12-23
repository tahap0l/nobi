// Reading when from a line as somebody types it (src/core/when.ts), in every language.

import { test } from "node:test";
import assert from "node:assert/strict";

const { readWhen } = await import("../src/core/when.ts");

/** Wednesday, ten in the morning. */
const NOW = new Date(2026, 11, 23, 10, 0, 0);
const MIN = 60_000;

/** What came of it, in short: "Thu 24 15:00 weekly:1,4 | text", "10 min | tea". */
function said(line, lang, now = NOW) {
  const w = readWhen(line, now, lang);
  if (!w) return null;
  if (w.from != null) return `${w.from / MIN} min | ${w.text}`;
  const again = w.repeat ? ` ${w.repeat.every}${w.repeat.n > 1 ? w.repeat.n : ""}${w.repeat.on ? `:${w.repeat.on}` : ""}` : "";
  return `${w.date.slice(5)}${w.time ? ` ${w.time}` : ""}${again} | ${w.text}`;
}

const LINES = {
  en: [
    ["tomorrow 3pm call the bank", "12-24 15:00 | call the bank"],
    ["Call the bank tomorrow at 3", "12-24 15:00 | Call the bank"],
    ["call the bank at 3:30", "12-23 15:30 | call the bank"],
    ["16:00 Call the bank", "12-23 16:00 | Call the bank"],
    ["9:05 stand-up", "12-24 09:05 | stand-up"],
    ["tea in 10 min", "10 min | tea"],
    ["in 1 hour 30 minutes check the oven", "90 min | check the oven"],
    ["10 min tea", "10 min | tea"],
    ["in half an hour leave", "30 min | leave"],
    ["in an hour leave", "60 min | leave"],
    ["every Monday 9:30 team sync", "12-28 09:30 week:1 | team sync"],
    ["gym every Tuesday and Thursday at 18:00", "12-24 18:00 week:2,4 | gym"],
    ["every day at 8 vitamins", "12-24 08:00 day | vitamins"],
    ["weekdays 9:00 stand-up", "12-24 09:00 week:1,2,3,4,5 | stand-up"],
    ["pay rent every month", "12-23 month | pay rent"],
    ["water the plants every 3 days", "12-23 day3 | water the plants"],
    ["on Friday dentist", "12-25 | dentist"],
    ["dentist Fri 9:00", "12-25 09:00 | dentist"],
    ["tonight watch the film", "12-23 19:00 | watch the film"],
    ["tomorrow morning run", "12-24 09:00 | run"],
    ["May 5 mum's birthday", "05-05 | mum's birthday"],
    ["report due 31 December", "12-31 | report due"],
    ["next week plan the trip", "12-30 | plan the trip"],
    ["in 3 days pick up the parcel", "12-26 | pick up the parcel"],
    ["buy 9 eggs", null],
    ["pay 12.50 to Tom", null],
    ["read chapter 3", null],
    ["2h run", "120 min | run"],
  ],
  tr: [
    ["yarın 15:00 bankayı ara", "12-24 15:00 | bankayı ara"],
    ["yarın 15'te bankayı ara", "12-24 15:00 | bankayı ara"],
    ["yarin saat 3'te bankayi ara", "12-24 15:00 | bankayi ara"],
    ["16:00 Bankayı ara", "12-23 16:00 | Bankayı ara"],
    ["10 dk sonra çayı al", "10 min | çayı al"],
    ["çayı 10 dakika sonra al", "10 min | çayı al"],
    ["1 saat 30 dk sonra fırına bak", "90 min | fırına bak"],
    ["10 dakika çay", "10 min | çay"],
    ["yarım saat sonra çık", "30 min | çık"],
    ["bir saat sonra çık", "60 min | çık"],
    ["her pazartesi 9:30 ekip toplantısı", "12-28 09:30 week:1 | ekip toplantısı"],
    ["her salı ve perşembe 18:00 spor", "12-24 18:00 week:2,4 | spor"],
    ["her gün saat 8'de vitamin", "12-24 08:00 day | vitamin"],
    ["hafta içi 9:00 toplantı", "12-24 09:00 week:1,2,3,4,5 | toplantı"],
    ["her ay kirayı öde", "12-23 month | kirayı öde"],
    ["cuma günü dişçi", "12-25 | dişçi"],
    ["cumartesiye kadar raporu bitir", "12-26 | kadar raporu bitir"],
    ["bu akşam filmi izle", "12-23 19:00 | filmi izle"],
    ["yarın sabah koşu", "12-24 09:00 | koşu"],
    ["akşam 8'de yemek", "12-23 20:00 | yemek"],
    ["5 Mayıs annemin doğum günü", "05-05 | annemin doğum günü"],
    ["3 gün sonra kargoyu al", "12-26 | kargoyu al"],
    ["öbür gün pazara git", "12-25 | pazara git"],
    ["9 yumurta al", null],
    ["pazarlama raporunu yaz", null],
    ["3 buçukta doktor", "12-23 15:30 | doktor"],
  ],
  de: [
    ["morgen um 15 Uhr Bank anrufen", "12-24 15:00 | Bank anrufen"],
    ["Bank anrufen morgen 15:00", "12-24 15:00 | Bank anrufen"],
    ["in 10 Minuten Tee", "10 min | Tee"],
    ["in 3 Tagen Paket abholen", "12-26 | Paket abholen"],
    ["in einer Stunde losgehen", "60 min | losgehen"],
    ["jeden Montag 9:30 Teamrunde", "12-28 09:30 week:1 | Teamrunde"],
    ["täglich 8:00 Vitamine", "12-24 08:00 day | Vitamine"],
    ["am Freitag Zahnarzt", "12-25 | Zahnarzt"],
    ["heute Abend Film", "12-23 19:00 | Film"],
    ["5. Mai Mamas Geburtstag", "05-05 | Mamas Geburtstag"],
    ["24.12. Baum schmücken", "12-24 | Baum schmücken"],
    ["15.30 Uhr Arzt", "12-23 15:30 | Arzt"],
    ["9 Eier kaufen", null],
  ],
  es: [
    ["mañana a las 15:00 llamar al banco", "12-24 15:00 | llamar al banco"],
    ["llamar al banco mañana a las 3", "12-24 15:00 | llamar al banco"],
    ["en 10 minutos té", "10 min | té"],
    ["cada lunes 9:30 reunión", "12-28 09:30 week:1 | reunión"],
    ["todos los días a las 8 vitaminas", "12-24 08:00 day | vitaminas"],
    ["el viernes dentista", "12-25 | dentista"],
    ["esta noche película", "12-23 19:00 | película"],
    ["5 de mayo cumpleaños de mamá", "05-05 | cumpleaños de mamá"],
    ["pasado mañana mercado", "12-25 | mercado"],
  ],
  fr: [
    ["demain à 15h appeler la banque", "12-24 15:00 | appeler la banque"],
    ["appeler maman 15h30", "12-23 15:30 | appeler maman"],
    ["dans 10 minutes thé", "10 min | thé"],
    ["dans une heure partir", "60 min | partir"],
    ["chaque lundi 9h30 réunion", "12-28 09:30 week:1 | réunion"],
    ["tous les jours à 8h vitamines", "12-24 08:00 day | vitamines"],
    ["vendredi dentiste", "12-25 | dentiste"],
    ["ce soir film", "12-23 19:00 | film"],
    ["le 5 mai anniversaire de maman", "05-05 | anniversaire de maman"],
  ],
  id: [
    ["besok jam 15 telepon bank", "12-24 15:00 | telepon bank"],
    ["dalam 10 menit teh", "10 min | teh"],
    ["10 menit lagi teh", "10 min | teh"],
    ["setiap Senin 9:30 rapat", "12-28 09:30 week:1 | rapat"],
    ["setiap hari jam 8 vitamin", "12-24 08:00 day | vitamin"],
    ["Jumat dokter gigi", "12-25 | dokter gigi"],
    ["nanti malam nonton film", "12-23 19:00 | nonton film"],
  ],
  it: [
    ["domani alle 15 chiama la banca", "12-24 15:00 | chiama la banca"],
    ["tra 10 minuti tè", "10 min | tè"],
    ["tra un'ora uscire", "60 min | uscire"],
    ["ogni lunedì 9:30 riunione", "12-28 09:30 week:1 | riunione"],
    ["ogni giorno alle 8 vitamine", "12-24 08:00 day | vitamine"],
    ["venerdì dentista", "12-25 | dentista"],
    ["stasera film", "12-23 19:00 | film"],
    ["5 maggio compleanno di mamma", "05-05 | compleanno di mamma"],
  ],
  ja: [
    ["明日15時に銀行に電話", "12-24 15:00 | 銀行に電話"],
    ["明日の午後3時 歯医者", "12-24 15:00 | 歯医者"],
    ["10分後にお茶", "10 min | お茶"],
    ["毎週月曜日 9:30 会議", "12-28 09:30 week:1 | 会議"],
    ["毎日8時 ビタミン", "12-24 08:00 day | ビタミン"],
    ["金曜日 歯医者", "12-25 | 歯医者"],
    ["今夜 映画", "12-23 19:00 | 映画"],
    ["5月5日 母の誕生日", "05-05 | 母の誕生日"],
    ["3時間後に出発", "180 min | 出発"],
  ],
  ko: [
    ["내일 15시 은행 전화", "12-24 15:00 | 은행 전화"],
    ["내일 오후 3시에 은행 전화", "12-24 15:00 | 은행 전화"],
    ["10분 후 차 마시기", "10 min | 차 마시기"],
    ["매주 월요일 9:30 회의", "12-28 09:30 week:1 | 회의"],
    ["매일 8시 비타민", "12-24 08:00 day | 비타민"],
    ["금요일 치과", "12-25 | 치과"],
    ["오늘 밤 영화", "12-23 19:00 | 영화"],
  ],
  nl: [
    ["morgen om 15 uur de bank bellen", "12-24 15:00 | de bank bellen"],
    ["over 10 minuten thee", "10 min | thee"],
    ["over een uur vertrekken", "60 min | vertrekken"],
    ["elke maandag 9:30 overleg", "12-28 09:30 week:1 | overleg"],
    ["elke dag om 8 vitamines", "12-24 08:00 day | vitamines"],
    ["vrijdag tandarts", "12-25 | tandarts"],
    ["vanavond film", "12-23 19:00 | film"],
    ["5 mei verjaardag van mama", "05-05 | verjaardag van mama"],
  ],
  pl: [
    ["jutro o 15 zadzwonić do banku", "12-24 15:00 | zadzwonić do banku"],
    ["za 10 minut herbata", "10 min | herbata"],
    ["za godzinę wyjść", "60 min | wyjść"],
    ["w każdy poniedziałek 9:30 spotkanie", "12-28 09:30 week:1 | spotkanie"],
    ["codziennie o 8 witaminy", "12-24 08:00 day | witaminy"],
    ["w piątek dentysta", "12-25 | dentysta"],
    ["w środę o 18:00 kino", "12-23 18:00 | kino"],
    ["5 maja urodziny mamy", "05-05 | urodziny mamy"],
  ],
  "pt-BR": [
    ["amanhã às 15h ligar para o banco", "12-24 15:00 | ligar para o banco"],
    ["em 10 minutos chá", "10 min | chá"],
    ["daqui a uma hora sair", "60 min | sair"],
    ["toda segunda 9:30 reunião", "12-28 09:30 week:1 | reunião"],
    ["todo dia às 8 vitaminas", "12-24 08:00 day | vitaminas"],
    ["na sexta dentista", "12-25 | dentista"],
    ["hoje à noite filme", "12-23 19:00 | filme"],
    ["5 de maio aniversário da mamãe", "05-05 | aniversário da mamãe"],
  ],
  ru: [
    ["завтра в 15:00 позвонить в банк", "12-24 15:00 | позвонить в банк"],
    ["позвонить в банк завтра в 3", "12-24 15:00 | позвонить в банк"],
    ["через 10 минут чай", "10 min | чай"],
    ["через минуту чай", "1 min | чай"],
    ["через час выйти", "60 min | выйти"],
    ["каждый понедельник 9:30 планёрка", "12-28 09:30 week:1 | планёрка"],
    ["каждую среду в 18:00 бассейн", "12-23 18:00 week:3 | бассейн"],
    ["каждый день в 8 витамины", "12-24 08:00 day | витамины"],
    ["в пятницу стоматолог", "12-25 | стоматолог"],
    ["сегодня вечером кино", "12-23 19:00 | кино"],
    ["5 мая день рождения мамы", "05-05 | день рождения мамы"],
  ],
  uk: [
    ["завтра о 15:00 подзвонити в банк", "12-24 15:00 | подзвонити в банк"],
    ["через 10 хвилин чай", "10 min | чай"],
    ["через годину вийти", "60 min | вийти"],
    ["щодня о 8 вітаміни", "12-24 08:00 day | вітаміни"],
    ["кожну середу 18:00 басейн", "12-23 18:00 week:3 | басейн"],
    ["у п'ятницю стоматолог", "12-25 | стоматолог"],
    ["5 травня день народження мами", "05-05 | день народження мами"],
  ],
  vi: [
    ["ngày mai lúc 15:00 gọi ngân hàng", "12-24 15:00 | gọi ngân hàng"],
    ["sau 10 phút pha trà", "10 min | pha trà"],
    ["10 phút nữa pha trà", "10 min | pha trà"],
    ["mỗi thứ Hai 9:30 họp", "12-28 09:30 week:1 | họp"],
    ["mỗi ngày lúc 8 giờ uống vitamin", "12-24 08:00 day | uống vitamin"],
    ["thứ Sáu nha sĩ", "12-25 | nha sĩ"],
    ["tối nay xem phim", "12-23 19:00 | xem phim"],
  ],
  "zh-Hans": [
    ["明天15点给银行打电话", "12-24 15:00 | 给银行打电话"],
    ["明天下午3点看牙医", "12-24 15:00 | 看牙医"],
    ["10分钟后喝茶", "10 min | 喝茶"],
    ["每周一 9:30 开会", "12-28 09:30 week:1 | 开会"],
    ["每天8点吃维生素", "12-24 08:00 day | 吃维生素"],
    ["星期五看牙医", "12-25 | 看牙医"],
    ["今晚看电影", "12-23 19:00 | 看电影"],
    ["5月5日妈妈生日", "05-05 | 妈妈生日"],
  ],
  "zh-Hant": [
    ["明天15點打電話給銀行", "12-24 15:00 | 打電話給銀行"],
    ["10分鐘後喝茶", "10 min | 喝茶"],
    ["每週一 9:30 開會", "12-28 09:30 week:1 | 開會"],
    ["每天8點吃維他命", "12-24 08:00 day | 吃維他命"],
    ["星期五看牙醫", "12-25 | 看牙醫"],
    ["今晚看電影", "12-23 19:00 | 看電影"],
  ],
};

for (const [lang, lines] of Object.entries(LINES)) {
  test(`${lang}: a line says when`, () => {
    const wrong = lines.flatMap(([line, want]) => {
      const got = said(line, lang);
      return got === want ? [] : [`${line}\n    want ${want}\n    got  ${got}`];
    });
    assert.equal(wrong.length, 0, `\n  ${wrong.join("\n  ")}`);
  });
}
