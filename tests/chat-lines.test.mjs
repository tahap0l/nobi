// What the mascot has to say in small talk (src/i18n/chat/<lang>.json): every file keeps to what a line may be, and
// whatever it says, it never says what isn't so.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const { checkChat } = await import("../src/core/chat-check.ts");
const { Chat } = await import("../src/core/chat.ts");
const { learnWords, wordsIn } = await import("../src/core/chat-words.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { LANGS } = await import("../src/i18n/core.ts");

const FOLDER = new URL("../src/i18n/chat/", import.meta.url);
const files = readdirSync(FOLDER).map((name) => name.replace(".json", ""));
const lines = Object.fromEntries(files.map((lang) => [lang, JSON.parse(readFileSync(new URL(`${lang}.json`, FOLDER), "utf8"))]));

test("every language has its own lines, and its own words for what is said to it", () => {
  assert.deepEqual([...files].sort(), Object.keys(LANGS).sort());
  assert.deepEqual(readdirSync(new URL("../src/i18n/hears/", import.meta.url)).map((name) => name.replace(".json", "")).sort(), Object.keys(LANGS).sort());
});

for (const lang of files) {
  test(`${lang}: the lines keep to the rules, and every character has some of its own`, () => {
    const { wrong, missing } = checkChat(lines[lang], lang);
    assert.deepEqual(wrong, []);
    assert.deepEqual(missing, []);
  });
}

const EMPTY = { works: [], done: [], waits: null, decided: null, longMs: null, longText: "", waitsText: "", song: null, timer: null, next: null, hasDay: false, sky: null, degrees: "", hats: 0 };
/** Numbers that look like chance and are the same every time. */
function dice(seed) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 2 ** 32;
  };
}
const MOODS = ["shaken", "sulky", "sleepy", "tired", "fond", "lonely", "bored", "playful", "curious", "content", "calm"];

for (const lang of files) {
  test(`${lang}: whatever is said to whomever, at whatever hour, the answer is whole and says only what is so`, async () => {
    await learnWords(lang);
    const words = wordsIn(lang);
    const rnd = dice(lang.length * 7919);
    const of = (all) => all[Math.floor(rnd() * all.length)];
    const intents = Object.keys(words).filter((name) => typeof words[name] === "string" && !["beside", "not", "mine", "crisis", "crisisAlone", "crisisTyped", "crisisUnlike", "figure"].includes(name));
    for (let i = 0; i < 4_000; i++) {
      const theme = of(Object.keys(MASCOT_THEMES));
      const facts = { ...EMPTY };
      if (rnd() < 0.3) facts.works = ["shop-web", "nobi", "docs"].slice(0, 1 + Math.floor(rnd() * 3));
      if (rnd() < 0.3) facts.done = [{ name: "shop-web", failed: rnd() < 0.3 }, { name: "docs", failed: false }].slice(0, 1 + Math.floor(rnd() * 2));
      if (rnd() < 0.2) Object.assign(facts, { waits: { name: "api", ms: 4 * 60_000 }, waitsText: "4 min" });
      if (rnd() < 0.2) Object.assign(facts, { longMs: 8e6, longText: "2 h 10 min" });
      if (rnd() < 0.2) facts.song = "Night Watch";
      if (rnd() < 0.2) facts.timer = { text: rnd() < 0.5 ? "tea" : "", left: "3:20" };
      if (rnd() < 0.2) facts.next = { what: "Dentist", when: "15:00" };
      if (rnd() < 0.3) Object.assign(facts, { sky: of(["rain", "snow", "hot", "cold", "clear"]), degrees: "33°" });
      if (rnd() < 0.2) facts.hats = 1 + Math.floor(rnd() * 5);
      if (rnd() < 0.2) facts.decided = { allowed: 12, denied: 2 };
      const around = {
        lang, lines: lines[lang], theme, at: new Date(2026, 11, 26, Math.floor(rnd() * 24), 10), mood: of(MOODS), did: rnd() < 0.3 ? of(["stretch", "yawn", "trick", "nothing it knows"]) : null, felt: rnd() < 0.2 ? of(["thrown", "stroked"]) : null,
        name: rnd() < 0.4 ? "Ada" : "", clock: "12:30", day: "26 December", facts, asks: rnd() < 0.5, listed: (names, more) => names.join(", ") + (more > 0 ? ` +${more}` : ""),
      };
      const chat = new Chat({ said: [], met: "" }, () => {}, rnd);
      for (let turn = 0; turn < 3; turn++) {
        const line = of(words[of(intents)].split("|")).replace(/[~…]/g, "");
        const reply = chat.answer(line, around);
        const where = `${theme}, “${line}” → ${JSON.stringify(reply.parts)}`;
        assert.ok(reply.parts.length && reply.parts.every((part) => part.trim()), where);
        assert.doesNotMatch(reply.parts.join(" "), /[{}]|\b(?:undefined|null|NaN)\b/, where);
      }
    }
  });
}

test("who is sad gets no question, in any language and from anybody", () => {
  const wrong = [];
  for (const [lang, all] of Object.entries(lines)) {
    for (const [who, pools] of Object.entries(all)) {
      for (const [key, some] of Object.entries(pools)) {
        if (/^(?:sad|more|lonely)(?:@|$)/.test(key)) for (const line of some) if (/[?？¿]/.test(line)) wrong.push(`${lang} ${who} ${key}: ${line}`);
      }
    }
    for (const line of all.crisis) if (/[?？]|\d{3}/.test(line)) wrong.push(`${lang} crisis: ${line}`);
  }
  assert.deepEqual(wrong, []);
});
