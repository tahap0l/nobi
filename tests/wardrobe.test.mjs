// The pieces that came after the first eight (src/baykus/hats.ts and garb.ts, in the round src/clay/things/hats.ts and
// garments.ts): ten more for the head and seven for the body, one of each at a time. What holds for the first eight is
// in clothes.test.mjs, and what the season chooses in outfit.test.mjs.

const { mock, test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { CAST } = await import("../src/baykus/cast.ts");
const { COVERS } = await import("../src/baykus/clothes.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { FIGURES } = await import("../src/clay/figures/index.ts");
const { closet, dressed } = await import("../src/clay/things/garments.ts");
const { laterHat, laterHats } = await import("../src/clay/things/hats.ts");
const { weigh } = await import("../src/clay/things/kit.ts");
const { wardrobe } = await import("../src/clay/things/clothes.ts");
const { GARMENTS, GARMENT_PREFS, HATS, HEAD_PREFS, OUTFITS, OUTFIT_PREFS, Wardrobe, alsoNow, dressedNow, wornNow } = await import("../src/core/outfit.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(CAST);

/** A canvas that counts what is painted on it and where, in px, and takes everything a drawing asks of it. */
function paper() {
  const kept = [];
  const seen = { painted: 0, points: [], left: Infinity, right: -Infinity };
  let m = [1, 0, 0, 1, 0, 0];
  let path = [];
  const own = { globalAlpha: 1, canvas: {} };
  const by = (a, b, c, d, e, f) => {
    const [A, B, C, D, E, F] = m;
    m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F];
  };
  const at = (x, y) => path.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
  const paint = () => {
    seen.painted++;
    seen.points.push(...path);
    for (let i = 0; i < path.length; i += 2) [seen.left, seen.right] = [Math.min(seen.left, path[i]), Math.max(seen.right, path[i])];
  };
  const gradient = { addColorStop() {} };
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
  const ctx = new Proxy(own, {
    get: (_, name) => own[name] ?? ((...args) => {
      if (args.some((a) => typeof a === "number" && !Number.isFinite(a))) assert.fail(`${String(name)}(${args.join(", ")})`);
      return does[name]?.(...args);
    }),
    set(_, name, value) {
      if (typeof value === "number" && !Number.isFinite(value)) assert.fail(`${String(name)} = ${value}`);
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

const wearing = (theme, piece, garment = null) => {
  const engine = new OwlEngine(3);
  engine.reducedMotion = false;
  engine.ambientIdle = false;
  engine.setSkin(theme);
  engine.setOutfit(piece);
  engine.setGarment(garment);
  return engine;
};

const run = (engine, seconds, each, every = 14) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    engine.update(1 / 60);
    if (each && i % every === 0) each(i / 60);
  }
};

test("ten more for the head and seven for the body, none of them twice, and the first eight as they were", () => {
  assert.equal(HATS.length, 10);
  assert.equal(GARMENTS.length, 7);
  assert.equal(new Set([...OUTFITS, ...HATS, ...GARMENTS]).size, 25, "a name that is two pieces");
  assert.deepEqual(HEAD_PREFS, [...OUTFIT_PREFS, ...HATS]);
  assert.deepEqual(GARMENT_PREFS, ["none", ...GARMENTS]);
  assert.equal(DEFAULT_SETTINGS.mascotGarment, "none", "nobody has something on they did not choose");
  // Each is made in the round, too: the later hats by their name, the garments on whichever figure.
  assert.deepEqual(Object.keys(laterHats()).sort(), HATS.filter((piece) => piece !== "specs").sort());
  for (const piece of [...OUTFITS, ...HATS].filter((piece) => piece !== "specs")) assert.ok(wardrobe()[piece]?.length, `${piece} is in the wardrobe`);
  assert.deepEqual(Object.keys(closet(FIGURES.owl)).sort(), [...GARMENTS].sort());
  for (const piece of COVERS) assert.ok([...OUTFITS, ...HATS].includes(piece), `${piece} covers a head and is no hat`);
});

test("every later piece is drawn on every mascot, whatever that is doing, and at every size", () => {
  for (const theme of THEMES) {
    for (const [i, piece] of [...HATS, ...GARMENTS].entries()) {
      const onHead = HATS.includes(piece);
      const engine = wearing(theme, null);
      let n = 0;
      const draw = () => drawn(engine, n++ % 4 ? 96 : 24);
      run(engine, 0.3);
      // Each with one of the others: what is on its head with something on its body, and the other way round.
      engine.setOutfit(onHead ? piece : HATS[i % HATS.length]);
      engine.setGarment(onHead ? GARMENTS[i % GARMENTS.length] : piece);
      run(engine, 0.5, draw, 5);
      for (const [mood, activity] of [["danger"], ["working", "read"], ["error"], ["finished"], ["idle"]]) {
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
      engine.triggerEmote("surprised");
      run(engine, 0.6, draw, 9);
      run(engine, 2);
      engine.play("own");
      assert.ok(engine.playing, theme);
      run(engine, 2, draw, 20);
      engine.setOutfit(null);
      engine.setGarment(null);
      run(engine, 0.4, draw, 4);
      engine.setMood("sleeping");
      run(engine, 0.3, draw);
    }
  }
});

test("one on its head and one on its body at once, and each comes and goes without the other", () => {
  const painted = (piece, garment) => {
    const engine = wearing("fox", piece, garment);
    run(engine, 1);
    return drawn(engine, 96).painted;
  };
  const [bare, hat, scarf, both] = [painted(null, null), painted("fes", null), painted(null, "scarf"), painted("fes", "scarf")];
  assert.ok(hat > bare && scarf > bare, `a fes ${hat}, a scarf ${scarf}, nothing ${bare}`);
  assert.equal(both - bare, hat - bare + (scarf - bare), "both are all of the one and all of the other");
  const engine = wearing("fox", "fes", "scarf");
  run(engine, 1);
  assert.deepEqual([engine.clothes.piece, engine.garb.worn?.piece], ["fes", "scarf"]);
  engine.setGarment("watch");
  const was = [];
  run(engine, 1, () => was.push(`${engine.clothes.piece} ${engine.garb.worn?.piece ?? "nothing"} ${(engine.garb.worn?.on ?? 0) > 0.5 ? "on" : "off"}`), 1);
  assert.deepEqual(was.filter((s, i) => s !== was[i - 1]), ["fes scarf on", "fes scarf off", "fes watch off", "fes watch on"], "one goes before the next comes, and the hat stays");
  engine.setOutfit(null);
  run(engine, 1);
  assert.deepEqual([engine.clothes.piece, engine.garb.worn?.piece], [null, "watch"]);
  engine.setGarment(null);
  run(engine, 1);
  assert.equal(engine.garb.worn, null);
  assert.equal(drawn(engine, 96).painted, bare, "and then it is as it was");
});

test("a head by itself has nothing on its body, nor has a mascot so small that nobody could tell what it is", () => {
  for (const theme of THEMES) {
    for (const piece of [...HATS, ...GARMENTS]) {
      const onHead = HATS.includes(piece);
      const [bare, worn] = [wearing(theme, null), onHead ? wearing(theme, piece) : wearing(theme, null, piece)];
      const alone = (engine) => {
        const { ctx, seen } = paper();
        engine.drawBust(ctx, 20, 20, 40);
        return seen.points;
      };
      if (!onHead) assert.deepEqual(alone(worn), alone(bare), `${theme}, ${piece}: the head`);
      assert.deepEqual(drawn(worn, 19).points, drawn(bare, 19).points, `${theme}, ${piece}: at 19 px`);
      assert.ok(drawn(worn, 32).painted > drawn(bare, 32).painted, `${theme}, ${piece}: at 32 px it is there`);
    }
  }
});

test("whatever it has on, asleep or held still it comes to rest, and awake it asks for no more drawings than without", () => {
  for (const piece of [...HATS, ...GARMENTS]) {
    const onHead = HATS.includes(piece);
    const engine = onHead ? wearing("fox", piece, "scarf") : wearing("fox", "fes", piece);
    engine.setMood("working");
    engine.setActivity("read");
    run(engine, 1);
    engine.setMood("sleeping");
    run(engine, 9);
    assert.equal(engine.busy, false, `${piece}, asleep`);
    engine.reducedMotion = true;
    engine.setMood("question");
    run(engine, 6);
    assert.equal(engine.busy, false, `${piece}, with reduced motion`);
  }
  const drawings = (piece, garment) => {
    const engine = wearing("fox", piece, garment);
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
  const bare = drawings(null, null);
  for (const [piece, garment] of [["rainhat", "scarf"], ["nightcap", "watch"], ["specs", "cape"], ["fes", "backpack"], ["helmet", "patik"]]) {
    const n = drawings(piece, garment);
    assert.ok(n < bare * 1.06, `${piece} and ${garment}: ${n} drawings a minute, ${bare} without`);
  }
});

test("with reduced motion nothing hops: what it puts on its body fades in where it belongs", () => {
  for (const piece of GARMENTS) {
    const engine = wearing("panda", null);
    engine.reducedMotion = true;
    engine.ambient = false;
    run(engine, 2);
    engine.setGarment(piece);
    let was = null;
    run(engine, 0.6, () => {
      const now = drawn(engine, 96);
      if (was?.points.length === now.points.length) now.points.forEach((v, i) => assert.ok(Math.abs(v - was.points[i]) < 0.02, `${piece} moves`));
      was = now;
    }, 1);
    assert.ok(was.painted > drawn(wearing("panda", null), 96).painted, `${piece} is there`);
  }
});

test("reading glasses slide down its nose while it reads, a wing pushes them up, and looking up puts them back", () => {
  const engine = wearing("owl", "specs");
  run(engine, 1);
  assert.equal(engine.clothes.worn.slid, 0, "before it reads");
  engine.setMood("working");
  engine.setActivity("read");
  const slid = [];
  let pushed = 0;
  run(engine, 16, () => {
    slid.push(engine.clothes.worn.slid);
    pushed = Math.max(pushed, engine.clothes.pushes);
  }, 6);
  assert.ok(Math.max(...slid) > 0.95, `down to the tip of its nose: ${Math.max(...slid)}`);
  assert.ok(pushed > 0.5, `a wing goes up to them: ${pushed}`);
  // Down slowly and up again in no time, twice in those sixteen seconds.
  const ups = slid.filter((v, i) => i > 0 && v < 0.05 && slid[i - 1] >= 0.05).length;
  assert.equal(ups, 2, slid.map((v) => v.toFixed(1)).join(" "));
  for (let i = 1; i < slid.length; i++) assert.ok(slid[i] - slid[i - 1] < 0.03, "and never down with a jerk");
  engine.setActivity(null);
  engine.setMood("idle");
  run(engine, 1.5);
  assert.ok(engine.clothes.worn.slid < 0.01, "it looks up, and they are where they belong");
  // Held still, they are a little way down the nose of one that reads, and stay there.
  engine.reducedMotion = true;
  engine.setMood("working");
  engine.setActivity("read");
  run(engine, 9);
  const held = engine.clothes.worn.slid;
  run(engine, 9);
  assert.ok(held > 0.3 && held < 0.9 && engine.clothes.worn.slid === held, `held still: ${held}, then ${engine.clothes.worn.slid}`);
  assert.equal(engine.busy, false);
  // They are glasses and no hat: nothing that grows on a head lies down under them, and its own reading glasses stay off.
  assert.ok(!COVERS.has("specs"));
});

test("a rain hat lets go of a drop when it is shaken, one at a time, and none while it is calm", () => {
  const engine = wearing("fox", "rainhat");
  run(engine, 2);
  let [drops, was, falling] = [0, -1, 0];
  const look = () => {
    const drip = engine.clothes.worn.drip;
    if (drip >= 0 && was < 0) drops++;
    if (drip >= 0) falling++;
    assert.ok(drip === -1 || (drip >= 0 && drip <= 1.001), `a drop at ${drip}`);
    was = drip;
  };
  run(engine, 8, look, 1);
  assert.equal(drops, 0, "calm, it is dry");
  engine.triggerEmote("surprised");
  run(engine, 3, look, 1);
  assert.equal(drops, 1, "a start shakes one off");
  assert.ok(falling > 20 && falling < 90, `it falls for about a second: ${falling} frames`);
  engine.walk = 1;
  run(engine, 6, look, 1);
  engine.walk = 0;
  assert.ok(drops >= 2 && drops <= 6, `on its way, now and then: ${drops - 1} in six seconds`);
  engine.setMood("sleeping");
  run(engine, 9);
  assert.equal(engine.busy, false);
  assert.equal(engine.clothes.worn.drip, -1, "asleep nothing drips");
});

test("the season brings a scarf with its knitted hat and a bow tie with its party hat, and never over what was chosen", () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const days = Array.from({ length: 366 }, (_, i) => new Date(2028, 0, 1 + i, 12));
  const along = new Map();
  for (const day of days) {
    const hat = wornNow("season", day);
    const also = alsoNow("season", "none", day);
    if (also) along.set(hat, also);
    else assert.ok(!["beanie", "beret", "party"].includes(hat), `${hat} without what goes with it on ${day.toDateString()} in ${zone}`);
    // Whoever chose something for the body has that, whatever the day; whoever chose a hat gets nothing with it.
    assert.equal(alsoNow("season", "cape", day), "cape");
    assert.equal(alsoNow("beanie", "none", day), null);
    assert.equal(alsoNow("none", "none", day), null);
    assert.deepEqual(dressedNow({ mascotOutfit: "kalpak", mascotGarment: "patik" }, day), ["kalpak", "patik"]);
  }
  assert.equal(along.get("party"), "bowtie", "the turn of the year is the same two days everywhere");
  for (const [hat, also] of along) assert.equal(also, { beanie: "scarf", beret: "scarf", party: "bowtie" }[hat], `${hat} brings ${also}`);
});

test("a wardrobe says what is on the body too, at once and once", () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: new Date(2026, 5, 10, 10).getTime() });
  try {
    const put = [];
    const wardrobe = new Wardrobe((outfit, yarn, also) => void put.push([outfit, yarn, also]));
    wardrobe.choose("fes", undefined, "scarf");
    wardrobe.choose("fes", undefined, "scarf");
    assert.deepEqual(put, [["fes", null, "scarf"]], "a setting saved for another reason changes nothing");
    wardrobe.choose("fes", undefined, "watch");
    wardrobe.choose("none", undefined, "watch");
    wardrobe.choose("none");
    assert.deepEqual(put.slice(1), [["fes", null, "watch"], [null, null, "watch"], [null, null, null]]);
  } finally {
    mock.timers.reset();
  }
});

// ── In the round ──────────────────────────────────────────────────────────────

/** How near a piece comes to the sides of its box: what reaches them is cut off there. `open`: but for its lower side, where a hat is in the head it sits on. */
function room({ form }, open = false) {
  const { solid, from, to } = form;
  let least = Infinity;
  const N = 12;
  for (let side = 0; side < 3; side++) {
    const [a, b] = [0, 1, 2].filter((i) => i !== side);
    for (const end of [from, to]) for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      if (open && side === 1 && end === to) continue;
      const at = [0, 0, 0];
      [at[side], at[a], at[b]] = [end[side], from[a] + ((to[a] - from[a]) * i) / N, from[b] + ((to[b] - from[b]) * j) / N];
      least = Math.min(least, solid(...at));
    }
  }
  return least;
}

const ONE = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
/** Something to show things on that only writes down what it is shown: which piece, how much of it, how far it is bent, and by which name it swings. */
function shown() {
  const bits = [];
  return {
    bits,
    bones: { root: ONE, body: ONE, head: ONE, limbs: [ONE, ONE], feet: [ONE, ONE], here: 1, shade() {} },
    bit(bit, bone, fade = 1, tint = undefined, bend = [0, 0, 0], name = "") {
      assert.ok(bone.every(Number.isFinite), `${name}: a bone that is nowhere`);
      assert.ok(bend.every(Number.isFinite), `${name}: bent by ${bend}`);
      bits.push({ bit, fade, tint, bend, name });
      return true;
    },
  };
}
const stages = new Map();
/** A frame as the engine tells a figure of it: that mascot standing there awake, by day, a hundred px wide, unless something else is said. */
function frame(name, more = {}) {
  let engine = stages.get(name);
  if (!engine) {
    stages.set(name, (engine = wearing(name, null)));
    run(engine, 0.5);
    drawn(engine, 96);
  }
  const g = Object.assign(Object.create(Object.getPrototypeOf(engine.stage)), engine.stage, { px: 1, still: false, pace: 0, haste: 1, lag: 0, aloft: 0, asleep: 0, night: 0, alone: false, scare: 0, ...more });
  return { ...engine.posed({}), g };
}
const on = (piece) => ({ piece, on: 1, sway: 0 });

test("no later hat is cut off by the box it is cast in, and none weighs more than the heaviest of the first eight", () => {
  const first = Math.max(...OUTFITS.map((piece) => wardrobe()[piece].reduce((sum, bit) => sum + weigh(bit).corners, 0)));
  assert.ok(first > 1000 && first < 2600, `the heaviest of the first eight has ${first} corners`);
  for (const [name, bits] of Object.entries(laterHats())) {
    let corners = 0;
    for (const [i, bit] of bits.entries()) {
      assert.ok(room(bit, true) > 0.4, `${name}, piece ${i}: ${room(bit, true)}`);
      const { corners: n } = weigh(bit);
      assert.ok(n > 20, `${name}, piece ${i}: there is nothing of it`);
      corners += n;
    }
    assert.ok(corners <= first, `${name} has ${corners} corners, and the heaviest of the first eight ${first}`);
  }
});

test("what is worn on a body is made to every figure there is: whole inside its box, and light", () => {
  const figures = Object.entries(FIGURES).filter(([, figure]) => figure);
  assert.equal(figures.length, Object.keys(MASCOT_THEMES).length);
  for (const [name, figure] of figures) {
    for (const [piece, bits] of Object.entries(closet(figure))) {
      for (const [i, bit] of bits.entries()) {
        const wide = bit.form.to.map((v, k) => v - bit.form.from[k]);
        assert.ok(wide.every((n) => n > 1 && n < 170), `${name}, ${piece}, piece ${i}: a box of ${wide.map(Math.round)}`);
        assert.ok(room(bit) > 0.25, `${name}, ${piece}, piece ${i} is cut off: ${room(bit)}`);
      }
    }
  }
  // Cast, on a few that are as unlike each other as they come: a body, a ring of its own, all head, glass.
  for (const name of ["owl", "seal", "lantern", "lokum", "tea"]) {
    for (const [piece, bits] of Object.entries(closet(FIGURES[name]))) {
      let corners = 0;
      for (const [i, bit] of bits.entries()) {
        const { corners: n } = weigh(bit);
        assert.ok(n > 12, `${name}, ${piece}, piece ${i}: there is nothing of it`);
        corners += n;
      }
      assert.ok(corners < 3_800, `${name}: ${piece} has ${corners} corners`);
    }
  }
});

test("every garment is shown on every figure, walking and flying too, and what hangs from it swings by a name of its own", () => {
  for (const [name, figure] of Object.entries(FIGURES)) {
    for (const piece of GARMENTS) {
      for (const g of [{}, { pace: 1, haste: 1.6, lag: 0.3 }, { aloft: 1, lag: -0.4 }, { still: true }]) {
        const to = shown();
        const how = frame(name, g);
        // One that rolls on its way is a ball just then, and has put everything away.
        if ((figure.tucked?.(how) ?? 0) > 0.05) continue;
        dressed(to, figure, how, on(piece), 0.5, "#59c2ff");
        assert.ok(to.bits.length > 0, `${name}: nothing of its ${piece}`);
        const loose = to.bits.filter(({ bit }) => bit.loose && bit.root);
        for (const { name: swings } of loose) assert.ok(swings, `${name}, ${piece}: something hangs there and cannot swing`);
        assert.equal(new Set(loose.map((one) => one.name)).size, loose.length, `${name}, ${piece}: two that swing as one`);
      }
      // So small that nobody could tell what it is, it has none; and half on, it is half there.
      const [tiny, half] = [shown(), shown()];
      dressed(tiny, figure, frame(name, { px: 100 / 19 }), on(piece));
      assert.equal(tiny.bits.length, 0, `${name}, ${piece}: at 19 px`);
      dressed(half, figure, frame(name), { piece, on: 0.3, sway: 0 });
      assert.ok(half.bits.every(({ fade }) => fade > 0.3 && fade < 0.7), `${name}, ${piece}: half on`);
    }
  }
});

test("a scarf's long end trails when it runs, a cape flies, and what hangs there hangs when it stands", () => {
  const bend = (piece, what, g) => {
    const to = shown();
    dressed(to, FIGURES.fox, frame("fox", g), on(piece));
    const found = to.bits.find(({ name }) => name === what);
    assert.ok(found, `${piece} has no ${what}`);
    return found.bend;
  };
  // A bend about x sends a hanging end to the back with a sign that depends on which way the piece was made: the scarf's end is turned round.
  const [stands, walks, runs] = [bend("scarf", "scarf-long", {}), bend("scarf", "scarf-long", { pace: 1, haste: 1 }), bend("scarf", "scarf-long", { pace: 1, haste: 1.7 })];
  assert.ok(Math.abs(stands[0]) < 0.2, `standing it hangs: ${stands[0]}`);
  assert.ok(Math.abs(walks[0]) > Math.abs(stands[0]) + 0.8, `walking it trails: ${walks[0]}`);
  assert.ok(Math.abs(runs[0]) > Math.abs(walks[0]) + 0.5, `and further the faster it goes: ${runs[0]}`);
  assert.equal(Math.sign(runs[0]), Math.sign(walks[0]));
  assert.deepEqual(bend("scarf", "scarf-long", { pace: 1, haste: 1.7, still: true }), stands, "held still, it hangs");
  const [hangs, flies, lands] = [bend("cape", "cape", {})[0], bend("cape", "cape", { pace: 1, haste: 1.5 })[0], bend("cape", "cape", { aloft: 1 })[0]];
  assert.ok(Math.abs(hangs) < 0.05 && flies > 0.6 && lands > 0.3, `a cape: ${hangs}, ${flies}, ${lands}`);
  // A scarf and a bow tie are of the session's colour, so that they hide none of it; the rest keeps its own.
  for (const piece of GARMENTS) {
    const to = shown();
    dressed(to, FIGURES.fox, frame("fox"), on(piece), 0, "#59c2ff");
    const tinted = to.bits.some(({ tint }) => tint);
    assert.equal(tinted, piece === "scarf" || piece === "bowtie", piece);
  }
});

test("drawn in, a figure has put away what it wears on its body; out again, it has it on", () => {
  for (const [name, inn] of [["phoenix", { asleep: 1 }], ["tortoise", { asleep: 1 }], ["hedgehog", { asleep: 1 }]]) {
    const figure = FIGURES[name];
    assert.ok(figure.tucked, `${name} says how far it is drawn in`);
    assert.ok(figure.tucked(frame(name)) < 0.02, `${name}, awake`);
    if (figure.tucked(frame(name, inn)) < 0.9) continue; // Not every one of them sleeps drawn in.
    for (const piece of GARMENTS) {
      const [away, out] = [shown(), shown()];
      dressed(away, figure, frame(name, inn), on(piece));
      dressed(out, figure, frame(name), on(piece));
      assert.equal(away.bits.length, 0, `${name}, ${piece}: on an egg, a ball, a shell`);
      assert.ok(out.bits.length > 0, `${name}, ${piece}`);
    }
  }
  assert.ok(FIGURES.phoenix.tucked(frame("phoenix", { asleep: 1 })) > 0.9, "a phoenix sleeps as an egg");
});

test("a helmet's lamp is lit at night and dark by day, and a nightcap's end hangs lower asleep", () => {
  const bits = (piece, g) => {
    const to = shown();
    laterHat(piece, to, ONE, 1, { g: frame("owl", g).g, late: 0, drip: -1 });
    return to.bits;
  };
  const [day, night] = [bits("helmet", { night: 0 }), bits("helmet", { night: 1 })];
  const glows = (all) => all.filter(({ bit }) => (bit.stuff.glows ?? 0) > 0).length;
  assert.equal(glows(day), 0, "by day nothing of it shines");
  assert.ok(glows(night) >= 1, "at night its lamp does");
  assert.ok(night.length > day.length || glows(night) > glows(day));
  const tail = (g) => bits("nightcap", g).find(({ name }) => name === "nightcap").bend[2];
  assert.ok(tail({ asleep: 1 }) > tail({ asleep: 0 }) + 0.15, "asleep its end hangs lower");
  assert.equal(tail({ asleep: 1, still: true }), tail({ asleep: 0 }), "but for one that is held still");
  // A drop on its way down is one more thing to see than the two that hang.
  const drops = (drip) => { const to = shown(); laterHat("rainhat", to, ONE, 1, { g: frame("owl").g, late: 0, drip }); return to.bits.length; };
  assert.ok(drops(0.5) >= drops(-1), "a falling drop is shown");
});
