// What was said last stays in sight in the bubble (src/talk/end.ts), whatever the bubble does around it.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { endInSight } from "../src/talk/end.ts";

/** A log as the browser lays it out: `lay` gives it a size, and what is in it a height. */
let log, end, scrolled, resized;
const lay = (clientWidth, clientHeight, scrollHeight) => {
  Object.assign(log, { clientWidth, clientHeight, scrollHeight });
  log.scrollTop = Math.min(log.scrollTop, scrollHeight - clientHeight);
};
const seen = () => log.scrollTop >= log.scrollHeight - log.clientHeight;

beforeEach(() => {
  log = {
    clientWidth: 0, clientHeight: 0, scrollHeight: 0, top: 0,
    get scrollTop() { return this.top; },
    set scrollTop(to) { this.top = Math.max(0, Math.min(to, this.scrollHeight - this.clientHeight)); },
    addEventListener: (_, heard) => (scrolled = heard),
  };
  globalThis.ResizeObserver = class {
    constructor(heard) { resized = heard; }
    observe() {}
  };
  end = endInSight(log);
  lay(360, 300, 900);
  resized();
  scrolled();
});

test("the end is in sight, and stays there when the log gets less room", () => {
  assert.ok(seen());
  lay(360, 200, 900);
  resized();
  assert.ok(seen());
});

test("who scrolled up stays where he reads", () => {
  log.scrollTop = 100;
  scrolled();
  lay(360, 200, 900);
  resized();
  assert.equal(log.scrollTop, 100);
});

test("the bubble gets narrow again before the log's own scrolling is heard", () => {
  // Wide, as with a picture of the screen, all of it fits; then the question is asked.
  lay(600, 480, 480);
  end.toEnd();
  lay(360, 300, 1100);
  scrolled();
  resized();
  assert.ok(seen());
});

test("a question brings back to the end who had scrolled up", () => {
  log.scrollTop = 100;
  scrolled();
  end.toEnd();
  lay(360, 260, 1000);
  resized();
  assert.ok(seen());
});
