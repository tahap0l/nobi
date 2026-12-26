// A time that can't be (src/core/never.ts with the words of src/core/never-words.ts): "tomorrow at 10:75", "25:00",
// "saat 25'te", "31 February". It is no note without a time: it is asked for again, with its words named so that they
// can be typed anew, and nothing is lost of the line. And beside it what there is, or is no time at all.

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { orderIn } = await import("../src/core/aloud.ts");
const { neverIn } = await import("../src/core/never.ts");
const { HOUR_WORDS } = await import("../src/core/never-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);

/** [The line, the words in it that are no time of day]. */
const TIME = {
  en: [["meeting tomorrow at 10:75", "10:75"], ["tomorrow 25:00 meeting", "25:00"], ["remind me at 24:30 to call", "24:30"], ["at 25 o'clock call mum", "25 o'clock"], ["dentist tomorrow 9:60", "9:60"], ["25:00 meeting", "25:00"]],
  tr: [
    ["Yarın saat 10:75 toplantı", "10:75"], ["yarın 25:00 toplantı", "25:00"], ["saat 25'te annemi ara", "saat 25'te"], ["yarın 24:30'da uçuş", "24:30"], ["cuma 12:60 dişçi", "12:60"], ["25:00 toplantı", "25:00"],
    ["bana yarın 10:75'te toplantıyı hatırlat", "10:75"], ["yarın saat 26'da toplantı", "saat 26'da"],
  ],
  de: [["morgen um 10:75 Besprechung", "10:75"], ["morgen 25:00 Zahnarzt", "25:00"], ["um 25 Uhr Mama anrufen", "25 Uhr"]],
  es: [["mañana a las 10:75 reunión", "10:75"], ["mañana 25:00 dentista", "25:00"], ["a las 25 llamar a mamá", "a las 25"]],
  fr: [["demain à 10:75 réunion", "10:75"], ["demain 25:00 dentiste", "25:00"], ["à 25h appeler maman", "à 25h"], ["à 25 heures appeler maman", "à 25 heures"]],
  id: [["besok jam 10:75 rapat", "10:75"], ["besok 25:00 dokter gigi", "25:00"], ["jam 25 telepon ibu", "jam 25"]],
  it: [["domani alle 10:75 riunione", "10:75"], ["domani 25:00 dentista", "25:00"], ["alle ore 25 chiamare la mamma", "alle ore 25"]],
  ja: [["明日10:75に会議", "10:75"], ["明日25時に会議", "25時"], ["明日25:00 歯医者", "25:00"]],
  ko: [["내일 10:75에 회의", "10:75"], ["내일 25시에 회의", "25시"], ["내일 25:00 치과", "25:00"]],
  nl: [["morgen om 10:75 vergadering", "10:75"], ["morgen 25:00 tandarts", "25:00"], ["om 25 uur mama bellen", "om 25 uur"]],
  pl: [["jutro o 10:75 spotkanie", "10:75"], ["jutro 25:00 dentysta", "25:00"], ["o godzinie 25 zadzwonić do mamy", "o godzinie 25"]],
  "pt-BR": [["amanhã às 10:75 reunião", "10:75"], ["amanhã 25:00 dentista", "25:00"], ["às 25h ligar para a mãe", "às 25h"]],
  ru: [["завтра в 10:75 встреча", "10:75"], ["завтра 25:00 стоматолог", "25:00"], ["в 25 часов позвонить маме", "в 25 часов"]],
  uk: [["завтра о 10:75 зустріч", "10:75"], ["завтра 25:00 стоматолог", "25:00"], ["о 25 годині подзвонити мамі", "о 25 годині"]],
  vi: [["ngày mai lúc 10:75 họp", "10:75"], ["ngày mai 25:00 nha sĩ", "25:00"], ["lúc 25 giờ gọi mẹ", "lúc 25 giờ"]],
  "zh-Hans": [["明天10:75开会", "10:75"], ["明天25点开会", "25点"], ["明天25:00看牙医", "25:00"]],
  "zh-Hant": [["明天10:75開會", "10:75"], ["明天25點開會", "25點"], ["明天25:00看牙醫", "25:00"]],
};

/** [The line, the words in it that are no day]. */
const DAY = {
  en: [["dentist on 31 February", "31 February"], ["February 30 dentist", "February 30"], ["meeting on 31 April at 10", "31 April"], ["2027-02-31 dentist", "2027-02-31"], ["31/02/2027 dentist", "31/02/2027"], ["dentist 29 February 2027", "29 February 2027"]],
  tr: [["31 Şubat toplantı", "31 Şubat"], ["30 Şubat'ta dişçi", "30 Şubat'ta"], ["31 Nisan saat 10'da toplantı", "31 Nisan"], ["31.02 toplantı", "31.02"], ["31.02.2027 toplantı", "31.02.2027"], ["31 Haziran'da tatil", "31 Haziran'da"]],
  de: [["31. Februar Zahnarzt", "31. Februar"], ["am 31. April Besprechung", "31. April"], ["31.02. Zahnarzt", "31.02."]],
  es: [["31 de febrero dentista", "31 de febrero"]],
  fr: [["le 31 février dentiste", "31 février"]],
  id: [["31 Februari dokter gigi", "31 Februari"]],
  it: [["31 febbraio dentista", "31 febbraio"]],
  ja: [["2月31日に歯医者", "2月31日"]],
  ko: [["2월 31일 치과", "2월 31일"]],
  nl: [["31 februari tandarts", "31 februari"]],
  pl: [["31 lutego dentysta", "31 lutego"]],
  "pt-BR": [["31 de fevereiro dentista", "31 de fevereiro"]],
  ru: [["31 февраля стоматолог", "31 февраля"]],
  uk: [["31 лютого стоматолог", "31 лютого"]],
  vi: [["ngày 31 tháng 2 nha sĩ", "31 tháng 2"]],
  "zh-Hans": [["2月31日看牙医", "2月31日"]],
  "zh-Hant": [["2月31日看牙醫", "2月31日"]],
};

/** A time there is, or no time at all: [the line, what it is first]. */
const FINE = {
  en: [
    ["tomorrow at 10:45 meeting", "note"], ["tomorrow 24:00 deadline", "note"], ["buy the 1:75 scale model tomorrow", "note"], ["read Matthew 25:40 tomorrow", "note"], ["what is 10:75 in decimal", "ask"],
    ["is 25:00 a valid time?", "ask"], ["note: gate code 25:99", "note"], ["retire at 30", "ask"], ["dentist 29 February", "note"], ["40 sets of cards", "ask"], ["25/12/2027 dinner", "note"], ["in 25 hours call", "timer"],
  ],
  tr: [
    ["yarın 10:45 toplantı", "note"], ["yarın 24:00 teslim", "note"], ["1 saat 25 dakika sonra ara", "timer"], ["1:75 ölçekli model al", "ask"], ["Matta 25:40'ı oku yarın", "note"], ["27 Aralık'ta toplantı", "note"],
    ["29 Şubat toplantı", "note"], ["28 Şubat toplantı", "note"], ["31.02 TL ödedim", "ask"], ["not: kapı kodu 25:99", "note"], ["25:00 geçerli bir saat mi", "ask"],
  ],
  de: [["25 Uhren kaufen", "ask"], ["in 25 Stunden anrufen", "timer"], ["morgen um 10:45 Besprechung", "note"]],
  es: [["a las 25 semanas ecografía", "ask"], ["mañana a las 10:45 reunión", "note"]],
  fr: [["dans 25 heures appeler", "timer"], ["demain à 10h45 réunion", "note"]],
  id: [["25 jam lagi telepon", "timer"], ["besok jam 10.45 rapat", "note"]],
  it: [["tra 25 ore chiamare", "timer"], ["domani alle 10:45 riunione", "note"]],
  ja: [["25時間後に電話", "timer"], ["明日10:45に会議", "note"]],
  ko: [["25시간 후에 전화", "timer"], ["내일 10:45에 회의", "note"]],
  nl: [["over 25 uur bellen", "timer"], ["morgen om 10:45 vergadering", "note"]],
  pl: [["za 25 godzin zadzwonić", "timer"], ["jutro o 10:45 spotkanie", "note"]],
  "pt-BR": [["em 25 horas ligar", "timer"], ["amanhã às 10:45 reunião", "note"]],
  ru: [["через 25 часов позвонить", "timer"], ["завтра в 10:45 встреча", "note"]],
  uk: [["через 25 годин подзвонити", "timer"], ["завтра о 10:45 зустріч", "note"]],
  vi: [["25 giờ nữa gọi mẹ", "timer"], ["ngày mai lúc 10:45 họp", "note"]],
  "zh-Hans": [["25小时后打电话", "timer"], ["明天10:45开会", "note"]],
  "zh-Hant": [["25小時後打電話", "timer"], ["明天10:45開會", "note"]],
};

for (const lang of Object.keys(LANGS)) {
  for (const [of, lines] of [["time", TIME[lang]], ["day", DAY[lang]]]) {
    test(`${lang}: a ${of} that there is none of is asked for again, and the line is kept`, () => {
      for (const [line, said] of lines) {
        const ways = understand(line, NOW, lang);
        assert.deepEqual(ways[0], { do: "when", of, said }, line);
        // It can be found in the line as it was typed, and the whole line can still be kept as it is.
        assert.ok(line.includes(said), line);
        assert.deepEqual(ways.slice(1), [{ do: "ask", text: line }, { do: "note", text: line, when: null }, { do: "search", text: line }], line);
        // Said out loud nothing comes of it by itself.
        assert.equal(plainWish(line, NOW, lang), null, line);
        assert.equal(orderIn(line, NOW, lang), null, line);
      }
    });
  }
  test(`${lang}: a time that there is, and what is no time at all, stay as they are`, () => {
    assert.deepEqual(FINE[lang].map(([line]) => [line, understand(line, NOW, lang)[0].do]), FINE[lang]);
    for (const [line] of FINE[lang]) assert.ok(!understand(line, NOW, lang).some((w) => w.do === "when"), line);
  });
}

test("the brief's lines", () => {
  assert.deepEqual(understand("Yarın saat 10:75 toplantı", NOW, "tr")[0], { do: "when", of: "time", said: "10:75" });
  assert.deepEqual(understand("yarın 25:00 toplantı", NOW, "tr")[0], { do: "when", of: "time", said: "25:00" });
  assert.deepEqual(understand("31 Şubat toplantı", NOW, "tr")[0], { do: "when", of: "day", said: "31 Şubat" });
});

test("the 29th of February is the next there is; with a year that has none, there is none", () => {
  const [note] = understand("29 Şubat toplantı", NOW, "tr");
  assert.deepEqual([note.do, note.text, note.when.date], ["note", "toplantı", "2028-02-29"]);
  assert.equal(understand("29.02 toplantı", NOW, "tr")[0].when.date, "2028-02-29");
  assert.deepEqual(neverIn("29 Şubat 2027 toplantı", NOW, "tr"), { of: "day", said: "29 Şubat 2027" });
  assert.equal(neverIn("29 Şubat 2028 toplantı", NOW, "tr"), null);
});

test("a time that is taken back for one that there is counts as that", () => {
  const [note] = understand("yarın 10:75 değil 10:45 toplantı", NOW, "tr");
  assert.deepEqual([note.do, note.text, note.when.date, note.when.time], ["note", "toplantı", "2026-12-27", "10:45"]);
});

test("English is typed in every language, with an hour that there is none of", () => {
  for (const lang of Object.keys(LANGS)) assert.deepEqual(understand("tomorrow at 25 o'clock dentist", NOW, lang)[0], { do: "when", of: "time", said: "25 o'clock" }, lang);
});

test("every language has its words for an hour, each once, with the place of its number", () => {
  for (const lang of Object.keys(LANGS)) {
    const all = HOUR_WORDS[lang].split("|");
    assert.equal(new Set(all).size, all.length, lang);
    assert.ok(all.every((x) => x.trim() === x && x.split("#").length === 2 && x.replace("#", "").trim()), lang);
  }
});
