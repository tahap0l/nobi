// The setup (src/settings/wizard.ts): one page that connects the agents, says no more than it has to, and is over
// however it is left. What stands under it knows what became of the connections.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setNav } = await import("../src/settings/nav.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { api } = await import("../src/settings/api.ts");
const { cache } = await import("../src/settings/data.ts");
const { initSettings, settings } = await import("../src/settings/store.ts");
const { genelTab } = await import("../src/settings/tabs/genel.ts");
const { claudeFace } = await import("../src/settings/tabs/claude.ts");
const { closeTopLayer } = await import("../src/settings/ui.ts");
const { openWizard, wizardLeft, wizardNews, wizardOpen } = await import("../src/settings/wizard.ts");

// A page to stand over, and to find what is on it by its key or its class.
globalThis.Node ??= { DOCUMENT_POSITION_FOLLOWING: 4 };
document.documentElement.append((document.body = document.createElement("body")));
Object.assign(HTMLElement.prototype, {
  compareDocumentPosition: () => 4,
  querySelector(what) {
    const [, fk, name] = /^\[data-fk="(.+)"\]$|^\.([\w-]+)$/.exec(what) ?? [];
    return [...this.descendants()].find((e) => (fk ? e.getAttribute("data-fk") === fk : e.classList.contains(name))) ?? null;
  },
});

const settled = (ms = 0) => new Promise((done) => setTimeout(done, ms));
let did = [];
let connected = [];
let ping = 12;
/** Those on this computer. */
let here = ["claude", "codex"];
const status = (name) => ({
  installed: connected.includes(name), hookReady: true, stale: false, mentionsUs: connected.includes(name), events: connected.includes(name) ? [...settings().hookEvents] : [],
  settingsPath: `/home/dev/.${name}/settings.json`, hookPath: "/x/nobi-hook", found: here.includes(name),
});
/** The page of the setup, as it is now. */
const page = () => [...document.body.descendants()].filter((e) => e.className === "wz").pop();
const at = (fk) => page().querySelector(`[data-fk="${fk}"]`);
const words = () => page().textContent;

beforeEach(() => {
  wizardLeft();
  [did, connected, ping, here] = [[], [], 12, ["claude", "codex"]];
  setLang("en");
  initSettings({ ...DEFAULT_SETTINGS });
  setNav({ rerender: () => did.push("redraw"), changed: wizardNews, leave: () => did.push("close"), go: ({ tab }) => did.push(tab), current: () => "genel", badges() {}, focusPage() {} });
  Object.assign(cache, { hookStatus: null, hookStatusLoaded: false, agentStatus: {}, outOfReach: null });
  Object.assign(api, {
    hooksStatus: async () => status("claude"),
    agentHooksStatus: async (provider) => status(provider),
    hooksHealth: async () => ({
      installed: true, relayPath: "/x/nobi-hook", relayExists: true, settingsPath: "/x/settings.json", eventsInstalled: [...settings().hookEvents], eventsMissing: [],
      stale: false, roundtripMs: ping, lastEvent: null, inputGuard: true, error: ping === null ? "Nobody answered." : null, statusLine: "none",
    }),
    welcoming: async (on) => void did.push(on ? "mascot waits" : "mascot comes"),
    showIsland: async () => void did.push("island"),
    saveSettings: async (s) => s,
    openLocation: async (what) => (did.push(what), true),
  });
  did = [];
});

test("General is drawn again once a connection has changed, whatever stands over it", async () => {
  await settled(60);
  did = [];
  assert.match(genelTab.render().textContent, /Checking|Connect an agent first/);
  connected = ["claude"];
  claudeFace().reread();
  await settled(80);
  assert.deepEqual(did, ["redraw"]);
  assert.match(genelTab.render().textContent, /Claude Code is connected/);
});

test("it has a row for each agent that is here, and a way out as long as none is connected", async () => {
  openWizard();
  await settled(60);
  assert.match(words(), /Connect your agents.*Claude CodeConnect….*CodexConnect….*Another agent…/s);
  assert.doesNotMatch(words(), /Cursor|OpenCode|Finish|Health check/);
  fire(at("wz:finish"), "click");
  assert.equal(settings().onboarded, true, "that is an answer, too");
  assert.equal(wizardOpen(), false);
  assert.ok(!did.includes("close") && !did.includes("island"), "the window was open before it");
});

test("connected, the agent is tried at once, and nothing is said of it when all is well", async () => {
  openWizard(true);
  await settled(60);
  connected = ["claude"];
  claudeFace().reread();
  await settled(120);
  assert.match(words(), /Claude CodeConnected/);
  assert.doesNotMatch(words(), /All good|wrong|Run again/);
  assert.match(words(), /Finish/);
  did = [];
  fire(at("wz:finish"), "click");
  assert.deepEqual(did.filter((it) => it !== "redraw"), ["mascot comes", "close", "island"], "the window goes, and the island goes on");
});

test("what is wrong stands under the agent, with the way to look again", async () => {
  ping = null;
  connected = ["claude"];
  openWizard(true);
  await settled(150);
  assert.match(words(), /Claude CodeNeeds attention.*Something's wrong.*Nobody answered\..*Run again/s);
  ping = 9;
  fire(at("setup:claude:again"), "click");
  await settled(120);
  assert.match(words(), /Claude CodeConnected/);
  assert.doesNotMatch(words(), /wrong|Run again/);
});

test("Escape folds the mascots first, then leaves; so does the window's own button", async () => {
  openWizard(true);
  await settled(40);
  fire(at("wz:mascot"), "click");
  assert.equal(page().byClass("mascot-gallery").length, 1);
  assert.equal(closeTopLayer(), true);
  assert.equal(page().byClass("mascot-gallery").length, 0);
  did = [];
  assert.equal(closeTopLayer(), true);
  assert.deepEqual(did, ["mascot comes", "close"], "nothing opens after it");
  openWizard(true);
  did = [];
  wizardLeft();
  assert.deepEqual([wizardOpen(), did], [false, ["mascot comes"]]);
});

test("an agent that isn't on this computer is there to be installed, not to be connected", async () => {
  here = [];
  openWizard(true);
  await settled(60);
  assert.match(words(), /Claude CodeNot found hereInstall/);
  assert.doesNotMatch(words(), /Connect…|Connected/);
  did = [];
  fire(at("setup:claude:get"), "click");
  assert.deepEqual(did, ["get-claude"], "its maker's page, in the browser");
  // It is there now, and they come back.
  here = ["claude"];
  claudeFace().reread();
  await settled(60);
  assert.match(words(), /Claude CodeConnect…/);
  assert.doesNotMatch(words(), /Not found here/);
});
