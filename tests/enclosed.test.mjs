// What goes along with a message to a session that runs (src/core/enclosed.ts, src/island/enclosed.ts, src/ui/enclosed.ts):
// what its user does to a picture, and how it lies in the box and leaves it.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.HTMLElement ??= class {};
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { Marks, drawStrokes, goesOn, screenName, takesFiles } = await import("../src/core/enclosed.ts");
const { State } = await import("../src/core/state.ts");
const { boxOpens, canTake, lies, lying } = await import("../src/island/enclosed.ts");
const { buildTell } = await import("../src/ui/tell.ts");
const { roomFor } = await import("../src/ui/picture.ts");
const { t } = await import("../src/i18n/island.ts");

const SIZE = [2000, 1000];
const round = (part) => Object.fromEntries(Object.entries(part).map(([side, n]) => [side, Math.round(n * 1000) / 1000]));
const stroke = (...at) => ({ at, thick: 0.01 });

// ── A picture that is marked ─────────────────────────────────────────────────

test("what was done to a picture is taken back one by one, the last thing first", () => {
  const marks = new Marks();
  assert.ok(marks.isBare && !marks.undo());
  marks.cut([0.2, 0.2], [0.6, 0.7], SIZE);
  marks.draw(stroke([0.3, 0.3], [0.4, 0.4]));
  marks.cut([0.3, 0.3], [0.5, 0.6], SIZE);
  assert.deepEqual(round(marks.part), { x: 0.3, y: 0.3, w: 0.2, h: 0.3 });
  assert.equal(marks.strokes.length, 1);
  assert.ok(marks.undo());
  assert.deepEqual(round(marks.part), { x: 0.2, y: 0.2, w: 0.4, h: 0.5 }, "what was seen before");
  assert.ok(marks.undo());
  assert.equal(marks.strokes.length, 0);
  assert.ok(marks.undo() && marks.isBare);
  assert.deepEqual(marks.part, { x: 0, y: 0, w: 1, h: 1 });
});

test("nothing comes back into a picture by marking at its edge", () => {
  const marks = new Marks();
  marks.cut([0.4, 0.4], [0.8, 0.9], SIZE);
  const { part } = marks;
  // A mark takes in some room round a small thing, and here there is none.
  marks.cut([0.4, 0.4], [0.401, 0.401], SIZE);
  assert.ok(marks.part.x >= part.x && marks.part.y >= part.y, JSON.stringify(marks.part));
  assert.ok(marks.part.x + marks.part.w <= part.x + part.w + 1e-9 && marks.part.y + marks.part.h <= part.y + part.h + 1e-9);
  const before = marks.part;
  marks.cut([0, 0], [1, 1], SIZE);
  assert.deepEqual(marks.part, before, "a mark round all of it is none");
  marks.closer([0.45, 0.45], SIZE[0]);
  assert.ok(marks.part.w <= before.w);
});

test("whoever thinks better of it finds the picture as it was", () => {
  const kept = new Marks();
  kept.draw(stroke([0.1, 0.1]));
  const now = kept.copy();
  assert.ok(now.isAs(kept));
  now.draw(stroke([0.2, 0.2]));
  assert.ok(!now.isAs(kept) && kept.strokes.length === 1);
  now.undo();
  assert.ok(now.isAs(kept), "drawn and taken back is not drawn");
});

