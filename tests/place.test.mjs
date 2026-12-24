// The island's places by their names (src/core/place.ts), as the picker in Settings lights them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { ISLAND_PLACES, placeOf, shareOf } = await import("../src/core/place.ts");

const at = (cling, x, y, more = {}) => ({ position: "center", edge: "top", islandSpot: { on: "", cling, x, y }, ...more });

test("the names are the ones Rust has", () => {
  const rust = readFileSync(new URL("../src-tauri/src/place.rs", import.meta.url), "utf8");
  const named = rust.slice(rust.indexOf("pub const NAMED"), rust.indexOf("];", rust.indexOf("pub const NAMED")));
  assert.deepEqual([...named.matchAll(/\("([\w-]+)", named/g)].map((m) => m[1]), [...ISLAND_PLACES]);
});

test("who has never moved it finds it by the old words", () => {
  for (const edge of ["top", "bottom"]) for (const position of ["left", "center", "right"]) {
    const place = placeOf({ edge, position, islandSpot: null });
    assert.equal(place, `${edge}-${position}`);
    assert.ok(ISLAND_PLACES.includes(place));
  }
});

test("on a line it has the line's name, and beside it none", () => {
  assert.equal(placeOf(at("top", ["center", 0], ["start", 0])), "top-center");
  assert.equal(placeOf(at("bottom", ["end", 0], ["end", 0])), "bottom-right");
  assert.equal(placeOf(at("left", ["start", 0], ["center", 0])), "left");
  assert.equal(placeOf(at("right", ["end", 0], ["center", -40])), null);
  assert.equal(placeOf(at("top", ["start", 300], ["start", 0])), null);
  assert.equal(placeOf(at(null, ["center", 0], ["center", 0])), null, "in the middle of the screen it floats");
});

test("where it was left is where the picker shows it", () => {
  const screen = { width: 1920, height: 1080 };
  const share = (cling, x, y) => shareOf({ on: "", cling, x, y }, screen).map((v) => Math.round(v * 100));
  assert.deepEqual(share("top", ["start", 480], ["start", 0]), [25, 2]);
  assert.deepEqual(share(null, ["center", -192], ["center", 108]), [40, 60]);
  assert.deepEqual(share(null, ["end", 192], ["end", 91]), [90, 90]);
  assert.deepEqual(share(null, ["end", -500], ["start", 9000]), [100, 100], "never outside");
});
