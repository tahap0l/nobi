// "Don't disturb me for 10 minutes" is a wish to the mascot itself: quiet for so long (`quiet` in
// src/core/wish-words.ts). And what is not to be done to me, "don't call me in 10 minutes", "10 dk sonra beni arama",
// is said to whoever reads it and no reminder for oneself (`NOT_ME` in src/core/not-words.ts): no timer and no note comes
// of it, whoever is there to ask. "Don't call Sam at 5" is one, as it always was.

import { test } from "node:test";
import assert from "node:assert/strict";

const { plainWish, understand } = await import("../src/core/wish.ts");
const { orderIn } = await import("../src/core/aloud.ts");
const { NOT_ME } = await import("../src/core/not-words.ts");
const { WISH_WORDS } = await import("../src/core/wish-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");
const PHRASES = (await import("../src/core/own-phrases.json", { with: { type: "json" } })).default;

/** Saturday, 26 December 2026, half past three. */
const NOW = new Date(2026, 11, 26, 15, 30);

/** [The line, for how many minutes it is quiet]. */
const QUIET = {
  en: [
    ["don't disturb me for 10 minutes", 10], ["do not disturb for an hour", 60], ["be quiet for 30 minutes", 30], ["don't disturb me in 10 minutes", 10], ["quiet for 2 hours", 120],
    ["leave me alone for 20 minutes", 20], ["10 minutes do not disturb", 10], ["Do not disturb me for half an hour.", 30],
  ],
  tr: [
    ["10 dakika sonra beni rahatsız etme", 10], ["beni 10 dakika rahatsız etme", 10], ["10 dakika rahatsız etme", 10], ["1 saat sessiz ol", 60], ["yarım saat sus", 30],
    ["10 dakika boyunca beni rahatsız etme", 10], ["beni 1 saat boyunca rahatsız etme", 60], ["Beni 20 dk rahatsız etme!", 20],
  ],
  de: [["stör mich 10 Minuten nicht", 10], ["10 Minuten nicht stören", 10], ["nicht stören für eine Stunde", 60], ["eine halbe Stunde lang nicht stören", 30]],
  es: [["no me molestes durante 10 minutos", 10], ["no molestar durante una hora", 60], ["no me molestes en 10 minutos", 10]],
  fr: [["ne me dérange pas pendant 10 minutes", 10], ["ne pas déranger pendant une heure", 60]],
  id: [["jangan ganggu aku selama 10 menit", 10], ["jangan ganggu selama satu jam", 60]],
  it: [["non disturbarmi per 10 minuti", 10], ["non disturbare per un'ora", 60]],
  ja: [["10分間邪魔しないで", 10], ["1時間静かにして", 60], ["30分邪魔しないで", 30]],
  ko: [["10분 동안 방해하지 마", 10], ["1시간 동안 조용히 해", 60]],
  nl: [["stoor me 10 minuten niet", 10], ["een uur niet storen", 60]],
  pl: [["nie przeszkadzaj mi przez 10 minut", 10], ["nie przeszkadzać przez godzinę", 60]],
  "pt-BR": [["não me incomode por 10 minutos", 10], ["não perturbe por uma hora", 60]],
  ru: [["не беспокой меня 10 минут", 10], ["не беспокоить час", 60]],
  uk: [["не турбуй мене 10 хвилин", 10], ["не турбувати годину", 60]],
  vi: [["đừng làm phiền tôi trong 10 phút", 10], ["đừng làm phiền trong một tiếng", 60]],
  "zh-Hans": [["10分钟内别打扰我", 10], ["一小时内不要打扰我", 60], ["10分钟别打扰我", 10]],
  "zh-Hant": [["10分鐘內別打擾我", 10], ["一小時內不要打擾我", 60]],
};

