// What a mascot wears (src/baykus/clothes.ts): every piece can be drawn on every
// one of them, whatever it is doing; it keeps clear of the eyes and inside of the
// window, and an engine that wears something comes to rest like one that does not.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { CAST } = await import("../src/baykus/cast.ts");
const { seatOf } = await import("../src/baykus/clothes.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { OUTFITS } = await import("../src/core/outfit.ts");

const THEMES = Object.keys(CAST);
const HATS = ["beanie", "party", "crown", "cap", "beret"];

/** What a canvas can do in Safari 14, the oldest webview the app runs on, of what a drawing needs. */
const SAFARI_14 = new Set(
  ("save restore scale rotate translate transform beginPath closePath moveTo lineTo quadraticCurveTo bezierCurveTo arc arcTo ellipse " +
    "rect fill stroke clip fillRect clearRect createLinearGradient createRadialGradient").split(" "),
);
/** Where these calls take a radius: a canvas throws at one below zero. */
const RADII = { arc: [2], ellipse: [2, 3], arcTo: [4], createRadialGradient: [2, 5] };

/**
 * A canvas that checks what is asked of it (known calls, finite numbers, a
 * restore for every save) and keeps where every point comes to lie, in px, with
 * how strongly it is painted.
 */
function paper() {
  const kept = [];
  const seen = { painted: 0, top: Infinity, points: [], light: [] };
  let m = [1, 0, 0, 1, 0, 0];
  let path = [];
  const own = { globalAlpha: 1 };
  const by = (a, b, c, d, e, f) => {
    const [A, B, C, D, E, F] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const at = (x, y) => path.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
  const paint = () => {
    seen.painted++;
    seen.light.push(own.globalAlpha);
    seen.points.push(...path);
    // What is hardly there is not what a window's edge would cut off.
    if (own.globalAlpha > 0.3) for (let i = 1; i < path.length; i += 2) seen.top = Math.min(seen.top, path[i]);
  };
  const gradient = { addColorStop: (stop, color) => assert.ok(stop >= 0 && stop <= 1 && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color), color) };
  const does = {
    save: () => kept.push([m, own.globalAlpha]),
    restore: () => ([m, own.globalAlpha] = kept.pop()),
    translate: (x, y) => by(1, 0, 0, 1, x, y),
    scale: (x, y) => by(x, 0, 0, y, 0, 0),
    rotate: (a) => by(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0),
    transform: by,
    beginPath: () => (path = []),
    moveTo: at,
    lineTo: at,
    quadraticCurveTo: (_a, _b, x, y) => at(x, y),
    bezierCurveTo: (_a, _b, _c, _d, x, y) => at(x, y),
    arc: (x, y, r) => (at(x - r, y), at(x, y - r)),
    arcTo: (_a, _b, x, y) => at(x, y),
    ellipse: (x, y, a, b) => (at(x - a, y), at(x, y - b)),
    fill: paint,
    stroke: paint,
    fillRect: paint,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  };
  for (const name of SAFARI_14) {
    own[name] = (...args) => {
      if (args.some((a) => typeof a === "number" && !Number.isFinite(a))) assert.fail(`${name}(${args.join(", ")})`);
      if (RADII[name]?.some((i) => !(args[i] >= 0))) assert.fail(`${name}(${args.join(", ")}): a radius below zero`);
      return does[name]?.(...args);
    };
  }
  const ctx = new Proxy(own, {
    get: (_, name) => own[name] ?? assert.fail(`ctx.${String(name)} is not in every webview`),
    set(_, name, value) {
      if (typeof value === "number" && !Number.isFinite(value)) assert.fail(`${String(name)} = ${value}`);
      if (name === "globalAlpha" && !(value >= 0 && value <= 1)) assert.fail(`globalAlpha = ${value}`);
      own[name] = value;
      return true;
    },
  });
  return { ctx, seen, depth: () => kept.length };
}

/** A canvas nobody looks at. */
const blank = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });

/** One drawing of it, `w` px wide, its middle at 0, 0. */
function drawn(engine, w) {
  const { ctx, seen, depth } = paper();
  ctx.translate(-w / 2, 0);
  engine.draw(ctx, w, 0);
  assert.equal(depth(), 0, "a save without its restore");
  assert.ok(Math.abs(ctx.globalAlpha - 1) < 1e-9, "left faded");
  return seen;
}

const dressed = (theme, piece) => {
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.ambientIdle = false;
  engine.setSkin(theme);
  engine.setOutfit(piece);
  return engine;
};

const run = (engine, seconds, each, every = 14) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(1 / 60);
    if (each && i % every === 0) each();
  }
};

