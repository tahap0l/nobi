// How long, and when, said in words: "two hours", "bir buçuk saat", "halb zehn", "一个半小时" (src/core/when.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { readWhen } = await import("../src/core/when.ts");
const { COUNTED, LENGTH_WORDS } = await import("../src/core/when-words.ts");

/** Wednesday, ten in the morning. */
const NOW = new Date(2026, 11, 23, 10, 0, 0);

/** "90 min | what it is about", or its day, time and repeat; null: nothing of a time in it. */
function said(line, lang) {
  const w = readWhen(line, NOW, lang);
  if (!w) return null;
  if (w.from != null) return `${w.from / 60_000} min | ${w.text}`.trim();
  const again = w.repeat ? ` ${w.repeat.every}${w.repeat.n > 1 ? w.repeat.n : ""}${w.repeat.on ? `:${w.repeat.on}` : ""}` : "";
  return `${w.date.slice(5)}${w.time ? ` ${w.time}` : ""}${again} | ${w.text}`.trim();
}

const LINES = {
  en: [
    ["two hours from now call back", "120 min | call back"], ["in a quarter of an hour leave", "15 min | leave"], ["an hour and a half", "90 min |"],
    ["in an hour and a half leave", "90 min | leave"], ["two and a half hours", "150 min |"], ["in three days call mum", "12-26 | call mum"],
    ["every two weeks bins", "12-23 week2 | bins"], ["every other day run", "12-23 day2 | run"], ["half past three call Ada", "12-23 15:30 | call Ada"],
    ["tomorrow at half past 9 gym", "12-24 09:30 | gym"], ["three o'clock tea", "12-23 15:00 | tea"], ["five minutes", "5 min |"],
    ["one hour and fifteen minutes pasta", "75 min | pasta"], ["look at one thing", null], ["45 mins", "45 min |"], ["fifteen reasons to run", null],
    ["twenty five minutes focus", "25 min | focus"], ["weekly report Friday", "12-25 week:5 | report"],
    ["prepare the weekly report tomorrow", "12-24 | prepare the weekly report"], ["Monday 9:00 weekly review", "12-28 09:00 week:1 | review"],
  ],
  tr: [
    ["iki saat sonra geri ara", "120 min | geri ara"], ["bir buçuk saat", "90 min |"], ["1 buçuk saat sonra çık", "90 min | çık"], ["iki buçuk saat sonra", "150 min |"],
    ["çeyrek saat sonra ara", "15 min | ara"], ["yirmi beş dakika sonra mola", "25 min | mola"], ["her iki haftada bir çöp", "12-23 week2 | çöp"],
    ["saat üçte ara", "12-23 15:00 | ara"], ["saat beş buçukta toplantı", "12-23 17:30 | toplantı"], ["saat 5 buçukta toplantı", "12-23 17:30 | toplantı"],
    ["5 buçukta toplantı", "12-23 17:30 | toplantı"], ["üç gün sonra annemi ara", "12-26 | annemi ara"], ["on dakika", "10 min |"], ["yarım saat", "30 min |"],
    ["bir saat", "60 min |"], ["beş dk çay", "5 min | çay"], ["üçte bir pay", null], ["onu ara", null], ["iki kişi geldi", null],
    ["pazartesi 9'da haftalık toplantı", "12-28 09:00 week:1 | toplantı"], ["yarın haftalık raporu hazırla", "12-24 | haftalık raporu hazırla"],
  ],
  de: [
    ["in zwei Stunden zurückrufen", "120 min | zurückrufen"], ["in zwei Tagen Paket abholen", "12-25 | Paket abholen"], ["in anderthalb Stunden los", "90 min | los"],
    ["in einer Viertelstunde los", "15 min | los"], ["morgen halb 10 Zahnarzt", "12-24 09:30 | Zahnarzt"], ["um halb vier Kaffee", "12-23 15:30 | Kaffee"],
    ["morgen um 9:30 Uhr Besprechung", "12-24 09:30 | Besprechung"], ["drei Uhr Tee", "12-23 15:00 | Tee"], ["alle zwei Wochen Müll", "12-23 week2 | Müll"],
    ["eine Stunde", "60 min |"], ["fünf Minuten Pause", "5 min | Pause"], ["halb so viel Zucker", null],
  ],
  es: [
    ["en dos horas llamar", "120 min | llamar"], ["dentro de una hora y media salir", "90 min | salir"], ["una hora y media", "90 min |"],
    ["a las tres llamar a mamá", "12-23 15:00 | llamar a mamá"], ["a las 3 y media dentista", "12-23 15:30 | dentista"],
    ["a las tres y media dentista", "12-23 15:30 | dentista"], ["en un cuarto de hora salir", "15 min | salir"], ["cada dos semanas basura", "12-23 week2 | basura"],
    ["cinco minutos", "5 min |"], ["tres amigos", null], ["a las tres de la tarde médico", "12-23 15:00 | médico"],
  ],
  fr: [
    ["dans deux heures rappeler", "120 min | rappeler"], ["dans une heure et demie partir", "90 min | partir"], ["une heure et demie", "90 min |"],
    ["à trois heures et demie dentiste", "12-23 15:30 | dentiste"], ["à 3 heures et demie dentiste", "12-23 15:30 | dentiste"],
    ["dans un quart d'heure partir", "15 min | partir"], ["toutes les deux semaines poubelles", "12-23 week2 | poubelles"], ["cinq minutes", "5 min |"],
    ["demain à 9h30 dentiste", "12-24 09:30 | dentiste"], ["trois heures", "180 min |"], ["à trois heures dentiste", "12-23 15:00 | dentiste"],
    ["3 heures dentiste", "12-23 15:00 | dentiste"],
  ],
  id: [
    ["dua jam lagi rapat", "120 min | rapat"], ["sejam lagi rapat", "60 min | rapat"], ["satu setengah jam lagi rapat", "90 min | rapat"],
    ["sepuluh menit lagi teh", "10 min | teh"], ["jam tiga telepon ibu", "12-23 15:00 | telepon ibu"], ["setengah jam lagi teh", "30 min | teh"],
  ],
  it: [
    ["tra due ore richiamare", "120 min | richiamare"], ["tra un'ora e mezza uscire", "90 min | uscire"], ["un'ora e mezza", "90 min |"],
    ["tra un quarto d'ora uscire", "15 min | uscire"], ["alle 3 e mezza dentista", "12-23 15:30 | dentista"], ["ogni due settimane rifiuti", "12-23 week2 | rifiuti"],
    ["cinque minuti", "5 min |"],
  ],
  ja: [
    ["2時間後に折り返し電話", "120 min | 折り返し電話"], ["一時間半後に出発", "90 min | 出発"], ["1時間半", "90 min |"], ["二時間後に会議", "120 min | 会議"], ["3時半に歯医者", "12-23 15:30 | 歯医者"],
    ["三十分後にお茶", "30 min | お茶"], ["2週間ごとにゴミ", "12-23 week2 | ゴミ"], ["3日ごとに水やり", "12-23 day3 | 水やり"], ["一点だけ", null],
  ],
  ko: [
    ["두 시간 뒤에 전화", "120 min | 전화"], ["1시간 반", "90 min |"], ["한 시간 반 뒤에 출발", "90 min | 출발"], ["세 시에 엄마한테 전화", "12-23 15:00 | 엄마한테 전화"], ["세 시 반에 회의", "12-23 15:30 | 회의"],
    ["십 분 뒤에 차", "10 min | 차"], ["열 시에 회의", "12-23 22:00 | 회의"], ["두시간 뒤에 전화", "120 min | 전화"], ["3일마다 물 주기", "12-23 day3 | 물 주기"], ["2주마다 청소", "12-23 week2 | 청소"],
    ["1시간반 뒤에 출발", "90 min | 출발"],
  ],
  nl: [
    ["over twee uur terugbellen", "120 min | terugbellen"], ["over anderhalf uur weg", "90 min | weg"], ["over een kwartier weg", "15 min | weg"],
    ["morgen half 10 tandarts", "12-24 09:30 | tandarts"], ["om half vier koffie", "12-23 15:30 | koffie"], ["over een half uur thee", "30 min | thee"],
    ["elke twee weken afval", "12-23 week2 | afval"], ["twee en een half uur", "150 min |"], ["om drie uur thee", "12-23 15:00 | thee"], ["drie uur", "180 min |"],
  ],
  pl: [
    ["za dwie godziny oddzwonić", "120 min | oddzwonić"], ["za półtorej godziny wyjść", "90 min | wyjść"], ["za kwadrans wyjść", "15 min | wyjść"],
    ["za dwie i pół godziny", "150 min |"], ["co dwa tygodnie śmieci", "12-23 week2 | śmieci"], ["za godzinę spotkanie", "60 min | spotkanie"], ["pięć minut", "5 min |"],
  ],
  "pt-BR": [
    ["em duas horas ligar", "120 min | ligar"], ["daqui a uma hora e meia sair", "90 min | sair"], ["uma hora e meia", "90 min |"],
    ["às 3 e meia dentista", "12-23 15:30 | dentista"], ["a cada duas semanas lixo", "12-23 week2 | lixo"], ["cinco minutos", "5 min |"], ["as três irmãs", null],
  ],
  ru: [
    ["через два часа перезвонить", "120 min | перезвонить"], ["через полтора часа выйти", "90 min | выйти"], ["через полчаса чай", "30 min | чай"],
    ["полчаса чай", "30 min | чай"], ["через четверть часа", "15 min |"], ["через два с половиной часа", "150 min |"], ["каждые две недели мусор", "12-23 week2 | мусор"],
    ["через час встреча", "60 min | встреча"], ["через минуту чай", "1 min | чай"], ["пять минут", "5 min |"], ["в три часа позвонить маме", "12-23 15:00 | позвонить маме"],
  ],
  uk: [
    ["через дві години передзвонити", "120 min | передзвонити"], ["через півтори години вийти", "90 min | вийти"], ["через пів години чай", "30 min | чай"],
    ["через півгодини чай", "30 min | чай"], ["через годину зустріч", "60 min | зустріч"], ["п'ять хвилин", "5 min |"], ["кожні два тижні сміття", "12-23 week2 | сміття"],
  ],
  vi: [
    ["hai giờ nữa gọi lại", "120 min | gọi lại"], ["một tiếng rưỡi nữa đi", "90 min | đi"], ["nửa tiếng nữa uống trà", "30 min | uống trà"],
    ["năm phút nữa uống trà", "5 min | uống trà"], ["3 giờ rưỡi gặp bác sĩ", "12-23 15:30 | gặp bác sĩ"], ["hai tuần nữa họp", "01-06 | họp"],
  ],
  "zh-Hans": [
    ["两个小时后回电话", "120 min | 回电话"], ["3个小时后开会", "180 min | 开会"], ["一个半小时", "90 min |"], ["一个半小时后出发", "90 min | 出发"], ["两个半小时后", "150 min |"], ["半小时后喝茶", "30 min | 喝茶"],
    ["半个小时后喝茶", "30 min | 喝茶"], ["一刻钟后出发", "15 min | 出发"], ["五分钟", "5 min |"], ["三天后打电话", "12-26 | 打电话"], ["每两周倒垃圾", "12-23 week2 | 倒垃圾"],
  ],
  "zh-Hant": [
    ["兩個小時後回電話", "120 min | 回電話"], ["3個小時後開會", "180 min | 開會"], ["一個半小時", "90 min |"], ["半個鐘頭後喝茶", "30 min | 喝茶"], ["五分鐘", "5 min |"],
  ],
};