test("a line is drawn where the hand went, as thick as it was, whatever size the picture is shown in", () => {
  const line = stroke([0.1, 0.5]);
  assert.ok(!goesOn(line, [0.1001, 0.5]), "the hand has hardly moved");
  assert.ok(goesOn(line, [0.2, 0.5]) && goesOn(line, [0.3, 0.9]));
  const did = [];
  const ctx = new Proxy({}, {
    get: (_, what) => (...args) => did.push([what, ...args.map((n) => Math.round(n))]),
    set: (_, what, value) => (did.push([what, value]), true),
  });
  drawStrokes(ctx, [line, stroke([0.5, 0.5])], { x: -100, y: 10, w: 1000, h: 500 });
  const of = (what) => did.filter(([name]) => name === what).map(([, ...args]) => args);
  assert.deepEqual(of("moveTo")[0], [0, 260]);
  assert.deepEqual(of("quadraticCurveTo")[0], [100, 260, 150, 360], "to the middle of the next piece");
  assert.deepEqual(of("lineTo"), [[200, 460], [200, 460], [400, 260], [400, 260]], "a press alone is a dot");
  assert.deepEqual(of("lineWidth").flat(), [17, 10, 17, 10], "its edge under it");
  assert.equal(new Set(of("strokeStyle").flat()).size, 2, "one colour, and its edge");
});

test("the agent reads in a picture's name what was done to it", () => {
  const marks = new Marks();
  assert.equal(screenName(marks, "image/png"), "screenshot.png");
  marks.cut([0.2, 0.2], [0.6, 0.7], SIZE);
  assert.equal(screenName(marks, "image/jpeg"), "screenshot-part.jpg");
  marks.draw(stroke([0.3, 0.3]));
  assert.equal(screenName(marks, "image/png"), "screenshot-marked.png");
});

test("any picture has its shape in the room there is, and no more", () => {
  for (const [wide, tall] of [[1920, 1080], [590, 1278], [5120, 1440], [20, 20], [1, 4000]]) {
    const [w, h] = roomFor(wide, tall);
    assert.ok(w >= 1 && h >= 1 && w <= 628 && h <= 374, `${wide}×${tall}: ${w}×${h}`);
    if (Math.min(w, h) > 20) assert.ok(Math.abs(w / h - wide / tall) < 0.03 * (wide / tall), `${wide}×${tall}: ${w}×${h}`);
  }
});

// ── In the box ───────────────────────────────────────────────────────────────

const PICTURE = { id: "p1", name: "screenshot.png", what: "picture" };
const PLAN = { id: "f1", name: "plan.md", what: "file" };

function page(tell) {
  State.sessions = [];
  const s = State.touch("a", "/home/u/shop", "shop");
  Object.assign(s, { hears: true, over: true, parents: [], files: [], going: [], told: [], draft: "" });
  const did = [];
  const actions = {
    tell: async (...sent) => (did.push(sent), tell ? tell(...sent) : true),
    untell: () => {}, looksForTheWay: () => {}, openSettings: () => {},
    lookFor: (id) => did.push(["look", id]), openPicture: (...which) => did.push(["open", ...which]), backToBox: (id) => did.push(["back", id]), says: (text) => did.push(["says", text]),
  };
  const { el, sync } = buildTell(actions);
  const all = (cls) => [...el.descendants()].filter((n) => String(n.className).split(" ").includes(cls));
  return { s, did, el, sync: () => sync(s), all, one: (cls) => all(cls)[0] ?? null, form: [...el.descendants()].find((n) => n.tagName === "FORM"), box: [...el.descendants()].find((n) => n.tagName === "TEXTAREA") };
}
const settle = () => new Promise((done) => setTimeout(done, 5));

test("a picture goes along with what is written, and needs no word", async () => {
  const { s, did, sync, one, all, form, box } = page();
  sync();
  assert.ok(one("tell-send").disabled, "nothing to send");
  lies("a", [PICTURE, PLAN]);
  sync();
  assert.equal(all("tell-off").length, 2, "each with a cross");
  assert.ok(!one("tell-send").disabled, "a picture is a message");
  box.value = "Like this";
  fire(box, "input");
  fire(form, "submit", { preventDefault() {} });
  assert.deepEqual(lying(s), [], "they leave with it at once");
  sync();
  assert.equal(all("tell-off").length, 0);
  // What comes meanwhile is for the next one.
  const other = { id: "p2", name: "photo.jpg", what: "picture" };
  lies("a", [PICTURE, PLAN, other]);
  await settle();
  assert.deepEqual(did, [["a", "Like this", ["p1", "f1"], false]]);
  assert.deepEqual([s.files.map(({ id }) => id), s.going], [["p2"], []]);
  sync();
  fire(form, "submit", { preventDefault() {} });
  await settle();
  assert.deepEqual(did[1], ["a", "", ["p2"], false], "without a word");
});

