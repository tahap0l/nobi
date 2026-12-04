// The island's mascot palettes (src/core/mascot-theme.ts): the chosen card's
// tab must read on its pill in every theme, and the stylesheet's own defaults
// must be the owl's palette.

const { test } = await import("node:test");
const assert = (await import("node:assert/strict")).default;
const { readFileSync } = await import("node:fs");
const { MASCOT_THEMES, mascotPalette, contrast } = await import("../src/core/mascot-theme.ts");

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const themes = Object.keys(MASCOT_THEMES);

test("the chosen tab's label reads on its pill in every theme", () => {
  for (const theme of themes) {
    const p = mascotPalette(theme);
    for (const end of ["--dash-pill-top", "--dash-pill-bottom"]) {
      const ratio = contrast(rgb(p["--dash-accent-text"]), rgb(p[end]));
      assert.ok(ratio >= 4.5, `${theme}: ${p["--dash-accent-text"]} on ${p[end]} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("the label stays the theme's accent, lightened only where it must be", () => {
  for (const theme of themes) {
    const accent = rgb(MASCOT_THEMES[theme].accent || "#aebcff");
    const label = rgb(mascotPalette(theme)["--dash-accent-text"]);
    // Lighter or the same in every channel: toward white, never another hue.
    label.forEach((v, i) => assert.ok(v >= accent[i], `${theme}: channel ${i} went from ${accent[i]} to ${v}`));
    // And never all the way to white.
    assert.ok(Math.max(...label.map((v, i) => v - accent[i])) < 80, `${theme}: ${label} is too far from ${accent}`);
  }
  // Where the accent already reads, it is left alone.
  assert.equal(mascotPalette("owl")["--dash-accent-text"], "#aebcff");
  assert.equal(mascotPalette("canary")["--dash-accent-text"], MASCOT_THEMES.canary.accent);
});

test("every value is a plain colour: older WebKit has no color-mix()", () => {
  for (const theme of themes) {
    for (const [key, value] of Object.entries(mascotPalette(theme))) {
      assert.ok(!/color-mix/.test(value), `${theme} ${key}: ${value}`);
    }
  }
});

test("the stylesheet's defaults are the owl's palette", () => {
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  const owl = mascotPalette("owl");
  for (const key of ["--dash-surface", "--dash-pill-top", "--dash-pill-bottom", "--dash-accent-text"]) {
    const m = root.match(new RegExp(`${key}:\\s*(#[0-9a-f]{6});`));
    assert.ok(m, `${key} is set in :root`);
    assert.equal(m[1], owl[key], key);
  }
});
