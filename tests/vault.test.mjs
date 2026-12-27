// What stays on the computer of a question, whom an earlier talk is told to, and what a question is about.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { Bridge } = await import("../src/core/bridge.ts");
const { Vault } = await import("../src/talk/vault.ts");
const { heardBy, makerOf, KEPT_BACK, question, withKept } = await import("../src/core/mind.ts");

const NOW = new Date(2026, 11, 24, 13, 0);
/** As Rust does it: a word behind "Password:" is one. */
const masked = async (text) => {
  const kept = [];
  const without = text.replace(/(Password: )(\S+)/g, (_, before, secret) => `${before}{{key-${kept.push(secret)}}}`);
  return kept.length ? { text: without, kept } : null;
};
beforeEach(() => (Bridge.givenMasked = masked));

test("a password keeps its number through the talk, and is back in every answer", async () => {
  const vault = new Vault();
  assert.equal(await vault.hold("What is this?"), "What is this?");
  assert.equal(await vault.hold("Password: one"), "Password: {{key-1}}");
  assert.equal(await vault.hold("Password: two and Password: one"), "Password: {{key-2}} and Password: {{key-1}}", "another text begins no new count");
  assert.equal(vault.restore("Use {{key-1}}, not {{key-2}} or {{key-7}}."), "Use one, not two or {{key-7}}.");
  vault.empty();
  assert.equal(vault.restore("{{key-1}}"), "{{key-1}}", "a talk that is forgotten leaves none behind");
});

test("where nobody can look for passwords, the text goes nowhere", async () => {
  Bridge.givenMasked = async () => { throw new Error("gone"); };
  await assert.rejects(new Vault().hold("Password: one"));
});

test("what was said out loud is held back as well, and what stands round it looked up nowhere", async () => {
  const vault = new Vault();
  assert.deepEqual(await vault.held([{ asked: "Password: one", answer: "It is short." }, { asked: "And this?", answer: "Password: one again" }, { asked: "Thanks", answer: "" }]), [
    { asked: "Password: {{key-1}}", answer: "It is short.", own: true },
    { asked: "And this?", answer: "Password: {{key-1}} again", own: true },
    { asked: "Thanks", answer: "", own: false },
  ]);
});

test("what an answer offers has it back where it stays here, and an address never", () => {
  const back = (text) => text.replaceAll("{{key-1}}", 'o"ne');
  const note = { do: "note", text: "Password: {{key-1}}", date: "2026-12-25", time: null };
  assert.deepEqual(withKept([note, { do: "copy", text: "{{key-1}}" }, { do: "timer", text: "tea", ms: 60_000 }, { do: "open", name: "mail" }], back), [
    { ...note, text: 'Password: o"ne' }, { do: "copy", text: 'o"ne' }, { do: "timer", text: "tea", ms: 60_000 }, { do: "open", name: "mail" },
  ]);
  const site = (url) => ({ do: "site", url: new URL(url).href });
  const plain = site("https://example.com/key-1");
  assert.deepEqual(withKept([site("https://example.com/?q={{key-1}}"), site("https://example.com/{{key-1}}/x"), site("https://example.com/#{{key-1}}"), plain], back), [plain]);
});

test("whoever answers is told what a mark stands for, and only where there is one", () => {
  const ask = (asked, before = [], along = {}) => question(asked, before, NOW, "en", along).includes(KEPT_BACK);
  assert.ok(!ask("What is this?"));
  assert.ok(ask("Password: {{key-1}}. What is this?"));
  assert.ok(ask("And now?", [{ asked: "Password: {{key-1}}?", answer: "A login." }]), "also of what was said before");
  assert.ok(ask("What is this?", [], { copied: "Password: {{key-1}}" }));
});

test("what stays on this computer goes to nobody on the internet, and what a server of the user's was asked to no other", () => {
  const here = { asked: "a", answer: "b", stays: "here" };
  const firm = { asked: "c", answer: "d", stays: "llm.firm.example" };
  const out = { asked: "e", answer: "f", stays: "" };
  const loud = { asked: "g", answer: "h" };
  const all = [here, firm, out, loud];
  assert.deepEqual(heardBy("", all), [out, loud]);
  assert.deepEqual(heardBy("llm.firm.example", all), [firm, out, loud]);
  assert.deepEqual(heardBy("Groq", all), [out, loud], "another server is another");
  assert.deepEqual(heardBy("here", all), all, "the other way round nothing leaves");
});

test("what one service was asked another hears of only when the user says so", () => {
  const gpt = { asked: "a", answer: "b", stays: "", by: "openai" };
  const claude = { asked: "c", answer: "d", stays: "", by: "anthropic" };
  const own = { asked: "e", answer: "f", stays: "here", by: "ollama" };
  const all = [gpt, claude, own];
  assert.deepEqual(heardBy("", all, "openai"), [gpt]);
  assert.deepEqual(heardBy("", all, "anthropic"), [claude]);
  assert.deepEqual(heardBy("", all, "google"), []);
  assert.deepEqual(heardBy("here", all, "ollama"), all, "on this computer nothing leaves");
  assert.deepEqual(heardBy("", all, "google", new Set(["google"])), [gpt, claude], "with a yes, all but what never leaves");
  assert.deepEqual(heardBy("", all, "anthropic", new Set(["google"])), [claude], "a yes is for one of them");
  // The same service by whichever way: an account, a key, a program.
  for (const [mind, maker] of [["chatgpt", "openai"], ["codex", "openai"], ["openai", "openai"], ["claude", "anthropic"], ["anthropic", "anthropic"], ["gemini", "google"], ["openrouter", "openrouter"], ["own", "own"], ["ollama", "ollama"], [undefined, ""]]) {
    assert.equal(makerOf(mind), maker, mind);
  }
});
