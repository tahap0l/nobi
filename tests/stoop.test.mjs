// Set down on what somebody means (src-tauri/src/stoop.rs): the mascot bends down to it with its glasses on
// (src/baykus/owl.ts), and the bubble has the piece marked from the first (src/talk/given.ts, look.ts).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { OwlEngine } = await import("../src/baykus/owl.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

/** A canvas that says which colours it was asked for, and where its transform has the head. */
function paper() {
  const colours = new Set();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({ globalAlpha: 1, canvas: {} }, {
    get: (own, name) => (name in own ? own[name] : (...args) => (/Gradient$/.test(String(name)) ? gradient : name === "getTransform" ? { a: 1, b: 0 } : void args)),
    set: (own, name, value) => {
      if (name === "strokeStyle" || name === "fillStyle") colours.add(value);
      own[name] = value;
      return true;
    },
  });
  return { ctx, colours };
}
const seen = (engine) => {
  const { ctx, colours } = paper();
  engine.draw(ctx, 96, 150);
  return colours;
};
const run = (engine, seconds) => { for (let i = 0; i < 60 * seconds; i++) engine.update(1 / 60); };
/** Whether it looks through something: the glass of reading glasses, or that of the monocle, is a colour nothing else has. */
const sees = (engine) => { const all = seen(engine); return all.has("#E4F2FF17") || all.has("#E4F2FF1f"); };

test("held still over something every mascot puts its glasses on and bends down, and takes them off again", () => {
  for (const theme of Object.keys(MASCOT_THEMES)) {
    const engine = new OwlEngine(4);
    engine.setSkin(theme);
    engine.ambient = false;
    run(engine, 1);
    const upright = engine.nod;
    assert.ok(!sees(engine), `${theme} wears glasses before anything is held out to it`);
    engine.stoops = true;
    run(engine, 1.2);
    assert.ok(sees(engine), `${theme} looks at it without its glasses`);
    assert.ok(engine.nod > upright + 4, `${theme} does not bend down: ${upright} → ${engine.nod}`);
    assert.ok(engine.busy, `${theme}: its eyes go over the thing`);
    engine.stoops = false;
    run(engine, 2);
    assert.ok(!sees(engine), `${theme} keeps them on`);
    assert.ok(Math.abs(engine.nod - upright) < 0.5, theme);
  }
});

test("where nothing may move it only puts the glasses on, and comes to rest with them", () => {
  const engine = new OwlEngine(4);
  engine.reducedMotion = true;
  run(engine, 1);
  engine.stoops = true;
  run(engine, 3);
  assert.ok(sees(engine));
  assert.ok(engine.nod < 2.5, `it travels: ${engine.nod}`);
  assert.ok(!engine.busy, "it goes on being drawn");
});

test("the bubble marks the piece it was set down on, without a word of how to mark", () => {
  const given = readFileSync(new URL("../src/talk/given.ts", import.meta.url), "utf8");
  // A look after some steps keeps what was seen before; else it is what the mascot stands on.
  assert.match(given, /after\?\.part \?\? news\.part/);
  const look = readFileSync(new URL("../src/talk/look.ts", import.meta.url), "utf8");
  assert.match(look, /hidden: knows \|\| !!news\.part/);
});
