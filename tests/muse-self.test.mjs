// What the mascot becomes (src/core/muse-self.ts): counted from what did happen, slowly, and never without a reason;
// and a diary in which nothing stands that wasn't so.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  born, dayName, dayNumber, isBecame, likedFor, lookBack, metAt, nightFor, PARTS, partOf, readNight, rowsOf, ROWS, stepsFor, wakesAs, wishesFor,
} from "../src/core/muse-self.ts";
import { WISHES } from "../src/core/muse.ts";

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const NOBODY = { read: 0, unread: 0 };

test("days count on, over a month and a year and an hour that is left out", () => {
  assert.equal(dayNumber(at(28, 0, 5)) - dayNumber(at(27, 23, 55)), 1);
  assert.equal(dayNumber(new Date(2027, 0, 1).getTime()) - dayNumber(at(31, 12)), 1);
  assert.equal(dayName(at(27, 3)), 20261227);
});

test("a day in rows: what lasted, what happened, in its order", () => {
  const rows = rowsOf({
    trace: [["back", at(27, 9)], ["stroke", at(27, 14, 30)], ["stroke", at(27, 14, 50)], ["long", at(27, 12)], ["poke", at(27, 15)], ["danger", at(27, 15)], ["seat", at(27, 20)]],
    aims: [{ aim: "company", from: at(27, 9), until: at(27, 10, 20) }, { aim: "play", from: at(27, 14), until: at(27, 14, 6) }, { aim: "rest", from: at(27, 20), until: at(27, 20, 40) }],
  });
  assert.deepEqual(rows, [["morning", "company", 80], ["morning", "came", 1], ["noon", "finished", 1], ["afternoon", "stroked", 2], ["evening", "rest", 40], ["evening", "window", 1]]);
  for (const [part, what] of rows) assert.ok(PARTS.includes(part) && ROWS.includes(what));
  assert.equal(partOf(2), "night");
  assert.deepEqual(rowsOf({ trace: [], aims: [] }), []);
});

test("the busiest day is no more than nine rows", () => {
  const whats = ["stroke", "left", "throw", "nap", "seat", "trick", "hat", "finished", "hours", "back"];
  const rows = rowsOf({ trace: whats.flatMap((what) => [3, 9, 12, 16, 21].map((hour) => [what, at(27, hour)])), aims: [] });
  assert.equal(rows.length, 9);
  assert.ok(rows.some(([, what]) => what === "window"), "what somebody would tell of the day is kept");
});

test("a favourite takes three kind touches in a week, and stays for one", () => {
  let is = born("dry");
  const day = 20_000;
  is = lookBack(likedFor(likedFor(is, "headturn", day), "headturn", day + 1), day + 2);
  assert.equal(is.favourite, null, "twice is chance");
  is = lookBack(likedFor(is, "headturn", day + 2), day + 3);
  assert.equal(is.favourite, "headturn");
  for (let i = 0; i < 6; i++) is = likedFor(is, "stretch", day + 4);
  assert.equal(lookBack(is, day + 5).favourite, "headturn", "it doesn't change every day");
  assert.equal(lookBack(is, day + 10).favourite, "stretch");
  assert.equal(lookBack(born("dry"), day).favourite, null, "and nobody has one for nothing");
});

test("its hour is the one at which somebody comes, on four days at least", () => {
  let is = born("warm");
  for (const day of [100, 101, 103]) is = metAt(metAt(is, 16, day), 9, day === 100 ? 100 : 99);
  assert.equal(lookBack(is, 104).hour, null);
  is = metAt(metAt(is, 16, 104), 16, 104);
  assert.equal(is.met[16].length, 4, "once a day counts");
  assert.equal(lookBack(is, 105).hour, 16);
  assert.equal(lookBack(is, 130).hour, null, "and is forgotten when nobody comes");
});

test("it changes by one step a night and two a week, and only where the day speaks for it", () => {
  const strokes = Array.from({ length: 4 }, (_, i) => ["stroke", at(27, 10 + i)]);
  assert.deepEqual(stepsFor(born("dry"), [], NOBODY, 100), []);
  assert.deepEqual(stepsFor(born("dry"), strokes.slice(0, 2), NOBODY, 100), [], "twice is no reason");
  let is = born("vain");
  const seen = [];
  for (let day = 100; day < 114; day++) {
    const steps = stepsFor(is, strokes, NOBODY, day);
    assert.ok(steps.every(({ of, by }) => is.leans[of] + by >= 0 && is.leans[of] + by <= 2));
    is = wakesAs(lookBack(is, day), day, null, steps[0] ?? null);
    seen.push(is.leans.close);
  }
  assert.deepEqual(seen.slice(0, 3), [1, 2, 2]);
  const busy = [...strokes, ...strokes.map(([, when]) => ["tickle", when]), ...strokes.map(([, when]) => ["left", when])];
  is = born("shy");
  const days = [];
  for (let day = 100; day < 107; day++) {
    const [step] = stepsFor(is, busy, NOBODY, day);
    if (step) days.push(day);
    is = wakesAs(lookBack(is, day), day, null, step ?? null);
  }
  assert.equal(days.length, 2, "two in a week");
});

