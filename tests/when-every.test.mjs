// What comes again and not every time (src/core/when.ts): every second Friday, every other day, once a
// week. A line that is read as once where it says so is the worst of its mistakes: nobody hears of it again.

import { test } from "node:test";
import assert from "node:assert/strict";

const { readWhen } = await import("../src/core/when.ts");

// Wednesday, 23 December 2026, 10:05.
const NOW = new Date(2026, 11, 23, 10, 5, 0);

function read(line, lang) {
  const when = readWhen(line, NOW, lang);
  if (!when) return "nothing";
  const { repeat } = when;
  return `${repeat ? `${repeat.every} ${repeat.n}${repeat.on ? ` on ${repeat.on}` : ""}` : "once"}${when.time ? ` ${when.time}` : ""} | ${when.text}`;
}

const FRIDAY = "week 2 on 5 09:00 | bins";
const OTHER = {
  en: ["every other Friday 9am bins", "every second Friday 9am bins", "every two weeks on Friday 9am bins", "once every two weeks on Friday 9am bins"],
  tr: ["iki haftada bir cuma 9'da bins", "her iki haftada bir cuma 9'da bins", "cuma günleri iki haftada bir 9'da bins"],
  de: ["jeden zweiten Freitag 9 Uhr bins", "alle zwei Wochen freitags 9 Uhr bins", "alle zwei Wochen am Freitag 9 Uhr bins"],
  es: ["cada dos viernes a las 9 bins", "un viernes sí y otro no a las 9 bins", "cada dos semanas los viernes a las 9 bins"],
  fr: ["un vendredi sur deux à 9h bins", "tous les deux vendredis à 9h bins", "toutes les deux semaines le vendredi à 9h bins"],
  it: ["un venerdì sì e uno no alle 9 bins", "ogni due venerdì alle 9 bins", "ogni due settimane il venerdì alle 9 bins"],
  "pt-BR": ["sexta sim, sexta não às 9h bins", "a cada duas sextas às 9h bins", "a cada duas semanas na sexta às 9h bins"],
  nl: ["om de week op vrijdag 9 uur bins", "elke tweede vrijdag 9 uur bins", "elke twee weken op vrijdag 9 uur bins"],
  pl: ["co drugi piątek o 9 bins", "co dwa tygodnie w piątek o 9 bins"],
  ru: ["каждую вторую пятницу в 9 bins", "раз в две недели в пятницу в 9 bins", "каждые две недели по пятницам в 9 bins"],
  uk: ["кожної другої п'ятниці о 9 bins", "раз на два тижні в п'ятницю о 9 bins", "кожні два тижні по п'ятницях о 9 bins"],
  ja: ["隔週金曜日 9時 bins", "隔週の金曜 9時に bins", "2週間ごとに金曜日 9時 bins"],
  ko: ["격주 금요일 9시 bins", "2주마다 금요일 9시 bins", "2주에 한 번 금요일 9시 bins"],
  "zh-Hans": ["隔周五9点 bins", "隔周周五9点 bins", "每两周周五9点 bins", "每隔一周的周五9点 bins"],
  "zh-Hant": ["隔週五9點 bins", "隔週週五9點 bins", "每兩週週五9點 bins"],
  id: ["dua minggu sekali hari Jumat jam 9 bins", "setiap dua minggu Jumat jam 9 bins"],
  vi: ["hai tuần một lần vào thứ sáu 9 giờ bins", "mỗi hai tuần thứ sáu 9 giờ bins"],
};

test("every other Friday is every second one, however it is said", () => {
  for (const [lang, lines] of Object.entries(OTHER)) for (const line of lines) assert.equal(read(line, lang), FRIDAY, `${lang}: ${line}`);
});

test("and so are days, weeks and months", () => {
  const all = {
    en: ["every other day run", "every second day run"], tr: ["gün aşırı run", "iki günde bir run"], de: ["jeden zweiten Tag run"], es: ["un día sí y otro no run", "cada dos días run"],
    fr: ["un jour sur deux run"], it: ["a giorni alterni run"], "pt-BR": ["dia sim, dia não run"], nl: ["om de dag run"], pl: ["co drugi dzień run"], ru: ["каждый второй день run"],
    ja: ["隔日 run", "1日おきに run", "2日に1回 run"], ko: ["격일 run", "이틀에 한 번 run"], "zh-Hans": ["隔天 run", "两天一次 run"], "zh-Hant": ["每隔一天 run"], id: ["dua hari sekali run"], vi: ["cách ngày run", "hai ngày một lần run"],
  };
  for (const [lang, lines] of Object.entries(all)) for (const line of lines) assert.equal(read(line, lang), "day 2 | run", `${lang}: ${line}`);
  assert.equal(read("jede zweite Woche Müll", "de"), "week 2 | Müll");
  assert.equal(read("une semaine sur deux poubelles", "fr"), "week 2 | poubelles");
  assert.equal(read("隔月 掃除", "ja"), "month 2 | 掃除");
});