/** Not to be done to me, at a time: asked about, and neither a timer nor a note with that time. */
const TO_ME = {
  en: ["don't call me in 10 minutes", "do not text me tomorrow at 9", "stop bothering me at 5", "don't bother me at 5", "never ping us at 3 at night", "do not disturb at 5"],
  tr: ["10 dk sonra beni arama", "beni yarın 9'da arama", "yarın 9'da beni bekleme", "5'te beni alma", "5 dk sonra aramayın beni"],
  de: ["ruf mich in 10 Minuten nicht an", "schreib mir morgen um 9 nicht", "um 5 bitte nicht stören"],
  es: ["no me llames en 10 minutos", "no me escribas mañana a las 9"],
  fr: ["ne m'appelle pas dans 10 minutes", "ne m'écris pas demain à 9h"],
  id: ["jangan telepon aku 10 menit lagi", "jangan hubungi saya besok jam 9"],
  it: ["non chiamarmi tra 10 minuti", "non mi scrivere domani alle 9"],
  ja: ["明日9時に話しかけないで", "5分後に連絡しないで"],
  ko: ["10분 후에 나한테 전화하지 마", "내일 9시에 날 기다리지 마"],
  nl: ["bel me over 10 minuten niet", "schrijf me morgen om 9 uur niet"],
  pl: ["nie dzwoń do mnie za 10 minut", "nie pisz do mnie jutro o 9"],
  "pt-BR": ["não me ligue em 10 minutos", "não me escreva amanhã às 9"],
  ru: ["не звони мне через 10 минут", "не пиши мне завтра в 9"],
  uk: ["не дзвони мені через 10 хвилин", "не пиши мені завтра о 9"],
  vi: ["đừng gọi tôi sau 10 phút", "đừng nhắn tôi ngày mai lúc 9 giờ"],
  "zh-Hans": ["10分钟后别给我打电话", "明天9点不要找我"],
  "zh-Hant": ["10分鐘後別給我打電話", "明天9點不要找我"],
};

