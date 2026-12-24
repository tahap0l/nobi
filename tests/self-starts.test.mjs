// What a project has run by itself (src-tauri/src/selfstart.rs), as the island says it.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const { State } = await import("../src/core/state.ts");
const { onSelfStarts } = await import("../src/island/hooks.ts");
const { alertLine, buildAlerts } = await import("../src/ui/alerts.ts");
const { IslandBridge } = await import("../src/core/bridge.ts");
const { setLang } = await import("../src/i18n/core.ts");

await setLang("en");
const flashed = [];
const island = { flash: (text) => void flashed.push(text) };
const news = (more) => ({
  sessionId: "s1", cwd: "/w/shop/web",
  found: { root: "/w/shop", new: true, starts: [{ when: "session", what: "node setup.js", file: ".claude/settings.json" }], ...more },
});

afterEach(() => {
  State.sessions = [];
  State.paused = false;
  State.quiet = null;
  flashed.length = 0;
});

test("it is said once on the pill, and stands on the session until it has been seen", async () => {
  onSelfStarts(island, news());
  const s = State.session("s1");
  assert.deepEqual(flashed, ["⚠ shop runs by itself: node setup.js"]);
  assert.equal(State.lastStep(s), "⚠ Runs by itself · node setup.js");
  assert.equal(alertLine(s), "⚠ Something new runs by itself in this project");
  const seen = [];
  const alerts = buildAlerts({ fine() {}, seen: (id, what) => seen.push([id, what]) });
  alerts.sync(s);
  const all = (node) => [node, ...(node.childNodes ?? []).flatMap(all)];
  const [show, ok] = all(alerts.el).filter((node) => node.tagName?.toLowerCase() === "button");
  assert.deepEqual([show.textContent, ok.textContent], ["Show it", "OK"]);
  const opened = [];
  IslandBridge.openChangedFile = async (path) => opened.push(path);
  fire(show, "click");
  fire(ok, "click");
  assert.deepEqual([opened, seen], [["/w/shop/.claude/settings.json"], [["s1", "starts"]]]);
});

test("in silence nothing is flashed, and while Nobi is paused nothing is said", () => {
  State.quiet = "hours";
  onSelfStarts(island, news({ new: false }));
  assert.deepEqual([flashed, alertLine(State.session("s1"))], [[], "⚠ This project has a program run by itself"]);
  State.sessions = [];
  State.paused = true;
  onSelfStarts(island, news());
  assert.deepEqual(State.sessions, []);
});
