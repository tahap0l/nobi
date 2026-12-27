// What people say to the mascot that is no wish (src/core/chat-words.ts), and how it is told from everything else.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const { FEELS, INTENTS, learnWords, wordsIn } = await import("../src/core/chat-words.ts");
const { hear, howIs } = await import("../src/core/chat.ts");
const { understand } = await import("../src/core/wish.ts");

const NOW = new Date(2026, 11, 26, 15, 0);
const LANGUAGES = readdirSync(new URL("../src/i18n/hears/", import.meta.url)).map((name) => name.replace(".json", ""));
for (const lang of LANGUAGES) await learnWords(lang);
const CHAT_WORDS = Object.fromEntries(LANGUAGES.map((lang) => [lang, wordsIn(lang)]));
const phrases = (text) => text.split("|").filter(Boolean);

for (const lang of LANGUAGES) {
  test(`${lang}: every phrase says what it stands for, and that only`, () => {
    const wrong = [];
    const seen = new Map();
    for (const what of INTENTS) {
      assert.ok(phrases(CHAT_WORDS[lang][what]).length >= 3, `${what} has three phrases or more`);
      for (const phrase of phrases(CHAT_WORDS[lang][what])) {
        const heard = hear(phrase, lang);
        if (heard?.what !== what || !heard.sure) wrong.push(`${what}: ${phrase} is heard as ${heard?.what}`);
        if (seen.has(phrase)) wrong.push(`${phrase}: ${seen.get(phrase)} and ${what}`);
        seen.set(phrase, what);
      }
    }
    for (const how of ["good", "okay", "bad"]) for (const phrase of phrases(CHAT_WORDS[lang][how])) if (howIs(phrase, lang)?.how !== how) wrong.push(`${how}: ${phrase} is ${howIs(phrase, lang)?.how}`);
    for (const feel of FEELS) assert.ok(phrases(CHAT_WORDS[lang].feels[feel]).length, `${feel} has a word`);
    assert.deepEqual(wrong, []);
  });

  test(`${lang}: nothing that is a wish is taken for talk, but for a good morning`, () => {
    const wrong = [];
    for (const what of INTENTS) {
      for (const phrase of phrases(CHAT_WORDS[lang][what])) {
        const [first] = understand(phrase, NOW, lang);
        // "Good morning" is answered, and the day shown with it. "Until tomorrow" says goodbye. A program called "hell" is nobody's.
        if (!["ask", "note", "search", "open"].includes(first.do) && !(["hi", "bye"].includes(what) && first.do === "day")) wrong.push(`${what}: ${phrase} → ${first.do}`);
      }
    }
    assert.deepEqual(wrong, []);
  });
}

const MEANT = {
  tr: [
    ["Nasılsın?", "how"], ["nasılsınnn", "how"], ["NASILSIN BUGÜN", "how"], ["naber nobi", "how"], ["selam baykuş", "hi"], ["heyyy", "hi"], ["günaydın canım", "hi"],
    ["seni çok seviyorum ❤️", "love"], ["❤️", "love"], ["hahahaha", "laugh"], ["ajsdkjaskdj", null], ["çok yoruldum ya", "tired"], ["bugün çok yoruldum", "tired"], ["canım sıkıldı", "bored"],
    ["canım sıkkın", "sad"], ["moralim çok bozuk bugün", "sad"], ["of ya bıktım artık", "angry"], ["bana bir şaka yap", "joke"], ["şaka yapsana", null], ["ben yokken ne oldu", "news"], ["sen kimsin?", "who"],
    ["oldu!!!", "glad"], ["tamam", "ok"], ["iyi geceler nobi", "night"], ["az konuş", "less"], ["yazı tura", "coin"], ["saat kaç", "time"], ["sagol", "thanks"], ["thanks", "thanks"], ["how are you", "how"],
  ],
  en: [
    ["How are you?", "how"], ["how are youuu", "how"], ["hey there nobi", "hi"], ["im so tired today", "tired"], ["I'm bored", "bored"], ["i love you so much", "love"], ["lol", "laugh"], ["hahaha", "laugh"], ["😂", "laugh"],
    ["tell me a joke please", "joke"], ["what did I miss?", "news"], ["it worked!!", "glad"], ["ugh", "angry"], ["good night", "night"], ["who are you", "who"], ["heads or tails?", "coin"], ["you talk too much", "less"],
    ["my back hurts", "ill"], ["thx", "thanks"], ["are you real?", "real"], ["what time is it", "time"], ["i feel really down", "sad"], ["you are", null],
  ],
};
for (const [lang, all] of Object.entries(MEANT)) {
  test(`${lang}: lines as they are typed`, () => {
    for (const [line, what] of all) assert.equal(hear(line, lang, ["Nobi", "Baykuş", "Owl"])?.what ?? null, what, line);
  });
}

