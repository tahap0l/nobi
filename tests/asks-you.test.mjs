// Whether a turn ended with a question to the person (src/core/asks-you.ts): a real one waits, a polite ending is done.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { questionOf } = await import("../src/core/asks-you.ts");
const { ASKS_WORDS } = await import("../src/core/asks-you-words.ts");
const { LANGS } = await import("../src/i18n/core.ts");
const { readAnswer } = await import("../src/core/answer.ts");

/** For every language: a result, the endings that are only polite, and the questions that wait for an answer. */
const SAID = JSON.parse(readFileSync(new URL("./fixtures/asks-you.json", import.meta.url), "utf8"));

test("every language has its words, and is tried", () => {
  assert.deepEqual(Object.keys(ASKS_WORDS).sort(), Object.keys(LANGS).sort());
  assert.deepEqual(Object.keys(SAID).sort(), Object.keys(LANGS).sort());
  for (const [lang, { polite, real }] of Object.entries(SAID)) assert.ok(polite.length >= 20 && real.length >= 20, lang);
});

for (const [lang, { result, polite, real }] of Object.entries(SAID)) {
  test(`${lang}: a result with a polite ending is done`, () => {
    const waits = (line) => [`${result} ${line}`, `${result}\n\n${line}`, `${result}\n\n**${line}**`, line].some((text) => questionOf(text) != null);
    assert.deepEqual(polite.filter(waits), []);
  });

  test(`${lang}: a question waits, and is shown in the agent's words`, () => {
    assert.deepEqual(real.filter((line) => !questionOf(`${result}\n\n${line}`)?.endsWith(line)), []);
    // With a polite word behind it, it still waits.
    assert.deepEqual(real.filter((line) => !questionOf(`${result} ${line} ${polite[0]}`)?.includes(line)), []);
  });
}

