// Sessions on other machines and in containers on the island's page (src/core/far.ts, src/ui/far-mark.ts): what tells them
// from those of this computer, and that nothing here is done for them that only makes sense here.

import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("./fake-window.mjs");
const { farOf, inLine, inWords, isDown, lineIs, mayBeHeard, pathThere } = await import("../src/core/far.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
const { offeredFolders } = await import("../src/core/launch-folders.ts");
const { Sound } = await import("../src/core/sound.ts");
const { State, aloud, isBatchable, plainName } = await import("../src/core/state.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { injectHook } = await import("../src/island/hooks.ts");
const { answerTo } = await import("../src/island/phone.ts");
const { phoneLine } = await import("../src/island/phone-line.ts");
const { changeList } = await import("../src/ui/interactive.ts");
const { canTell } = await import("../src/ui/tell.ts");
const { latersNow } = await import("../src/ui/launcher.ts");
const { pillSays } = await import("../src/ui/pill.ts");
const { buildViews } = await import("../src/ui/views.ts");

await setLang("en");

/** Everything the page asks of Rust, by name and with what. */
const asked = [];
for (const bridge of [Bridge, IslandBridge]) {
  for (const [name, does] of Object.entries(bridge)) {
    if (typeof does === "function") bridge[name] = (...args) => { asked.push([name, args]); return Promise.resolve(name === "approvalAck" ? true : null); };
  }
}
const sounds = [];
Sound.play = (cue) => void sounds.push(cue);
const island = {
  flash() {}, react() {}, showSession() {}, showApprovals() {}, dropApproval() {}, afterApprovalChange() {}, tick() {}, showRecap: async () => {}, showNews: () => false,
};
const ID = "ssh://prod#s-1";
const CWD = "ssh://prod/srv/shop";
const send = (event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: ID, cwd: CWD, nobi_check: true, ...extra });
const here = (event, extra = {}) => injectHook(island, { hook_event_name: event, session_id: "s-1", cwd: "/srv/shop", nobi_parents: [{ pid: 7, name: "zsh" }], ...extra });
const risk = (level) => ({ level, kind: "command", target: "npm test", preview: null, findings: [], truncated: false });
const request = (id, extra = {}) => ({ request_id: id, nobi_kind: "permission", tool_name: "Bash", tool_input: { command: "npm test" }, risk: risk("low"), ...extra });

afterEach(() => {
  State.approvals = [];
  State.sessions = [];
  State.detailId = null;
  State.mode = "compact";
  State.view = "overview";
  asked.length = sounds.length = 0;
});

test("whose a session or a folder is, its name says, and nothing here has such a name", () => {
  for (const [name, far] of [
    [ID, { kind: "ssh", name: "prod" }],
    [CWD, { kind: "ssh", name: "prod" }],
    ["docker://shop-web_1#x", { kind: "docker", name: "shop-web_1" }],
    ["ssh://prod#ssh://laptop#s", { kind: "ssh", name: "prod" }],
    ["ssh://prod", { kind: "ssh", name: "prod" }],
    ["/srv/shop", null], ["s-1", null], ["", null], [undefined, null], ["x ssh://prod#s", null], ["ssh://-x/", null], ["ssh://a b/", null],
  ]) assert.deepEqual(farOf(name), far, String(name));
  assert.deepEqual([pathThere(CWD), pathThere("/srv/shop")], ["/srv/shop", "/srv/shop"]);
  assert.deepEqual([CWD, "ssh://prod/", "docker://web/w/", "shop"].map(inWords), ["prod · shop", "prod", "web · w", "shop"]);
});

test("it is called after its machine first, whatever it calls itself", () => {
  send("SessionStart");
  here("SessionStart");
  const [far, near] = State.sessions;
  assert.deepEqual([far.name, near.name, far.far, near.far], ["prod · shop", "shop", { kind: "ssh", name: "prod" }, null]);
  assert.deepEqual([plainName(far), aloud(far)], ["shop", "prod · shop"]);
  // A title that says it is from here, or from elsewhere.
  send("UserPromptSubmit", { prompt: "x", nobi_title: "test · shop" });
  assert.deepEqual([far.name, plainName(far), aloud(far)], ["prod · test · shop", "test · shop", "prod · shop"]);
  // And one from here that calls itself after a machine has no sign: see the card below.
  here("UserPromptSubmit", { prompt: "x", nobi_title: "prod · shop" });
  assert.equal(near.far, null);
});

test("nothing is done here for it that only makes sense here", async () => {
  const { views } = buildViews(new Proxy({}, { get: () => () => {} }));
  const page = () => { for (const view of views.values()) { view.sync(); view.tick?.(); } };
  [State.mode, State.view] = ["expanded", "session"];
  send("SessionStart", { source: "startup", nobi_branch: "main" });
  State.detailId = ID;
  send("UserPromptSubmit", { prompt: "fix the cart" });
  page();
  const edit = { tool_name: "Edit", tool_input: { file_path: "/srv/shop/src/cart.ts" }, tool_use_id: "t1" };
  send("PreToolUse", edit);
  send("PostToolUse", { ...edit, nobi_changes: [{ file: `${CWD}/src/cart.ts`, added: 2, removed: 1, created: false, diff: "+x", cut: false }] });
  send("PostToolUse", { tool_name: "Bash", tool_input: { command: "npm test" }, nobi_tests: { passed: 4, failed: 0, skipped: 0 } });
  page();
  const s = State.session(ID);
  assert.deepEqual([s.changes.length, canTell(s), latersNow().works], [1, true, []]);
  send("Stop", { nobi_answer: { text: "Done.", cut: false } });
  await new Promise((done) => setTimeout(done, 5));
  page();
  await new Promise((done) => setTimeout(done, 5));
  assert.deepEqual([s.result, s.pictures, canTell(s)], [null, [], false]);
  assert.match(phoneLine(s), /^✓ prod · shop/);
  assert.equal(await answerTo({ ask: 1, what: "changes", session: ID }), null);
  assert.equal(await answerTo({ ask: 1, what: "diff", session: ID, file: "src/cart.ts" }), null);
  assert.deepEqual(offeredFolders([], State.sessions, null), []);
  send("SessionEnd");
  // What tells its agent something, or its user, and nothing that goes to a folder, a window or a program.
  const may = new Set(["notify", "phoneDone", "log", "plannedOver", "chatFacts"]);
  const named = asked.filter(([, args]) => JSON.stringify(args)?.includes("ssh://prod")).map(([name]) => name);
  assert.deepEqual([...new Set(named)].filter((name) => !may.has(name)), []);
  // The same life here asks for a good deal more: the test would see it.
  asked.length = 0;
  here("UserPromptSubmit", { prompt: "fix the cart" });
  here("Stop");
  assert.ok(asked.some(([name]) => name === "turnBegins") && asked.some(([name]) => name === "turnEnds"));
});

test("a file it changed shows what came and went, and can't be opened here", () => {
  const change = (file) => ({ file, added: 1, removed: 1, created: false, diff: "-a\n+b", cut: false, t: 0 });
  const list = changeList([change("/srv/shop/a.ts"), change("ssh://prod/srv/shop/a.ts")], new Set(), () => {});
  const buttons = list.byClass("change-line").map((line) => line.byTag("button").length);
  assert.deepEqual(buttons, [2, 1], "one to see what changed, and for one of this computer one to open it");
  assert.equal(list.byClass("change-file")[1].textContent, "a.ts");
});

test("a request from elsewhere stands behind all from here, and what is before the user's eyes stays there", () => {
  const ids = () => State.approvals.map((a) => a.requestId);
  send("PermissionRequest", request("far-1"));
  send("PermissionRequest", request("far-2"));
  here("PermissionRequest", request("here-1"));
  here("PermissionRequest", request("here-2"));
  assert.deepEqual(ids(), ["far-1", "here-1", "here-2", "far-2"]);
  send("PermissionRequest", request("far-3"));
  assert.deepEqual(ids(), ["far-1", "here-1", "here-2", "far-2", "far-3"]);
  // They take none of the places of this computer's, and no batch has them.
  assert.deepEqual(State.lowApprovals.map((a) => a.requestId), ["here-1", "here-2"]);
  assert.ok(State.approvals.filter((a) => a.sessionId === ID).every((a) => !isBatchable(a)));
  for (let i = 3; i <= 12; i++) here("PermissionRequest", request(`here-${i}`));
  assert.equal(State.approvals.length, 15, "twelve from here, as ever");
  assert.equal(asked.filter(([name]) => name === "approvalDecline").length, 0);
  assert.deepEqual(inLine([{ sessionId: "a" }], { sessionId: ID }), [{ sessionId: "a" }, { sessionId: ID }]);
});

test("the card says where it would run, in a sign that no name can pass for, and on the button", () => {
  const view = buildViews(new Proxy({}, { get: () => () => {} })).views.get("approval");
  const sign = () => view.el.byClass("far-mark")[0];
  [State.mode, State.view] = ["expanded", "approval"];
  const shows = () => {
    view.sync();
    return [sign().hidden, sign().textContent, view.el.byClass("hold-label")[0].textContent, view.el.byClass("appr-name")[0].textContent];
  };
  send("PermissionRequest", request("r1"));
  assert.deepEqual(shows(), [false, "prod", "Allow · prod", "shop"]);
  State.approvals = [];
  send("PermissionRequest", request("r2", { risk: risk("high"), tool_input: { command: "rm -rf src" } }));
  assert.deepEqual(shows(), [false, "prod", "Hold · Allow · prod", "shop"]);
  [State.approvals, State.sessions] = [[], []];
  here("PermissionRequest", request("r3", { nobi_title: "prod · shop" }));
  assert.deepEqual(shows(), [true, "", "Allow", "prod · shop"]);
  State.approvals = [];
  injectHook(island, { hook_event_name: "PermissionRequest", session_id: "docker://web#a", cwd: "docker://web/w", ...request("r4") });
  assert.deepEqual(shows(), [false, "web", "Allow · web", "w"]);
  assert.match(pillSays(Date.now(), () => undefined).text, /web · w/);
});

test("a long name of a machine is cut on the button, and never the word before it", () => {
  const view = buildViews(new Proxy({}, { get: () => () => {} })).views.get("approval");
  [State.mode, State.view] = ["expanded", "approval"];
  [State.approvals, State.sessions] = [[], []];
  const name = "ec2-production-frontend-eu-central-1a.internal.example";
  injectHook(island, { hook_event_name: "PermissionRequest", session_id: `ssh://${name}#1`, cwd: `ssh://${name}/srv/shop`, ...request("long") });
  view.sync();
  // The name is a part of its own on each of the three that let something run there, and the one part that gives way.
  assert.deepEqual(view.el.byClass("btn-says").map((says) => says.byClass("on-far").map((part) => part.textContent)), Array(3).fill([` · ${name}`]));
  assert.ok(view.el.classList.contains("is-far"));
  const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /\.on-far \{[^}]*min-width: 0;[^}]*text-overflow: ellipsis;/);
  assert.match(css, /\.is-far \.btn-allow \{ flex-shrink: \d{3,}; \}/);
  [State.approvals, State.sessions] = [[], []];
  here("PermissionRequest", request("near"));
  view.sync();
  assert.equal(view.el.byClass("on-far").length, 0);
  assert.ok(!view.el.classList.contains("is-far"));
  State.approvals = [];
});

