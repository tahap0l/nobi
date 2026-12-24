// What plays, in the mascot's bubble (src/talk/song.ts), with made-up players that do what they are told.
import { fire } from "./fake-dom.mjs";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Bridge } from "../src/core/bridge.ts";
import { fakePlayers } from "../src/demo-media.ts";
import { setLang } from "../src/i18n/core.ts";
import { ask, deed, songTile, songView, watchView } from "../src/talk/song.ts";

await setLang("en");
// The bubble is up.
document.querySelector = () => ({});

const titleOf = (el) => el.byTag("strong")[0]?.textContent;
/** What its buttons would do, by their names. */
const keysOf = (el) => el.byTag("button").filter((b) => !b.disabled).map((b) => b.getAttribute("aria-label"));
const playing = async () => (await Bridge.islandMedia(false, true)).players.filter((p) => p.playing).map((p) => p.player);
const settle = () => new Promise((done) => setTimeout(done, 5));

beforeEach(() => fakePlayers(Bridge, "two"));

test("“pause” silences one after the other, and never starts anything", async () => {
  await Bridge.islandMediaControl("spotify", "play");
  assert.deepEqual(await playing(), ["Chrome", "Spotify"]);
  assert.equal(titleOf(await deed("pause")), "Linear Algebra, Lecture 4");
  assert.deepEqual(await playing(), ["Spotify"]);
  await deed("pause");
  assert.deepEqual(await playing(), []);
  const third = await deed("pause");
  assert.equal(third.textContent, "Nothing is playing.");
  assert.deepEqual(await playing(), []);
});

test("an answer stays with the player it was about, and only the newest can be pressed", async () => {
  const first = await songView();
  assert.deepEqual([titleOf(first), keysOf(first)], ["Linear Algebra, Lecture 4", ["Pause"]]);
  // Another one is meant from now on: the user picked it on the card.
  await Bridge.islandMediaControl("spotify", "pick");
  await Bridge.islandMediaControl("chrome", "pause");
  await ask();
  assert.deepEqual([titleOf(first), keysOf(first)], ["Linear Algebra, Lecture 4", ["Play"]], "it says how that one stands now");
  const second = await songView();
  assert.deepEqual([titleOf(second), keysOf(second)], ["Night Watch", ["Previous track", "Play", "Next track"]]);
  assert.deepEqual([titleOf(first), keysOf(first)], ["Linear Algebra, Lecture 4", []]);
});

test("its buttons tell that player, and a player that has quit has none", async () => {
  const el = await songView();
  fire(el.byTag("button").find((b) => b.getAttribute("aria-label") === "Pause"), "click");
  assert.deepEqual(keysOf(el), ["Play"], "seen before the player has answered");
  await settle();
  assert.deepEqual(await playing(), []);
  fakePlayers(Bridge, "none");
  await ask();
  assert.deepEqual([titleOf(el), el.byClass("song-keys")[0].hidden], ["Linear Algebra, Lecture 4", true]);
});

test("a video that is watched here is a player like the others", async () => {
  const asked = [];
  const watch = Bridge.watchVideo;
  Bridge.watchVideo = async (video) => (asked.push(video), watch(video));
  const el = await watchView({ site: "youtube", id: "jNQXAC9IVRw" }, "https://youtu.be/jNQXAC9IVRw");
  assert.deepEqual([asked[0].id, titleOf(el)], ["jNQXAC9IVRw", "How owls fly without a sound"]);
  await deed("pause");
  assert.deepEqual(await playing(), [], "and the word for the others is for it as well");
  Bridge.watchVideo = async () => false;
  assert.equal((await watchView({ site: "vimeo", id: "1" }, "https://vimeo.com/1")).className, "answer failed");
});

test("where a video doesn't play here, or isn't watched any more, there is one button: the browser", async () => {
  const opened = [];
  Bridge.openSite = async (url) => (opened.push(url), true);
  /** What can be seen of its buttons. */
  const seen = (el) => [...el.byClass("song-keys"), ...el.byClass("acts")].filter((box) => !box.hidden)
    .flatMap((box) => box.byTag("button")).map((b) => b.getAttribute("aria-label") ?? b.textContent);
  const press = async (el) => { fire(el.byClass("act")[0], "click"); await settle(); };
  const page = "https://youtu.be/jNQXAC9IVRw?t=90";
  const watch = () => watchView({ site: "youtube", id: "jNQXAC9IVRw", at: 90 }, page);

  fakePlayers(Bridge, "refused");
  const refused = await watch();
  assert.deepEqual(seen(refused), ["Open in the browser"]);
  assert.match(refused.textContent, /This one doesn't play here/);
  await press(refused);
  assert.deepEqual([(await Bridge.islandMedia(true, true)), opened], [null, []], "the window has seen to it, and is gone");
  await press(refused);
  assert.deepEqual(opened, [page], "the link is still one");

  fakePlayers(Bridge, "watch");
  const watched = await watch();
  assert.deepEqual(seen(watched), ["Previous track", "Pause", "Next track"]);
  fakePlayers(Bridge, "none");
  await ask();
  assert.deepEqual([titleOf(watched), seen(watched)], ["How owls fly without a sound", ["Open in the browser"]]);
  await press(watched);
  assert.deepEqual(opened, [page, page]);

  // Asked what plays, the bubble has no link: the window gives the video away for as long as it is there.
  fakePlayers(Bridge, "refused");
  const asked = await songView();
  assert.deepEqual(seen(asked), ["Open in the browser"]);
  await press(asked);
  assert.deepEqual(seen(asked), []);
  assert.deepEqual(seen(watched), [], "and only the newest can be pressed");
});

test("the tile's picture plays and pauses, its words open the player", async () => {
  const wishes = [];
  const tile = () => songTile((wish) => wishes.push(wish.do));
  await ask();
  const [picture, words] = tile().byTag("button");
  assert.equal(picture.getAttribute("aria-label"), "Pause");
  fire(picture, "click");
  await settle();
  assert.deepEqual([await playing(), tile().byTag("button")[0].getAttribute("aria-label")], [[], "Play"]);
  fire(words, "click");
  assert.deepEqual(wishes, ["song"]);
  fakePlayers(Bridge, "none");
  await ask();
  assert.equal(tile(), null);
});

test("a player macOS won't let Nobi see is said to be that, not to be silent", async () => {
  fakePlayers(Bridge, "denied");
  for (const el of [await songView(), await deed("next")]) assert.match(el.textContent, /Nobi can't see Spotify/);
  fakePlayers(Bridge, "none");
  assert.equal((await songView()).textContent, "Nothing is playing.");
  assert.match((await deed("next")).textContent, /No player to control/);
});
