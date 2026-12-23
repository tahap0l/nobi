// The audio engine runs only while something is heard (src/core/sound.ts).

import { mock, test } from "node:test";
import assert from "node:assert/strict";

/** An AudioContext that only knows whether it runs. */
class Context {
  static made = [];
  state = "running";
  currentTime = 0;
  destination = {};
  constructor() {
    Context.made.push(this);
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  suspend() {
    this.state = "suspended";
    return Promise.resolve();
  }
  createGain() {
    return node();
  }
  createOscillator() {
    return node();
  }
  createBufferSource() {
    return node();
  }
  createBuffer(_channels, length) {
    return { duration: length / 32000, getChannelData: () => ({ set() {} }) };
  }
}

function node() {
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
  return { gain: param(), frequency: param(), playbackRate: param(), connect: (to) => to, start() {}, stop() {} };
}

test("after a cue the audio engine rests, however long the mascot stays awake", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const now = mock.method(performance, "now", () => Date.now());
  globalThis.AudioContext = Context;
  const { Sound } = await import("../src/core/sound.ts");
  Sound.play("open");
  const [ctx] = Context.made;
  assert.equal(ctx.state, "running");
  mock.timers.tick(1_000);
  assert.equal(ctx.state, "running", "its tail is still heard");
  mock.timers.tick(1_000);
  assert.equal(ctx.state, "suspended", "nobody but the cue itself ends it");

  // The next one finds it asleep, and a short one after a long one doesn't cut that off.
  Sound.setVoice("wolf");
  Sound.play("finish");
  assert.equal(ctx.state, "running");
  const long = Sound.length("finish") * 1000;
  assert.ok(long > 1_000, `${long} ms`);
  mock.timers.tick(10);
  Sound.play("tick");
  mock.timers.tick(long - 11);
  assert.equal(ctx.state, "running", "the call is heard to its end");
  mock.timers.tick(3_000);
  assert.equal(ctx.state, "suspended");

  // A click wakes it, and is no reason to stay awake.
  Sound.resume();
  assert.equal(ctx.state, "running");
  mock.timers.tick(2_000);
  assert.equal(ctx.state, "suspended");
  assert.equal(Context.made.length, 1, "always the same one");
  now.mock.restore();
  mock.timers.reset();
});
