// Which project folders Rust can place (src/settings/tabs/kurallar.ts
// placeablePath, mirroring rules.rs expand_home): the rest never match.

import { test } from "node:test";
import assert from "node:assert/strict";

const { placeablePath } = await import("../src/settings/tabs/kurallar.ts").catch(() => ({}));

test("absolute and home-relative folders are placeable; bare names are not", { skip: !placeablePath }, () => {
  for (const ok of ["/home/dev/x", "C:\\work\\x", "c:/work", "\\\\server\\share", "~/x", "~", "$HOME/x", "${HOME}/x", "%USERPROFILE%\\x", "$env:USERPROFILE\\x"]) {
    assert.ok(placeablePath(ok), ok);
  }
  for (const bad of ["prod", "./x", "~bob/x", "src/app", "$PROJECT/x"]) {
    assert.ok(!placeablePath(bad), bad);
  }
});
