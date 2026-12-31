// A sign of what the mascot has in mind (src/baykus/signs.ts, and the engine that shows it): it stands over its
// head for a moment, in a colour of its own, for every one of the thirty and at every size, inside its window and
// never over its face; nothing of its own stands there while something waits for its user. Asleep it dreams in a
// small cloud where its z's are. With less movement both only fade in and out.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DESK, Room, tall } from "./room.mjs";

const { SIGNS, SIGN_OF, AIMS } = await import("../src/baykus/aim.ts");
const { CAST } = await import("../src/baykus/cast.ts");
const { SIGNS: GROUNDS, signColors, standOn, standsOn } = await import("../src/baykus/ground.ts");
const { OwlEngine } = await import("../src/baykus/owl.ts");
const { drawSign, ownTint } = await import("../src/baykus/signs.ts");
const { MASCOT_THEMES } = await import("../src/core/mascot-theme.ts");

const THEMES = Object.keys(MASCOT_THEMES);
/** As small and as large as the mascot on the desktop can be made, and as it comes. */
const SIZES = [48, 96, 192];

/** A mascot that stands there, `w` wide, with a room that counts only what is painted in `colours`. */
function mascot(theme, w = 96, { still = false, seed = 5 } = {}) {
  const engine = new OwlEngine(seed);
  engine.reducedMotion = still;
  engine.ambient = false;
  engine.setSkin(theme);
  engine.draw(new Room(), w, tall(w));
  const step = (seconds) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) engine.update(1 / 60);
  };
  /** How far what is painted in these colours reaches just now; null: nothing is. */
  const reach = (colours) => {
    const room = new Room(new Set(colours));
    engine.draw(room, w, tall(w));
    assert.equal(room.depth, 0, `${theme}: a save without its restore`);
    assert.equal(room.globalAlpha, 1, `${theme}: left faded`);
    return room.reach(w, tall(w));
  };
  return { engine, step, reach };
}