test("once a week is every week", () => {
  const all = {
    en: "once a week call Ada", tr: "haftada bir kez Ada'yı ara", de: "einmal pro Woche Ada anrufen", es: "una vez a la semana llamar a Ada", fr: "une fois par semaine appeler Ada", it: "una volta alla settimana chiamare Ada",
    "pt-BR": "uma vez por semana ligar para Ada", nl: "één keer per week Ada bellen", pl: "raz w tygodniu zadzwonić do Ady", ru: "раз в неделю позвонить Аде", uk: "раз на тиждень подзвонити Аді",
    ja: "週に1回 Adaに電話", ko: "일주일에 한 번 Ada에게 전화", "zh-Hans": "每周一次给Ada打电话", "zh-Hant": "每週一次給Ada打電話", id: "seminggu sekali telepon Ada", vi: "mỗi tuần một lần gọi Ada",
  };
  for (const [lang, line] of Object.entries(all)) assert.match(read(line, lang), /^week 1 \| .*(?:Ad|Ад)/, `${lang}: ${line}`);
  assert.equal(read("take 2 pills once a day", "en"), "day 1 | take 2 pills");
});

test("the short ways to say it, as they are typed", () => {
  const all = {
    tr: ["haftada bir run", "run haftada bir", "haftada bir gün run", "haftada 1 run", "haftada 1 kez run"], en: ["once per week run", "1x a week run", "run one time a week"],
    de: ["1x pro Woche run", "1 mal die Woche run"], es: ["1 vez por semana run"], fr: ["1 fois par semaine run"], it: ["1 volta a settimana run"], "pt-BR": ["1 vez por semana run"],
    nl: ["1x per week run"], pl: ["1 raz w tygodniu run"], ru: ["1 раз в неделю run"], uk: ["1 раз на тиждень run"], ja: ["週に一度 run"], ko: ["일주일에 1번 run", "주에 한 번 run"],
    "zh-Hans": ["一周1次 run"], "zh-Hant": ["一週1次 run"], id: ["sekali seminggu run"], vi: ["một lần mỗi tuần run", "1 tuần 1 lần run"],
  };
  for (const [lang, lines] of Object.entries(all)) for (const line of lines) assert.equal(read(line, lang), "week 1 | run", `${lang}: ${line}`);
  assert.deepEqual(["günde bir run", "ayda bir run", "yılda bir run", "senede bir run"].map((line) => read(line, "tr")), ["day 1 | run", "month 1 | run", "year 1 | run", "year 1 | run"]);
  assert.equal(read("haftada bir cuma 9'da run", "tr"), "week 1 on 5 09:00 | run");
});

test("once in every so many, with nothing of it left over", () => {
  const all = {
    en: ["once every two weeks run", "once in two weeks run", "every couple of weeks run"], de: ["einmal alle zwei Wochen run"], es: ["una vez cada dos semanas run"], fr: ["une fois toutes les deux semaines run"],
    it: ["una volta ogni due settimane run"], "pt-BR": ["uma vez a cada duas semanas run", "de quinze em quinze dias run"], nl: ["om de twee weken run", "eens per twee weken run", "eens in de twee weken run"],
    ru: ["1 раз в две недели run"], ko: ["두 주에 한 번 run"], vi: ["2 tuần 1 lần run"],
  };
  for (const [lang, lines] of Object.entries(all)) for (const line of lines) assert.equal(read(line, lang), "week 2 | run", `${lang}: ${line}`);
  assert.equal(read("세 달에 한 번 치과", "ko"), "month 3 | 치과");
});

test("a glass of water each day keeps its one", () => {
  assert.equal(read("günde bir bardak su iç", "tr"), "day 1 | bir bardak su iç");
  assert.equal(read("günde 1 saat yürü", "tr"), "day 1 | 1 saat yürü");
  assert.equal(read("haftada bir iki kez yüz", "tr"), "week 1 | bir iki kez yüz");
  assert.equal(read("100 günde bir filtreyi değiştir", "tr"), "nothing", "no number it knows, and so no guess");
});

test("a number before it, and it is once in so many", () => {
  assert.equal(read("3日に一回 水やり", "ja"), "day 3 | 水やり");
  assert.equal(read("三天一次 浇花", "zh-Hans"), "day 3 | 浇花");
  assert.equal(read("ba tháng một lần khám răng", "vi"), "month 3 | khám răng");
  assert.equal(read("раз в 3 дня полить цветы", "ru"), "day 3 | полить цветы");
  assert.equal(read("3 günde bir kez çiçekleri sula", "tr"), "day 3 | çiçekleri sula");
  assert.equal(read("3 haftalık rapor", "tr"), "nothing", "that long it is");
  assert.equal(read("Monday 9:00 weekly review", "en"), "week 1 on 1 09:00 | review", "an hour counts nothing");
});

test("每周一 is Monday, 每周一次 is once a week", () => {
  assert.equal(read("每周一 开会", "zh-Hans"), "week 1 on 1 | 开会");
  assert.equal(read("每周一次 开会", "zh-Hans"), "week 1 | 开会");
});

test("the second Friday of a month is another thing, and not taken for every second one", () => {
  for (const [line, lang] of [["every second Friday of the month pay", "en"], ["jeden zweiten Freitag im Monat zahlen", "de"], ["каждую вторую пятницу месяца платить", "ru"]]) assert.doesNotMatch(read(line, lang), /^week 2/, line);
});

test("every word that says how often is known as one, wherever the time stands", () => {
  const marks = (line) => readWhen(line, NOW, "en").said.sort((a, b) => a.from - b.from).map(({ kind, from, to }) => `${kind}: ${line.slice(from, to)}`);
  assert.deepEqual(marks("Monday 9:00 weekly review"), ["repeat: Monday", "time: 9:00", "repeat: weekly"]);
  assert.deepEqual(marks("call Ada weekly 9:00 Monday about the rent"), ["repeat: weekly", "time: 9:00", "repeat: Monday"]);
  assert.deepEqual(marks("every other Friday 9am bins"), ["repeat: every other Friday", "time: 9am"]);
});
