// The one thing that today is for (src/core/one.ts, one-said.ts, src/talk/one.ts): said, asked for and ticked by word in
// all 17 languages, it is the agenda's star and no list of its own, and the folded island and the bubble keep it in sight.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { fire } from "./fake-dom.mjs";

globalThis.location ??= { search: "" };
window.addEventListener ??= () => {};
const { Agenda, addDays, dayKey } = await import("../src/core/agenda.ts");
const { readsNotes } = await import("../src/core/aloud.ts");
const { makeOne, theOne } = await import("../src/core/one.ts");
const { oneIn } = await import("../src/core/one-said.ts");
const { ONE_WORDS } = await import("../src/core/one-words.ts");
const { State } = await import("../src/core/state.ts");
const { understand } = await import("../src/core/wish.ts");
const { LANGS, setLang } = await import("../src/i18n/core.ts");
const { notMeant } = await import("../src/talk/misread.ts");
const { forgetOne, one, oneRow } = await import("../src/talk/one.ts");
const { calmLine } = await import("../src/ui/dock.ts");

const NOW = new Date();
const TODAY = dayKey(NOW);
const settle = () => new Promise((done) => setTimeout(done, 5));
const note = (id, text, more = {}) => ({ id, text, date: TODAY, time: null, done: false, ...more });
const find = (id) => Agenda.all().find((it) => it.id === id);

beforeEach(async () => {
  setLang("en");
  forgetOne();
  for (const it of [...Agenda.all()]) await Agenda.remove(it.id);
});

// ── What is said ─────────────────────────────────────────────────────────────

const OFFER = {
  en: "finish the offer", tr: "teklifi bitirmek", de: "das Angebot fertig machen", es: "terminar la oferta", fr: "finir l'offre", it: "finire l'offerta", "pt-BR": "terminar a proposta",
  nl: "de offerte afmaken", pl: "skończyć ofertę", ru: "закончить предложение", uk: "закінчити пропозицію", vi: "hoàn thành báo giá", id: "menyelesaikan penawaran",
  ja: "見積もりを仕上げる", ko: "견적서 마무리하기", "zh-Hans": "写完报价单", "zh-Hant": "寫完報價單",
};
for (const lang of Object.keys(LANGS)) {
  test(`${lang}: said, asked for and done`, () => {
    const { give, ask, done } = ONE_WORDS[lang];
    const is = (line) => understand(line, NOW, lang)[0];
    for (const shape of give.split("|")) {
      const [before, after] = shape.split("…");
      const grows = /^\p{L}/u.test(after);
      if (grows && !OFFER[lang].endsWith(after)) continue;
      const line = before + (grows ? OFFER[lang] : OFFER[lang] + after);
      assert.deepEqual(is(line), { do: "one", said: { is: "set", text: OFFER[lang], time: null } }, line);
    }
    for (const line of ask.split("|")) for (const typed of [line, `${line}?`, line[0].toLocaleUpperCase(lang) + line.slice(1)]) assert.deepEqual(is(typed), { do: "one", said: { is: "asked" } }, typed);
    for (const line of done.split("|")) assert.deepEqual(is(line), { do: "one", said: { is: "done" } }, line);
  });
}

test("as people type it, and what is something else", () => {
  const of = (line, lang) => { const [wish] = understand(line, NOW, lang); return wish.do === "one" ? wish.said.text ?? wish.said.is : wish.do; };
  for (const [line, lang, means] of [
    ["Bugünün işi: teklifi bitirmek", "tr", "teklifi bitirmek"], ["bugünün işi teklifi bitirmek", "tr", "teklifi bitirmek"], ["bugünün tek işi teklif", "tr", "teklif"],
    ["bugün tek işim: sunum", "tr", "sunum"], ["bugünün işi :  sunum.", "tr", "sunum"], ["Today: finish the offer", "tr", "finish the offer"], ["главное сегодня — отправить письмо", "ru", "отправить письмо"],
    ["今天：写报告", "zh-Hans", "写报告"], ["Aujourd’hui : finir l'offre", "fr", "finir l'offre"], ["today’s one thing is the offer", "en", "the offer"],
  ]) assert.equal(of(line, lang), means, line);
  for (const [line, lang, means] of [
    ["bugünün işi çok", "tr", "ask"], ["bugünün işi zor", "tr", "ask"], ["bugün ne var", "tr", "day"], ["what's on today", "en", "day"], ["today: what's the weather?", "en", "weather"],
    ["bugün markete gideceğim", "tr", "note"], ["today: call mum in 20 minutes", "en", "timer"],
  ]) assert.equal(of(line, lang), means, line);
  // It has the hour it was said with; another day is a note of that day.
  const at = oneIn("today: the talk at 23:55", new Date(2026, 11, 29, 9), "en");
  assert.deepEqual(at, { is: "set", text: "the talk", time: "23:55" });
  assert.equal(oneIn("today: the talk on Friday", new Date(2026, 11, 29, 9), "en"), null);
});

