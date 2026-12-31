// Which lines the mascot answers out of its own mind (src/talk/muse.ts), and so which go to somebody else at all.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LANGS, getLang, setLang } from "../src/i18n/core.ts";
import { hear } from "../src/core/chat.ts";
import { learnWords, wordsIn } from "../src/core/chat-words.ts";
import { isItsOwn } from "../src/talk/muse.ts";

const phrases = (lang, what) => JSON.parse(readFileSync(new URL(`../src/i18n/hears/${lang}.json`, import.meta.url), "utf8"))[what].split("|").filter((phrase) => phrase && !/[…~]/.test(phrase));
const begins = getLang();

test("nothing goes to anybody before it is known what is said in this language", async () => {
  await setLang("uk");
  assert.equal(wordsIn(getLang()), undefined);
  for (const line of ["як справи", "how are you", "мені дуже погано"]) assert.equal(isItsOwn(line, false, ["Nobi"]), false, line);
  await setLang(begins);
});

test("who is sad, ill, lonely, angry or in danger is answered on this computer, in every language", async () => {
  for (const lang of Object.keys(LANGS)) {
    await learnWords(lang);
    await setLang(lang);
    for (const what of ["sad", "lonely", "ill", "crisis", "crisisAlone", "bad"]) {
      for (const line of phrases(lang, what)) {
        const it = isItsOwn(line, true, ["Nobi"]);
        // "Tired" and "bored" say how somebody is, and are no bad news.
        if (it && what === "bad") assert.ok(["tired", "bored", "late", "busy"].includes(hear(line, lang, [])?.what), `${lang}: ${line} is ${hear(line, lang, [])?.what}`);
        else assert.equal(it, false, `${lang}, ${what}: ${line}`);
      }
    }
  }
  await setLang(begins);
});

test("small talk it answers for itself; what is asked of somebody who knows things it doesn't", async () => {
  for (const [lang, own, others] of [
    ["en", ["how are you", "tell me a joke", "who are you", "I got a new dog, her name is Hazel"], ["what is the capital of Peru?", "write an email to my boss", "hello", "bye", "flip a coin", "you idiot"]],
    ["tr", ["nasılsın", "bana bir şaka yap", "canım sıkılıyor", "yeni bir köpek aldım, adı Fındık"], ["Peru'nun başkenti neresi?", "patronuma bir e-posta yaz", "merhaba", "görüşürüz", "yazı tura", "salak"]],
  ]) {
    await learnWords(lang);
    await setLang(lang);
    for (const line of own) assert.equal(isItsOwn(line, false, ["Nobi"]), true, line);
    for (const line of others) assert.equal(isItsOwn(line, false, ["Nobi"]), false, line);
    assert.equal(isItsOwn(`${own[0]}\n${own[1]}`, false, ["Nobi"]), false, "a text of several lines is no small talk");
  }
  // "Yes" goes on with what was said last, and only where that was out of its own mind.
  assert.deepEqual([isItsOwn("evet", true, ["Nobi"]), isItsOwn("evet", false, ["Nobi"])], [true, false]);
  await setLang(begins);
});
