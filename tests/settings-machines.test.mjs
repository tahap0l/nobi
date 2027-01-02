// Other machines and containers in Settings → Agents (src/settings/machines.ts): each says how it stands, and its buttons do
// that and nothing else. What would be written there is shown before anything goes.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
const ofWindow = {};
globalThis.addEventListener = (type, fn) => (ofWindow[type] = fn);
await import("./fake-window.mjs");
document.documentElement.append((document.body = document.createElement("body")));
globalThis.Node ??= { DOCUMENT_POSITION_FOLLOWING: 4 };
Object.assign(HTMLElement.prototype, { compareDocumentPosition: () => 4, querySelector: () => null });
const { setLang } = await import("../src/i18n/core.ts");
const { api, FAR_LINE, FAR_WHY } = await import("../src/settings/api.ts");
const { machinesCard, machinesShown, standsOf } = await import("../src/settings/machines.ts");
await setLang("en");

const settled = async () => { for (let i = 0; i < 40; i++) await new Promise((done) => setImmediate(done)); };
const row = (name, more = {}) => ({ kind: "ssh", name, on: true, stands: "on", old: false, agents: ["claude"], there: true, ...more });
const agent = (id, more = {}) => ({ id, found: true, installed: false, stale: false, settingsPath: `/home/d/.${id}`, events: [], readError: null, ...more });
const fine = (...agents) => ({ why: null, own: false, old: false, can: true, agents });

let rows = [];
let looks = fine();
const did = [];
const heard = {};
Object.assign(api, {
  farList: async (looks) => (did.push(["list", looks]), structuredClone(rows)),
  farOffered: async () => [{ kind: "ssh", name: "staging", folder: null }, { kind: "docker", name: "blog", folder: "~/src/blog" }],
  farLook: async ({ kind, name }) => {
    did.push(["look", kind, name]);
    if (!rows.some((one) => one.name === name)) rows.push(row(name, { kind, stands: "off", agents: [], there: false }));
    return structuredClone(looks);
  },
  farPreview: async ({ name }, agent, install) => {
    did.push(["preview", name, agent, install]);
    return { diff: "+ a\n", backup: "/home/d/.claude/settings.json.bak", settingsPath: "/home/d/.claude/settings.json", fingerprint: "f1", kept: true, hooks: 1, plugin: false, ownFile: false, relay: install ? { path: "/home/d/nobi-hook", bytes: 1_200_000 } : null };
  },
  farApply: async ({ name }, fingerprint) => (did.push(["apply", name, fingerprint]), null),
  farUpdate: async ({ name }) => void did.push(["update", name]),
  farSwitch: async ({ name }, on) => void did.push(["switch", name, on]),
  farForget: async ({ name }) => (did.push(["forget", name]), void (rows = rows.filter((one) => one.name !== name))),
  farTerminal: async ({ name }) => (did.push(["terminal", name]), true),
  onEvent: async (name, handler) => ((heard[name] = handler), () => {}),
});
const since = (at) => did.slice(at).filter(([what]) => what !== "list");
const faceOf = (id) => ({ id, title: id === "claude" ? "Claude Code" : id, mark: "Xx" });
const drawn = () => machinesCard(faceOf);
const key = (el, fk) => el.byTag("button").find((b) => b.getAttribute("data-fk") === fk);
const machine = (name) => drawn().byClass("far-machine").find((el) => el.byClass("row-label")[0].textContent === name);
const shownWith = async (...list) => {
  rows = list;
  await machinesShown();
  await settled();
};

test("how a machine stands is one thing, and the page has a word for each", async () => {
  const words = new Set();
  for (const stands of [...FAR_LINE, ...FAR_WHY]) {
    await shownWith(row("prod", { stands }));
    words.add(machine("prod").byClass("pill")[0].textContent);
  }
  assert.equal(words.size, FAR_LINE.length + FAR_WHY.length);
  assert.ok([...words].every((word) => word && !word.includes("far.")), [...words].join(" | "));

  const now = (more, looked = null) => standsOf(row("prod", more), looked);
  assert.equal(now({ on: false, stands: "away" }), "switchedOff");
  assert.equal(now({ old: true }), "oldRelay");
  assert.equal(now({ old: true, stands: "away" }), "away", "what keeps it from being heard goes first");
  // The line is newer than a look that found nobody.
  assert.equal(now({}, { ...fine(), why: "away" }), "on");
  assert.equal(now({ agents: [], stands: "off" }, { ...fine(), why: "unknown" }), "unknown");
  assert.equal(now({ agents: [], stands: "off" }, { ...fine(), own: true }), "own");
  assert.equal(now({ agents: [], stands: "off" }, { ...fine(), can: false }), "noRelay");
  assert.equal(now({ agents: [], stands: "off" }), "off");
});

