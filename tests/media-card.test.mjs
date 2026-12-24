// The music card (src/ui/cards/media.ts), with made-up players: how loud the player is, by the wheel over its cover.

import { fire } from "./fake-dom.mjs";
import assert from "node:assert/strict";
import { mock, test } from "node:test";

// What the card asks a page for besides the document.
globalThis.location ??= new URL("http://nobi.test/");
globalThis.HTMLElement ??= class {};
const { Bridge } = await import("../src/core/bridge.ts");
const { Music } = await import("../src/core/readings.ts");
const { State } = await import("../src/core/state.ts");
const { fakePlayers } = await import("../src/demo-media.ts");
const { setLang } = await import("../src/i18n/core.ts");
const { buildMedia } = await import("../src/ui/cards/media.ts");
await setLang("en");
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** The card with a player on it, and what that was told. */
async function card(kind) {
  fakePlayers(Bridge, kind);
  State.settings.islandMedia = true;
  // From the switch on; what was known before it is forgotten.
  Music.now();
  Music.take(await Bridge.islandMedia(true));
  const { el, draw } = buildMedia(() => {}, () => {});
  draw();
  const told = [];
  const tell = Bridge.islandMediaControl;
  Bridge.islandMediaControl = async (...what) => (told.push(what.slice(0, 3).join(" ")), tell(...what));
  const [cover, loud] = [el.byClass("media-cover")[0], el.byClass("media-loud")[0]];
  return { told, loud, turn: (deltaY, deltaMode = 0) => fire(cover, "wheel", { deltaY, deltaMode }) };
}

test("the wheel over the cover turns the player's program, and the cover says how loud it is", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { told, loud, turn } = await card("art");
  assert.ok(loud.hidden);
  turn(-100);
  await settle();
  assert.deepEqual([told, loud.hidden, loud.textContent], [["spotify louder 6"], false, "68%"]);
  turn(3, 1);
  await settle();
  assert.equal(loud.textContent, "62%", "a mouse that counts lines turns as far");
  mock.timers.tick(1_300);
  assert.ok(loud.hidden, "for a moment only");

  // While one is under way the rest adds up. (What is left of a notch goes along with the next: 1 + 2 + 2 + 2 + 2.)
  told.length = 0;
  for (let i = 0; i < 5; i++) turn(-30);
  await settle();
  assert.deepEqual(told, ["spotify louder 1", "spotify louder 8"]);
  for (let i = 0; i < 9; i++) { turn(-200); await settle(); }
  assert.equal(loud.textContent, "100%");
  mock.timers.reset();
});

test("where there is nothing to turn, nothing is said", async () => {
  const { told, loud, turn } = await card("watch");
  turn(-100);
  await settle();
  assert.deepEqual([told.length, loud.hidden], [1, true], "the site's player has a volume of its own");
});