for (const [lang, lines] of Object.entries(LINES)) {
  test(`${lang}: lengths and hours in words`, () => {
    const wrong = lines.flatMap(([line, want]) => (said(line, lang) === want ? [] : [`${line}\n    want ${want}\n    got  ${said(line, lang)}`]));
    assert.equal(wrong.length, 0, `\n  ${wrong.join("\n  ")}`);
  });
}

test("every number has its word, and each word one number", () => {
  for (const [lang, { numbers }] of Object.entries(LENGTH_WORDS)) {
    if (!numbers) continue;
    const words = numbers.split(" ");
    assert.equal(words.length, COUNTED.length, lang);
    const all = words.flatMap((w) => w.split("|"));
    assert.equal(new Set(all).size, all.length, lang);
    // As a length of so many minutes, by itself or with what says that it is one.
    const minute = { en: "minutes", tr: "dakika", de: "Minuten", es: "minutos", fr: "minutes", id: "menit", it: "minuti", ko: "분", nl: "minuten", pl: "minut", "pt-BR": "minutos", ru: "минут", uk: "хвилин", vi: "phút" }[lang];
    for (const [i, w] of words.entries()) for (const one of w.split("|")) {
      const line = `${one.replace(/_/g, " ")} ${minute}`;
      assert.equal(readWhen(line, NOW, lang)?.from, COUNTED[i] * 60_000, `${lang}: ${line}`);
    }
  }
});
