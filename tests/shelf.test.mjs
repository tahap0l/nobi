// The shelf: when it is there, what lies on it, and how something leaves it (src/core/shelf.ts, src/ui/cards/shelf.ts).

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const { IslandBridge } = await import("../src/core/bridge.ts");
const { Shelf } = await import("../src/core/shelf.ts");
const { buildShelf } = await import("../src/ui/cards/shelf.ts");
const { setLang } = await import("../src/i18n/core.ts");
setLang("en");

const LEASE = { id: "1", name: "Lease 2027.pdf", inside: "Downloads", folder: false };
const HOLIDAY = { id: "2", name: "Holiday.2026", inside: "Pictures", folder: true };
/** Its ending is .exe: a sign that turns the letters round makes "exe.jpg" of it. */
const TURNED = { id: "3", name: "invoice\u202Egpj.exe", inside: "", folder: false };
const lies = (...tiles) => ({ tiles, came: 0, left: 0 });
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

const said = [];
const asked = [];
IslandBridge.shelfGone = async () => [];
IslandBridge.shelfAsk = async (id) => void asked.push(id);
Shelf.onCome(({ came, left }) => said.push([came, left]));

test("what comes opens the card, and with the last thing it is closed again", () => {
  assert.equal(Shelf.open, false, "nothing lies there: there is no card");
  Shelf.heard({ tiles: [LEASE, HOLIDAY], came: 2, left: 0 });
  assert.deepEqual([Shelf.open, said.splice(0)], [true, [[2, 0]]]);
  Shelf.open = false;
  Shelf.heard(lies(LEASE));
  assert.equal(Shelf.open, false, "the user has closed it: something that goes is no reason to open it");
  Shelf.heard({ tiles: [LEASE], came: 0, left: 3 });
  assert.deepEqual([Shelf.open, said.splice(0)], [true, [[0, 3]]], "no room: that has to be said");
  Shelf.heard(lies());
  assert.equal(Shelf.open, false);
});

test("a sheet says the kind, and a name can't hide it", () => {
  const card = buildShelf();
  Shelf.heard(lies(LEASE, HOLIDAY, TURNED));
  card.draw(true);
  const [lease, holiday, turned] = card.el.byClass("shelf-tile");
  const read = (tile) => [tile.byClass("shelf-sheet")[0].textContent, tile.byClass("shelf-name")[0].textContent];
  assert.deepEqual(read(lease), ["PDF", "Lease 2027"]);
  assert.deepEqual(read(holiday), ["", "Holiday.2026"], "a folder has no kind but its picture");
  assert.equal(read(turned)[0], "EXE");
  assert.ok(!read(turned)[1].includes("\u202E"), "the sign is shown, not obeyed");
  const title = (tile) => tile.byClass("shelf-thing")[0].getAttribute("title");
  assert.equal(title(lease), "What is this?\nLease 2027.pdf · Downloads");
  assert.equal(title(holiday), "Holiday.2026 · Pictures", "the mascot reads no folders");
});

test("a press asks the mascot, a press that goes somewhere takes it along", async () => {
  const card = buildShelf();
  Shelf.heard(lies(LEASE, HOLIDAY));
  card.draw(true);
  const [lease] = card.el.byClass("shelf-thing");
  lease.setPointerCapture = () => {};
  const click = () => {
    let stopped = false;
    const [swallow, ask] = lease.listeners.get("click").toReversed();
    swallow({ stopImmediatePropagation: () => { stopped = true; } });
    if (!stopped) ask({});
  };
  const press = (x) => {
    fire(lease, "pointerdown", { button: 0, clientX: 0, clientY: 0, pointerId: 1 });
    fire(lease, "pointermove", { buttons: 1, clientX: x, clientY: 0 });
    fire(lease, "pointerup");
    click();
  };
  const out = [];
  let over = null;
  IslandBridge.shelfDrag = (ids) => (out.push(ids), new Promise((done) => { over = done; }));

  press(3);
  assert.deepEqual([asked.splice(0), out], [["1"], []], "a hand is never quite still");
  press(9);
  assert.deepEqual([asked, out, Shelf.carried], [[], [["1"]], ["1"]]);
  Shelf.heard({ tiles: [LEASE, HOLIDAY], came: 1, left: 0 });
  assert.deepEqual(said, [], "let go over the island again: it was here all the while");
  over(false);
  await settle();
  assert.deepEqual(Shelf.carried, []);
});

test("all of them go in one go, but not what isn't there any more", async () => {
  IslandBridge.shelfGone = async () => ["2"];
  Shelf.heard(lies(LEASE, HOLIDAY, TURNED));
  const card = buildShelf();
  card.want();
  await settle();
  card.draw(true);
  const [pile] = card.el.byClass("shelf-pile");
  assert.equal(pile.byClass("shelf-name")[0].textContent, "All · 3");
  const [, holiday] = card.el.byClass("shelf-tile");
  assert.ok(holiday.classList.contains("gone"));
  fire(holiday.byClass("shelf-thing")[0], "click");
  assert.deepEqual(asked, [], "nobody can say what it is");
  const out = [];
  IslandBridge.shelfDrag = async (ids) => (out.push(ids), true);
  const [all] = pile.byClass("shelf-thing");
  all.setPointerCapture = () => {};
  fire(all, "pointerdown", { button: 0, clientX: 0, clientY: 0, pointerId: 1 });
  fire(all, "pointermove", { buttons: 1, clientX: 0, clientY: 20 });
  assert.deepEqual(out, [["1", "3"]]);
  await settle();
  // One alone needs no pile.
  Shelf.heard(lies(LEASE));
  card.draw(true);
  assert.equal(card.el.byClass("shelf-pile").length, 0);
});
