// Settings, page by page: what a button came to is told for as long as it is true, no failure passes for a success,
// and a button that lacks something leads to where that is typed.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { api } = await import("../src/settings/api.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { cache } = await import("../src/settings/data.ts");
const { initSettings, applyIncoming, settings, update } = await import("../src/settings/store.ts");
const { copyButton } = await import("../src/settings/ui.ts");
const { followUpdate, hakkindaTab } = await import("../src/settings/tabs/hakkinda.ts");
const { guvenlikTab } = await import("../src/settings/tabs/guvenlik.ts");
const { kartlarTab } = await import("../src/settings/tabs/kartlar.ts");
const { bildirimlerTab } = await import("../src/settings/tabs/bildirimler.ts");
const { followListening, sesliTab } = await import("../src/settings/tabs/sesli.ts");
const { kurallarTab } = await import("../src/settings/tabs/kurallar.ts");
const { gecmisTab, historyChanged } = await import("../src/settings/tabs/gecmis.ts");
const { genelTab } = await import("../src/settings/tabs/genel.ts");
const { ajanlarTab } = await import("../src/settings/tabs/ajanlar.ts");

let page;
let focused;
const heard = {};
const settled = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const show = (tab) => {
  page = tab;
  tab.onShow?.();
  return settled(60);
};
const at = (fk, el = page.render()) => [...el.descendants()].find((e) => e.getAttribute("data-fk") === fk);
const says = () => page.render().textContent;
const press = async (fk) => {
  fire(at(fk), "click");
  await settled(5);
};
/** The field and the button beside it, in one drawing of the page. */
const typeAndPress = async (field, text, fk) => {
  const el = page.render();
  at(field, el).value = text;
  fire(at(field, el), "input");
  fire(at(fk, el), "click");
  await settled(5);
};
/** The window goes and comes back. */
const away = () => page.onAway();

beforeEach(() => {
  setLang("en");
  setNav({ rerender() {}, go() {}, current: () => page?.id, badges() {}, focusPage() {}, announce() {} });
  initSettings({ ...DEFAULT_SETTINGS });
  HTMLElement.prototype.focus = function () {
    focused = this.getAttribute("data-fk");
  };
  focused = null;
  Object.assign(api, {
    onEvent: async (name, fn) => void (heard[name] = fn),
    riskCategories: async () => [], ruleSuggestions: async () => [], sessionGrants: async () => [], agentHooksStatus: async () => null, auditStats: async () => null,
    watchPaused: async () => false, liveStanding: async () => null, liveSigning: async () => null, listenPhrases: async () => [], customSounds: async () => null,
    calendars: async () => [{ id: "a", name: "Work", color: 0, host: "calendar.google.com", early: 5, read: 0, trouble: null, ahead: 3 }],
    calendarsOffered: async () => [], phoneStatus: async () => ({ bot: null, name: null, pairing: null, trouble: null }), updateState: async () => null,
  });
});