// ── It is the agenda's star ──────────────────────────────────────────────────

test("it takes the star from what had it, stands once, and goes back as it was", async () => {
  await Agenda.put(note("a", "review the PR", { star: true }));
  await Agenda.put(note("b", "Finish the offer"));
  const { note: its, back } = await makeOne("finish the offer", null);
  assert.deepEqual([its.id, find("a").star ?? false, theOne().id, Agenda.on(TODAY).length], ["b", false, "b", 2], "what stands there already isn't written down twice");
  await back();
  assert.deepEqual([find("a").star, find("b").star ?? false], [true, false]);
  const other = await makeOne("call the bank", null);
  assert.deepEqual([theOne().text, Agenda.on(TODAY).length], ["call the bank", 3]);
  await other.back();
  assert.deepEqual([theOne().id, Agenda.on(TODAY).length], ["a", 2]);
});

test("yesterday's and tomorrow's star is not today's", async () => {
  await Agenda.put(note("a", "old", { star: true, date: addDays(TODAY, -1) }));
  await Agenda.put(note("b", "next", { star: true, date: addDays(TODAY, 1) }));
  await Agenda.put(note("c", "over", { star: true, done: true }));
  assert.equal(theOne(), undefined);
});

// ── In the bubble ────────────────────────────────────────────────────────────

const box = (el) => el.byTag("button").find((it) => it.getAttribute("role") === "checkbox");

test("said, it stands there with a cross; asked for, it can be ticked", async () => {
  const said = await one({ is: "set", text: "finish the offer", time: null });
  assert.equal(said.textContent, "Finish the offer");
  fire(said.byTag("button").find((it) => it !== box(said)), "click");
  await settle();
  assert.deepEqual([said.textContent, Agenda.on(TODAY).length], ["Taken back.", 0]);

  await one({ is: "set", text: "finish the offer", time: "23:55" });
  const asked = await one({ is: "asked" });
  assert.deepEqual([asked.textContent, box(asked).getAttribute("aria-checked")], ["23:55 Finish the offer", "false"]);
  fire(box(asked), "click");
  await settle();
  assert.deepEqual([box(asked).getAttribute("aria-checked"), theOne()], ["true", undefined]);
  // Ticked, it is still the answer; and asked for with nothing there, the day is.
  assert.equal(box(await one({ is: "asked" })).getAttribute("aria-checked"), "true");
  for (const it of [...Agenda.all()]) await Agenda.remove(it.id);
  await Agenda.put(note("a", "gym"));
  assert.match((await one({ is: "asked" })).textContent, /Today.*gym/);
});

test("only what was done can have been got wrong", () => {
  const under = (said) => notMeant({ do: "one", said }, "today: x", document.createElement("div"), () => [], () => {});
  assert.deepEqual([under({ is: "asked" }), !!under({ is: "set", text: "x", time: null }), !!under({ is: "done" })], [null, true, true]);
});

test("that it is done ticks it", async () => {
  await one({ is: "set", text: "finish the offer", time: null });
  assert.equal(box(await one({ is: "done" })).getAttribute("aria-checked"), "true");
  assert.equal(Agenda.on(TODAY)[0].done, true);
});

test("over the tiles it stands until the bubble opens again after the tick", async () => {
  assert.equal(oneRow(), null);
  await makeOne("finish the offer", null);
  const row = oneRow();
  assert.equal(row.textContent, "Finish the offer");
  fire(box(row), "click");
  await settle();
  assert.equal(box(oneRow()).getAttribute("aria-checked"), "true");
  forgetOne();
  assert.equal(oneRow(), null);
});

test("a voice that reads it out has read something of the user's own", () => {
  assert.deepEqual([{ do: "one", said: { is: "asked" } }, { do: "day", date: null }, { do: "one", said: { is: "set", text: "x", time: null } }].map(readsNotes), [true, true, false]);
});

// ── On the folded island ─────────────────────────────────────────────────────

test("the folded island says it where nothing else was asked for, and nowhere else in its stead", async () => {
  State.mode = "compact";
  const was = State.settings.islandIdle;
  const line = calmLine(() => {});
  try {
    for (const idle of ["edge", "turns", "next", "time", "date"]) {
      State.settings.islandIdle = idle;
      assert.ok(!line().includes("★"), idle);
    }
    await makeOne("finish the offer and send it to the two of them before noon", null);
    State.settings.islandIdle = "edge";
    assert.match(line(), /^★ Finish the offer and send it…$/, "one short line");
    State.settings.islandIdle = "time";
    assert.ok(!line().includes("★"));
    State.settings.islandIdle = "turns";
    const real = Date.now;
    const seen = new Set();
    for (let i = 0; i < 6; i++) { Date.now = () => real() + i * 5_000; seen.add(line()); }
    Date.now = real;
    assert.ok([...seen].some((it) => it.startsWith("★")) && seen.size > 1, "it has its turn");
  } finally {
    State.settings.islandIdle = was;
    State.mode = "hidden";
  }
});
