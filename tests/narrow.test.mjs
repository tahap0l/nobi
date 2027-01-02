// The window of the mascot on the desktop is hardly wider than it is (ROOM in src/buddy/main.ts: 124 px about a
// mascot of 96): a wing that points, waves or beats ends inside it, in the drawing and in the round.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { CAST } = await import("../src/baykus/cast.ts");
const { Headroom } = await import("../src/baykus/headroom.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { STRIDE } = await import("../src/clay/cast.ts");
const { FIGURES } = await import("../src/clay/figures/index.ts");
const { make, pose, through } = await import("../src/clay/figure.ts");
const { AWAY } = await import("../src/clay/studio.ts");

/** Half the window, in the mascot's own units (a hundred of them are its 96 px). */
const HALF = (62 / 96) * 100;

const engineOf = (theme, narrow) => {
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.ambientIdle = false;
  engine.setSkin(theme);
  engine.narrow = narrow;
  return engine;
};
const run = (engine, seconds, each, every = 3) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(1 / 60);
    if (each && i % every === 0) each();
  }
};

/** How far to either side of its middle the drawing reaches, in its own units, at its widest while it does something. */
function widest(theme, narrow, does, seconds) {
  const engine = engineOf(theme, narrow);
  run(engine, 0.5);
  does(engine);
  let far = 0;
  run(engine, seconds, () => {
    const paper = new Headroom(50, 0);
    engine.draw(paper, 100, 0);
    far = Math.max(far, -paper.left, paper.right);
  });
  return far;
}

const POSES = [
  ["points to its right", (engine) => { engine.setMood("approval"); engine.points = [1.3, 0]; }, 2.4],
  ["points to its left", (engine) => { engine.setMood("approval"); engine.points = [-1.3, 0.5]; }, 2.4],
  ["waves", (engine) => engine.wave(), 2],
  ["is carried", (engine) => { engine.flight = 1; }, 1.5],
];

test("drawn, a wing that points, waves or beats ends inside the window for every mascot, and is as it was where there is room", () => {
  let wider = 0;
  for (const theme of Object.keys(CAST)) {
    for (const [what, does, seconds] of POSES) {
      const inside = widest(theme, true, does, seconds);
      assert.ok(inside <= HALF - 1, `the ${theme} ${what}: ${inside.toFixed(1)} of ${HALF.toFixed(1)} units`);
      const free = widest(theme, false, does, seconds);
      assert.ok(free >= inside - 0.5, `the ${theme} ${what}: wider in a narrow room`);
      if (free > HALF) wider++;
    }
  }
  assert.ok(wider > 20, `only ${wider} of them reach past the window where nothing holds them`);
});

/** A studio that draws nothing and keeps which mesh was put on which bone, bent how far. */
function studio() {
  const parts = [];
  const own = {
    parts, near: new Float32Array(16), shading: false,
    part: (mesh, bone, _stuff, bend, root) => void parts.push({ mesh, bone, bend, root }),
  };
  return new Proxy(own, { get: (_, name) => own[name] ?? (() => undefined) });
}

/** How far to either side of the picture's middle a figure reaches, every corner of it, as the studio would show it. */
function reach(name, room, arms) {
  const figure = FIGURES[name];
  const engine = engineOf(name, false);
  run(engine, 0.5);
  engine.draw(new Headroom(50, 0), 100, 0);
  const to = studio();
  pose(to, figure, { ...engine.posed({ arms }), room, swings: null }, make(figure, 1.8));
  let far = 0;
  for (const { mesh, bone, bend, root = [0, 0, 0] } of to.parts) {
    for (let i = 0; i < mesh.data.length; i += STRIDE) {
      let [a, b, c] = [mesh.data[i] - root[0], mesh.data[i + 1] - root[1], mesh.data[i + 2] - root[2]];
      const gives = mesh.data[i + STRIDE - 1];
      if (bend && gives > 0) {
        let [s, k] = [Math.sin(bend[0] * gives), Math.cos(bend[0] * gives)];
        [b, c] = [b * k + c * s, c * k - b * s];
        [s, k] = [Math.sin(bend[1] * gives), Math.cos(bend[1] * gives)];
        [a, c] = [a * k + c * s, c * k - a * s];
        [s, k] = [Math.sin(bend[2] * gives), Math.cos(bend[2] * gives)];
        [a, b] = [a * k - b * s, b * k + a * s];
      }
      const [x, , z] = through(bone, [root[0] + a, root[1] + b, root[2] + c]);
      far = Math.max(far, Math.abs(x / (1 - z / AWAY)));
    }
  }
  return far;
}

test("in the round, a limb held out is smaller where its room ends, and no corner of the figure is past that", () => {
  const out = { raise: 0.72, wave: 0, fore: 0 };
  const up = { raise: 1.1, wave: 0.3, fore: 0 };
  const hangs = { raise: 0, wave: 0, fore: 0 };
  for (const name of ["owl", "eagle", "dragon", "fox"]) {
    for (const arms of [[hangs, out], [out, hangs], [up, up]]) {
      const free = reach(name, undefined, arms);
      const held = reach(name, [57, 77], arms);
      assert.ok(held <= 57.6, `${name}: ${held.toFixed(1)} units to the side in a room of 57`);
      assert.ok(held <= free + 0.01, `${name}: further out for having less room`);
    }
    const free = reach(name, undefined, [hangs, out]);
    if (name !== "fox") assert.ok(free > HALF, `${name}: held out it reaches ${free.toFixed(1)}, and the window ends at ${HALF.toFixed(1)}`);
    // Where it has room enough, nothing is done to it.
    assert.equal(reach(name, [200, 200], [hangs, out]), free, name);
    assert.equal(reach(name, [57, 77], [hangs, hangs]), reach(name, undefined, [hangs, hangs]), `${name}, at rest`);
  }
});
