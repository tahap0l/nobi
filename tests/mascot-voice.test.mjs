// The mascot in a talk out loud (src/baykus/owl.ts `voice`): its mouth, its hands, and how it listens.

import { test } from "node:test";
import assert from "node:assert/strict";

const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");

/** A canvas that only watches that nothing impossible is drawn. */
const canvas = () => new Proxy({ globalAlpha: 1 }, {
  get: (own, name) => own[name] ?? ((...args) => {
    for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join(", ")})`);
    return /^create.*Gradient$/.test(String(name)) ? { addColorStop() {} } : undefined;
  }),
  set: (own, name, value) => (assert.ok(typeof value !== "number" || Number.isFinite(value), String(name)), (own[name] = value), true),
});
const WING = 12;

function talker(theme = "owl") {
  const engine = new OwlEngine(5);
  engine.reducedMotion = false;
  engine.setSkin(theme);
  engine.setMood("listening");
  engine.voice = 0;
  const on = canvas();
  return {
    engine,
    run(seconds, own = 0, heard = 0) {
      [engine.voice, engine.loud] = [own, heard];
      for (let i = 0; i < seconds * 60; i++) engine.update(1 / 60);
      engine.draw(on, 96, 160);
      return { mouth: engine.stage.mouth, speaks: engine.stage.speaks, wing: engine.springs[WING].value };
    },
  };
}

test("its mouth goes with its voice, and closes between two words", () => {
  const { run } = talker();
  run(1);
  const loud = run(0.12, 0.9);
  assert.ok(loud.mouth > 0.7, `open ${loud.mouth}`);
  assert.ok(run(0.12, 0.25).mouth < loud.mouth - 0.3, "less for a quiet syllable");
  const pause = run(0.25);
  assert.ok(pause.mouth < 0.05 && pause.speaks > 0.5, "closed, but still the one who speaks");
  assert.ok(run(3).speaks < 0.01, "and then it listens again");
});

test("it listens with a wing at its ear while there is something to hear, and not for minutes", () => {
  const { run, engine } = talker();
  assert.ok(run(0.9).wing > 0.6, "it begins by showing that it listens");
  assert.ok(run(4).wing < 0.1, "nobody says anything");
  assert.ok(run(0.8, 0, 0.6).wing > 0.6, "somebody does");
  // A voice command is over in seconds: there the wing stays up.
  engine.voice = null;
  for (let i = 0; i < 300; i++) engine.update(1 / 60);
  assert.ok(engine.springs[WING].value > 0.75);
});

test("every mascot can speak, in whatever mood, and comes to rest after it", () => {
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const { run, engine } = talker(theme);
    for (const mood of ["listening", "thinking", "idle", "approval"]) {
      engine.setMood(mood);
      for (let i = 0; i < 12; i++) run(0.07, i % 3 ? 0.8 : 0.1);
    }
    engine.voice = null;
    engine.setMood("sleeping");
    for (let i = 0; i < 9 * 60; i++) engine.update(1 / 60);
    assert.equal(engine.busy, false, theme);
  }
});

test("with reduced motion a mouth that speaks stands open, and nothing else moves", () => {
  const { run, engine } = talker();
  engine.reducedMotion = true;
  run(6);
  const speaks = run(2, 0.9);
  assert.ok(speaks.mouth > 0.3 && speaks.mouth < 0.5);
  assert.equal(run(1, 0.2).mouth.toFixed(3), speaks.mouth.toFixed(3), "however loud it is");
  assert.equal(engine.busy, false);
  assert.ok(run(4).mouth < 0.01);
});