test("every piece is drawn on every mascot, whatever that is doing, and at every size", () => {
  for (const theme of THEMES) {
    for (const piece of OUTFITS) {
      const engine = dressed(theme, null);
      let n = 0;
      const draw = () => drawn(engine, n++ % 4 ? 96 : 24);
      run(engine, 0.3);
      engine.setOutfit(piece);
      run(engine, 0.5, draw, 5);
      for (const [mood, activity] of [["danger"], ["question"], ["working", "read"], ["working", "search"], ["error"], ["finished"], ["dizzy"], ["idle"]]) {
        engine.setMood(mood);
        engine.setActivity(activity ?? null);
        run(engine, 0.4, draw, 11);
      }
      engine.setMusic(true);
      engine.accent = "#59c2ff";
      engine.walk = 1;
      run(engine, 0.5, draw);
      engine.setMusic(false);
      engine.walk = 0;
      for (const emote of ["surprised", "approve"]) {
        engine.triggerEmote(emote);
        run(engine, 0.6, draw, 9);
      }
      run(engine, 2);
      engine.play("own");
      assert.ok(engine.playing, theme);
      run(engine, 3, draw, 20);
      engine.setOutfit(null);
      run(engine, 0.4, draw, 4);
      engine.setMood("sleeping");
      run(engine, 0.3, draw);
    }
  }
});

test("it is on from the start, hops on later, and one thing goes before the next comes", () => {
  const bare = drawn(dressed("owl", null), 96).painted;
  const engine = dressed("owl", "crown");
  assert.ok(drawn(engine, 96).painted > bare, "before its first frame");
  assert.ok(!engine.brisk);
  run(engine, 0.5);
  engine.setOutfit("beanie");
  assert.ok(engine.brisk, "it wants every frame of that");
  const was = [];
  run(engine, 1, () => was.push(`${engine.clothes.piece} ${engine.clothes.on.value > 0.5 ? "on" : "off"}`), 1);
  assert.deepEqual(was.filter((s, i) => s !== was[i - 1]), ["crown on", "crown off", "beanie off", "beanie on"]);
  assert.ok(!engine.brisk, "and then no more");
  engine.setOutfit(null);
  run(engine, 1);
  assert.equal(engine.clothes.piece, null);
  // Changing one's mind in between is fine.
  engine.setOutfit("cap");
  run(engine, 0.05);
  engine.setOutfit("bow");
  run(engine, 0.05);
  engine.setOutfit("cap");
  run(engine, 1);
  assert.equal(engine.clothes.piece, "cap");
  assert.ok(engine.clothes.on.settled);
});

test("whatever it wears, asleep or held still it comes to rest, and awake it asks for no more drawings than without", () => {
  for (const piece of OUTFITS) {
    const engine = dressed("fox", piece);
    engine.setMood("working");
    run(engine, 1);
    engine.setMood("sleeping");
    run(engine, 9);
    assert.equal(engine.busy, false, `${piece}, asleep`);
    engine.reducedMotion = true;
    engine.setMood("question");
    run(engine, 6);
    assert.equal(engine.busy, false, `${piece}, with reduced motion`);
  }
  const drawings = (piece) => {
    const engine = dressed("fox", piece);
    engine.ambientIdle = true;
    let [n, due] = [0, 0];
    for (let ms = 0; ms < 60_000; ms += 1000 / 60) {
      engine.update(1 / 60);
      if (ms < due - 4) continue;
      engine.draw(blank, 96, 160);
      n++;
      due = ms + engine.pause(96);
    }
    return n;
  };
  const bare = drawings(null);
  for (const piece of ["beanie", "party", "shades"]) assert.ok(drawings(piece) < bare * 1.06, `${piece}: ${drawings(piece)} drawings a minute, ${bare} without`);
});

test("a head by itself wears nothing, nor does a mascot so small that nobody could tell what it is", () => {
  for (const theme of THEMES) {
    for (const piece of OUTFITS) {
      const [bare, worn] = [dressed(theme, null), dressed(theme, piece)];
      const alone = (engine) => {
        const { ctx, seen } = paper();
        engine.drawBust(ctx, 20, 20, 40);
        return seen;
      };
      assert.deepEqual(alone(worn), alone(bare), `${theme}, ${piece}: the head`);
      assert.deepEqual(drawn(worn, 19), drawn(bare, 19), `${theme}, ${piece}: at 19 px`);
      assert.ok(drawn(worn, 32).painted > drawn(bare, 32).painted, `${theme}, ${piece}: at 32 px it is there`);
    }
  }
});