test("a line left unread twice speaks for saying less, and nobody grows distant from being left alone", () => {
  assert.deepEqual(stepsFor(born("warm"), [], { read: 0, unread: 2 }, 100), [{ of: "talk", by: -1 }]);
  assert.ok(!stepsFor(born("warm"), [["nap", at(27, 9)], ["nap", at(27, 12)]], NOBODY, 100).some(({ of }) => of === "close"));
});

test("a wish is one that can come true, and not yesterday's", () => {
  assert.deepEqual(wishesFor(born("dry"), { walks: false, music: false, knits: false }), ["window", "nap", "stroke"]);
  assert.ok(!wishesFor({ ...born("dry"), wish: "nap" }, { walks: true, music: true, knits: true }).includes("nap"));
});

const NIGHT = {
  lang: "tr", is: "an owl", weekday: "Saturday", rows: [["morning", "company", 80], ["afternoon", "stroked", 2]], came: "window", kept: [], now: at(28, 7), leans: [], wishes: ["song", "nap"], steps: [{ of: "close", by: 1 }],
};
test("whoever writes the page is told what was, and picks from what is offered", () => {
  const text = nightFor(NIGHT);
  for (const part of ["in the morning: you kept the user company for 1 h 20 min", "in the afternoon: the user stroked you twice", "your wish came true: you sat on a window", "::wish song", "near+ or none", "sentences in Türkçe"]) assert.ok(text.includes(part), part);
  assert.ok(!text.includes("remembered") && !/undefined|null/.test(text));
  for (const what of ROWS) for (const n of [1, 2, 75]) assert.ok(!/undefined|NaN/.test(nightFor({ ...NIGHT, rows: [["noon", what, n]] })), what);
  assert.ok(!nightFor({ ...NIGHT, steps: [] }).includes("::lean"));
  for (const wish of WISHES) assert.ok(nightFor({ ...NIGHT, came: wish }).includes("your wish came true: you "), wish);
});

test("a page is a page or nothing, and what was picked was offered", () => {
  const page = "Sabah yanındaydım, o çalıştı. Öğleden sonra iki kere sevildim. Fena bir gün değildi.";
  const read = (raw) => readNight(raw, NIGHT);
  assert.deepEqual(read(`${page}\n::wish song\n::lean near+`), { text: page, wish: "song", step: { of: "close", by: 1 } });
  assert.deepEqual(read(`<think>x</think>"${page}"\n\n- ::wish: nap\n::lean none`), { text: page, wish: "nap", step: null });
  assert.deepEqual(read(`${page}\n::wish hat\n::lean talk+`), { text: page, wish: null, step: null }, "neither was offered");
  for (const bad of ["", "Kısa.", "x".repeat(430), "Bak: https://a.b/c, çok güzel bir yer orası.", "# Cumartesi\nSabah yanındaydım, o çalıştı durdu."]) assert.equal(read(`${bad}\n::wish song`).text, null, bad);
  assert.equal(read("I sat with the user all morning, and it was good. In the evening I got my window.\n::wish song").text, null, "and not in another language");
  assert.equal(read("::wish song").wish, "song", "without a page there may still be a wish");
});

test("what an earlier run has left is only believed where it makes sense", () => {
  assert.ok(isBecame(JSON.parse(JSON.stringify(born("bright")))));
  for (const odd of [null, {}, { ...born("dry"), v: 2 }, { ...born("dry"), leans: { talk: 9, play: 1, close: 1 } }, { ...born("dry"), favourite: "<script>" }, { ...born("dry"), met: [[]] }, { ...born("dry"), wish: "money" }]) assert.ok(!isBecame(odd));
});

test("seven days with somebody who is kind: a favourite, an hour, no more than two steps", () => {
  let is = born("dry");
  const begins = is.leans;
  let moved = 0;
  for (let day = 0; day < 7; day++) {
    const trace = [["stroke", at(20 + day, 16)], ["stroke", at(20 + day, 16, 5)], ["kind", at(20 + day, 16, 6)], ["left", at(20 + day, 16, 7)]];
    const today = dayNumber(at(20 + day, 16));
    is = metAt(likedFor(is, "headturn", today), 16, today);
    const [step] = stepsFor(is, trace, NOBODY, today + 1);
    const was = is.leans;
    is = wakesAs(lookBack(is, today + 1), today + 1, wishesFor(is, { walks: true, music: true, knits: false })[day % 3], step ?? null);
    moved += Object.keys(was).filter((of) => was[of] !== is.leans[of]).length;
    if (day === 2) assert.equal(is.favourite, "headturn", "by the third day");
  }
  assert.equal(is.hour, 16);
  assert.ok(moved >= 1 && moved <= 2 && is.leans.close > begins.close);
});
