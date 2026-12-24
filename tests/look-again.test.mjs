// The screen is looked at again after a step, and what is seen of it goes along at once (src/talk/given.ts): never more than
// the user had marked, who doesn't see it before.

import assert from "node:assert/strict";
import { test } from "node:test";
import { fire } from "./fake-dom.mjs";

/** What was drawn of the picture to go along, in its pixels: x, y, width, height. */
const drawn = [];

// As much of a browser as a picture and its view ask for.
const make = document.createElement;
document.createElement = (tag) => {
  const el = make(tag);
  Object.defineProperty(el, "firstElementChild", { get: () => el.children[0] ?? null });
  if (tag === "img") Object.assign(el, { naturalWidth: 1000, naturalHeight: 500, decode: async () => {} });
  if (tag === "div") Object.assign(el, { clientWidth: 200, clientHeight: 100, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }) });
  if (tag === "canvas") {
    const thumb = () => el.width === 96;
    Object.assign(el, {
      getContext: () => ({ fillRect() {}, drawImage: (_, ...from) => thumb() || drawn.push(from.slice(0, 4).map(Math.round)) }),
      toBlob: (done, type) => done(new Blob(["x"], { type })), toDataURL: () => "data:image/png;base64,",
    });
  }
  return el;
};
Object.assign(globalThis, {
  ResizeObserver: class { observe() {} disconnect() {} },
  FileReader: class { readAsDataURL() { this.result = "data:;base64,eA=="; this.onload(); } },
});
Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL() {} });

test("a second look sends no more of the screen than was marked at the first", async () => {
  const { Bridge } = await import("../src/core/bridge.ts");
  Object.assign(Bridge, { lookPicture: async () => new ArrayBuffer(1), lookAway: async () => {}, givenForget: async () => {} });
  const { givenPlace } = await import("../src/talk/given.ts");
  const gift = givenPlace({ mind: () => null, changed() {}, write() {} });
  const news = { id: 1, trouble: null, size: [1000, 500], display: 0, displays: 1, pointer: null, points: true };
  const went = () => drawn.at(-1);

  gift.screen(news);
  await gift.ready;
  assert.deepEqual(went(), [0, 0, 1000, 500], "it begins with all of it");
  const [look] = gift.view.byClass("look");
  const mouse = (clientX, clientY) => ({ button: 0, pointerId: 1, clientX, clientY, target: { closest: () => null } });
  fire(look, "pointerdown", mouse(40, 30));
  fire(look, "pointerup", mouse(120, 70));
  await gift.ready;
  const marked = went();
  assert.ok(marked[2] < 700 && marked[3] < 350, `a part of it: ${marked}`);

  const { part } = gift.enclosed(null);
  gift.fold();
  gift.screen({ ...news, id: 2 }, { done: ["Press Try again."], part });
  await gift.ready;
  assert.deepEqual(went(), marked);
  const { screen } = gift.enclosed(null).along;
  assert.deepEqual([screen.part, screen.done], [true, ["Press Try again."]], "and whoever answers is told that it is a part");

  // Whoever looks by himself sees it first, and begins with all of it.
  gift.screen({ ...news, id: 3 });
  await gift.ready;
  assert.deepEqual(went(), [0, 0, 1000, 500]);
});