test("what went nowhere lies in the box again, with its pictures", async () => {
  const { s, sync, form, box } = page(async () => false);
  lies("a", [PICTURE]);
  sync();
  box.value = "Like this";
  fire(box, "input");
  fire(form, "submit", { preventDefault() {} });
  await settle();
  assert.deepEqual([lying(s).map(({ id }) => id), s.draft], [["p1"], "Like this"]);
});

test("a picture nobody can show here goes along by its name", async () => {
  const was = IslandBridge.sessionFilesPicture;
  IslandBridge.sessionFilesPicture = async () => { throw "large"; };
  const { s, sync, all } = page();
  lies("a", [{ ...PICTURE, id: "huge" }]);
  sync();
  assert.equal(all("tell-file").length, 0);
  await settle();
  sync();
  assert.equal(all("tell-file")[0].textContent, "screenshot.png");
  assert.equal(lying(s).length, 1);
  IslandBridge.sessionFilesPicture = was;
});

test("a message that waits says what goes along with it", () => {
  const { s, sync, one } = page();
  s.told = [{ id: 1, text: "", files: ["screenshot.png", "plan.md"] }];
  sync();
  assert.equal(one("tell-text").textContent, "screenshot.png, plan.md", "no word was written");
  assert.equal(one("tell-along").textContent, "2");
  s.told = [{ id: 2, text: "Like this", files: [] }];
  sync();
  assert.equal(one("tell-along"), null);
});

test("the + is there for an agent that can be told of a file, and for no other", () => {
  const { s, did, sync, one, all } = page();
  sync();
  assert.ok(!one("tell-plus").hidden && one("tell-adds").hidden);
  fire(one("tell-plus"), "click");
  assert.ok(!one("tell-adds").hidden);
  assert.deepEqual(all("tell-add").map((el) => el.textContent), [t("tell.look"), t("tell.file")]);
  fire(all("tell-add")[0], "click");
  assert.deepEqual([did.pop(), one("tell-adds").hidden], [["look", "a"], true]);
  s.agent = "Droid";
  lies("a", [PICTURE]);
  sync();
  assert.ok(one("tell-plus").hidden && !canTake(s) && !all("tell-off").length);
  assert.ok(takesFiles("") && takesFiles("Codex") && !takesFiles("Kimi"));
});

test("Rust hears whose page is open, once, and when none is", () => {
  page();
  const told = [];
  const was = IslandBridge.sessionFiles;
  IslandBridge.sessionFiles = async (id) => (told.push(id), null);
  Object.assign(State, { mode: "expanded", view: "session", detailId: "a", paused: false });
  boxOpens();
  boxOpens();
  State.view = "approval";
  boxOpens();
  Object.assign(State, { view: "picture", detailId: "a", picture: { session: "a", id: null } });
  boxOpens();
  State.session("a").agent = "Droid";
  boxOpens();
  State.mode = "compact";
  boxOpens();
  assert.deepEqual(told, ["a", null, "a", null]);
  Object.assign(State, { view: "overview", detailId: null, picture: null });
  IslandBridge.sessionFiles = was;
});

test("the picture that is open comes back after a request, and not without its session", () => {
  page();
  State.approvals = [];
  State.detailId = "a";
  State.picture = { session: "a", id: null };
  assert.equal(State.defaultView(), "picture");
  State.sessions = [];
  assert.notEqual(State.defaultView(), "picture");
  Object.assign(State, { picture: null, detailId: null });
});
