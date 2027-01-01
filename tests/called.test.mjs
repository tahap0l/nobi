// A name of its own for the mascot (src/core/called.ts): how it is given and taken back in all 17 languages, what is no
// name, and how its lines say it.

import assert from "node:assert/strict";
import { test } from "node:test";

const { asCalled, asName, LONGEST_NAME } = await import("../src/core/called.ts");
const { CALLED_WORDS } = await import("../src/core/called-words.ts");
const { Chat, hear } = await import("../src/core/chat.ts");
const { NO_FACTS } = await import("../src/core/chat-facts.ts");
const { linesOf } = await import("../src/core/chat-lines.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { atOnce } = await import("../src/core/aloud.ts");
const { understand } = await import("../src/core/wish.ts");
const { LANGS } = await import("../src/i18n/core.ts");

const NOW = new Date(2026, 11, 29, 15, 0);
const first = (line, lang) => {
  const [wish] = understand(line, NOW, lang);
  return wish.do === "called" ? wish.name : `(${wish.do})`;
};
/** A name as it is given there. */
const NAME = { ja: "ポチ", ko: "보리", "zh-Hans": "小豆", "zh-Hant": "小豆", ru: "Боня", uk: "Боня" };

for (const lang of Object.keys(LANGS)) {
  test(`${lang}: whatever way it is given a name, and whatever way that is taken back`, () => {
    const name = NAME[lang] ?? "Boncuk";
    for (const phrase of CALLED_WORDS[lang].give.split("|")) assert.equal(first(phrase.replace("…", name), lang), name, phrase);
    for (const phrase of CALLED_WORDS[lang].drop.split("|")) assert.equal(first(phrase, lang), "", phrase);
    for (const phrase of CALLED_WORDS[lang].give.split("|")) for (const word of CALLED_WORDS[lang].not.split("|").slice(0, 6)) assert.match(first(phrase.replace("…", word), lang), /^\(/, `${phrase} ${word}`);
  });
}

test("as people type it", () => {
  for (const [line, lang, name] of [
    ["Adın Boncuk olsun", "tr", "Boncuk"], ["sana Pamuk diyeceğim", "tr", "Pamuk"], ["adın pamuk olsun!", "tr", "pamuk"], ["bundan sonra sana “Kara Boncuk” diyeceğim", "tr", "Kara Boncuk"], ["adın Nobi olsun", "tr", ""], ["your name is Boncuk", "tr", "Boncuk"],
    ["Your name is Boncuk.", "en", "Boncuk"], ["can i call you Pamuk?", "en", "Pamuk"], ["I'll call you Mr Beans", "en", "Mr Beans"], ["from now on you're nobi", "en", ""],
  ]) assert.equal(first(line, lang), name, line);
});

test("a question, a promise to ring, praise and somebody's own name are none of it", () => {
  for (const [line, lang] of [
    ["adın ne", "tr"], ["senin adın ne?", "tr"], ["adın çok güzel", "tr"], ["sana bir şey diyeceğim", "tr"], ["sana ne diyeyim", "tr"], ["sana yarın diyeceğim", "tr"], ["bana Ada de", "tr"], ["adım Ada", "tr"],
    ["what is your name", "en"], ["your name is funny", "en"], ["i'll call you later", "en"], ["i'll call you at five", "en"], ["i'll call you tomorrow", "en"], ["call me Ada", "en"], ["my name is Ada", "en"], ["your name is on the list", "en"],
    ["wie heißt du", "de"], ["ich nenne dich nicht so", "de"], ["¿cómo te llamas?", "es"], ["te llamo luego", "es"], ["comment tu t'appelles", "fr"], ["je t'appelle demain", "fr"], ["come ti chiami", "it"], ["ti chiamo dopo", "it"], ["君の名前は何", "ja"], ["네 이름은 뭐야", "ko"], ["你叫什么", "zh-Hans"], ["你叫什麼", "zh-Hant"],
  ]) assert.match(first(line, lang), /^\(/, line);
});

test("what is kept is a word or two, and its own name is none", () => {
  for (const [said, name] of [[" Kara\n Boncuk ", "Kara Boncuk"], ["NOBI", ""], ["<b>Pamuk", "bPamuk"], ["“Pamuk”", "Pamuk"], ["", ""]]) assert.equal(asName(said), name, said);
  assert.equal(asName("ü".repeat(60)).length, LONGEST_NAME);
  assert.equal(atOnce({ do: "called", name: "Boncuk" }), false, "nothing heard wrongly changes a setting");
});

test("its lines say it as one says a name there", () => {
  for (const [lang, line, name, said] of [
    ["tr", "Nobi'yim. Nöbetteyim.", "Boncuk", "Boncuk'um. Nöbetteyim."], ["tr", "Nobi'yim.", "Ada", "Ada'yım."], ["tr", "Nobi'yim.", "Şeker", "Şeker'im."], ["tr", "Nobi'den, Nobi'ye", "Pamuk", "Pamuk'tan, Pamuk'a"], ["tr", "Ben Nobi.", "Kara Boncuk", "Ben Kara Boncuk."],
    ["ko", "Nobi야. 난 Nobi.", "봄", "봄이야. 난 봄."], ["ko", "Nobi라고 해.", "보리", "보리라고 해."], ["ja", "名前は Nobi だよ。", "ポチ", "名前はポチだよ。"], ["ja", "名前は Nobi だよ。", "Pochi", "名前は Pochi だよ。"],
    ["en", "I'm Nobi.", "Boncuk", "I'm Boncuk."], ["en", "I'm Nobi.", "", "I'm Nobi."],
  ]) assert.equal(asCalled(line, name, lang), said);
});

test("it introduces itself with it, and no line of any mascot in any language says Nobi then", async () => {
  for (const lang of Object.keys(LANGS)) {
    const lines = await linesOf(lang);
    const around = (theme, called) => ({
      lang, lines, theme, called, at: NOW, mood: "calm", did: null, felt: null, name: "", clock: "15:00", day: "Tuesday", asks: false, listed: (names) => names.join(),
      facts: { ...NO_FACTS, longMs: null, longText: "", waitsText: "", song: null, timer: null, next: null, hasDay: false, sky: null, degrees: "", hats: 0 },
    });
    for (const theme of Object.keys(MASCOT_THEMES)) {
      const chat = new Chat();
      for (let i = 0; i < 6; i++) for (const pool of ["who", "intro"]) assert.doesNotMatch(chat.line(pool, around(theme, NAME[lang] ?? "Boncuk")), /Nobi/, `${lang} ${theme}`);
    }
    const said = new Chat().named("Boncuk", around("owl", "Boncuk"));
    assert.match(said.parts[0], /Boncuk/);
    assert.match(new Chat().named("", around("owl", "")).parts[0], /\S/);
  }
});

test("called by its name it is there", () => {
  const names = ["Boncuk", "Nobi", "Owl"];
  assert.deepEqual(hear("boncuk!", "en", names), { what: "there", sure: true });
  assert.equal(hear("good night boncuk", "en", names)?.what, "night");
  assert.equal(hear("owl", "en", names), null, "that may be a search");
});
