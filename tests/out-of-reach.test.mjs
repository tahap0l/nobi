// When no agent can reach Nobi (src-tauri/src/pipe.rs): no page and no line of the island says that all is well.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-window.mjs");
const { State } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { buildViews } = await import("../src/ui/views.ts");
const { api } = await import("../src/settings/api.ts");
const { agentsNeedAttention, cache, checked, everyAgent } = await import("../src/settings/data.ts");
const { initSettings, settings } = await import("../src/settings/store.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { genelTab } = await import("../src/settings/tabs/genel.ts");
const { ajanlarTab } = await import("../src/settings/tabs/ajanlar.ts");
const { healthView } = await import("../src/settings/tabs/claude.ts");

const NOBODY = { says: "No agent can reach Nobi.", why: "Another Nobi, or another program, is in its place." };
const ALL = `${NOBODY.says} ${NOBODY.why}`;

beforeEach(() => {
  setLang("en");
  State.outOfReach = cache.outOfReach = null;
  State.sessions = [];
  State.flash = null;
  initSettings({ ...DEFAULT_SETTINGS });
  cache.hookStatus = { installed: true, hookReady: true, stale: false, events: [...settings().hookEvents], settingsPath: "/home/dev/.claude/settings.json", hookPath: "/x/nobi-hook" };
  cache.hookStatusLoaded = true;
  api.agentHooksStatus = async () => null;
});

const general = () => genelTab.render().textContent;
/** What a check of the whole way comes to where nothing is wrong. */
const passes = () => ({
  installed: true, relayPath: "/x/nobi-hook", relayExists: true, settingsPath: "/x/settings.json", eventsInstalled: [...settings().hookEvents], eventsMissing: [],
  stale: false, roundtripMs: 20, lastEvent: null, inputGuard: true, error: null, statusLine: "none",
});

test("General says that all is well once everything was read and tried, and not before", () => {
  cache.agentStatus = {};
  assert.match(general(), /Checking.*Claude Code is connected\./s);
  assert.doesNotMatch(general(), /All is well/, "nothing was tried, and the others weren't read");
  checked("claude", passes());
  assert.doesNotMatch(general(), /All is well/, "the others weren't read");
  cache.agentStatus = Object.fromEntries(everyAgent().map((agent) => [agent, null]));
  assert.match(general(), /All is well/);
  checked("claude", { ...passes(), roundtripMs: null });
  assert.doesNotMatch(general(), /All is well/);
  assert.match(general(), /One thing needs you.*The connection test with Claude Code didn't pass\./s);
  assert.equal(agentsNeedAttention(), true, "the mark in the side menu");
  // Another connection than the one that was tried: what came of that says nothing about it.
  cache.hookStatus = { ...cache.hookStatus, events: [] };
  assert.doesNotMatch(general(), /All is well|didn't pass/);
});

test("General names what is wrong, and calls nobody connected", () => {
  cache.agentStatus = Object.fromEntries(everyAgent().map((agent) => [agent, null]));
  checked("claude", passes());
  assert.match(general(), /All is well.*Claude Code is connected\./s);
  assert.equal(agentsNeedAttention(), false);
  cache.outOfReach = NOBODY;
  assert.ok(general().includes(ALL));
  assert.match(general(), /One thing needs you/);
  assert.doesNotMatch(general(), /All is well|connected/);
  assert.equal(agentsNeedAttention(), true, "the mark in the side menu");
  cache.outOfReach = null;
  assert.match(general(), /All is well/, "and it is over");
});

test("on the page Agents no card is green, however well its agent is connected", () => {
  const page = () => ajanlarTab.render();
  const says = () => page().byClass("pill").map((pill) => pill.textContent);
  assert.ok(says().includes("Connected"));
  cache.outOfReach = NOBODY;
  assert.ok(says().includes("Needs attention") && !says().includes("Connected"));
  assert.equal(page().children[0].textContent, ALL, "why, once, above all of them");
});

test("a health check whose ping never came doesn't say that requests reach the island", () => {
  const report = {
    installed: true, relayPath: "/x/nobi-hook", relayExists: true, settingsPath: "/x/settings.json", eventsInstalled: ["PermissionRequest"], eventsMissing: [],
    stale: false, roundtripMs: 20, lastEvent: null, inputGuard: true, error: null, statusLine: "none",
  };
  assert.match(healthView(report).textContent, /can reach the island/);
  const failed = healthView({ ...report, roundtripMs: null, error: ALL }).textContent;
  assert.doesNotMatch(failed, /can reach the island/);
  assert.ok(failed.includes(ALL));
});

test("the folded island says so for as long as it lasts, after what waits for the user", () => {
  const says = () => pillSays(Date.now(), () => "Wed, Dec 23");
  assert.equal(says().text, "Wed, Dec 23");
  State.outOfReach = NOBODY;
  assert.deepEqual([says().text, says().tone], [NOBODY.says, "error"]);
  State.touch("s1", "/w/app", "app").state = "working";
  assert.equal(says().text, NOBODY.says, "what came from an agent before is old by now");
  State.flash = { text: "Do not disturb is on", tone: "info", until: Date.now() + 1000 };
  assert.equal(says().text, "Do not disturb is on");
});

test("the open island isn't on watch either, and offers no session it wouldn't hear of", () => {
  State.settings.hooksInstalled = true;
  const empty = buildViews(new Proxy({}, { get: () => () => {} })).views.get("empty");
  const title = () => empty.el.byClass("empty-title")[0].textContent;
  const line = () => empty.el.byClass("empty-line")[0].children;
  const offers = () => line().slice(1).filter((b) => b.style.display !== "none").map((b) => b.textContent.trim());
  empty.sync();
  assert.deepEqual([title(), line()[0].textContent, offers()], ["On watch.", "Waiting for a session", ["Start an agent"]]);
  State.paused = true;
  empty.sync();
  assert.deepEqual([title(), line()[0].textContent, offers()], ["Paused", "", ["Resume"]]);
  State.paused = false;
  State.outOfReach = NOBODY;
  empty.sync();
  assert.deepEqual([title(), line()[0].textContent, offers()], [NOBODY.says, NOBODY.why, []]);
});