test("a machine has itself heard six times a minute, and this computer is heard each time", () => {
  const far = { kind: "ssh", name: "loud" };
  const at = (n) => Array.from({ length: n }, () => mayBeHeard(far, 1_000)).filter(Boolean).length;
  assert.equal(at(20), 6);
  assert.equal(mayBeHeard({ kind: "docker", name: "loud" }, 1_000), true, "each its own");
  assert.equal(mayBeHeard(far, 62_000), true);
  for (let i = 0; i < 20; i++) send("Notification", { session_id: `ssh://noisy#${i}`, notification_type: "permission_prompt", message: "!" });
  assert.equal(sounds.length, 6);
  assert.equal(asked.filter(([name]) => name === "notify").length, 6);
  sounds.length = 0;
  for (let i = 0; i < 9; i++) here("Notification", { session_id: `n-${i}`, notification_type: "permission_prompt", message: "!" });
  assert.equal(sounds.length, 9);
});

test("while the line to it is down its row says so, and nothing of what it did last", () => {
  const view = buildViews(new Proxy({}, { get: () => () => {} })).views.get("overview");
  [State.mode, State.view] = ["expanded", "overview"];
  send("UserPromptSubmit", { prompt: "x" });
  const state = () => { view.sync(); return [view.el.byClass("session-state")[0].textContent, view.el.byClass("far-mark")[0].classList.contains("is-down")]; };
  assert.deepEqual(state(), ["Thinking", false]);
  lineIs({ kind: "ssh", name: "prod" }, false);
  assert.deepEqual([state(), isDown(State.session(ID).far)], [["Out of reach", true], true]);
  lineIs({ kind: "ssh", name: "prod" }, true);
  assert.deepEqual(state(), ["Thinking", false]);
});
