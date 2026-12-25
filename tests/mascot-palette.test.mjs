// The colours of the two tones (src/tones.css) and of the mascots in them
// (src/core/mascot-theme.ts): everything written in one of them must read on
// every surface it can lie on, by day and by night, whichever mascot is chosen.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { readFileSync } = await import("node:fs");
const { MASCOT_THEMES, mascotPalette, contrast } = await import("../src/core/mascot-theme.ts");

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const themes = Object.keys(MASCOT_THEMES);
const TONES = ["night", "day"];

const tones = read("src/tones.css");
/** The variables a rule sets, by name. */
function values(selector) {
  const from = tones.indexOf(`${selector} {`);
  assert.ok(from >= 0, `${selector} is there`);
  const body = tones.slice(from, tones.indexOf("}", from));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const night = values(":root");
const day = { ...night, ...values(':root[data-tone="day"]') };
const base = { night, day };

/** A colour as [r, g, b, a]. */
function colour(text) {
  if (text.startsWith("#")) return [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16)).concat(1);
  const n = text.match(/[\d.]+/g).map(Number);
  return n.length === 3 ? [...n, 1] : n;
}
/** `top` drawn over `under`. */
const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));

test("both tones say every colour the other does", () => {
  const own = values(':root[data-tone="day"]');
  const shared = ["--sans", "--display", "--mono"];
  const missing = Object.keys(night).filter((k) => !(k in own) && !shared.includes(k));
  assert.deepEqual(missing, []);
});

test("the defaults are the owl's own colours", () => {
  for (const tone of TONES) {
    for (const [key, value] of Object.entries(mascotPalette("owl", tone))) {
      assert.equal(base[tone][key], value, `${key} by ${tone}`);
    }
  }
});

test("words read on every surface, in both tones, with every mascot", () => {
  const words = [
    "--text", "--strong", "--text-2", "--muted", "--accent",
    "--red-ink", "--orange-ink", "--amber-ink", "--green-ink", "--blue-ink", "--violet-ink", "--hear-ink",
  ];
  const veils = ["--sunk", "--raised"];
  for (const tone of TONES) {
    for (const theme of themes) {
      const p = { ...base[tone], ...mascotPalette(theme, tone) };
      for (const ground of ["--bg", "--page", "--panel", "--over"]) {
        const plain = colour(p[ground]).slice(0, 3);
        const surfaces = [[ground, plain], ...veils.map((v) => [`${v} on ${ground}`, over(colour(p[v]), plain)])];
        for (const [name, surface] of surfaces) {
          for (const word of words) {
            const ratio = contrast(over(colour(p[word]), surface), surface);
            // Second-rank words on a veil on a panel: nowhere under 4.5, bar a hair of rounding.
            assert.ok(ratio >= 4.45, `${theme} by ${tone}: ${word} on ${name} is ${ratio.toFixed(2)}:1`);
          }
        }
      }
    }
  }
});

test("what is filled carries words that read", () => {
  for (const tone of TONES) {
    const b = base[tone];
    for (const theme of themes) {
      const p = mascotPalette(theme, tone);
      const light = colour(p["--accent-rgb"]).slice(0, 3);
      const ratio = contrast(colour(p["--on-accent"]).slice(0, 3), light);
      assert.ok(ratio >= 7, `${theme} by ${tone}: words on its light are ${ratio.toFixed(2)}:1`);
    }
    const key = contrast(colour(b["--on-key"]).slice(0, 3), colour(b["--key"]).slice(0, 3));
    assert.ok(key >= 12, `the answering button by ${tone} is ${key.toFixed(2)}:1`);
    for (const level of ["--high", "--critical"]) {
      const ratio = contrast(colour(b["--on-level"]).slice(0, 3), colour(b[level]).slice(0, 3));
      // Large or bold words only (3:1): a pressed "Stop all", a marker.
      assert.ok(ratio >= 3, `${level} by ${tone} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("every value is a plain colour: older WebKit has no color-mix()", () => {
  for (const path of ["src/tones.css", "src/style.css", "src/settings/settings.css"]) {
    assert.ok(!/color-mix/.test(read(path)), path);
  }
  for (const tone of TONES) {
    for (const theme of themes) {
      for (const [key, value] of Object.entries(mascotPalette(theme, tone))) {
        assert.match(value, /^(#[0-9a-f]{6}|\d+, \d+, \d+)$/, `${theme} by ${tone}, ${key}`);
      }
    }
  }
});

test("a command is shown letter by letter: no font draws two of them as one", () => {
  // `font:` puts ligatures back to the font's own, so each rule that names the
  // command font by it has to turn them off itself.
  for (const path of ["src/style.css", "src/settings/settings.css"]) {
    for (const [, selector, body] of read(path).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!body.includes("var(--mono)")) continue;
      assert.match(body, /font-variant-ligatures:\s*none/, `${path}: ${selector.trim()}`);
    }
  }
});

test("no rule names a colour variable that is not there", () => {
  const known = new Set([...tones.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const path of ["src/style.css", "src/settings/settings.css"]) {
    const css = read(path);
    for (const m of css.matchAll(/(--[\w-]+)\s*:/g)) known.add(m[1]);
    // Set from script, with nothing in the stylesheet to fall back on.
    for (const name of ["--i", "--p", "--left", "--part", "--used", "--size", "--of", "--to-x", "--to-y", "--flare", "--gap", "--fillet", "--from", "--x", "--y", "--c", "--h", "--w", "--d", "--lines", "--folds-for", "--folds-after", "--cal"]) known.add(name);
    const lost = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]).filter((name) => !known.has(name)));
    assert.deepEqual([...lost], [], path);
  }
});