/** How light a colour is, 0 to 1, as eyes take it. */
function light(hex) {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

test("there are six of them, one for each thing it may be about", () => {
  assert.deepEqual([...SIGNS], ["heart", "eye", "window", "spark", "moon", "note"]);
  assert.deepEqual(AIMS.map((aim) => SIGN_OF[aim]), ["heart", "eye", "window", "spark", "moon", "note"]);
});

test("each mascot has a colour of its own for them, which shows on the ground it stands before", () => {
  const tints = new Map();
  for (const theme of THEMES) {
    for (const ground of ["dark", "light", "any"]) {
      const tint = ownTint(CAST[theme].colors, ground);
      assert.match(tint, /^#[0-9a-f]{6}$/, `${theme} on ${ground}: ${tint}`);
      // The edge round a sign is the ground's own colour: against that it has to be seen.
      assert.ok(contrast(tint, GROUNDS[ground].edge) >= 2.3, `${theme} on ${ground}: ${tint} on ${GROUNDS[ground].edge} is ${contrast(tint, GROUNDS[ground].edge).toFixed(2)}`);
    }
    // Where nobody knows what lies behind it, it shows on a light desktop and on a dark one; before something in
    // between it is as plain as the signs it always had there, whose edge is white for that.
    const tint = ownTint(CAST[theme].colors, "any");
    for (const desk of ["#ffffff", "#f4f6fb", "#1b1f29", "#000000"]) assert.ok(contrast(tint, desk) >= 2.2, `${theme}: ${tint} on a desktop of ${desk} is ${contrast(tint, desk).toFixed(2)}`);
    const { edge: _, ink: __, huff: ___, ...always } = GROUNDS.any;
    const least = Math.min(...Object.values(always).map((one) => contrast(one, "#c3d0e6")));
    assert.ok(contrast(tint, "#c3d0e6") >= least - 0.02, `${theme}: ${tint} on a pale desktop is ${contrast(tint, "#c3d0e6").toFixed(2)}, and the faintest of the others ${least.toFixed(2)}`);
    // Light before the dark island, dark before the light one.
    assert.ok(light(ownTint(CAST[theme].colors, "dark")) > light(ownTint(CAST[theme].colors, "light")), theme);
    tints.set(theme, ownTint(CAST[theme].colors, "any"));
  }
  // Not one colour for all of them: an owl's is not an octopus's.
  assert.ok(new Set(tints.values()).size >= 20, `${new Set(tints.values()).size} colours for thirty`);
  for (const [a, b] of [["owl", "octopus"], ["fox", "nazar"], ["dragon", "stork"], ["panda", "ghost"]]) assert.notEqual(tints.get(a), tints.get(b), `${a} and ${b}`);
});

test("each of the six is drawn for each of the thirty at every size, over its head, inside its window and never over its eyes", () => {
  for (const theme of THEMES) {
    const { eye } = CAST[theme];
    for (const w of SIZES) {
      for (const sign of SIGNS) {
        const { engine, step, reach } = mascot(theme, w);
        step(0.5);
        const colours = [engine.signInks().tint];
        assert.equal(reach(colours), null, `${theme}: something is in its sign's colour before there is a sign`);
        assert.equal(engine.sign(sign), true);
        assert.equal(engine.showing, sign);
        let seen = 0;
        for (let t = 0; t < 2.2; t += 0.1) {
          step(0.1);
          const far = reach(colours);
          if (far === null) continue;
          seen++;
          const where = `${theme} at ${w}, ${sign}, ${t.toFixed(1)} s`;
          assert.ok(far.top >= DESK.top && far.left >= DESK.left && far.right <= DESK.right, `${where}: out of its window: ${JSON.stringify(far)}`);
          // Above its eyes, or beside its head where the room above is taken: never on them.
          const beside = far.left >= eye.x + eye.r - 3 || far.right <= -eye.x - eye.r + 3;
          assert.ok(far.bottom <= eye.y - eye.r + 3 || beside, `${where}: over its eyes: ${JSON.stringify(far)}, and they begin at ${(eye.y - eye.r).toFixed(1)}`);
          // Large enough to be read: a sixth of its width across, or as high.
          if (t > 0.4 && t < 1.6) assert.ok(Math.max(far.right - far.left, far.bottom - far.top) >= 14, `${where}: ${JSON.stringify(far)}`);
        }
        // For a moment, and long enough to be seen by somebody who looks up at it.
        assert.ok(seen >= 16, `${theme} at ${w}, ${sign}: seen in ${seen} of 22 looks`);
        step(0.3);
        assert.equal(engine.showing, null, `${theme}: ${sign} stays`);
        assert.equal(reach(colours), null);
        step(3);
        assert.ok(engine.calm, `${theme}: after ${sign} it does not come to rest`);
      }
    }
  }
});

test("a sign is another shape for each of the six, and none of them is a letter", () => {
  const boxes = SIGNS.map((sign) => {
    const room = new Room();
    drawSign(room, sign, 0, 0, 20, { tint: "#336699", ground: "#ffffff" }, 1.5);
    assert.ok(room.painted >= 2, sign);
    const [left, top, right, bottom] = room.box;
    // Each of them about as large as it is asked to be, round where it is asked to be.
    assert.ok(right - left > 12 && right - left < 30 && bottom - top > 10 && bottom - top < 30, `${sign}: ${[left, top, right, bottom]}`);
    assert.ok(Math.abs((left + right) / 2) < 3.5 && Math.abs((top + bottom) / 2) < 3.5, `${sign} is off its middle: ${[left, top, right, bottom]}`);
    return [left, top, right, bottom].map((v) => v.toFixed(1)).join(" ") + ` ${room.painted}`;
  });
  assert.ok(new Set(boxes).size >= 5, boxes.join(" | "));
  const text = readFileSync(new URL("../src/baykus/signs.ts", import.meta.url), "utf8").replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "");
  for (const letters of ["fillText", "strokeText", "font", "drawImage"]) assert.ok(!text.includes(letters), `signs.ts has ${letters}`);
});

test("nothing of its own stands over its head while something waits for its user, and what stood there goes at once", () => {
  for (const mood of ["approval", "danger", "question"]) {
    const { engine, step, reach } = mascot("owl");
    engine.setMood(mood);
    step(0.5);
    assert.equal(engine.sign("heart"), false, mood);
    assert.equal(engine.showing, null);
    // And one that stands there when the request comes is gone with the next step.
    engine.setMood("idle");
    step(0.5);
    assert.equal(engine.sign("heart"), true);
    step(0.4);
    assert.ok(reach([engine.signInks().tint]) !== null);
    engine.setMood(mood);
    step(1 / 60);
    assert.equal(engine.showing, null, `${mood}: the sign stays`);
    assert.equal(reach([engine.signInks().tint]), null);
  }
  // What its user has decided is shown, and nothing beside it.
  for (const decided of ["approve", "deny"]) {
    const { engine, step } = mascot("fox");
    step(0.3);
    assert.equal(engine.sign("eye"), true);
    engine.triggerEmote(decided);
    step(1 / 60);
    assert.equal(engine.showing, null, decided);
    assert.equal(engine.sign("eye"), false, decided);
  }
  // Its bubble opens where the sign stands: it is taken away.
  const { engine, step } = mascot("panda");
  step(0.3);
  engine.sign("note");
  engine.unsign();
  assert.equal(engine.showing, null);
  // What is no sign is nothing.
  for (const not of ["", "letter", "❤", null, 7]) assert.equal(engine.sign(not), false, String(not));
  assert.equal(engine.dream("heart"), false, "only a sleeper dreams");
});

test("asleep it dreams in a small cloud where its z's are: inside its window for all thirty at every size, and gone when it wakes", () => {
  for (const theme of THEMES) {
    for (const w of SIZES) {
      const { engine, step, reach } = mascot(theme, w);
      engine.setMood("sleeping");
      step(3);
      const FX = signColors();
      const tint = engine.signInks(true).tint;
      assert.equal(engine.dream("window"), true);
      let [clouds, signs] = [0, 0];
      for (let t = 0; t < 5.6; t += 0.2) {
        step(0.2);
        const where = `${theme} at ${w}, ${t.toFixed(1)} s into its dream`;
        const cloud = reach([FX.edge, FX.z, tint]);
        if (cloud === null) continue;
        clouds++;
        assert.ok(cloud.top >= DESK.top && cloud.left >= DESK.left && cloud.right <= DESK.right, `${where}: out of its window: ${JSON.stringify(cloud)}`);
        const sign = reach([tint]);
        if (sign === null) continue;
        signs++;
        // What it dreams of lies in its cloud.
        assert.ok(sign.top >= cloud.top && sign.bottom <= cloud.bottom && sign.left >= cloud.left && sign.right <= cloud.right, `${where}: the sign is out of its cloud`);
        if (t > 1.4 && t < 4.2) assert.ok(sign.right - sign.left >= 9 && cloud.right - cloud.left >= 26, `${where}: too small to see: ${JSON.stringify(sign)}`);
      }
      assert.ok(clouds >= 20 && signs >= 16, `${theme} at ${w}: a cloud in ${clouds} looks, a sign in ${signs}`);
      step(0.4);
      assert.equal(engine.showing, null, `${theme}: it dreams on`);
      step(4);
      assert.ok(engine.calm && !engine.busy, `${theme}: after its dream it does not come to rest`);
    }
  }
  // Woken in the middle of it, the dream is gone with the sleep.
  const { engine, step, reach } = mascot("owl");
  engine.setMood("sleeping");
  step(3);
  engine.dream("heart");
  step(2);
  assert.equal(engine.showing, "heart");
  engine.setMood("idle");
  step(1 / 60);
  assert.equal(engine.showing, null);
  assert.equal(reach([engine.signInks(true).tint]), null);
});

test("with less movement a sign and a dream only fade in and out: nothing rises, grows or sways", () => {
  const { engine, step, reach } = mascot("owl", 96, { still: true });
  step(0.5);
  const tint = engine.signInks().tint;
  engine.sign("spark");
  const seen = [];
  for (let t = 0; t < 1.8; t += 0.1) {
    step(0.1);
    const far = reach([tint]);
    if (far !== null) seen.push([far.left, far.top, far.right, far.bottom].map((v) => v.toFixed(2)).join(" "));
  }
  assert.ok(seen.length >= 10, `seen in ${seen.length} looks`);
  assert.equal(new Set(seen).size, 1, `it moves: ${[...new Set(seen)].join(" | ")}`);
  engine.setMood("sleeping");
  step(3);
  engine.dream("moon");
  const dreamt = [];
  for (let t = 0; t < 5.5; t += 0.25) {
    step(0.25);
    const far = reach([engine.signInks(true).tint]);
    if (far !== null) dreamt.push([far.left, far.top, far.right, far.bottom].map((v) => v.toFixed(2)).join(" "));
  }
  assert.ok(dreamt.length >= 12, `dreamt in ${dreamt.length} looks`);
  assert.equal(new Set(dreamt).size, 1, `its dream moves: ${[...new Set(dreamt)].join(" | ")}`);
});

test("a sign is in the colours of the ground the page stands on, and asleep nothing is drawn more often for a dream than a dream needs", () => {
  const was = standsOn();
  try {
    for (const ground of ["dark", "light", "any"]) {
      standOn(ground);
      const { engine, step, reach } = mascot("ghost");
      step(0.4);
      assert.equal(engine.signInks().tint, ownTint(CAST.ghost.colors, ground));
      assert.equal(engine.signInks().ground, GROUNDS[ground].edge);
      engine.sign("heart");
      step(0.6);
      assert.ok(reach([ownTint(CAST.ghost.colors, ground)]) !== null, ground);
    }
  } finally {
    standOn(was);
  }
  const { engine, step } = mascot("owl");
  engine.ambient = true;
  engine.setMood("sleeping");
  step(4);
  assert.ok(!engine.busy, "asleep it draws on");
  engine.dream("note");
  assert.ok(engine.busy, "its dream is not drawn");
  step(0.5);
  assert.ok(engine.pause(96) >= 25, `in the first moment every ${engine.pause(96)} ms`);
  step(1.5);
  assert.ok(engine.pause(96) >= 55, `it hardly moves, and is drawn every ${engine.pause(96)} ms`);
  step(3);
  assert.equal(engine.pause(96), 25, "it goes as it came");
  step(1);
  assert.ok(!engine.busy && engine.showing === null, "after its dream it draws on");

  // A sign over its head: every other frame while it rises and while it fades, and less often while it stands there.
  const awake = mascot("owl");
  awake.step(2);
  const before = awake.engine.pause(96);
  awake.engine.sign("heart");
  awake.step(0.3);
  assert.equal(awake.engine.pause(96), 25);
  awake.step(0.9);
  assert.ok(awake.engine.pause(96) >= 45 && awake.engine.pause(96) <= before, `while it stands every ${awake.engine.pause(96)} ms`);
  awake.step(0.75);
  assert.equal(awake.engine.pause(96), 25);
  awake.step(0.5);
  assert.equal(awake.engine.showing, null);
  awake.step(3);
  assert.equal(awake.engine.pause(96), before, "afterwards as often as before");
  // With less movement it only waits there for its end.
  const still = mascot("owl", 96, { still: true });
  still.step(1);
  still.engine.sign("heart");
  still.step(1.2);
  assert.ok(still.engine.pause(96) >= 100, `it stands still, and is drawn every ${still.engine.pause(96)} ms`);
  still.step(1.5);
  assert.ok(still.engine.showing === null && !still.engine.busy);
  still.engine.setMood("sleeping");
  still.step(3);
  still.engine.dream("moon");
  still.step(2);
  assert.ok(still.engine.pause(96) >= 200, `its dream stands still, and is drawn every ${still.engine.pause(96)} ms`);
});

test("a sign floats free of whatever the head has on it, in every outfit of every mascot, inside its window", async () => {
  const { Headroom } = await import("../src/baykus/headroom.ts");
  const { OUTFITS } = await import("../src/core/outfit.ts");
  let [large, beside, all, worst] = [0, 0, 0, 0];
  const tight = [];
  for (const theme of THEMES) {
    for (const outfit of [null, ...OUTFITS]) {
      for (const w of SIZES) {
        const engine = new OwlEngine(5);
        engine.reducedMotion = false;
        engine.ambient = false;
        engine.setSkin(theme);
        engine.setOutfit(outfit);
        engine.draw(new Room(), w, tall(w));
        for (let i = 0; i < 90; i++) engine.update(1 / 60);
        engine.draw(new Room(), w, tall(w));
        // The figure as it stands, measured apart from the engine's own look at it.
        const high = tall(w) / (w / 100);
        const room = new Headroom(50, high / 2);
        engine.draw(room, 100, high);
        assert.equal(engine.sign("window"), true);
        const at = engine.signed.at;
        const where = `${theme} in ${outfit ?? "nothing"} at ${w}`;
        assert.ok(at !== null, `${where}: no room for a sign anywhere`);
        const k = Math.min(1.9, Math.max(1, 0.36 / (w / 100)));
        const half = at.size / 2 + 2.3 * k;
        // Over the figure by no more than a few hundredths of its width: about two pixels on the desktop.
        const over = at.y + half - room.top(at.x, half);
        worst = Math.max(worst, over);
        if (over > 0.5) tight.push(`${where}: ${over.toFixed(1)}`);
        // A few hundredths at most, and only where the figure fills its window to the top.
        assert.ok(over <= 4, `${where}: the sign is ${over.toFixed(1)} into the figure`);
        assert.ok(at.y - half >= DESK.top && at.x - half >= DESK.left && at.x + half <= DESK.right, `${where}: out of its window: ${JSON.stringify(at)}`);
        assert.ok(at.size >= 20 * k - 0.01, `${where}: ${at.size.toFixed(1)} across`);
        all++;
        if (at.size >= 27 * k - 0.01) large++;
        if (at.x !== 0) beside++;
      }
    }
  }
  // Larger wherever there is room for that, which is for most; and beside the crown where a hat fills the room above.
  assert.ok(large > all / 2, `${large} of ${all} at full size`);
  assert.ok(beside > all / 5, `${beside} of ${all} beside the crown`);
  assert.ok(tight.length <= all / 50, `${tight.length} of ${all} touch the figure: ${tight.join("; ")}`);
  if (process.env.NOBI_SAYS) console.log(`${all} looks: ${large} at full size, ${beside} beside the crown, ${tight.length} touch (${tight.join("; ")}), the worst by ${worst.toFixed(1)}`);
});

test("the side it stands on, where it stands beside the crown, is the one its face isn't turned to", () => {
  const side = (look) => {
    const engine = new OwlEngine(5);
    engine.reducedMotion = false;
    engine.ambient = false;
    engine.setSkin("tea");
    engine.draw(new Room(), 96, tall(96));
    engine.lookX = look;
    for (let i = 0; i < 120; i++) engine.update(1 / 60);
    engine.draw(new Room(), 96, tall(96));
    engine.sign("heart");
    return Math.sign(engine.signed.at.x);
  };
  assert.equal(side(0.9), -1);
  assert.equal(side(-0.9), 1);
});
