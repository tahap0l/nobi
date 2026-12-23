// The sounds to concentrate by (src/core/murmur.ts): how they are made, and when they play.

import { test } from "node:test";
import assert from "node:assert/strict";

const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
globalThis.window ??= globalThis;
// What waits for minutes doesn't keep the tests waiting.
const later = globalThis.setTimeout;
globalThis.setTimeout = (what, ms) => { const timer = later(what, ms); if (ms > 5_000) timer.unref(); return timer; };

/** The sound device: how loud it is told to be, and whether it runs. */
const devices = [];
class Gain {
  gain = { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; } };
  connect(next) { return next; }
}
globalThis.AudioContext = class {
  constructor(options) { this.sampleRate = options?.sampleRate; this.state = "running"; this.currentTime = 0; devices.push(this); }
  createBuffer(_, length, rate) { return { length, rate, copyToChannel() {} }; }
  createBufferSource() { return (this.source = { connect: (next) => next, start() { this.started = true; } }); }
  createGain() { return (this.out = new Gain()); }
  async suspend() { this.state = "suspended"; }
  async resume() { this.state = "running"; }
  async close() { this.state = "closed"; }
};

const { MURMURS, RATE, SECONDS, round, Murmur } = await import("../src/core/murmur.ts");
const whole = (work) => { for (;;) { const step = work.next(); if (step.done) return step.value; } };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (is) => { for (let i = 0; i < 400 && !is(); i++) await wait(10); assert.ok(is(), "in time"); };

/** One step of a filter: what comes in, and what came before. */
const biquad = ([b0, b1, b2], [a1, a2]) => {
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x) => {
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    return y;
  };
};

/** How loud it is to an ear, in LUFS: ITU-R BS.1770-4, one channel. ffmpeg's `ebur128` says the same to 0.1. */
function loudness(samples) {
  const bend = (pitch, q) => { const k = Math.tan((Math.PI * pitch) / RATE); return [k * k, k / q, 1 + k / q + k * k]; };
  const [s2, sq, s] = bend(1681.974450955533, 0.7071752369554196);
  const top = 10 ** (3.999843853973347 / 20);
  const mid = top ** 0.4996667741545416;
  const head = biquad([(top + mid * sq + s2) / s, (2 * (s2 - top)) / s, (top - mid * sq + s2) / s], [(2 * (s2 - 1)) / s, (1 - sq + s2) / s]);
  const [p2, pq, p] = bend(38.13547087602444, 0.5003270373238773);
  const deep = biquad([1, -2, 1], [(2 * (p2 - 1)) / p, (1 - pq + p2) / p]);
  const tenth = RATE / 10;
  const tenths = Array.from({ length: SECONDS * 10 }, (_, i) => samples.subarray(i * tenth, (i + 1) * tenth).reduce((sum, x) => sum + deep(head(x)) ** 2, 0) / tenth);
  const blocks = tenths.slice(3).map((_, i) => (tenths[i] + tenths[i + 1] + tenths[i + 2] + tenths[i + 3]) / 4);
  const lufs = (some) => -0.691 + 10 * Math.log10(some.reduce((sum, x) => sum + x, 0) / some.length);
  const gate = lufs(blocks.filter((x) => lufs([x]) > -70)) - 10;
  return lufs(blocks.filter((x) => lufs([x]) > gate));
}

test("the measure itself: a tone of 997 Hz at full scale is -3.01 LUFS", () => {
  const tone = Float32Array.from({ length: RATE * SECONDS }, (_, i) => Math.sin((2 * Math.PI * 997 * i) / RATE));
  assert.ok(Math.abs(loudness(tone) + 3.01) < 0.05, `${loudness(tone)}`);
});

const loudnesses = [];
for (const name of MURMURS) {
  test(`${name}: made whole, without a click where it begins again`, () => {
    const samples = whole(round(name));
    assert.equal(samples.length, RATE * SECONDS);
    loudnesses.push(loudness(samples));
    let [peak, step] = [0, 0];
    for (let i = 0; i < samples.length; i++) {
      peak = Math.max(peak, Math.abs(samples[i]));
      step = Math.max(step, Math.abs(samples[i] - samples[(i || samples.length) - 1]));
    }
    assert.ok(peak < 0.99, `never too loud: ${peak}`);
    const seam = Math.abs(samples[0] - samples[samples.length - 1]);
    assert.ok(seam <= step, `the seam is a step like any other: ${seam} of ${step}`);
    assert.deepEqual(whole(round(name)).slice(0, 50), samples.slice(0, 50), "the same every time");
  });
}

test("to an ear all of them are equally loud, within 1 LU, at -23 LUFS", () => {
  const heard = loudnesses.map((x) => x.toFixed(1)).join(", ");
  assert.equal(loudnesses.length, MURMURS.length);
  assert.ok(Math.max(...loudnesses) - Math.min(...loudnesses) < 1, heard);
  for (const x of loudnesses) assert.ok(Math.abs(x + 23) < 0.5, heard);
});

test("the page gets its turn while one is made", () => {
  for (const name of MURMURS) {
    let turns = 0;
    for (const work = round(name); !work.next().done;) turns++;
    assert.ok(turns >= 45, `${name}: ${turns}`);
  }
});

const loud = () => devices.at(-1).out.gain.value;

test("it plays with the timer and fades with it", async () => {
  Murmur.follow(true);
  await wait(60);
  assert.equal(devices.length, 0, "nobody has chosen one");
  Murmur.follow(false);

  Murmur.choose("hum");
  assert.equal(kept.get("nobi.murmur"), "hum");
  await until(() => devices.length === 1 && loud() === 1);
  assert.equal(devices[0].sampleRate, RATE);
  Murmur.follow(true);
  assert.equal(devices.length, 1, "what was heard as a sample goes on");
  Murmur.follow(false);
  assert.equal(loud(), 0);
  await until(() => devices[0].state === "suspended");
  Murmur.follow(true);
  assert.equal(loud(), 1);
  assert.equal(devices.length, 1, "after a pause it is still there");
});

test("it gives way to news, and is gone while Nobi listens", async () => {
  Murmur.under(0.05);
  assert.ok(loud() > 0 && loud() < 0.3);
  await until(() => loud() === 1);
  Murmur.hush("listen", true);
  Murmur.hush("talk", true);
  assert.equal(loud(), 0);
  Murmur.hush("listen", false);
  assert.equal(loud(), 0, "the talk goes on");
  Murmur.hush("talk", false);
  assert.equal(loud(), 1);
});

test("another one takes its place, and a second press ends it", async () => {
  Murmur.choose("wind");
  await until(() => devices.length === 2 && loud() === 1);
  assert.equal(devices[0].out.gain.value, 0);
  await until(() => devices[0].state === "closed");
  Murmur.rest();
  assert.equal(loud(), 0, "asked for silence");
  assert.equal(Murmur.chosen, "wind", "for the next run it is still the one");
  Murmur.follow(false);
  Murmur.follow(true);
  await until(() => loud() === 1);
  Murmur.choose("wind");
  assert.equal(Murmur.chosen, "");
  assert.equal(loud(), 0);
  Murmur.follow(false);
  Murmur.follow(true);
  assert.equal(loud(), 0);
  Murmur.follow(false);
});
