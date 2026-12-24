// A shortcut that another program has (src-tauri/src/hotkeys.rs): the page Shortcuts says so, and nothing else goes on
// naming it.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

await import("./fake-window.mjs");
const { State } = await import("../src/core/state.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { buildViews } = await import("../src/ui/views.ts");
const { api } = await import("../src/settings/api.ts");
const { cache, shortcut } = await import("../src/settings/data.ts");
const { initSettings } = await import("../src/settings/store.ts");
const { kisayollarTab } = await import("../src/settings/tabs/kisayollar.ts");
const { sesliTab } = await import("../src/settings/tabs/sesli.ts");

const TAKEN = "another app may be using it";
const KEYS = { ...DEFAULT_SETTINGS.hotkeys, deny: "Ctrl+Alt+D", allow: "Ctrl+Alt+A", toggle: "Ctrl+Alt+N", listen: "Ctrl+Alt+V" };
/** What Rust says of them when others have those in `taken`; `everywhere` false: a Wayland session, where X11 windows alone pass them on. */
const statuses = (taken = [], everywhere = true) =>
  Object.entries(KEYS).map(([action, accel]) => {
    const ok = !taken.includes(action);
    return { action, accel, ok, heard: ok && everywhere && !!accel, error: ok ? null : TAKEN };
  });

beforeEach(() => {
  setLang("en");
  initSettings({ ...DEFAULT_SETTINGS, hotkeys: KEYS, listen: true });
  cache.shortcuts = null;
  State.settings = { ...State.settings, hotkeys: KEYS };
  State.hotkeys = null;
  State.touch("s1", "/w/app", "app");
  State.approvals = [
    {
      kind: "permission", requestId: "r1", sessionId: "s1", tool: "Bash", input: { command: "ls" }, note: null, keeps: null, policy: "normal", grantable: true,
      hereOnly: false, asksThere: false, signature: {}, receivedAt: Date.now(), expiresAt: Date.now() + 100_000,
      risk: { level: "low", engineLevel: "low", kind: "command", target: "ls", preview: null, findings: [], truncated: false },
    },
  ];
});

test("a request's card names the keys that answer it, and none that another program would get", () => {
  const card = buildViews(new Proxy({}, { get: () => () => {} })).views.get("approval");
  const keys = () => (card.sync(), card.el.byClass("appr-key").map((key) => key.textContent));
  const both = ["Ctrl+Alt+D denies", "Ctrl+Alt+A allows"];
  assert.deepEqual(keys(), both, "nobody says otherwise: the browser preview");
  State.hotkeys = statuses();
  assert.deepEqual(keys(), both);
  State.hotkeys = statuses(["deny"]);
  assert.deepEqual(keys(), ["Ctrl+Alt+A allows"], "the desktop's own “show desktop”");
  State.hotkeys = statuses([], false);
  assert.deepEqual(keys(), [], "heard in some windows only");
  State.hotkeys = statuses();
  assert.deepEqual(keys(), both, "the other one has let go of it");
});

test("the pages name a shortcut as long as its press reaches Nobi", () => {
  assert.equal(shortcut("toggle"), "Ctrl+Alt+N", "not known yet");
  cache.shortcuts = statuses(["toggle"]);
  assert.equal(shortcut("toggle"), "");
  assert.equal(shortcut("deny"), "Ctrl+Alt+D");
  assert.equal(shortcut("mascot"), "", "none is set");
});

test("Shortcuts says of each one that isn't Nobi's why", () => {
  const says = () => kisayollarTab.render().byClass("hk-status").map((status) => status.textContent);
  cache.shortcuts = statuses();
  assert.deepEqual(says(), []);
  cache.shortcuts = statuses(["deny"]);
  assert.deepEqual(says(), [TAKEN]);
  cache.shortcuts = statuses([], false);
  assert.deepEqual(says(), [], "on Wayland the card's own line says what to do");
});

test("Voice asks for no shortcut that does nothing, and says what is wrong with it", async () => {
  const says = () => {
    const page = sesliTab.render();
    return [/Hold the shortcut/.test(page.textContent), page.byClass("hk-status").map((status) => status.textContent)];
  };
  api.listenStanding = async () => ({ ready: true, percent: null, megabytes: 80 });
  api.listenPhrases = async () => [];
  api.liveStanding = api.liveSigning = async () => null;
  sesliTab.onShow();
  await new Promise((done) => setImmediate(done));
  cache.shortcuts = statuses();
  assert.deepEqual(says(), [true, []]);
  cache.shortcuts = statuses(["listen"]);
  assert.deepEqual(says(), [false, [TAKEN]]);
  initSettings({ ...DEFAULT_SETTINGS, hotkeys: { ...KEYS, listen: "" }, listen: true });
  assert.deepEqual(says(), [false, []], "none is set");
});
