// The island's open/close state machine (src/island/fsm.ts).

import { afterEach, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";

import { IslandStateMachine } from "../src/island/fsm.ts";

let fsm;
let seen;

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] });
  fsm = new IslandStateMachine();
  seen = [];
  fsm.onTransition = (from, to) => seen.push(`${from}>${to}`);
});

afterEach(() => mock.timers.reset());

const wait = (seconds) => mock.timers.tick(seconds * 1000);

test("launch greets, and the greeting folds to the compact island once it ends", () => {
  fsm.launch();
  assert.equal(fsm.state, "selam");
  fsm.greetComplete();
  wait(fsm.greetAutoCollapseDelay - 0.1);
  assert.equal(fsm.state, "selam");
  wait(0.2);
  assert.equal(fsm.state, "petit");
  assert.deepEqual(seen, ["hidden>selam", "selam>petit"]);
});

test("hovering the greeting keeps it longer; leaving folds it at once", () => {
  fsm.launch();
  fsm.mouseEntered();
  fsm.greetComplete(); // a running hover timer wins
  wait(fsm.greetAutoCollapseDelay + 1);
  assert.equal(fsm.state, "selam");
  fsm.mouseLeft();
  assert.equal(fsm.state, "petit");
});

test("a click opens the compact island, and leaving folds it after the delay", () => {
  fsm.mouseEntered();
  assert.equal(fsm.state, "petit");
  fsm.click();
  assert.equal(fsm.state, "home");
  fsm.mouseLeft();
  wait(fsm.homeToPetitDelay - 1);
  assert.equal(fsm.state, "home");
  wait(2);
  assert.equal(fsm.state, "petit");
});

test("coming back before the delay keeps the island open", () => {
  fsm.forceHome();
  fsm.mouseLeft();
  wait(fsm.homeToPetitDelay / 2);
  fsm.mouseEntered();
  wait(fsm.homeToPetitDelay * 2);
  assert.equal(fsm.state, "home");
});

test("a card waiting for an answer (pinned) never folds when the mouse leaves", () => {
  fsm.forceHome();
  fsm.pinned = true;
  fsm.mouseLeft();
  wait(fsm.homeToPetitDelay * 3);
  assert.equal(fsm.state, "home");
});

test("pinned after the mouse left: the pending fold does nothing", () => {
  fsm.forceHome();
  fsm.mouseLeft();
  fsm.pinned = true; // a card arrived meanwhile
  wait(fsm.homeToPetitDelay + 1);
  assert.equal(fsm.state, "home");
});

test("a click does nothing unless the island is compact", () => {
  fsm.click();
  assert.equal(fsm.state, "hidden");
  fsm.forceHome();
  fsm.click();
  assert.equal(fsm.state, "home");
});

test("reveal shows the compact island only from hidden", () => {
  fsm.reveal();
  assert.equal(fsm.state, "petit");
  fsm.forceHome();
  fsm.reveal();
  assert.equal(fsm.state, "home");
});

test("reopening after an explicit close is not folded by the old timer", () => {
  fsm.forceHome();
  fsm.mouseLeft();
  fsm.forcePetit();
  fsm.click();
  wait(fsm.homeToPetitDelay + 1);
  // Opened again by the click: the old timer must not fold it.
  assert.equal(fsm.state, "home");
});

test("a transition to the same state reports nothing", () => {
  fsm.forceHidden();
  assert.deepEqual(seen, []);
});

test("the mouse resting on the folded island opens it, if the user wants that", () => {
  fsm.mouseEntered();
  wait(10);
  assert.equal(fsm.state, "petit", "off, it takes a click");
  fsm.mouseLeft();
  fsm.hoverOpens = 250;
  fsm.mouseEntered();
  wait(0.2);
  fsm.mouseLeft();
  wait(1);
  assert.equal(fsm.state, "petit", "only passing over it");
  fsm.mouseEntered();
  wait(0.3);
  assert.equal(fsm.state, "home");
  // Out of the screen's edge, and open, in one go.
  fsm.forceHidden();
  fsm.mouseEntered();
  assert.equal(fsm.state, "petit");
  wait(0.3);
  assert.equal(fsm.state, "home");
});

test("the open island says that it is about to fold, and that it isn't any more", () => {
  const said = [];
  fsm.onFolding = (seconds) => said.push(seconds);
  fsm.forceHome();
  fsm.mouseLeft();
  assert.deepEqual(said, [fsm.homeToPetitDelay]);
  fsm.mouseEntered();
  assert.deepEqual(said.at(-1), null, "the mouse is back");
  fsm.mouseLeft();
  wait(fsm.homeToPetitDelay + 1);
  assert.equal(fsm.state, "petit");
  assert.deepEqual(said, [15, null, 15, null]);
  // A card waits: it stays, and says nothing.
  fsm.forceHome();
  fsm.pinned = true;
  fsm.mouseLeft();
  assert.equal(said.length, 4);
});
