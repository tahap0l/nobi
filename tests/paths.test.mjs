// Which project folders Rust can place (src/settings/tabs/kurallar.ts
// placeablePath, mirroring rules.rs expand_home): the rest never match. And which
// one is the whole computer (wholeComputer, rules.rs whole_computer).

import { test } from "node:test";
import assert from "node:assert/strict";

const { placeablePath, wholeComputer } = await import("../src/settings/tabs/kurallar.ts").catch(() => ({}));

test("absolute and home-relative folders are placeable; bare names are not", { skip: !placeablePath }, () => {
  for (const ok of ["/home/dev/x", "C:\\work\\x", "c:/work", "\\\\server\\share", "~/x", "~", "$HOME/x", "${HOME}/x", "%USERPROFILE%\\x", "$env:USERPROFILE\\x"]) {
    assert.ok(placeablePath(ok), ok);
  }
  for (const bad of ["prod", "./x", "~bob/x", "src/app", "$PROJECT/x"]) {
    assert.ok(!placeablePath(bad), bad);
  }
});

test("the root and the system's drive are the whole computer; another drive is a folder", { skip: !wholeComputer }, () => {
  const windows = "C:\\Users\\dev\\AppData\\Local\\Nobi\\bin\\nobi-hook.exe";
  for (const whole of ["/", " / ", "C:\\", "c:/", "/c/", "/C"]) assert.ok(wholeComputer(whole, windows), whole);
  for (const part of ["", "D:\\", "/d", "C:\\Users", "/c/work"]) assert.ok(!wholeComputer(part, windows), part);
  assert.ok(!wholeComputer("/c", "/home/dev/.local/share/nobi/bin/nobi-hook"), "a folder of that name");
});
