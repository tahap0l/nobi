// The card "Talking" on Settings → Voice (src/settings/live.ts): who takes the calls, and how one gets rid of them.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

const { fire } = await import("./fake-dom.mjs");
globalThis.RTCPeerConnection = class {};
globalThis.CSS ??= { escape: String };
document.querySelector ??= () => null;
globalThis.navigator.mediaDevices ??= { getUserMedia: async () => null };
const { api } = await import("../src/settings/api.ts");
const { DEFAULT_SETTINGS } = await import("../src/core/settings-model.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { liveCard, loadLive } = await import("../src/settings/live.ts");

const NOBODY = { way: "", plan: "", ours: false, takes: 0, why: "nobody" };
const REST = { state: "", percent: 0, why: "", size: 0 };
let standing;
let signing;
let asked;

beforeEach(() => {
  setLang("en");
  [standing, signing, asked] = [NOBODY, REST, []];
  api.liveStanding = async () => ({ ...standing });
  api.liveSigning = async () => ({ ...signing });
  api.liveForget = async (program) => (asked.push(program ? "delete" : "sign out"), true);
});

/** The card as it is once the page has been opened, and Rust has answered. */
async function card() {
  loadLive();
  await new Promise((done) => setImmediate(done));
  return liveCard(DEFAULT_SETTINGS);
}
const buttons = (el) => el.byTag("button").map((b) => b.textContent);
const press = async (el, name) => {
  fire(el.byTag("button").find((b) => b.textContent === name), "click");
  await new Promise((done) => setImmediate(done));
};

test("one can sign out for as long as there is a sign-in of Nobi's own, whoever takes the calls", async () => {
  for (const [how, says] of [
    [{ way: "codex", plan: "plus", why: "", takes: 413 }, "with the program"],
    [{}, "the program has gone, with another version of Nobi or by a virus scanner"],
    [{ way: "key", why: "" }, "a key takes them"],
    [{ why: "offline" }, "nobody can be asked"],
    [{ why: "codex-gone" }, "it doesn't start"],
  ]) {
    standing = { ...NOBODY, ...how, ours: true };
    assert.ok(buttons(await card()).includes("Sign out"), says);
    standing = { ...standing, ours: false };
    assert.ok(!buttons(await card()).includes("Sign out"), `${says}: it is somebody else's`);
  }
  standing = { ...NOBODY, ours: true };
  await press(await card(), "Sign out");
  assert.deepEqual(asked, ["sign out"]);
});

test("what can't be deleted is said, until the page is opened again", async () => {
  standing = { ...NOBODY, way: "codex", plan: "plus", ours: true, why: "", takes: 413 };
  api.liveForget = async () => false;
  await press(await card(), "Sign out");
  assert.match(liveCard(DEFAULT_SETTINGS).textContent, /That didn't work\. Try again\./);
  const page = await card();
  assert.doesNotMatch(page.textContent, /That didn't work/);
  await press(page, "Delete (413 MB)");
  await press(page, "Delete");
  assert.match(liveCard(DEFAULT_SETTINGS).textContent, /It couldn't be deleted\. Try again in a moment\./);
});

test("the button says how much is fetched as soon as the user's own Codex has turned out not to start", async () => {
  let looked = false;
  api.liveStanding = async () => ((looked = true), { ...NOBODY });
  api.liveSigning = async () => ({ ...REST, size: looked ? 174 : 0 });
  assert.ok(buttons(await card()).includes("Continue with ChatGPT (174 MB)"));
});
