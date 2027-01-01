// The pictures an agent has made, on its page (src/ui/made.ts, src/island/made.ts): which stand there, and that none of
// them comes near a request.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.HTMLElement ??= class {};
// A picture that can be unpacked, and a canvas to make a small one of it: `fetched` is whatever the page asked Rust for.
globalThis.Image = class { naturalWidth = 40; naturalHeight = 30; async decode() {} };
URL.createObjectURL = () => "blob:x";
URL.revokeObjectURL = () => {};
const create = document.createElement.bind(document);
document.createElement = (tag) => Object.assign(create(tag), tag === "canvas" ? { getContext: () => ({ drawImage() {} }), toDataURL: () => "data:image/png;base64,AA" } : {});

const { IslandBridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { whyNot } = await import("../src/core/made.ts");
const { lookForPictures, madeNow } = await import("../src/island/made.ts");
const { buildMade, buildTinyMade, onTheMat, shortName } = await import("../src/ui/made.ts");
const { t } = await import("../src/i18n/island.ts");

const fetched = [];
IslandBridge.turnPicture = async (session, id, before) => {
  fetched.push(`${session} ${id}${before ? " before" : ""}`);
  if (id.startsWith("broken")) throw "broken";
  return new ArrayBuffer(8);
};
const settle = () => new Promise((done) => setTimeout(done, 10));
const one = (id, more = {}) => ({ id, file: `out/${id}.png`, was: false, ...more });

function session(pictures = []) {
  State.sessions = [];
  State.approvals = [];
  Object.assign(State, { made: null, picture: null, detailId: null });
  const s = Object.assign(State.touch("a", "/home/u/shop", "shop"), { over: true });
  if (pictures.length) madeNow(s, pictures);
  return s;
}
const all = (el, cls) => [...el.descendants()].filter((n) => String(n.className).split(" ").includes(cls));

test("so many stand in the row, and the others are a press away", async () => {
  const s = session(Array.from({ length: 10 }, (_, i) => one(`p${i}`)));
  const opened = [];
  const row = buildMade({ openMade: (...which) => opened.push(which) });
  row.sync(s);
  assert.deepEqual([all(row.el, "made-tile").length, all(row.el, "made-more")[0].textContent], [5, "+5"]);
  fire(all(row.el, "made-more")[0], "click");
  assert.deepEqual([all(row.el, "made-tile").length, all(row.el, "made-more").length], [10, 0]);
  fire(all(row.el, "made-tile")[7], "click");
  assert.deepEqual(opened, [["a", "p7"]], "by its number");
  madeNow(s, Array.from({ length: 6 }, (_, i) => one(`q${i}`)));
  buildMade({ openMade() {} }).sync(s);
  row.sync(session(Array.from({ length: 6 }, (_, i) => one(`q${i}`))));
  assert.equal(all(row.el, "made-more").length, 0, "six have room");
  row.sync(session());
  assert.ok(row.el.hidden, "a turn without any has no row");
});

test("one that was there before stands beside itself, and one nobody can show has a sign", async () => {
  const s = session([one("logo", { was: true }), one("broken")]);
  const row = buildMade({ openMade() {} });
  row.sync(s);
  await settle();
  row.sync(s);
  const [logo, broken] = all(row.el, "made-tile");
  assert.deepEqual(all(logo, "made-half").map((half) => [half.className, [...half.descendants()].filter((n) => n.tagName === "IMG").length]), [["made-half was", 1], ["made-half is", 1]]);
  assert.equal([...broken.descendants()].filter((n) => n.tagName === "IMG").length, 0);
  assert.deepEqual(fetched.slice(-3).sort(), ["a broken", "a logo", "a logo before"]);
});

test("one that can't be shown has its sign as soon as that is known", async () => {
  const s = session([one("broken-5")]);
  const row = buildMade({ openMade() {} });
  const signs = () => [...row.el.descendants()].filter((n) => n.tagName === "SVG" || n.tagName === "svg").length;
  row.sync(s);
  assert.equal(signs(), 0, "it is on its way");
  await settle();
  row.sync(s);
  assert.equal(signs(), 1);
});

test("while a request waits none of them is to be seen anywhere", async () => {
  const s = session([one("chart")]);
  const [row, tiny] = [buildMade({ openMade() {} }), buildTinyMade(s, { openMade() {} })];
  row.sync(s);
  await settle();
  row.sync(s);
  tiny.sync(true);
  assert.ok(!row.el.hidden && !tiny.el.hidden);
  State.made = { session: "a", id: "chart", slide: 50 };
  assert.equal(State.defaultView(), "made");
  State.approvals = [{ requestId: "r", sessionId: "a" }];
  row.sync(s);
  tiny.sync(true);
  assert.ok(row.el.hidden && !all(row.el, "made-tile").length && tiny.el.hidden);
  assert.equal(State.defaultView(), "approval", "and the large one makes way");
  State.approvals = [];
  assert.equal(State.defaultView(), "made");
});

test("the row in the list has the last one that can be seen, once the turn is over", async () => {
  const s = session([one("broken-4"), one("chart-4"), one("logo-4")]);
  const opened = [];
  const tiny = buildTinyMade(s, { openMade: (...which) => opened.push(which) });
  fetched.length = 0;
  for (let i = 0; i < 3; i++) {
    tiny.sync(true);
    await settle();
  }
  assert.deepEqual(fetched, ["a broken-4", "a chart-4"], "the others are fetched for nobody");
  fire(all(tiny.el, "made-tiny")[0], "click");
  assert.deepEqual(opened, [["a", "chart-4"]]);
  tiny.sync(false);
  assert.ok(tiny.el.hidden, "not while somebody waits for an answer there");
  s.over = false;
  tiny.sync(true);
  assert.ok(tiny.el.hidden, "nor while it works");
});

test("what was open goes with the turn it was from", () => {
  const s = session([one("chart")]);
  State.made = { session: "a", id: "chart", slide: 50 };
  assert.ok(State.madeOpen);
  s.pictures = [];
  assert.ok(!State.madeOpen && State.defaultView() !== "made");
  Object.assign(s, { pictures: [one("chart")] });
  State.endSession("a");
  assert.equal(State.made, null);
});

test("pictures of a turn that is over come only to that turn", async () => {
  const s = session();
  let answer;
  IslandBridge.turnPictures = () => new Promise((done) => (answer = done));
  lookForPictures(s);
  answer([one("late")]);
  await settle();
  assert.deepEqual(s.pictures.map(({ id }) => id), ["late"]);
  lookForPictures(s);
  s.turn = { ...s.turn, at: s.turn.at + 1 };
  s.pictures = [];
  answer([one("old")]);
  await settle();
  assert.deepEqual(s.pictures, []);
});

test("a name says what is in it, whatever an agent has put there", () => {
  assert.equal(shortName("docs/img/chart.png"), "chart.png");
  assert.notEqual(shortName("a/Allow\u202egnp.png"), "Allow\u202egnp.png");
  assert.ok(!/[\u202a-\u202e\u2066-\u2069]/.test(shortName("a/Allow\u202egnp.png")));
  assert.ok(t("made.by", { agent: "Codex" }).includes("Codex"));
});

test("where Rust gives none the page says why, and anything else is a broken one", () => {
  for (const [said, why] of [["large", "large"], ["gone", "gone"], ["broken", "broken"], [new Error("gone"), "gone"], [new Error("decode"), "broken"]]) {
    assert.equal(whyNot(said), why);
    assert.ok(t(`made.${why}`).length > 3);
  }
});

test("any picture has its place on the mat, and a tower is wide enough to be read", () => {
  for (const [wide, tall] of [[1920, 1080], [512, 512], [16, 16], [5000, 300], [900, 7200], [300, 20_000]]) {
    const [w, h] = onTheMat(wide, tall);
    assert.ok(w <= 596 && w <= wide && h <= tall && Math.abs(w / h - wide / tall) < 0.05 * (wide / tall), `${wide}×${tall}: ${w}×${h}`);
    if (tall <= wide * 2.4) assert.ok(h <= 340, `${wide}×${tall}: ${w}×${h}`);
  }
  assert.deepEqual(onTheMat(900, 7200), [400, 3200]);
  assert.deepEqual(onTheMat(16, 16), [16, 16], "no larger than it is");
});