/** A reminder for oneself, or something that is wanted: [the line, what it is first]. */
const OWN = {
  en: [
    ["don't call Sam at 5", "note"], ["remind me not to eat at 5", "note"], ["wake me at 7", "note"], ["call me at 5", "note"], ["don't let me forget the keys at 5", "note"], ["don't be late tomorrow at 9", "note"],
    ["remind me in 10 minutes to call back", "timer"], ["tell me in 5 minutes", "timer"],
  ],
  tr: [["yarın 9'da Ayşe'yi arama", "note"], ["beni 5'te uyandır", "note"], ["5'te beni ara", "note"], ["5'te şeker yeme", "note"], ["yarın 9'da geç kalma", "note"], ["10 dk sonra hatırlatma", "timer"], ["bana 10 dakika sonra çayı hatırlat", "timer"]],
  de: [["ruf mich um 5 an", "note"], ["erinnere mich morgen um 8, nicht zu rauchen", "note"], ["morgen um 9 nicht verschlafen", "note"]],
  es: [["llámame a las 5", "note"], ["recuérdame no fumar a las 8", "note"], ["no llegues tarde mañana a las 9", "note"]],
  fr: [["appelle-moi à 17h", "note"], ["rappelle-moi de ne pas fumer à 20h", "note"], ["ne sois pas en retard demain à 9h", "note"]],
  id: [["ingatkan aku jam 8 malam jangan merokok", "note"], ["besok jam 9 jangan terlambat", "note"]],
  it: [["ricordami di non fumare alle 20", "note"], ["non fare tardi domani alle 9", "note"]],
  ja: [["明日9時に遅れないで", "note"], ["5時に食べないようにリマインドして", "note"]],
  ko: [["내일 9시에 늦지 마", "note"], ["5시에 야식 먹지 말기 알려 줘", "note"]],
  nl: [["herinner me morgen om 8 uur niet te roken", "note"], ["kom morgen om 9 uur niet te laat", "note"]],
  pl: [["przypomnij mi o 20, żeby nie palić", "note"], ["nie spóźnij się jutro o 9", "note"]],
  "pt-BR": [["me lembre de não fumar às 20h", "note"], ["não se atrase amanhã às 9", "note"]],
  ru: [["напомни не курить в 20", "note"], ["не опоздай завтра в 9", "note"]],
  uk: [["нагадай не курити о 20", "note"], ["не запізнись завтра о 9", "note"]],
  vi: [["nhắc tôi lúc 20 giờ đừng hút thuốc", "note"], ["ngày mai lúc 9 giờ đừng đến muộn", "note"]],
  "zh-Hans": [["晚上8点提醒我不要抽烟", "note"], ["明天9点别迟到", "note"]],
  "zh-Hant": [["晚上8點提醒我不要抽菸", "note"], ["明天9點別遲到", "note"]],
};

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: not to be disturbed for so long is quiet for so long, typed or said`, () => {
    for (const [line, minutes] of QUIET[lang]) {
      const [first] = understand(line, NOW, lang);
      assert.deepEqual([first.do, first.what, first.ms], ["own", "quiet", minutes * 60_000], line);
      assert.deepEqual(plainWish(line, NOW, lang), first, line);
      assert.ok(!understand(line, NOW, lang).some((w) => w.do === "timer"), line);
    }
  });
  test(`${lang}: what is not to be done to me makes neither a timer nor a note with its time`, () => {
    for (const line of TO_ME[lang]) {
      assert.deepEqual(understand(line, NOW, lang), [{ do: "ask", text: line }, { do: "note", text: line, when: null }, { do: "search", text: line }], line);
      assert.equal(plainWish(line, NOW, lang), null, line);
      assert.equal(orderIn(line, NOW, lang), null, line);
    }
  });
  test(`${lang}: a reminder for oneself, and what is wanted, stays one`, () => {
    assert.deepEqual(OWN[lang].map(([line]) => [line, understand(line, NOW, lang)[0].do]), OWN[lang]);
  });
}

test("the brief's line", () => {
  assert.deepEqual(understand("10 dakika sonra beni rahatsız etme", NOW, "tr")[0], { do: "own", what: "quiet", said: "10 dakika sonra beni rahatsız etme", ms: 600_000 });
  assert.ok(!understand("10 dakika sonra beni rahatsız etme", NOW, "tr").some((w) => w.do === "timer"));
});

test("it is quiet for a day at most, and without a length as it always was", () => {
  assert.equal(understand("be quiet for 3 days", NOW, "en")[0].ms, 24 * 3_600_000);
  for (const lang of Object.keys(LANGS)) {
    // A word that is another deed's too ("Silencio" turns the sound off) stays that one.
    const firsts = PHRASES[lang].quiet.map((phrase) => [phrase, understand(phrase, NOW, lang)[0]]);
    for (const [phrase, first] of firsts) assert.ok(first.do === "deed" || (first.do === "own" && first.what === "quiet" && first.said === phrase && !("ms" in first)), `${lang}: ${phrase}`);
    assert.ok(firsts.filter(([, first]) => first.do === "own").length >= 2, lang);
  }
});

test("what forbids a timer or a note leaves none to be pressed beside the question", () => {
  for (const [line, lang] of [["don't set a timer for 5 minutes", "en"], ["5 dk sayaç kurma", "tr"], ["don't remind me at 5 to call", "en"], ["beni 7'de uyandırma", "tr"], ["stell keinen Timer für 5 Minuten", "de"]]) {
    assert.deepEqual(understand(line, NOW, lang), [{ do: "ask", text: line }, { do: "note", text: line, when: null }, { do: "search", text: line }], line);
  }
});

test("English is typed in every language, with its don't as well", () => {
  for (const lang of Object.keys(LANGS)) {
    assert.deepEqual(understand("don't call me in 10 minutes", NOW, lang).map((w) => w.do), ["ask", "note", "search"], lang);
    assert.deepEqual([understand("be quiet for 10 minutes", NOW, lang)[0].what, understand("be quiet for 10 minutes", NOW, lang)[0].ms], ["quiet", 600_000], lang);
  }
});

test("every language has its words for being quiet a while, and none of them looks behind", () => {
  for (const lang of Object.keys(LANGS)) {
    const all = WISH_WORDS[lang].quiet.split("|");
    assert.equal(new Set(all).size, all.length, lang);
    assert.ok(all.every((x) => x.split("…").length === 2), lang);
    assert.ok(!NOT_ME[lang] || !/\(\?<[=!]/.test(NOT_ME[lang].source), lang);
  }
  // Japanese has no word for "me" there: its verbs say it.
  assert.deepEqual(Object.keys(LANGS).filter((lang) => !NOT_ME[lang]), ["ja"]);
});
