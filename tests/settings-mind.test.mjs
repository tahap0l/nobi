// Settings → AI (src/settings/mind.ts): the model the page shows is the one that answers.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.CSS ??= { escape: String };
document.querySelector ??= () => null;
document.addEventListener ??= () => {};
document.removeEventListener ??= () => {};
globalThis.addEventListener ??= () => {};
const { api } = await import("../src/settings/api.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { setNav } = await import("../src/settings/nav.ts");
const { applyIncoming, initSettings, settings } = await import("../src/settings/store.ts");
const { leaveMind, mindChanged, mindRows, showMind } = await import("../src/settings/mind.ts");

const LISTS = { old: ["model-a", "model-b"], now: ["model-b", "model-c"] };
let list;
let who;
const settled = () => new Promise((done) => setTimeout(done, 60));
const at = (fk) => mindRows().flatMap((row) => [...row.descendants()]).find((e) => e.getAttribute("data-fk") === fk);
/** What the picker offers, and the words that stand in it. */
const picker = () => {
  const el = at("mind-model");
  const all = el.byTag("option").map((o) => [o.getAttribute("value"), o.textContent]);
  return { shows: all.find(([id]) => id === el.value)?.[1], all: all.map(([, name]) => name) };
};
/** The page as it opens for `one`, who has `model` saved. */
const open = async (one, model) => {
  leaveMind();
  who = one;
  initSettings({ ...DEFAULT_SETTINGS, mind: one, mindTold: [one], mindModels: model ? { [one]: model } : {} });
  showMind();
  await settled();
};

beforeEach(() => {
  setLang("en");
  setNav({ rerender() {}, go() {}, current: () => "yapayzeka", badges() {}, focusPage() {}, announce() {} });
  list = LISTS.old;
  api.appPictures = async () => ({});
  api.mindWho = async () => ({ who, name: who, agreed: true });
  api.mindReady = async () => [{ who, name: who }];
  api.keyThere = async () => true;
  api.chatgptAccount = async () => ({ on: true, email: "a@example.com", signing: false });
  // As Rust does it (mind.rs `let_go`): a model that this account's ChatGPT no longer has is let go of, and every page is told.
  api.mindModels = async (one) => {
    if (one === "chatgpt" && !list.includes(settings().mindModels.chatgpt)) applyIncoming({ ...settings(), mindModels: {} });
    return { models: list.map((id) => ({ id, name: id.replace("model-", "Model ") })), first: list[0] };
  };
});

test("a model the ChatGPT account no longer has isn't shown as chosen: the one that answers is", async () => {
  await open("chatgpt", "model-a");
  assert.equal(picker().shows, "Model a");
  assert.deepEqual(picker().all, ["Automatic (Model a)", "Model a", "Model b"], "the user's own choice is not “Automatic”");
  // Another account: every page is told (`chatgpt-changed`), and this one looks anew.
  list = LISTS.now;
  mindChanged();
  await settled();
  assert.equal(picker().shows, "Automatic (Model b)");
  assert.deepEqual(picker().all, ["Automatic (Model b)", "Model b", "Model c"]);
  assert.deepEqual(settings().mindModels, {});
});

test("no name can be typed for ChatGPT, whose list is all there is, but for everybody else", async () => {
  for (const one of ["chatgpt", "openai", "anthropic", "gemini", "openrouter", "own", "ollama"]) {
    await open(one, "");
    assert.equal(picker().shows, "Automatic (Model a)", one);
    assert.equal(picker().all.includes("Another model…"), one !== "chatgpt", one);
  }
});

test("everybody else is asked for exactly the saved model, in the list or not, and that is what the page shows", async () => {
  for (const one of ["openai", "anthropic", "gemini", "openrouter", "own", "ollama"]) {
    await open(one, "model-z");
    assert.equal(picker().shows, "model-z", one);
    assert.deepEqual(settings().mindModels, { [one]: "model-z" }, one);
  }
});

test("Claude Code and Codex take their models by how much thought is wanted: there is nothing to pick", async () => {
  for (const one of ["claude", "codex"]) {
    await open(one, "");
    assert.equal(at("mind-model"), undefined, one);
    assert.ok(at("mindThought:quick"), one);
  }
});

test("a choice is saved, and shown at once", async () => {
  await open("chatgpt", "");
  const el = at("mind-model");
  el.value = "model-b";
  fire(el, "change");
  assert.deepEqual(settings().mindModels, { chatgpt: "model-b" });
  assert.equal(picker().shows, "Model b");
});
