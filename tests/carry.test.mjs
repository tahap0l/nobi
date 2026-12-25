// A hand on the island (src/island/carry.ts): what is a click and what carries it, and how the page keeps in step
// with the window.

import { test } from "node:test";
import assert from "node:assert/strict";

const { GOES, Hand } = await import("../src/island/carry.ts");

const seat = (x, y, cling = null) => ({ x, y, cling, left: 12, top: 12, right: 748, bottom: 508 });

/** An island in a hand: what was asked of it, and pictures drawn one at a time. */
function island(can = true) {
  const said = [];
  const [frames, afters] = [[], []];
  const says = (what) => (...with_) => void said.push([what, ...with_]);
  const hand = new Hand(
    {
      rect: () => ({ x: 230, y: 0, w: 300, h: 34 }),
      lift: async (by) => (said.push(["lift", by]), can),
      goes: says("goes"), letGo: says("letGo"), back: says("back"), drawn: says("drawn"),
      draw: (at, near) => said.push(["draw", at.x, at.y, near]),
      click: says("click"), pressed: says("pressed"), held: says("held"),
    },
    (then) => frames.push(then),
    (then) => afters.push(then),
  );
  const picture = () => frames.splice(0).forEach((draw) => draw());
  const handedOn = () => afters.splice(0).forEach((then) => then());
  const heard = () => said.splice(0);
  return { hand, picture, handedOn, heard };
}

/** A pointer at so many pixels from the window's corner, which is at 500, 0 on the screen. */
const at = (x, y, pointerType = "mouse", pointerId = 1, timeStamp = 0) => ({ pointerId, pointerType, clientX: x, clientY: y, screenX: 500 + x, screenY: y, timeStamp });
/** The same for a mouse, at a time (ms). */
const then = (timeStamp, x, y) => at(x, y, "mouse", 1, timeStamp);

test("a press that stays where it was is a click, once it is let go of", () => {
  const { hand, heard } = island();
  hand.down(at(300, 17));
  assert.deepEqual(heard(), [["pressed", true]], "nothing opens yet, but it gives");
  assert.equal(hand.move(at(300 + GOES.mouse, 17)), false);
  hand.up(at(300, 17));
  assert.deepEqual(heard(), [["pressed", false], ["click"]]);
  hand.up(at(300, 17));
  assert.deepEqual(heard(), [], "one press, one click");
});

test("a press that the system takes away is none", () => {
  const { hand, heard } = island();
  hand.down(at(300, 17));
  hand.up(at(300, 17), true);
  assert.deepEqual(heard(), [["pressed", true], ["pressed", false]]);
});

test("gone a few pixels it is carried, and let go of it isn't opened", async () => {
  const { hand, heard } = island();
  hand.down(then(0, 300, 17));
  assert.equal(hand.move(then(100, 305, 22)), true);
  assert.deepEqual(heard(), [["pressed", true], ["pressed", false], ["held", true], ["lift", { grip: [-80, 17], finger: false }]], "held where it was pressed: 80 px left of its middle");
  await null;
  hand.move(then(200, 400, 200));
  assert.deepEqual(heard(), [], "where a mouse is Rust asks the system");
  hand.up(then(400, 400, 200));
  assert.deepEqual(heard(), [["letGo", { speed: [0, 0], by: [100, 183] }]], "it had come to rest");
  hand.up(then(400, 400, 200), true);
  assert.deepEqual(heard(), [], "the capture is lost after every press");
  assert.ok(hand.holds, "until it stands");
  hand.at({ seat: seat(380, 200), near: 0, step: 0, held: false });
  assert.deepEqual(heard(), [["draw", 380, 200, 0], ["held", false]]);
  assert.equal(hand.holds, false);
});

test("a throw that is over before Rust has it is told again once it has", async () => {
  const { hand, heard } = island();
  hand.down(then(0, 300, 17));
  // 290 pixels in 110 ms, as fast as a computer that is slow hears of it.
  hand.move(then(60, 330, 17));
  hand.move(then(150, 560, 17));
  hand.up(then(170, 590, 17));
  const word = heard().at(-1);
  assert.equal(word[0], "letGo");
  assert.ok(word[1].speed[0] > 2500 && word[1].speed[1] === 0, `${word[1].speed}`);
  assert.deepEqual(word[1].by, [290, 0]);
  await null;
  await null;
  assert.deepEqual(heard(), [word], "nobody may have been there to hear it");
  hand.at({ seat: seat(748, 17), near: 0, step: 0, held: false });
  heard();
  // The next one begins anew.
  hand.down(then(900, 300, 17));
  hand.move(then(950, 340, 17));
  await null;
  await null;
  assert.deepEqual(heard().map(([what]) => what), ["pressed", "pressed", "held", "lift"]);
  hand.up(then(960, 0, 0), true);
  assert.deepEqual(heard(), [["letGo", null]], "taken away by the system, it says nothing of a speed");
});

test("a finger may tremble, and says itself how far it has gone", () => {
  const { hand, heard } = island();
  hand.down(at(300, 17, "touch"));
  assert.equal(hand.move(at(307, 23, "touch")), false);
  assert.equal(hand.move(at(311, 17, "touch")), true);
  hand.move(at(340, 60, "touch"));
  hand.move(at(900, 900, "touch", 2));
  assert.deepEqual(heard().slice(-2), [["lift", { grip: [-80, 17], finger: true }], ["goes", 40, 43]], "and a second finger says nothing");
});

test("where it can't be carried nothing is held", async () => {
  const { hand, heard } = island(false);
  hand.down(at(300, 17));
  hand.move(at(320, 17));
  await null;
  await null;
  assert.equal(hand.holds, false);
  assert.deepEqual(heard().at(-1), ["held", false]);
  hand.up(at(320, 17));
  assert.deepEqual(heard(), [], "nor does it open: that was no click");
});

test("called off, the button coming up says nothing any more", () => {
  const { hand, heard } = island();
  assert.equal(hand.back(), false, "nobody has it");
  hand.down(at(300, 17));
  assert.equal(hand.back(), false, "it is only pressed");
  hand.move(at(320, 40));
  heard();
  assert.equal(hand.back(), true);
  assert.equal(hand.back(), false);
  hand.move(at(400, 80));
  hand.up(at(400, 80));
  assert.deepEqual(heard(), [["back"]]);
  hand.down(at(300, 17));
  assert.deepEqual(heard(), [], "on its way back it can't be taken");
});

test("the window hears of a step when it has been drawn, and only of the last one", () => {
  const { hand, picture, handedOn, heard } = island();
  hand.down(at(300, 17));
  hand.move(at(320, 40));
  heard();
  for (const [step, x] of [[1, 390], [2, 400], [3, 410]]) hand.at({ seat: seat(x, 60), near: 0, step, held: true });
  assert.deepEqual(heard(), [], "nothing is drawn between two pictures");
  picture();
  assert.deepEqual(heard(), [["draw", 410, 60, 0]], "drawn, but nobody has seen it yet");
  handedOn();
  assert.deepEqual(heard(), [["drawn", 3]]);
  hand.at({ seat: seat(420, 60), near: 0, step: 4, held: true });
  picture();
  handedOn();
  assert.deepEqual(heard(), [["draw", 420, 60, 0], ["drawn", 4]]);
});

test("put to a place without a hand it is there at once", () => {
  const { hand, picture, heard } = island();
  hand.at({ seat: seat(0, 243, "left"), near: 1, step: 0, held: false });
  assert.deepEqual(heard(), [["draw", 0, 243, 1]]);
  picture();
  assert.deepEqual(heard(), []);
});
