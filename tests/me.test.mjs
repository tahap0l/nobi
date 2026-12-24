// What the user says of themselves (src/core/me-words.ts, wish.ts), in all 17 languages: their name, their
// birthday, and "my mail", which is a program with a name of its own.

import { test } from "node:test";
import assert from "node:assert/strict";

const { thingOf, understand } = await import("../src/core/wish.ts");
const { ME_WORDS } = await import("../src/core/me-words.ts");
const { kName, oneTitle } = await import("../src/i18n/talk.ts");

const NOW = new Date(2026, 11, 24, 10, 0);
const first = (line, lang) => {
  const [wish] = understand(line, NOW, lang);
  return wish.do === "me" ? `${wish.what} ${wish.value}` : wish.do;
};

const SAYS = {
  en: ["Call me Taha", "My name is Ada Lovelace.", "my birthday is 5 May", "I was born on May 5, 1990"],
  tr: ["Bana Taha de", "adım Ada Lovelace", "doğum günüm 5 Mayıs", "5 Mayıs 1990 doğumluyum"],
  de: ["Nenn mich Taha", "Ich heiße Ada Lovelace", "Mein Geburtstag ist der 5. Mai", "Ich habe am 5. Mai Geburtstag"],
  es: ["Llámame Taha", "Me llamo Ada Lovelace", "Mi cumpleaños es el 5 de mayo", "Nací el 5 de mayo de 1990"],
  fr: ["Appelle-moi Taha", "Je m'appelle Ada Lovelace", "Mon anniversaire est le 5 mai", "Je suis née le 5 mai 1990"],
  it: ["Chiamami Taha", "Mi chiamo Ada Lovelace", "Il mio compleanno è il 5 maggio", "Sono nata il 5 maggio 1990"],
  "pt-BR": ["Me chama de Taha", "Meu nome é Ada Lovelace", "Meu aniversário é dia 5 de maio", "Nasci em 5 de maio de 1990"],
  nl: ["Noem me Taha", "Ik heet Ada Lovelace", "Mijn verjaardag is op 5 mei", "Ik ben geboren op 5 mei 1990"],
  pl: ["Mów mi Taha", "Mam na imię Ada", "Moje urodziny są 5 maja", "Urodziłam się 5 maja 1990"],
  ru: ["Зови меня Таха", "Меня зовут Ада", "Мой день рождения 5 мая", "Я родилась 5 мая 1990 года"],
  uk: ["Називай мене Таха", "Мене звати Ада", "Мій день народження 5 травня", "Я народилася 5 травня 1990 року"],
  vi: ["Gọi tôi là Taha", "Tên tôi là Ada", "Sinh nhật của tôi là ngày 5 tháng 5", "Tôi sinh ngày 5 tháng 5"],
  id: ["Panggil aku Taha", "Nama saya Ada Lovelace", "Ulang tahunku tanggal 5 Mei", "Saya lahir tanggal 5 Mei 1990"],
  ja: ["タハって呼んで", "私の名前はエイダです", "誕生日は5月5日です", "私の誕生日は5月5日"],
  ko: ["타하라고 불러 줘", "내 이름은 에이다야", "내 생일은 5월 5일", "제 생일은 5월 5일입니다"],
  "zh-Hans": ["叫我小塔", "我的名字是艾达", "我的生日是5月5日", "我生日是1990年5月5日"],
  "zh-Hant": ["叫我小塔", "我的名字是艾達", "我的生日是5月5日", "我生日是1990年5月5日"],
};

for (const [lang, [call, name, birthday, born]] of Object.entries(SAYS)) {
  test(`${lang}: a name and a birthday are what they are`, () => {
    for (const line of [call, name]) assert.match(first(line, lang), /^name /, line);
    for (const line of [birthday, born]) assert.equal(first(line, lang), "birthday 05-05", line);
  });
}

test("every language has its words", () => {
  assert.deepEqual(Object.keys(ME_WORDS).sort(), Object.keys(SAYS).sort());
  for (const [lang, words] of Object.entries(ME_WORDS)) {
    for (const what of ["name", "maybe", "birthday"]) for (const shape of words[what].split("|").filter(Boolean)) assert.equal(shape.split("…").length, 2, `${lang}: ${shape}`);
    for (const all of words.things.split("; ")) for (const word of all.split("|")) assert.equal(thingOf(word, lang), all.split("|")[0], `${lang}: ${word}`);
  }
});

test("a call, a wish and a question are no name", () => {
  for (const line of ["call me back", "call me at 5", "call me in 20 minutes", "call me tomorrow", "call me a taxi", "call mum", "what is my name", "my birthday is a good day for a party"]) assert.doesNotMatch(first(line, "en"), /^(name|birthday) /, line);
  for (const line of ["bana doğruyu de", "bana 5'te hatırlat", "adını söyle", "doğum günüm ne zaman", "bana bir şey de"]) assert.doesNotMatch(first(line, "tr"), /^(name|birthday) /, line);
  for (const line of ["Ruf mich später an", "Wie heiße ich?", "mein Geburtstag war schön"]) assert.doesNotMatch(first(line, "de"), /^(name|birthday) /, line);
});

test("one's mail is the mail, however it is said", () => {
  const of = (lang, ...names) => names.map((name) => thingOf(name, lang));
  assert.deepEqual(of("tr", "mail", "mailimi", "maillerimi", "postamı", "tarayıcıyı", "takvimimi", "spotify"), ["mail", "mail", "mail", "mail", "tarayıcı", "takvim", null]);
  assert.deepEqual(of("en", "mail", "emails", "browser", "the jar"), ["mail", "mail", "browser", null]);
  assert.deepEqual(of("ru", "почту", "браузер", "телеграм"), ["почта", "браузер", null]);
});

test("one title behind a name is enough", () => {
  // The texts bring さん and 님 along, and so does "アキラさんと呼んで".
  for (const [text, want] of [
    ["アキラさんさん、おはようございます", "アキラさん、おはようございます"], ["ゆいちゃんさん", "ゆいちゃん"], ["健くんさん", "健くん"], ["田中様さん", "田中様"], ["アキラさん", "アキラさん"],
    ["지훈님님, 좋은 아침이에요", "지훈님, 좋은 아침이에요"], ["지훈씨님", "지훈씨"], ["지훈님", "지훈님"],
  ]) assert.equal(oneTitle(text), want);
  for (const key of ["k.me.name", "k.do.name", "k.nudge.morning", "k.nudge.birthdayOf"]) assert.match(kName(key, "Ada"), /Ada/, key);
});
