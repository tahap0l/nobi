// The card "What it knows about you" on Settings → Mascot (src/settings/tabs/maskot.ts): every word of it is shown, and all of
// it goes at once only when the user has been asked, like whatever else is deleted for good.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.CSS ??= { escape: String };
document.querySelector ??= () => null;
document.addEventListener ??= () => {};
document.removeEventListener ??= () => {};
const { api } = await import("../src/settings/api.ts");
const { Me } = await import("../src/core/me.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { knowsCard } = await import("../src/settings/tabs/maskot.ts");

const NOTHING = { name: "", birthday: "", words: {} };
let forgotten;
beforeEach(async () => {
  await setLang("en");
  forgotten = 0;
  api.meForget = async () => (forgotten++, NOTHING);
  Me.heard({ name: "Ada", birthday: "05-05", words: { mail: "Thunderbird" } });
});
const buttons = (el) => el.byTag("button").map((b) => b.textContent);
const press = async (el, name) => {
  fire(el.byTag("button").find((b) => b.textContent === name), "click");
  await new Promise((done) => setImmediate(done));
};

test("all of it is forgotten only after a question", async () => {
  const el = knowsCard();
  assert.match(el.textContent, /“mail”.*Thunderbird/);
  await press(el, "Forget all of it");
  assert.match(el.textContent, /Delete everything here for good\?/);
  assert.equal(forgotten, 0);
  await press(el, "Cancel");
  assert.deepEqual([forgotten, Me.known().name, buttons(el).includes("Forget all of it")], [0, "Ada", true]);
  await press(el, "Forget all of it");
  await press(el, "Yes, delete");
  assert.deepEqual([forgotten, Me.known()], [1, NOTHING]);
});

test("where nothing is known there is nothing to forget", () => {
  Me.heard(NOTHING);
  assert.ok(!buttons(knowsCard()).includes("Forget all of it"));
});

test("the days ahead stand there in their own words, each with a way to forget it", async () => {
  const exam = { id: 3, kind: "exam", said: "my exam", date: "2030-01-15", time: "10:00", wished: false };
  Me.heard({ ...NOTHING, ahead: [exam, { ...exam, id: 4, kind: "trip", said: "we fly to Rome", date: "2030-02-01", time: null }] });
  const el = knowsCard();
  assert.match(el.textContent, /“My exam”.*January 15.*10:00.*“We fly to Rome”/);
  assert.ok(buttons(el).includes("Forget all of it"));
  fire(el.byTag("button").filter((b) => b.getAttribute("aria-label") === "Remove")[0], "click");
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(Me.ahead().map((one) => one.id), [4]);
});