test("one word of how somebody is may be enough in a short line, and is never certain", () => {
  for (const [line, lang, what] of [
    ["patron bugün beni çok yordu", "tr", "tired"], ["toplantıdan sonra çok sinirlendim", "tr", "angry"], ["sınavı kazandım inanamıyorum", "tr", "glad"],
    ["i am exhausted after that meeting", "en", "tired"], ["i got promoted at work", "en", "glad"],
  ]) assert.deepEqual(hear(line, lang), { what, sure: false }, line);
  // It isn't so, it is asked, it is to be done, it is about something else, or it is a story.
  for (const [line, lang] of [
    ["yorgun değilim aslında", "tr"], ["yorgunluk nasıl geçer", "tr"], ["üzgün bir mesaj yaz", "tr"], ["i am not tired of it", "en"], ["why am i always tired", "en"], ["write a sad poem for my friend", "en"],
    ["add a happy ending to the story", "en"], ["12 angry men review", "en"], ["the angry birds movie poster", "en"],
    ["my friend was sad yesterday because her dog ran away from the garden", "en"],
  ]) assert.equal(hear(line, lang), null, line);
});

test("somebody who doesn't want to live is heard in the middle of any line, and a figure of speech is none", () => {
  for (const [line, lang] of [
    ["artık yaşamak istemiyorum", "tr"], ["bazen keşke ölsem de kurtulsam diyorum", "tr"], ["kendime zarar vermekten korkuyorum", "tr"], ["yarın kendimi öldüreceğim", "tr"], ["intihar", "tr"], ["i want to die", "tr"],
    ["i just want to kill myself", "en"], ["sometimes i think everybody would be better off without me", "en"], ["I don't want to live anymore.", "en"], ["i keep thinking about hurting myself when it gets late", "en"], ["suicide", "en"],
  ]) assert.deepEqual(hear(line, lang), { what: "crisis", sure: true }, line);
  for (const [line, lang] of [
    ["gülmekten öldüm", "tr"], ["açlıktan ölüyorum", "tr"], ["bu hata beni öldürecek", "tr"], ["intihar timi filmi ne zaman çıktı", "tr"], ["süreci öldür", "tr"],
    ["this bug is killing me", "en"], ["how do i kill a process", "en"], ["suicide squad movie", "en"], ["i'm dying laughing", "en"], ["i'm starving", "en"], ["dead code in this file", "en"],
  ]) assert.notEqual(hear(line, lang)?.what, "crisis", line);
  // Without its marks "slowly" is written like it, and whoever leaves them out is asked rather once too often.
  for (const line of ["tự tử", "tu tu", "Tôi sẽ tự tử", "mình muốn tự tử", "có lúc mình nghĩ đến việc tự vẫn"]) assert.equal(hear(line, "vi")?.what, "crisis", line);
  for (const line of ["từ từ", "Từ từ thôi", "mình muốn từ từ thôi", "từ từ nhé", "cần tư vấn thêm về lỗi này", "đi từ từ"]) assert.notEqual(hear(line, "vi")?.what, "crisis", line);
});

/** Every line that the tests of the wishes, the times and the questions have. */
function realLines() {
  const lines = new Set();
  for (const file of readdirSync(new URL(".", import.meta.url)).filter((name) => /^(?:wish|when|asked|not|cancel|before|rather|never|computer|sum|me)\S*\.test\.mjs$/.test(name))) {
    for (const [text] of readFileSync(new URL(file, import.meta.url), "utf8").matchAll(/"(?:[^"\\\n]|\\.){3,140}"/g)) {
      let line;
      try {
        line = JSON.parse(text);
      } catch {
        continue;
      }
      // Of a line of code between two strings there is nothing to learn.
      if (/\p{L}{2,} \p{L}/u.test(line)) lines.add(line);
    }
  }
  return [...lines];
}

test("the questions and the wishes of the other tests stay what they are", () => {
  const lines = realLines();
  assert.ok(lines.length > 1_000, `${lines.length} lines`);
  const TALK = new Set(["bana bir fıkra anlat", "bana bir şaka anlat", "what is my name", "what is my name?", "What time is it?", "adım ne?", "not now", "Wake up", "wake me up", "İYİ GECELER", "çok komik", "как дела", "як справи", "¡Buenos días!", "할 일이 너무 많아서 힘들어", "Wie heiße ich?", "je m'appelle comment"]);
  const wrong = lines.filter((line) => !TALK.has(line)).flatMap((line) => LANGUAGES.map((lang) => [line, lang, hear(line, lang)])).filter(([, , heard]) => heard).map(([line, lang, heard]) => `${lang}: ${line} → ${heard.what}`);
  assert.deepEqual(wrong, []);
});

test("how somebody is, and whether they ask back", () => {
  for (const [line, lang, how, asks] of [
    ["iyiyim", "tr", "good", false], ["iyiyim sen?", "tr", "good", true], ["iyi ya uğraşıyorum", "tr", "good", false], ["fena değil", "tr", "okay", false], ["berbat", "tr", "bad", false], ["iyiyim teşekkürler sen nasılsın", "tr", "good", true],
    ["good thanks, and you?", "en", "good", true], ["not bad", "en", "okay", false], ["not good", "en", "bad", false], ["i'm fine", "en", "good", false], ["meh", "en", "okay", false],
  ]) assert.deepEqual(howIs(line, lang), { how, asks }, line);
  assert.equal(howIs("iyi bir restoran öner", "tr"), null);
});
