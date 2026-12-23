// The style sheets: what every class has to leave alone.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("what is hidden stays hidden, whatever its class says about display", () => {
  for (const file of ["src/style.css", "src/settings/settings.css"]) {
    const css = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.match(css, /^\[hidden\] \{ display: none !important; \}$/m, file);
  }
});
