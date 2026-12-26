// Those who came last (the tea glass, the stag and the rest): what each of them does that nobody else does, by
// the names its words are written for, and what only it shows on itself.

import { test } from "node:test";
import assert from "node:assert/strict";

const { CAST } = await import("../src/baykus/cast.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { QUIRKS } = await import("../src/baykus/quirks.ts");
const { Temper } = await import("../src/baykus/temper.ts");
const { OWN } = await import("../src/baykus/tricks.ts");

/** A canvas that paints nothing, and counts what is painted in a colour. */
function canvas() {
  const made = { addColorStop() {} };
  const ctx = {
    canvas: {}, lineWidth: 1, globalAlpha: 1, fillStyle: "#000", strokeStyle: "#000", fills: [],
    fill() { this.fills.push(this.fillStyle); },
    stroke() { this.fills.push(this.strokeStyle); },
    fillRect() { this.fills.push(this.fillStyle); },
    createLinearGradient: () => made,
    createRadialGradient: () => made,
    measureText: () => ({ width: 0 }),
  };
  for (const name of ["save", "restore", "translate", "scale", "rotate", "transform", "setTransform", "beginPath", "closePath", "moveTo", "lineTo", "quadraticCurveTo", "bezierCurveTo", "arc", "ellipse", "arcTo", "rect", "strokeRect", "fillText", "strokeText", "clearRect", "clip", "setLineDash"]) ctx[name] = () => {};
  return ctx;
}

/** A mascot that minds what goes on, at a time of its own: 96 wide, as on the desktop. */
function mascot(theme, { seed = 3, at = Date.UTC(2026, 5, 10, 12), hour = 14 } = {}) {
  const engine = new OwlEngine(seed);
  let clock = at;
  engine.clock = () => clock;
  engine.hour = () => hour;
  engine.reducedMotion = false;
  engine.aware = true;
  engine.temper = new Temper(clock, hour);
  engine.setSkin(theme);
  engine.setRests(30);
  const ctx = canvas();
  engine.draw(ctx, 96, 152);
  const step = (seconds, each) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      engine.update(1 / 60);
      clock += 1000 / 60;
      each?.();
    }
  };
  const draw = () => {
    ctx.fills.length = 0;
    engine.draw(ctx, 96, 152);
    return ctx.fills;
  };
  return { engine, step, draw };
}

/** What each of them does of its own accord, as `did.md` has it for the words: its three small things, and its number. */
const DOES = {
  tea: [["stir", "swirl", "clink"], "pour"],
  stag: [["halt", "prick", "flag"], "toss"],
};

test("each of them does what its words are written for, by those names", () => {
  for (const [theme, [small, number]] of Object.entries(DOES)) {
    assert.ok(theme in CAST, `${theme} is nobody`);
    assert.deepEqual(QUIRKS[theme].map((quirk) => quirk.name), small, theme);
    assert.equal(OWN[theme].name, number, theme);
    assert.deepEqual(mascot(theme).engine.repertoire.own, small);
  }
});

test("something stirs beside the stag: it stops in the middle of a step, now and then, and not twice in a row", () => {
  let halts = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { engine, step } = mascot("stag", { seed });
    step(0.5);
    engine.notice(1);
    step(0.1);
    if (engine.doing !== "halt") continue;
    halts++;
    assert.equal(engine.playing, false, "its stop is no number");
    step(4);
    // Whatever stirs next finds it looking, no more.
    engine.notice(-1);
    step(0.1);
    assert.notEqual(engine.doing, "halt", "it has only just stopped for something");
  }
  assert.ok(halts >= 3 && halts <= 10, `it stopped ${halts} times out of 12`);
  // Nobody else does anything of the kind, and nobody who is to keep calm.
  const owl = mascot("owl");
  owl.step(0.5);
  owl.engine.notice(1);
  owl.step(0.1);
  assert.equal(owl.engine.doing, null);
  for (let seed = 1; seed <= 12; seed++) {
    const calm = mascot("stag", { seed });
    calm.engine.quiet = true;
    calm.step(0.5);
    calm.engine.notice(1);
    calm.step(0.1);
    assert.equal(calm.engine.doing, null, "in a quiet hour it only looks");
  }
});

test("lights hang in the stag's antlers in the long nights round the new year, and at no other time", () => {
  const lit = (at, hour) => {
    const { step, draw } = mascot("stag", { at, hour });
    step(1.2);
    return draw().some((style) => typeof style === "string" && /^#(FFD98A|FF7A6B|FFF1C4|7EE0B0)$/i.test(style));
  };
  assert.equal(lit(Date.UTC(2026, 11, 27, 12), 22), true, "the 27th of December, at night");
  assert.equal(lit(Date.UTC(2027, 0, 3, 12), 5), true, "the 3rd of January, before dawn");
  assert.equal(lit(Date.UTC(2026, 11, 27, 12), 13), false, "by day");
  assert.equal(lit(Date.UTC(2027, 0, 9, 12), 22), false, "a week into the year");
  assert.equal(lit(Date.UTC(2026, 6, 14, 12), 23), false, "in summer");
});