test("with reduced motion nothing hops: it fades in where it belongs", () => {
  for (const piece of OUTFITS) {
    const engine = dressed("panda", null);
    engine.reducedMotion = true;
    engine.ambient = false;
    run(engine, 2);
    engine.setOutfit(piece);
    let [was, lights] = [null, new Set()];
    run(engine, 0.6, () => {
      const now = drawn(engine, 96);
      if (was?.points.length === now.points.length) now.points.forEach((v, i) => assert.ok(Math.abs(v - was.points[i]) < 0.02, `${piece} moves`));
      lights.add(now.light.reduce((a, b) => a + b, 0).toFixed(2));
      was = now;
    }, 1);
    assert.ok(lights.size > 4, `${piece} is there from one frame to the next`);
  }
});

test("dark glasses go up as soon as the eyes have something to say, and come down again", () => {
  const engine = dressed("wolf", "shades");
  const up = () => engine.clothes.brow.value;
  run(engine, 1);
  assert.ok(up() < 0.01, "idle");
  for (const [mood, high] of [["approval", 1], ["idle", 0], ["danger", 1], ["sleeping", 0], ["working", 1]]) {
    engine.setMood(mood);
    run(engine, 1.2);
    assert.ok(Math.abs(up() - high) < 0.02, `${mood}: ${up()}`);
  }
  engine.setMood("idle");
  run(engine, 1);
  engine.triggerEmote("love");
  run(engine, 0.5);
  assert.ok(up() > 0.9, "a reaction shows");
});

