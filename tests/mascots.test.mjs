// The mascots (src/baykus): every one of them can be drawn in every pose, and
// the engine comes to rest when nothing happens.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { readFileSync } = await import("node:fs");
const { CAST } = await import("../src/baykus/cast.ts");
const { ACTIVITIES } = await import("../src/baykus/props.ts");
const { drawMascot } = await import("../src/baykus/mascot.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { safely } = await import("../src/baykus/safely.ts");
const { EVERYONE, OWN } = await import("../src/baykus/tricks.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
const MOODS = ["idle", "working", "thinking", "approval", "danger", "question", "error", "finished", "sleeping", "dizzy"];
const EMOTES = ["happy", "love", "annoyed", "surprised", "hoot", "approve", "deny"];

/**
 * What a canvas can do in Safari 14, the oldest webview the app runs on (macOS
 * 11). Anything newer, `roundRect` say, would end the island's frame loop there.
 */
const SAFARI_14 = new Set(
  ("save restore scale rotate translate transform setTransform resetTransform getTransform beginPath closePath moveTo " +
    "lineTo quadraticCurveTo bezierCurveTo arc arcTo ellipse rect fill stroke clip fillRect strokeRect clearRect fillText " +
    "strokeText measureText createLinearGradient createRadialGradient createPattern drawImage getImageData putImageData " +
    "createImageData setLineDash getLineDash isPointInPath isPointInStroke").split(" "),
);

/** Where these calls take a radius: a canvas throws at one below zero. */
const RADII = { arc: [2], ellipse: [2, 3], arcTo: [4], createRadialGradient: [2, 5] };

/** A canvas that only checks what is asked of it: known calls, finite numbers, and a restore for every save. */
function paper() {
  const state = { depth: 0, drawn: 0 };
  const stack = [];
  const own = { globalAlpha: 1, canvas: {} };
  const gradient = { addColorStop: (at, color) => assert.ok(at >= 0 && at <= 1 && typeof color === "string") };
  const ctx = new Proxy(own, {
    get(target, name) {
      if (name in target) return target[name];
      assert.ok(SAFARI_14.has(String(name)), `ctx.${String(name)} is not in every webview`);
      return (...args) => {
        for (const a of args) if (typeof a === "number") assert.ok(Number.isFinite(a), `${String(name)}(${args.join(", ")})`);
        for (const i of RADII[name] ?? []) assert.ok(args[i] >= 0, `${String(name)}(${args.join(", ")}): a radius below zero`);
        if (name === "save") {
          state.depth++;
          stack.push(target.globalAlpha);
        } else if (name === "restore") {
          state.depth--;
          target.globalAlpha = stack.pop();
        } else if (name === "fill" || name === "stroke") state.drawn++;
        else if (/^create.*Gradient$/.test(String(name))) return gradient;
        return undefined;
      };
    },
    set(target, name, value) {
      if (typeof value === "number") assert.ok(Number.isFinite(value), `${String(name)} = ${value}`);
      if (name === "globalAlpha") assert.ok(value >= 0 && value <= 1, `globalAlpha = ${value}`);
      target[name] = value;
      return true;
    },
  });
  return { ctx, state };
}

const run = (engine, seconds, each) => {
  for (let i = 0; i < seconds * 60; i++) {
    engine.update(1 / 60);
    if (each && i % 9 === 0) each();
  }
};

test("every mascot is drawn in every mood, reaction and activity, at every size", () => {
  for (const theme of THEMES) {
    const { ctx, state } = paper();
    const engine = new OwlEngine(3);
    engine.setSkin(theme);
    const draw = () => {
      for (const size of [24, 48, 96]) engine.draw(ctx, size, size * 1.7);
      assert.equal(state.depth, 0, `${theme}: a save without its restore`);
      assert.equal(ctx.globalAlpha, 1, `${theme}: left faded`);
    };
    for (const mood of MOODS) {
      engine.setMood(mood);
      run(engine, 0.6, draw);
    }
    engine.setMood("working");
    for (const activity of [...ACTIVITIES, null]) {
      engine.setActivity(activity);
      run(engine, 0.8, draw);
    }
    engine.setMood("idle");
    engine.setMusic(true);
    run(engine, 0.6, draw);
    engine.wave();
    engine.poke();
    run(engine, 0.4, draw);
    for (const emote of EMOTES) {
      engine.triggerEmote(emote);
      run(engine, 0.5, draw);
    }
    engine.flight = 1;
    run(engine, 0.3, draw);
    assert.ok(state.drawn > 1000, `${theme}: hardly anything was drawn`);
  }
});

test("a head is drawn alone, faded back to nothing it changed", () => {
  for (const theme of THEMES) {
    const { ctx, state } = paper();
    for (const mood of MOODS) drawMascot(ctx, theme, 14, 14, 28, mood, 0);
    assert.equal(state.depth, 0, theme);
    assert.equal(ctx.globalAlpha, 1, theme);
    assert.ok(state.drawn > 50, theme);
  }
});

test("asleep, or held still, it comes to rest whatever it was doing", () => {
  for (const activity of ACTIVITIES) {
    const engine = new OwlEngine(5);
    engine.setMood("working");
    engine.setActivity(activity);
    run(engine, 1);
    engine.setMood("sleeping");
    run(engine, 9);
    assert.equal(engine.busy, false, `${activity}, then asleep`);
  }
  const engine = new OwlEngine(5);
  engine.reducedMotion = true;
  engine.setMood("working");
  engine.setActivity("agents");
  run(engine, 6);
  assert.equal(engine.busy, false, "at work, with reduced motion");
});

test("it wants every frame while it reacts, and every other one while it breathes", () => {
  const engine = new OwlEngine(5);
  engine.ambientIdle = false;
  run(engine, 3);
  assert.equal(engine.brisk, false, "idle");
  assert.equal(engine.busy, true, "it still breathes");
  engine.triggerEmote("approve");
  assert.equal(engine.brisk, true, "a reaction");
  run(engine, 4);
  assert.equal(engine.brisk, false, "once it is over");
  engine.setMood("danger");
  assert.equal(engine.brisk, true, "a change of mood");
});

/** Where every point of a drawing comes to lie, in px, and how strongly each part of it is painted. */
function traced(engine, w) {
  const points = [];
  const light = [];
  const kept = [];
  const own = { globalAlpha: 1 };
  let m = [1, 0, 0, 1, 0, 0];
  const by = (a, b, c, d, e, f) => {
    const [A, B, C, D, E, F] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const at = (x, y) => points.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
  const paint = () => light.push(own.globalAlpha);
  const does = {
    save: () => kept.push([m, own.globalAlpha]),
    restore: () => ([m, own.globalAlpha] = kept.pop()),
    translate: (x, y) => by(1, 0, 0, 1, x, y),
    scale: (x, y) => by(x, 0, 0, y, 0, 0),
    rotate: (a) => by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    transform: by,
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (_a, _b, x, y) => at(x, y),
    bezierCurveTo: (_a, _b, _c, _d, x, y) => at(x, y),
    arc: (x, y, r) => (at(x - r, y), at(x, y + r)),
    ellipse: (x, y, a, b) => (at(x - a, y), at(x, y + b)),
    fill: paint,
    stroke: paint,
    fillRect: paint,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  engine.draw(new Proxy(own, { get: (_, name) => own[name] ?? does[name] ?? (() => {}), set: (_, name, v) => ((own[name] = v), true) }), w, w * 1.7);
  return { points, light };
}

/** From one drawing to the next: how far the point that goes farthest goes, and how much light the part that changes most gains or loses. */
function between(was, now) {
  if (was.points.length !== now.points.length || was.light.length !== now.light.length) return null;
  let [far, light] = [0, 0];
  for (let i = 0; i < now.points.length; i += 2) {
    far = Math.max(far, Math.hypot(now.points[i] - was.points[i], now.points[i + 1] - was.points[i + 1]));
  }
  for (let i = 0; i < now.light.length; i++) light = Math.max(light, Math.abs(now.light[i] - was.light[i]));
  return { far, light };
}

test("it waits between two drawings as long as nobody can tell, and is never late for what it does next", () => {
  for (const [theme, w, least, most] of [
    ["owl", 108, 17, 24], ["fox", 108, 17, 24], ["octopus", 108, 26, 31], ["owl", 24, 8, 13],
    // The hem of the ghost flows, and the astronaut's heart beats now and then.
    ["robot", 108, 17, 24], ["ghost", 108, 26, 31], ["astronaut", 108, 20, 28], ["cloud", 108, 17, 24], ["robot", 24, 8, 13], ["ghost", 24, 8, 13],
    // The flame of the lantern never stands; the bead, the cactus and the mushroom only breathe.
    ["lantern", 108, 26, 31], ["nazar", 108, 17, 24], ["cactus", 108, 17, 24], ["mushroom", 108, 17, 24], ["lantern", 24, 8, 13],
    // Steam rises slowly: the tea glass asks for no more than one that breathes.
    ["tea", 108, 17, 24], ["tea", 24, 8, 13],
  ]) {
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.ambientIdle = false;
    engine.setSkin(theme);
    run(engine, 3);
    assert.ok(!engine.brisk);
    const steps = [];
    let [was, due, drawn, shut, late] = [null, 0, 0, false, 0];
    const SECONDS = 20;
    for (let ms = 0; ms < SECONDS * 1000; ms += 1000 / 60) {
      const blinked = engine.blinkT >= 0;
      engine.update(1 / 60);
      const blinks = engine.blinkT >= 0;
      // A blink has just begun: the next drawing is not long in coming.
      if (blinks && !blinked) late = Math.max(late, due - ms);
      shut ||= blinks;
      if (ms < due - 4) continue;
      const now = traced(engine, w);
      const step = was && !shut && between(was, now);
      if (step) steps.push(step);
      [was, shut] = [now, blinks];
      drawn++;
      due = ms + engine.pause(w);
    }
    const most95 = (what) => steps.map((s) => s[what]).sort((a, b) => a - b)[Math.floor(steps.length * 0.95)];
    const far = most95("far");
    assert.ok(far < 0.45, `${theme}, ${w} px: ${far.toFixed(2)} px from one drawing to the next`);
    assert.ok(most95("light") < 0.04, `${theme}, ${w} px: a light changes by ${most95("light").toFixed(2)} from one drawing to the next`);
    assert.ok(late <= 26, `${theme}, ${w} px: a blink is ${late.toFixed(0)} ms old before it shows`);
    assert.ok(drawn / SECONDS > least && drawn / SECONDS < most, `${theme}, ${w} px: ${drawn / SECONDS} drawings a second`);
  }
  // What moves fast is drawn as often as the display can, but not in the pill.
  const engine = new OwlEngine(5);
  engine.triggerEmote("approve");
  assert.ok(engine.pause(108) - 4 <= 1000 / 100, "at 60, 75 and 100 a second it draws every frame");
  assert.ok(engine.pause(108) - 4 > 1000 / 120, "at 120, 144 or 240 not");
  assert.ok(engine.pause(24) >= 25);
});

test("what a mascot has of its own that is quick for a while is not drawn late then", () => {
  /** The longest pause it asks for in twenty seconds of a mood, between its shivers. */
  const longest = (theme, mood, w) => {
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.ambientIdle = false;
    engine.setSkin(theme);
    engine.setMood(mood);
    run(engine, 4);
    let most = 0;
    for (let i = 0; i < 20 * 60; i++) {
      engine.update(1 / 60);
      traced(engine, w);
      most = Math.max(most, engine.pause(w));
    }
    return most;
  };
  // The rain of the cloud, the lamps of the robot in danger, and in the pill the three that run while it works.
  assert.ok(longest("cloud", "error", 108) <= 25);
  assert.ok(longest("robot", "danger", 108) <= 25);
  assert.ok(longest("robot", "danger", 24) <= 60);
  assert.ok(longest("robot", "working", 24) <= 70);
  // And where there is none of it, it has all the time the others have: no rain shows in the pill.
  assert.equal(longest("cloud", "error", 24), longest("owl", "error", 24));
  assert.equal(longest("robot", "question", 108), longest("owl", "question", 108));
});

test("after an hour it changes its mood as calmly as in its first minute", () => {
  /** What a change of mood takes from one frame to the next: how much its movement jerks, usually, and the largest step of any light. */
  const change = (theme, mood, start) => {
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.ambientIdle = false;
    engine.setSkin(theme);
    engine.t = start;
    run(engine, 1.5);
    engine.setMood(mood);
    let [was, light, went] = [traced(engine, 100), 0, null];
    const jerks = [];
    for (let i = 0; i < 40; i++) {
      engine.update(1 / 60);
      const now = traced(engine, 100);
      const step = between(was, now);
      const goes = step && now.points.map((v, k) => v - was.points[k]);
      if (goes && went) jerks.push(goes.reduce((most, v, k) => Math.max(most, Math.abs(v - went[k])), 0));
      if (step) light = Math.max(light, step.light);
      [was, went] = [now, goes];
    }
    return { jerk: jerks.sort((a, b) => a - b)[jerks.length >> 1], light };
  };
  for (const theme of THEMES) {
    for (const mood of ["thinking", "approval", "danger"]) {
      const [first, later] = [0, 4000].map((start) => change(theme, mood, start));
      assert.ok(later.jerk < first.jerk + 0.15, `${theme}, ${mood}: it jerks by ${later.jerk.toFixed(2)} px a frame, at first by ${first.jerk.toFixed(2)}`);
      assert.ok(later.light < first.light + 0.15, `${theme}, ${mood}: a light jumps by ${later.light.toFixed(2)}, at first by ${first.light.toFixed(2)}`);
    }
  }
});

test("a mascot that cannot be drawn takes nothing with it, and says so once", () => {
  let cleared = 0;
  const canvas = {
    get width() {
      return 40;
    },
    set width(px) {
      assert.equal(px, 40);
      cleared++;
    },
  };
  const told = [];
  const was = console.error;
  console.error = (...said) => told.push(said);
  try {
    for (let i = 0; i < 3; i++) {
      safely(canvas, () => {
        throw new TypeError("ctx.somethingNew is not a function");
      });
    }
    safely(canvas, () => {});
  } finally {
    console.error = was;
  }
  assert.equal(cleared, 3, "what was left open on the canvas is dropped");
  assert.equal(told.length, 1);
});

test("every trick is drawn from its first moment to its last, and leaves nothing behind", () => {
  for (const theme of THEMES) {
    for (const [n, trick] of [["own", OWN[theme]], ...EVERYONE.entries()]) {
      const { ctx, state } = paper();
      const engine = new OwlEngine(3);
      engine.reducedMotion = false;
      engine.ambientIdle = false;
      engine.setSkin(theme);
      run(engine, 1.5);
      engine.play(n);
      assert.ok(engine.playing, `${theme}: ${n} did not start`);
      assert.ok(engine.brisk && engine.busy);
      run(engine, trick.dur - 0.05, () => {
        for (const size of [24, 48, 96]) engine.draw(ctx, size, size * 1.7);
        assert.equal(state.depth, 0, `${theme} ${n}: a save without its restore`);
        assert.ok(Math.abs(ctx.globalAlpha - 1) < 1e-9, `${theme} ${n}: left faded`);
      });
      run(engine, 0.2);
      assert.ok(!engine.playing, `${theme}: ${n} never ends`);
    }
  }
});

test("a trick is dropped the moment something happens, and never starts in the middle of something", () => {
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  run(engine, 1);
  engine.play();
  run(engine, 1);
  assert.ok(engine.playing);
  engine.setMood("approval");
  run(engine, 0.3);
  assert.ok(!engine.playing, "a request comes before a trick");
  engine.play();
  assert.ok(!engine.playing, "nor is there one while a request waits");
  engine.setMood("idle");
  engine.reducedMotion = true;
  run(engine, 1);
  engine.play();
  assert.ok(!engine.playing, "and none with reduced motion");
});

test("asked to dance, everybody does, each in their own time, on the beat and on the spot", () => {
  const lengths = new Set();
  for (const theme of THEMES) {
    const { ctx, state } = paper();
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.ambientIdle = false;
    engine.setSkin(theme);
    run(engine, 1.5);
    // Whatever small thing it was doing can wait.
    engine.play(0);
    engine.triggerEmote("happy");
    run(engine, 0.2);
    const seconds = engine.perform("dance");
    assert.ok(seconds >= 6 && seconds <= 8, `${theme}: ${seconds} s`);
    lengths.add(seconds.toFixed(2));
    run(engine, seconds - 0.1, () => {
      engine.draw(ctx, 96, 163);
      assert.equal(state.depth, 0, `${theme}: a save without its restore`);
      assert.ok(Math.abs(ctx.globalAlpha - 1) < 1e-9, `${theme}: left faded`);
    });
    assert.ok(engine.playing && engine.brisk, theme);
    run(engine, 0.3);
    assert.ok(!engine.playing, `${theme} never stops`);
  }
  assert.ok(lengths.size > THEMES.length / 2, "few of them have the same music");
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.setPastime({ from: Date.now() - 60_000, until: Date.now() + 600_000, yarn: 2 });
  run(engine, 2);
  engine.play();
  assert.ok(!engine.playing, "over its knitting it does nothing of its own accord");
  run(engine, engine.perform("dance") - 0.5);
  assert.ok(engine.playing, "but it is put aside for a dance");
  run(engine, 1);
  engine.setMood("approval");
  run(engine, 1);
  assert.equal(engine.perform("dance"), 0, "a request comes before a dance");
  engine.setMood("idle");
  engine.reducedMotion = true;
  run(engine, 1);
  assert.equal(engine.perform("dance"), 0, "and with reduced motion there is none");
});

test("left alone it finds something to do by itself, but only where it can be seen", () => {
  const plays = (size) => {
    const { ctx } = paper();
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    let seen = 0;
    let was = false;
    for (let i = 0; i < 110 * 60; i++) {
      engine.update(1 / 60);
      if (i % 30 === 0) engine.draw(ctx, size, size * 1.7);
      if (engine.playing && !was) seen++;
      was = engine.playing;
    }
    return seen;
  };
  assert.equal(plays(24), 0, "in the folded island nobody could tell what it does");
  const seen = plays(96);
  assert.ok(seen >= 2 && seen <= 8, `${seen} tricks in under two minutes`);
});

test("walking, it steps, looks ahead, and stands still again", () => {
  const { ctx } = paper();
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.ambient = false;
  run(engine, 1);
  engine.walk = 1;
  run(engine, 1.2, () => engine.draw(ctx, 96, 163));
  assert.ok(engine.brisk, "a walk wants every frame");
  engine.play();
  assert.ok(!engine.playing, "no tricks on the way");
  engine.walk = 0;
  run(engine, 3);
  assert.ok(!engine.brisk);
});

test("on a stroll the foot on the ground stays where it is, and the other one steps", () => {
  // How fast the window goes, in hundredths of the mascot's width: Rust moves it.
  const number = (path, what) => Number(new RegExp(`const ${what}(?:: f64)? = ([\\d.]+)`).exec(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"))[1]);
  const wide = number("src-tauri/src/buddy.rs", "W") / number("src/buddy/main.ts", "BODY");
  const speed = (100 * wide * number("src-tauri/src/stroll.rs", "WALK")) / (1 - number("src-tauri/src/stroll.rs", "SOFT"));
  // Those with a way of their own to go, beside the short steps of the rest.
  for (const [theme, way] of ["owl", ...THEMES.filter((theme) => CAST[theme].gait)].flatMap((theme) => [[theme, 1], [theme, -1]])) {
    const { ctx } = paper();
    const engine = new OwlEngine(3);
    engine.reducedMotion = false;
    engine.ambient = false;
    engine.setSkin(theme);
    run(engine, 1);
    const s = engine.stage;
    const standing = { ...s.footfall(11, 0) };
    assert.deepEqual(standing, { x: 0, y: 0, turn: 0 }, `${theme}: standing, it stands`);
    engine.walk = way;
    run(engine, 1);
    let ground = 0;
    let steps = 0;
    const feet = [-11, 11].map((x) => ({ x, after: x < 0 ? 0.5 : 0, down: null, high: 0 }));
    for (let i = 0; i < 480; i++) {
      engine.update(1 / 240);
      ground += (way * speed) / 240;
      engine.draw(ctx, 96, 163);
      const lifted = feet.map((foot) => {
        const f = s.footfall(foot.x, foot.after);
        const up = s.bob - s.sway * (foot.x + f.x) - f.y;
        if (up > 0.02) {
          if (foot.down !== null) steps++;
          foot.down = null;
          foot.high = Math.max(foot.high, up);
        } else {
          foot.down ??= ground + f.x;
          assert.ok(Math.abs(ground + f.x - foot.down) < 1, `${theme} slides by ${(ground + f.x - foot.down).toFixed(2)}`);
        }
        return up;
      });
      if (!CAST[theme].gait?.leaps) assert.ok(Math.min(...lifted) < 1.5, `${theme}: never both feet in the air`);
    }
    for (const foot of feet) assert.ok(foot.high > 4, `${theme}: a step lifts the foot`);
    const often = 4 / (CAST[theme].gait?.stride ?? 0.44);
    assert.ok(Math.abs(steps - often) <= 1.5, `${theme}: ${steps} steps in two seconds`);
    engine.walk = 0;
    run(engine, 2);
    engine.draw(ctx, 96, 163);
    assert.deepEqual({ ...s.footfall(11, 0) }, standing, `${theme}: and it stands again`);
  }
});

test("every sign stands where the smallest window still shows it", () => {
  for (const theme of THEMES) {
    for (const [sign, at] of Object.entries(CAST[theme].signs ?? {})) {
      if (sign === "ring") {
        assert.ok(at >= 36 && at <= 50, `${theme}: rings from ${at}`);
        continue;
      }
      const [x, y] = sign === "badge" ? [0, at] : at;
      assert.ok(Math.abs(x) <= 56 && y >= -66 && y <= -8, `${theme}: ${sign} at ${x}, ${y}`);
      assert.equal(Math.sign(x), sign === "badge" ? 0 : sign === "question" ? -1 : 1, `${theme}: the side of ${sign}`);
    }
  }
});

test("with reduced motion every mascot holds quite still: one frame is drawn like the next", () => {
  /** Everything a frame does to its canvas, in words. */
  const written = (engine, size) => {
    const said = [];
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy({}, {
      get: (own, name) => (name in own ? own[name] : (...args) => {
        said.push(`${String(name)}(${args.map((a) => (typeof a === "number" ? Math.round(a * 100) / 100 + 0 : "~")).join(",")})`);
        return /^create.*Gradient$/.test(String(name)) ? gradient : undefined;
      }),
      set: (own, name, value) => {
        own[name] = value;
        said.push(`${String(name)}=${typeof value === "object" ? "~" : value}`);
        return true;
      },
    });
    engine.draw(ctx, size, size * 1.7);
    return said.filter((line) => !line.startsWith("create")).join("\n");
  };
  for (const theme of THEMES) {
    const engine = new OwlEngine(3);
    engine.reducedMotion = true;
    // No blink in the middle of it.
    engine.ambient = false;
    engine.setSkin(theme);
    for (const [mood, activity] of [...MOODS.map((mood) => [mood, null]), ["listening", null], ...ACTIVITIES.map((a) => ["working", a])]) {
      engine.setMood(mood);
      engine.setActivity(activity);
      run(engine, 12);
      for (const size of [24, 108]) {
        // The first frame makes the gradients the second one finds.
        written(engine, size);
        const now = written(engine, size);
        engine.update(1 / 60);
        run(engine, 0.7);
        assert.equal(written(engine, size) === now, true, `${theme}, ${mood} ${activity ?? ""} at ${size} px`);
      }
    }
  }
});