const SHAPES = {
  "its choices stand below": ["I see two ways:\n\nWhich approach do you prefer?\n\n- **A**: a queue in Redis\n- **B**: a table in Postgres", "Which approach do you prefer?"],
  "its choices stand above": ["Options:\n1. Redis\n2. Postgres\n\nWhich one should I use?", "Which one should I use?"],
  "a table of choices": ["Which one do you want?\n\n| Name | Cost |\n| --- | --- |\n| A | 1 |", "Which one do you want?"],
  "a recommendation behind the choices": ["Which of these should I do first?\n1. Fix the login\n2. Fix the cache\n\nI'd start with 1.", "Which of these should I do first?"],
  "it ends in its list": ["Done.\n\nDo you want me to:\n1. Add tests\n2. Update the docs\n3. Leave it as is?", "Do you want me to: Add tests / Update the docs / Leave it as is?"],
  "its list has no mark": ["Done.\n\nWould you like me to:\n- add tests\n- update the docs", "Would you like me to: add tests / update the docs"],
  "a reason behind it": ["Should I use Redis or Postgres? I'd take Postgres, as it is there already.", "Should I use Redis or Postgres?"],
  "too much behind it": ["Should I delete it? It has no rows. Nothing reads it. I left it in place.", null],
  "it has its answer": ["Should I have used a lock? No, one writer is enough.", null],
  "it is put to nobody": ["Why did it fail? The cache was stale.", null],
  "a heading over what follows": ["## What changed?\n\n- The parser\n- The tests", null],
  "another part follows": ["Should I also fix the docs?\n\n## Summary\n\nThe parser works.", null],
  "only a heading for questions": ["Done.\n\n## Questions?", null],
  "y/n": ["I'll drop the table now. Proceed? (y/n)", "I'll drop the table now. Proceed?"],
  "let me know": ["Should I commit this? Let me know!", "Should I commit this?"],
  "code behind it": ["Should I run this?\n\n```bash\nrm -rf build\n```", "Should I run this?"],
  "code with a mark in it": ["Fixed.\n\n```js\nconst a = b ? c : d; // really?\n```", null],
  "a fence in a fence": ["Fixed.\n\n````md\n```js\nx\n```\nShould I commit?\n````", null],
  "an operator": ["It now uses the `?` operator and ends with `?`", null],
  "a name with a mark": ["Should I rename `isOk?` to `isOk`?", "Should I rename isOk? to isOk?"],
  "what a dialog says": ['The dialog now says "Are you sure?"', null],
  "what a dialog should say": ['Should the dialog say "Are you sure?" or "Delete?"?', 'Should the dialog say "Are you sure?" or "Delete?"?'],
  "an address": ["See https://example.com/search?q=1&x=2", null],
  "an address in a question": ["Have you read https://example.com/docs?", "Have you read https://example.com/docs?"],
  "a table's question": ["| Question | Answer |\n| --- | --- |\n| Should it lock? | yes? |", null],
  "a quoted line": ["You wrote:\n\n> Should I also update the tests?", null],
  "boxes to tick": ["Still open:\n\n- [ ] Should the API return 404?", null],
  "checks to make": ["Things to check:\n\n- Does the login work?\n- Is the cache warm?", null],
  "questions in a list": ["Before I start, a few questions:\n\n1. Which database do you use?\n2. Should old sessions be dropped?", "Which database do you use? Should old sessions be dropped?"],
  "a last word behind the list": ["A few questions:\n\n1. Which database do you use?\n2. Is it production?\n\nOnce I have your answers I'll start.", "Which database do you use? Is it production?"],
  "questions in a row": ["I can start now. Is this for production? And do you want tests?", "Is this for production? And do you want tests?"],
  "in bold, with a picture": ["Done. **Want me to commit?** \u{1F680}", "Want me to commit?"],
  "an aside": ["I fixed it (was it a typo?).", null],
  "two marks": ["Really delete it?!", "Really delete it?!"],
  "too short to stand alone": ["I can add a test for it. Want me to?", "I can add a test for it. Want me to?"],
  "lines broken at eighty": ["I could also update the tests so that they cover the new\nbehaviour. Should I do that as well, or leave them\nfor later?", "Should I do that as well, or leave them for later?"],
  "a shortened word": ["Done. Should I use e.g. a Redis cache here?", "Should I use e.g. a Redis cache here?"],
  "a shortened word before a capital": ["Fertig. Soll ich z. B. Redis nehmen?", "Soll ich z. B. Redis nehmen?"],
  "a file and a version": ["Done. Should I delete src/main.old.ts and tag 2.1?", "Should I delete src/main.old.ts and tag 2.1?"],
  "polite, and then the steps": ["All done. Anything else?\n\nNext steps:\n- deploy\n- tag", null],
  "full width": ["Done。Should I commit？", "Should I commit？"],
  "Greek": ["Τα τεστ περνούν. Να ενημερώσω και την τεκμηρίωση;", "Να ενημερώσω και την τεκμηρίωση;"],
  "Greek with its own mark": ["Έτοιμο. Να το κάνω commit\u037E", "Να το κάνω commit\u037E"],
  "a semicolon that is none": ["let x = 1;", null],
  "Arabic": ["تم إصلاح الاختبار. هل أحدّث الوثائق أيضًا؟", "هل أحدّث الوثائق أيضًا؟"],
  "Armenian, inside the word": ["Պատրաստ է։ Թարմացնե՞մ նաև թեստերը։", "Թարմացնե՞մ նաև թեստերը։"],
  "a mark and nothing else": ["?", null],
  "told, not asked": ["Let me know which one you want.", null],
  "nothing": ["", null],
};

for (const [name, [text, want]] of Object.entries(SHAPES)) test(`shape: ${name}`, () => assert.equal(questionOf(text), want));

test("a question is one line, and no longer than shown", () => {
  const long = questionOf(`Should I ${"really ".repeat(80)}do it?`);
  assert.ok(long.length <= 281 && long.endsWith("really\u2026"), long);
  assert.doesNotMatch(questionOf("Should I\ndo it?"), /\n/);
});

test("an answer carries its question, unless its end was cut off", () => {
  assert.equal(readAnswer({ text: "Done. Shall I also update the tests?" }).asks, "Shall I also update the tests?");
  assert.ok(!("asks" in readAnswer({ text: "Done. Anything else?" })));
  assert.ok(!("asks" in readAnswer({ text: "Done. Shall I also update the tests?", cut: true })));
});

test("an answer made to be slow is not", () => {
  questionOf("Shall I?");
  const nasty = ["a. ", "? ", "a? ", '"', "`", "\u00AB", "https://", "(", "\n", "1. ", "- a?\n", "und was ", "gì ", "what ", "何か", "x", "\uFF1F", "; α"];
  for (const one of nasty) {
    const text = `${one.repeat(16_000 / one.length)}?`;
    const started = performance.now();
    questionOf(text);
    assert.ok(performance.now() - started < 200, one);
  }
});
