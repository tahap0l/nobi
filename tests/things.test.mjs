// The mascots that are not animals (src/baykus/things.ts): what the engine learned
// for their sake, and the two headings all of them are chosen under.
// What holds for every mascot is in mascots.test.mjs.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { CAST } = await import("../src/baykus/cast.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { MASCOT_KINDS, MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);

/** A canvas that takes everything, and remembers the colours it was asked for. */
function paper() {
  const colours = new Set();
  const gradient = { addColorStop: (_, colour) => colours.add(colour) };
  const ctx = new Proxy(
    { globalAlpha: 1, canvas: {} },
    {
      get: (own, name) => own[name] ?? ((/Gradient$/.test(String(name)) ? () => gradient : () => undefined)),
      set(own, name, value) {
        if (name === "fillStyle" || name === "strokeStyle") colours.add(value);
        own[name] = value;
        return true;
      },
    },
  );
  return { ctx, colours };
}

/** An engine at rest whose mascot says which of its `parts` are drawn, one after another, and with what. */
function watched(theme, parts) {
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.ambientIdle = false;
  engine.setSkin(theme);
  const drawn = [];
  const who = { ...engine.who };
  for (const part of parts) {
    const draw = who[part];
    who[part] = (...args) => {
      drawn.push([part, ...args.slice(2)]);
      return draw(...args);
    };
  }
  engine.who = who;
  const { ctx } = paper();
  return {
    engine,
    live: (seconds) => {
      for (let i = 0; i < seconds * 60; i++) engine.update(1 / 60);
    },
    look: () => {
      drawn.length = 0;
      engine.draw(ctx, 96, 163);
      return [...drawn];
    },
  };
}

test("one eye is drawn once, in the middle, and shuts whichever eye the others would wink with", () => {
  const { engine, live, look } = watched("nazar", ["eyeball"]);
  live(1);
  const [[, side, , open], ...more] = look();
  assert.deepEqual([side, more.length], [0, 0]);
  assert.ok(open > 0.7, `awake it is open: ${open}`);
  for (const wink of [-1, 0, 1]) {
    engine.blinkT = 0.5;
    engine.blinkSide = wink;
    const [[, , , shut]] = look();
    assert.ok(shut < 0.1, `a blink on side ${wink} leaves it ${shut} open`);
  }
});

test("only a mascot with an eye of its own drawing has a single one", () => {
  for (const theme of THEMES) if (CAST[theme].single) assert.ok(CAST[theme].eyeball, theme);
});

test("the cactus keeps its arms behind its head, and brings them forward only to hold something", () => {
  const { engine, live, look } = watched("cactus", ["torso", "limb", "rim"]);
  const order = () => look().map(([part]) => part).join(" ");
  live(1);
  assert.equal(order(), "torso limb limb rim");
  engine.setMood("working");
  for (const activity of ["read", "write", "run", "web"]) {
    engine.setActivity(activity);
    live(1.5);
    assert.equal(order(), "torso rim limb limb", activity);
  }
  engine.setMood("idle");
  engine.setActivity(null);
  live(2);
  assert.equal(order(), "torso limb limb rim", "its hands are free again");
});

test("a session's colour is worn by everybody, however small", () => {
  const colour = "#13579b";
  for (const theme of THEMES) {
    for (const size of [24, 32, 96]) {
      const engine = new OwlEngine(3);
      engine.setSkin(theme);
      const plain = paper();
      engine.draw(plain.ctx, size, size * 1.7);
      assert.ok(!plain.colours.has(colour), theme);
      engine.accent = colour;
      const dressed = paper();
      engine.draw(dressed.ctx, size, size * 1.7);
      assert.ok(dressed.colours.has(colour), `${theme} at ${size} px`);
    }
  }
});

test("everybody is offered under one of the two headings, the animals first", () => {
  assert.deepEqual(MASCOT_KINDS.map(([kind]) => kind), ["animals", "others"]);
  const [[, animals], [, others]] = MASCOT_KINDS;
  assert.deepEqual([...animals, ...others].sort(), [...THEMES].sort(), "nobody is missing, nobody is there twice");
  assert.equal(animals.length, 14);
  for (const [kind, themes] of MASCOT_KINDS) {
    assert.deepEqual(themes, THEMES.filter((theme) => themes.includes(theme)), `${kind}: in the order of the list`);
  }
  assert.ok(animals.includes("dragon") && others.includes("lantern"));
});