test("there is one button for what can be done about it, and only then", async () => {
  await shownWith(row("prod"), row("gpu", { stands: "changed" }), row("arm", { stands: "away" }), row("old", { old: true }), row("web", { kind: "docker", stands: "silent" }));
  const at = did.length;
  const has = (name) => machine(name).byTag("button").map((b) => b.textContent).filter(Boolean);
  assert.deepEqual([has("prod"), has("arm"), has("web")], [[], [], []], "a container has no terminal of ssh's");
  assert.deepEqual([has("gpu"), has("old")], [["Open in a terminal"], ["Update the relay"]]);
  fire(key(drawn(), "far:ssh:gpu:terminal"), "click");
  fire(key(drawn(), "far:ssh:old:renew"), "click");
  await settled();
  assert.deepEqual(since(at), [["terminal", "gpu"], ["update", "old"]]);
  // Once its user is back from the terminal it is looked at again, and once only.
  for (const _ of [1, 2]) ofWindow.focus();
  await settled();
  assert.deepEqual(since(at).slice(2), [["look", "ssh", "gpu"]]);
});

test("an agent there is connected by the same press as one here, with the machine before every path", async () => {
  looks = fine(agent("claude", { installed: true }), agent("codex"), agent("gemini", { found: false }));
  await shownWith(row("prod"));
  const at = did.length;
  fire(key(drawn(), "far:ssh:prod:more"), "click");
  await settled();
  assert.deepEqual(since(at), [["look", "ssh", "prod"]]);
  const open = machine("prod").byClass("far-area")[0];
  assert.ok(open.textContent.includes("codex") && !open.textContent.includes("gemini"), "who isn't there isn't offered");
  fire(key(drawn(), "far:ssh:prod:codex:install"), "click");
  await settled();
  const dialog = document.body.byClass("modal").at(-1);
  assert.ok(dialog.textContent.includes("prod:/home/d/.claude/settings.json.bak"), dialog.textContent);
  assert.match(dialog.textContent, /The relay goes there, too:\s*prod:\/home\/d\/nobi-hook\s*1[.,]\d\sMB/);
  assert.deepEqual(since(at).slice(1), [["preview", "prod", "codex", true]], "nothing is written before the press");
  fire(key(dialog, "review:confirm"), "click");
  await settled();
  assert.deepEqual(since(at).slice(2), [["apply", "prod", "f1"]]);
  assert.match(machine("prod").textContent, /\/hooks/, "Codex asks its user once, there too");
  fire(key(drawn(), "far:ssh:prod:more"), "click");
});

test("a machine goes with what is Nobi's there; one out of reach goes off the list after a second press", async () => {
  await shownWith(row("prod"), row("new", { agents: [], stands: "off", there: false }));
  let at = did.length;
  for (const name of ["prod", "new"]) fire(key(drawn(), `far:ssh:${name}:more`), "click");
  await settled();
  at = did.length;
  fire(key(drawn(), "far:ssh:prod:drop"), "click");
  await settled();
  assert.deepEqual(since(at), [["preview", "prod", null, false]]);
  fire(key(drawn(), "far:ssh:new:drop"), "click");
  await settled();
  assert.deepEqual(since(at).slice(1), [["forget", "new"]], "nothing of Nobi's was there");
  looks = { ...fine(), why: "away" };
  fire(key(drawn(), "far:ssh:prod:look"), "click");
  await settled();
  at = did.length;
  fire(key(drawn(), "far:ssh:prod:drop"), "click");
  await settled();
  assert.deepEqual(since(at), [["look", "ssh", "prod"]]);
  assert.match(machine("prod").textContent, /The settings there stay as they are\./);
  fire(key(drawn(), "far:ssh:prod:forget"), "click");
  await settled();
  assert.deepEqual(since(at).slice(1), [["forget", "prod"]]);
  assert.equal(drawn().byClass("far-machine").length, 0);
});

test("one that is picked is looked at, and open", async () => {
  looks = fine(agent("claude"));
  await shownWith();
  const at = did.length;
  fire(key(drawn(), "far:new"), "click");
  await settled();
  const dialog = document.body.byClass("modal").at(-1);
  assert.match(dialog.textContent, /staging.*blog.*~\/src\/blog/s);
  fire(key(dialog, "far-offer:docker:blog"), "click");
  await settled();
  assert.deepEqual(since(at), [["look", "docker", "blog"]]);
  assert.ok(key(drawn(), "far:docker:blog:claude:install"));
  // No other machine was called, and a switch is a switch.
  fire(key(drawn(), "far:docker:blog:on"), "click");
  await settled();
  assert.deepEqual(since(at).slice(1), [["switch", "blog", false]]);
  assert.ok(heard["far-changed"], "a line that comes up is heard of");
});