test("no hat, blossom or bow lies over an eye, even one that opens wide", () => {
  for (const theme of THEMES) {
    const { eye } = CAST[theme];
    const [r, tall] = [eye.r * (eye.socket ? 1.04 : 1.12), eye.tall ?? 1];
    // Points round every eye, and whether a piece covers any of them.
    const rim = (theme === "nazar" ? [0] : [-eye.x, eye.x]).flatMap((x) =>
      Array.from({ length: 24 }, (_, i) => [x + r * Math.cos(i * 0.2618), eye.y + r * tall * Math.sin(i * 0.2618)]));
    for (const piece of [...HATS, "flower", "bow"]) {
      const { x, y, tilt, size, sag, neck } = seatOf(CAST[theme], piece);
      if (neck) continue;
      const [half, blob] = { beanie: [23, 0], party: [12, 0], crown: [14, 0], cap: [24, 0], beret: [20, 0], flower: [0, 10.6], bow: [0, 9] }[piece];
      for (const [ex, ey] of rim) {
        // The point in the piece's own frame.
        const [dx, dy] = [ex - x, ey - y];
        const [u, v] = [(dx * Math.cos(tilt) + dy * Math.sin(tilt)) / size, (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / size];
        const covered = blob ? Math.hypot(u, v) < blob : Math.abs(u) < half && v < 2 * sag * 0.5 * (1 - (u / half) ** 2);
        assert.ok(!covered, `${theme}, ${piece}: over its eye at ${ex.toFixed(0)}, ${ey.toFixed(0)}`);
      }
    }
  }
});

test("however high it leaps or stretches, a hat ends where the window does", () => {
  // The desktop mascot's window ends 81.2 above its middle (ROOM and GROUND_GAP in buddy/main.ts).
  for (const theme of THEMES) {
    const highest = (piece) => {
      let top = 0;
      const look = (engine) => () => (top = Math.min(top, drawn(engine, 100).top));
      for (const [mood, emote, trick] of [["approval", "approve"], ["idle", "surprised"], ["finished"], ["idle", null, 0], ["idle", null, "own"]]) {
        const engine = dressed(theme, piece);
        engine.drawParticles = () => {};
        run(engine, 0.6);
        engine.setMood(mood);
        run(engine, 0.4);
        if (emote) engine.triggerEmote(emote);
        if (trick !== undefined) {
          engine.drawn = 100;
          engine.play(trick);
          // What flies past is not what it wears.
          engine.trick = { ...engine.trick, back: undefined, front: undefined };
        }
        run(engine, trick === undefined ? 0.7 : 4.6, look(engine), trick === undefined ? 5 : 13);
      }
      return top;
    };
    const bare = highest(null);
    for (const piece of ["beanie", "crown"]) {
      const top = highest(piece);
      assert.ok(top > Math.min(-83, bare - 0.5), `${theme}, ${piece}: ${top.toFixed(1)}, and without ${bare.toFixed(1)}`);
    }
  }
});

test("a bow at the neck is the ribbon in the session's colour", () => {
  const engine = dressed("penguin", "bow");
  const colours = () => [...engine.stage.grads.keys()].filter((id) => id.startsWith("on/bow"));
  drawn(engine, 96);
  assert.equal(colours().length, 1);
  engine.accent = "#59c2ff";
  drawn(engine, 96);
  assert.ok(colours().includes("on/bow#59c2ff"));
});

test("a piece never paints with a gradient of the mascot's own", () => {
  for (const theme of THEMES) {
    const ids = (piece) => {
      const engine = dressed(theme, piece);
      for (const mood of ["idle", "danger"]) {
        engine.setMood(mood);
        run(engine, 1);
        drawn(engine, 96);
      }
      return new Set(engine.stage.grads.keys());
    };
    const bare = ids(null);
    for (const piece of OUTFITS) for (const id of ids(piece)) assert.ok(bare.has(id) || id.startsWith("on/"), `${theme}, ${piece}: ${id}`);
  }
});

// What it does with its own hands (src/baykus/pastimes.ts) stands under the same rules.

const HOUR = 3_600_000;
const piece = (share) => ({ from: Date.now() - share * HOUR, until: Date.now() + (1 - share) * HOUR, yarn: Math.round(share * 10) });
const busyWith = (theme, pastime, outfit = null) => {
  const engine = dressed(theme, outfit);
  engine.setPastime(pastime);
  run(engine, 1.5);
  return engine;
};

test("every mascot knits, and holds an umbrella, inside of its window, at every size", () => {
  for (const theme of THEMES) {
    const bare = dressed(theme, null);
    run(bare, 1.5);
    for (const pastime of [piece(0), piece(0.5), piece(1), "umbrella"]) {
      const engine = busyWith(theme, pastime);
      for (const w of [24, 60, 100]) assert.ok(drawn(engine, w).painted > drawn(bare, w).painted, `${theme}, ${w} px`);
      let [top, side] = [0, 0];
      run(engine, 6, () => {
        const { points, top: high } = drawn(engine, 100);
        top = Math.min(top, high);
        for (let i = 0; i < points.length; i += 2) side = Math.max(side, Math.abs(points[i]));
      }, 20);
      // The window of the mascot on the desktop, and the island's canvas (ROOM in buddy/main.ts, drawOwl in island.ts).
      const width = Math.max(64, ...drawn(bare, 100).points.map((v, i) => (i % 2 ? 0 : Math.abs(v))));
      assert.ok(top > -83 && side < width + 1, `${theme}: ${top.toFixed(1)} high, ${side.toFixed(1)} to the side`);
      engine.walk = 1;
      run(engine, 0.4, () => drawn(engine, 60), 6);
    }
  }
});

test("its hands are empty as soon as they are needed, and nothing is put away for nothing", () => {
  const has = (engine) => (run(engine, 1.2), engine.prop);
  const engine = busyWith("owl", piece(0.4));
  assert.equal(engine.prop, "knit");
  for (const [mood, prop] of [["danger", null], ["idle", "knit"], ["question", null], ["listening", null], ["sleeping", null], ["idle", "knit"]]) {
    engine.setMood(mood);
    assert.equal(has(engine), prop, mood);
  }
  engine.setActivity("write");
  engine.setMood("working");
  assert.equal(has(engine), "write");
  engine.setPastime("umbrella");
  engine.setMood("sleeping");
  assert.equal(has(engine), "umbrella", "it sleeps in the dry");
  engine.setMood("idle");
  engine.flight = 1;
  assert.equal(has(engine), null, "carried");
});

test("at its knitting it plays no tricks and doesn't look after the mouse", () => {
  const engine = busyWith("fox", piece(0.4));
  engine.play("own");
  assert.equal(engine.playing, false);
  engine.lookX = 1;
  run(engine, 1);
  assert.ok(Math.abs(engine.yaw.value) < 0.05, "it minds its needles");
  engine.setPastime(null);
  run(engine, 1);
  assert.ok(engine.yaw.value > 0.3);
});

test("a run or a wet day long, it asks for hardly more drawings than breathing does", () => {
  const drawings = (pastime, w) => {
    const engine = dressed("owl", null);
    engine.ambientIdle = true;
    engine.setPastime(pastime);
    let [n, due] = [0, 0];
    for (let ms = 0; ms < 60_000; ms += 1000 / 60) {
      engine.update(1 / 60);
      if (ms < due - 4) continue;
      engine.draw(blank, w, w * 1.7);
      n++;
      due = ms + engine.pause(w);
    }
    return n;
  };
  for (const w of [26, 96]) {
    const bare = drawings(null, w);
    for (const pastime of [piece(0.4), "umbrella"]) {
      const n = drawings(pastime, w);
      assert.ok(n < bare * 1.12, `${w} px: ${n} drawings a minute, ${bare} without`);
    }
  }
  const asleep = busyWith("owl", "umbrella");
  asleep.setMood("sleeping");
  run(asleep, 9);
  assert.equal(asleep.busy, false, "asleep it draws nothing, umbrella or not");
});
