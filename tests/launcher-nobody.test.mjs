// The launcher (src/ui/launcher.ts) on a computer without an agent: nobody is offered who isn't there, and whoever installs one
// goes on from the same place.

import { test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
await import("./fake-window.mjs");
const { setLang } = await import("../src/i18n/core.ts");
const { Bridge, IslandBridge } = await import("../src/core/bridge.ts");
setLang("en");

let here = [];
let closely = [];
const did = [];
Bridge.launchPlace = async () => null;
Object.assign(IslandBridge, {
  launchAgents: async () => here,
  launchLook: async () => (did.push("looks"), closely),
  launchGet: async (id) => (did.push(id), true),
  launchFiles: async () => [],
  launchSession: async () => (did.push("starts"), { tree: null }),
  launchPickFolder: async () => null,
});
const { buildLauncher, startable } = await import("../src/ui/launcher.ts");
const settled = () => new Promise((done) => setTimeout(done, 5));
const buttons = (el) => [...el.descendants()].filter((e) => e.tagName === "BUTTON" && !e.closest?.("[hidden]")).map((e) => e.textContent);

test("where no agent is found, none is offered: they can be installed, or looked for again", async () => {
  const said = [];
  const launcher = buildLauncher({ focus() {}, back() {}, say: (text) => said.push(text), changed() {}, openSettings() {} });
  launcher.open(true);
  await settled();
  assert.match(launcher.rows.textContent, /No agent was found on this computer\.Install Claude CodeInstall CodexInstall Gemini CLI/);
  assert.equal(launcher.button().text, "Look again", "and not “Start Claude Code”");
  assert.equal(startable(""), undefined, "a session isn't started again as one that isn't there");

  fire([...launcher.rows.descendants()].find((e) => e.textContent === "Install Codex"), "click");
  assert.deepEqual(did, ["codex"]);

  // Still nobody: nothing is started, and what was typed stays.
  assert.deepEqual(await launcher.start("fix it"), { ok: null, stays: true });
  assert.deepEqual(did, ["codex", "looks"]);
  assert.equal(launcher.button().text, "Look again");

  // Only the user's own shell knew where it is.
  closely = [{ id: "claude", name: "Claude Code" }];
  await launcher.start("fix it");
  assert.equal(launcher.button().text, "Start Claude Code");
  assert.doesNotMatch(launcher.rows.textContent, /No agent/);
  assert.equal(startable("")?.id, "claude");
  assert.ok(!did.includes("starts"));
  here = closely;
});