test("About: that this is the newest is no news when the window comes back, that there is a newer one still is", async () => {
  await followUpdate();
  await show(hakkindaTab);
  for (const [found, words, stays] of [
    [{ status: "current", latest: "9.9.9" }, /You're up to date/, false],
    [null, /Couldn't reach GitHub/, false],
    [{ status: "newer", latest: "99.0.0" }, /99\.0\.0/, true],
  ]) {
    api.updateCheck = async () => found;
    await press("about:update");
    assert.match(says(), words);
    assert.equal(away(), !stays);
    assert.equal(words.test(says()), stays);
  }
});

test("the phone and the calendars: what a try came to follows the language, and goes with the window", async () => {
  await show(guvenlikTab);
  await press("phone-open");
  api.phoneConnect = async () => Promise.reject("shape");
  await typeAndPress("phone-token", "nonsense", "phone-connect");
  assert.match(says(), /doesn't look like a bot token/);
  setLang("tr");
  assert.doesNotMatch(says(), /doesn't look like a bot token/);
  setLang("en");
  assert.equal(away(), true);
  assert.doesNotMatch(says(), /doesn't look like a bot token/);
  assert.equal(at("phone-token").value, "nonsense", "a slip can still be corrected");

  await show(kartlarTab);
  await press("cal:add");
  api.calendarAdd = async () => Promise.reject("address");
  await typeAndPress("cal:address", "nonsense", "cal:read");
  assert.match(says(), /isn't a calendar's address/);
  assert.equal(away(), true);
  assert.doesNotMatch(says(), /isn't a calendar's address/);
  assert.equal(away(), false);
});

test("a calendar whose name is emptied has the name that Rust kept", async () => {
  await show(kartlarTab);
  let drawn = 0;
  setNav({ rerender: () => drawn++, go() {}, current: () => "kartlar", badges() {}, focusPage() {}, announce() {} });
  api.calendarChange = async () => api.calendars();
  const field = at("cal:a:name");
  field.value = "";
  fire(field, "change");
  await settled(5);
  assert.equal(drawn, 1, "nothing changed, and the field is drawn anew all the same");
  assert.equal(at("cal:a:name").value, "Work");
});

test("a place that was looked for and not chosen isn't the city when somebody comes back to the page", async () => {
  await show(kartlarTab);
  const city = at("islandWeatherCity");
  const was = city.value;
  city.value = "?";
  fire(city, "change");
  assert.equal(at("islandWeatherCity").value, "?");
  const row = page.render();
  fire([...row.descendants()].find((e) => e.textContent === "Find" && e.tagName === "BUTTON"), "click");
  assert.equal(focused, "weatherPlace", "with nothing typed, it leads to the field");
  page.onHide();
  assert.equal(at("islandWeatherCity").value, was);
  assert.equal(at("weatherPlace"), undefined);
  assert.equal(settings().islandWeatherCity, was);
});

test("what came of trying a voice command goes with the window", async () => {
  api.listenStanding = async () => ({ ready: true, percent: null, megabytes: 80 });
  await followListening();
  await show(sesliTab);
  heard["listen-trial"]({ state: "unknown" });
  const [told, rest] = [says(), "Say it, and it's done"];
  assert.ok(!told.includes(rest));
  assert.equal(away(), true);
  assert.ok(says().includes(rest));
});

test("that a notification wasn't shown because it is quiet goes once that is changed, here or elsewhere", async () => {
  await show(bildirimlerTab);
  api.notify = async () => false;
  for (const change of [() => update((s) => (s.dnd = true)), () => applyIncoming({ ...settings(), dnd: true })]) {
    initSettings({ ...DEFAULT_SETTINGS });
    await press("toasts:test");
    assert.match(says(), /Not shown/);
    change();
    assert.doesNotMatch(says(), /Not shown/);
  }
});

test("a session's permission that couldn't be taken back is still on the page", async () => {
  api.sessionGrants = async () => [{ id: "g1", project: "shop", tool: "Bash", target: "npm test", session: "s1", cwd: "/w/shop", at: 0 }];
  await show(kurallarTab);
  api.sessionGrantTakeBack = async () => null;
  await press("grant:g1");
  await settled(60);
  assert.ok(at("grant:g1"));
  api.sessionGrantTakeBack = async () => [];
  await press("grant:g1");
  assert.equal(at("grant:g1"), undefined);
});

test("a reason to deny: Add with nothing typed leads to the field", async () => {
  await show(kurallarTab);
  const many = settings().denyReasons.length;
  const el = page.render();
  fire(at("reason:new", el).parentNode.byTag("button")[0], "click");
  assert.equal(focused, "reason:new");
  assert.equal(settings().denyReasons.length, many);
});

test("General counts no requests where the history is off or can't be read", async () => {
  const day = (allow) => ({ day: 0, allow, deny: 0, none: 0 });
  const stats = (total, more = {}) => ({ total, denied: 0, automatic: 0, days: [day(total)], ...more });
  const week = () => page.render().byClass("glance").at(-1).textContent;
  page = genelTab;
  assert.match(week(), /Loading/);
  await show(genelTab);
  assert.match(week(), /Unknown.*Couldn't read the history/, "no answer");
  api.auditStats = async () => stats(0, { unreadable: "denied" });
  await show(genelTab);
  assert.match(week(), /Unknown.*Couldn't read the history/);
  assert.doesNotMatch(says(), /No requests today/);
  api.auditStats = async () => stats(0);
  await show(genelTab);
  assert.match(says(), /No requests today/);
  assert.match(week(), /0 requests/);
  update((s) => (s.auditEnabled = false));
  assert.doesNotMatch(says(), /No requests today/);
  assert.match(week(), /Recording is off/);
});

test("Safety: what the tester says of a request follows the ceiling", async () => {
  await show(guvenlikTab);
  const asked = [];
  api.rulesTest = async (_tool, _input, _cwd, s) => (asked.push(s.autoAllowMax), null);
  const el = page.render();
  at("testerTarget", el).value = "npm test";
  fire(at("testerTarget", el), "input");
  await settled(300);
  fire(at("autoAllowMax:none", el), "click");
  await settled(300);
  assert.deepEqual(asked, ["low", "none"]);
});

test("that the history is deleted is said until something is in it again", async () => {
  let total = 0;
  api.auditStats = async () => null;
  api.auditProjects = async () => [];
  api.auditClear = async () => {};
  api.undoList = async () => [];
  api.auditQuery = async () => ({ entries: [], total, unreadable: null, writeError: null });
  await show(gecmisTab);
  const clear = at("hist:clear").parentNode;
  fire(clear.byTag("button")[0], "click");
  fire(clear.byTag("button")[0], "click");
  await settled(20);
  assert.match(says(), /History cleared/);
  total = 1;
  document.visibilityState = "visible";
  historyChanged();
  await settled(500);
  assert.doesNotMatch(says(), /History cleared/);
});

test("Claude Code's health check says when it brought no answer, and speaks of the events it checked", async () => {
  const status = { installed: true, hookReady: true, stale: false, events: [...DEFAULT_SETTINGS.hookEvents], settingsPath: "/x", hookPath: "/x" };
  cache.hookStatusLoaded = true;
  api.hooksStatus = async () => (cache.hookStatus = status);
  api.saveSettings = async (s) => s;
  await show(ajanlarTab);
  api.hooksHealth = async () => null;
  await press("agent:claude:health");
  assert.match(says(), /The connection test returned no result/);
  api.hooksHealth = async () => ({
    installed: true, relayPath: "/x", relayExists: true, settingsPath: "/x", eventsInstalled: status.events, eventsMissing: [], stale: false, roundtripMs: 9, lastEvent: null,
    inputGuard: true, error: null, statusLine: "none",
  });
  await press("agent:claude:health");
  assert.match(says(), /Every selected event is installed/);
  update((s) => (s.hookEvents = s.hookEvents.slice(1)));
  assert.doesNotMatch(says(), /Every selected event is installed/, "others are selected now");
});

test("“Copied” stands in the button for a moment, and an empty text can't be copied", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let clipboard = "";
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => void (clipboard = text) } });
  const b = copyButton("npm test");
  fire(b, "click");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual([clipboard, b.textContent], ["npm test", "Copied"]);
  t.mock.timers.tick(2_000);
  assert.equal(b.textContent, "Copy");
  assert.ok(copyButton("").disabled);
});
