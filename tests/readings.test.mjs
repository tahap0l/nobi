// What the cards, the row and the pill read of the world: one question at a time.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { Bridge } from "../src/core/bridge.ts";
import { CINEMA } from "../src/core/player.ts";
import { Music, Reading, Weather } from "../src/core/readings.ts";
import { State } from "../src/core/state.ts";

mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1_000_000 });
const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

test("it asks when the answer is old, never twice at once, and sooner after none", async () => {
  const asked = [];
  let heard = 0;
  const r = new Reading(() => new Promise((resolve, reject) => asked.push({ resolve, reject })), 10_000, 2_000, () => heard++);
  r.want();
  r.want();
  assert.equal(asked.length, 1, "the first is still open");
  asked[0].resolve("a");
  await settle();
  assert.deepEqual([r.value, r.failed, heard], ["a", false, 1]);
  mock.timers.tick(9_999);
  r.want();
  assert.equal(asked.length, 1);
  mock.timers.tick(1);
  r.want();
  asked[1].reject(new Error("gone"));
  await settle();
  assert.deepEqual([r.value, r.failed], [null, true]);
  mock.timers.tick(2_000);
  r.want();
  assert.equal(asked.length, 3);
  // It is about something else by now.
  r.forget();
  asked[2].resolve("old");
  await settle();
  assert.equal(r.value, null);
  r.want();
  assert.equal(asked.length, 4);
});

/** A forecast that knows nothing but how warm it is, and when it came. */
const warm = (temperature, asOf = Date.now()) => ({ asOf, offset: 0, now: { temperature, feelsLike: temperature, code: 0, isDay: true, wind: 0, gust: null, humidity: null }, hours: [], days: [] });

test("the weather is the chosen city's", async () => {
  const cities = [];
  Bridge.islandWeather = async (city) => (cities.push(city), warm(city.length));
  State.settings.islandWeatherCity = "";
  Weather.want();
  assert.deepEqual([cities, Weather.now()], [[], null], "none chosen, nobody asked");
  State.settings.islandWeatherCity = "ankara";
  Weather.want();
  await settle();
  assert.equal(Weather.now().temperature, 6);
  State.settings.islandWeatherCity = "izmir";
  assert.equal(Weather.now(), null, "another city's numbers never stand under its name");
  Weather.want();
  await settle();
  assert.deepEqual([cities, Weather.now().temperature], [["ankara", "izmir"], 5]);
});

test("the forecast goes on with the clock, and old numbers are asked for again every minute", async () => {
  const minute = 60_000;
  let asked = 0;
  let came = Date.now();
  const hours = Array.from({ length: 48 }, (_, i) => ({ at: new Date(came - (came % 3_600_000) + i * 3_600_000).toISOString().slice(0, 16), temperature: i, feelsLike: i, code: 0, isDay: true, rain: 0, chance: 0, gust: 0, uv: 0 }));
  Bridge.islandWeather = async () => (asked++, { ...warm(5, came), hours });
  State.settings.islandWeatherCity = "bursa";
  Weather.want();
  await settle();
  const first = Weather.now();
  assert.equal(first.ahead[0].temperature, 0);
  assert.equal(Weather.now(), first, "cut once a minute");
  // A good answer is good for ten minutes; the hours go on without a new one.
  mock.timers.tick(9 * minute);
  Weather.want();
  assert.equal(asked, 1);
  mock.timers.tick(minute);
  came = Date.now();
  Weather.want();
  await settle();
  assert.equal(asked, 2);
  // No network from here on: Rust hands over what it had.
  mock.timers.tick(3 * 60 * minute);
  Weather.want();
  await settle();
  assert.deepEqual([asked, Weather.now().temperature, Weather.now().ahead[0].temperature, Weather.now().since !== null], [3, 3, 3, true]);
  mock.timers.tick(minute - 1);
  Weather.want();
  assert.equal(asked, 3);
  mock.timers.tick(1);
  Weather.want();
  await settle();
  assert.equal(asked, 4, "a minute later, not ten");
  // Nobody has looked for days: it is over, and that is told as such.
  mock.timers.tick(3 * 24 * 60 * minute);
  assert.deepEqual([Weather.now(), Weather.failed], [null, true]);
});

test("another place on the card, by where it is", async () => {
  const asked = [];
  Bridge.islandWeather = async (id) => (asked.push(id), warm(id.length));
  const bern = { name: "Bern", latitude: 46.95, longitude: 7.45 };
  assert.equal(Weather.beside(bern).now(), null);
  Weather.beside(bern).want();
  await settle();
  assert.deepEqual([asked, Weather.beside({ ...bern }).now().temperature], [["46.95,7.45"], 10]);
});

test("what is known to be old already is asked for again as soon as it comes", async () => {
  const asked = [];
  const r = new Reading(() => new Promise((resolve) => asked.push(resolve)), 10_000, () => 2_000, () => {});
  r.want();
  r.soon();
  asked[0]("before the change");
  await settle();
  assert.equal(asked.length, 2);
  asked[1]("after it");
  await settle();
  assert.deepEqual([r.value, asked.length], ["after it", 2]);
  // Known without asking: what is still on its way doesn't count any more.
  r.soon();
  r.want();
  r.take("just heard");
  asked[2]("older than that");
  await settle();
  assert.equal(r.value, "just heard");
});

/** A player that plays: `asks` and `told` are what it was asked and told. */
const plays = (more = {}) => ({
  title: "One", artist: "x", source: "s", player: "S", playing: true, artwork: null, canPrevious: true, canToggle: true, canNext: true,
  positionMs: 1_000, durationMs: 60_000, canSeek: true, watched: false, ...more,
});
let there = plays();
let asks = [];
Bridge.islandMedia = async (art) => (asks.push(art), there && { ...there, artwork: art ? `cover of ${there.title}` : null });
const look = async (card = false) => {
  Music.want(card);
  await settle();
};

test("music: off asks nobody, and a cover outlives the readings without one", async () => {
  State.settings.islandMedia = false;
  await look(true);
  assert.deepEqual([asks, Music.track()], [[], null]);
  State.settings.islandMedia = true;
  await look(true);
  mock.timers.tick(1_200);
  await settle();
  assert.deepEqual(asks, [true, true], "a new song's cover can come a moment after its name");
  mock.timers.tick(5_000);
  await look(true);
  assert.deepEqual([asks, Music.track().artwork], [[true, true, false], "cover of One"]);
  mock.timers.tick(1_500);
  assert.equal(Music.position(Music.track()), 2_500, "it moves on between two readings");
  mock.timers.tick(90_000);
  assert.equal(Music.position(Music.track()), 60_000, "and not past its end");
  there = plays({ title: "Two" });
  await look();
  assert.equal(Music.track().artwork, null, "another track's cover isn't its own");
  there = plays({ title: "", playing: false, denied: true });
  mock.timers.tick(5_000);
  await look();
  assert.deepEqual([Music.track(), Music.now().denied], [null, true]);
});

test("what plays in Nobi's own window is shown also where the card is off", async () => {
  State.settings.islandMedia = false;
  there = null;
  assert.equal(Music.track(), null);
  there = plays({ source: CINEMA, title: "A video", watched: true });
  // The page has been loaded anew: it asks once, and hears that something is being watched.
  Music.load();
  await settle();
  await settle();
  assert.ok(Music.watching);
  assert.deepEqual([Music.track()?.title, Music.polls, State.music], ["A video", false, true]);
  // The card is turned on meanwhile: from then on it is about everybody.
  State.settings.islandMedia = true;
  there = plays({ title: "Three" });
  await look();
  assert.equal(Music.track().title, "Three");
});

test("a player that tells of changes is asked only for the place of a song on the open card", async () => {
  there = plays({ watched: true, title: "Watched" });
  mock.timers.tick(5_000);
  await look();
  asks = [];
  const over = async (ms, card) => {
    mock.timers.tick(ms);
    await look(card);
    return asks.length;
  };
  assert.deepEqual([await over(5_000, false), await over(30_000, false)], [0, 0], "folded, or another card is open");
  assert.equal(await over(100, true), 1, "opened, it shows how things stand now");
  await over(1_200, true);
  assert.deepEqual([await over(4_900, true), await over(100, true)], [2, 3]);
  assert.deepEqual(asks, [true, true, false]);
  there = { ...there, playing: false };
  assert.deepEqual([await over(5_000, true), await over(5_000, true), await over(20_000, true)], [4, 4, 4], "a song that waits stays where it is");
  assert.equal(await over(60_000, true), 5, "once in a while, in case a word got lost");
});

test("a press shows at once, and what the player says of it then", async () => {
  there = plays({ watched: true, title: "Pressed", shuffle: false });
  Music.want(false);
  mock.timers.tick(60_000);
  await look(true);
  const answers = [];
  const calls = [];
  Bridge.islandMediaControl = (...call) => (calls.push(call), new Promise((done) => answers.push(done)));
  const pause = Music.toggle();
  assert.equal(Music.track().playing, false, "before it has answered");
  const shuffle = Music.send("shuffle-on");
  assert.equal(Music.track().shuffle, true);
  assert.deepEqual(calls.map((c) => c.slice(0, 3)), [["s", "pause", undefined], ["s", "shuffle-on", undefined]], "never “the other way round”");
  answers[0]({ ok: true, now: { ...there, playing: false } });
  assert.equal(await pause, true);
  assert.equal(Music.track().shuffle, true, "an answer to the press before the last changes nothing");
  // It said yes and did nothing (Spotify on Windows): the switch is gone from what it offers.
  answers[1]({ ok: false, now: { ...there, playing: false, shuffle: undefined } });
  assert.equal(await shuffle, false);
  assert.deepEqual([Music.track().shuffle, Music.track().artwork], [undefined, "cover of Pressed"]);
});

test("a jump stays where the hand has put it while the player still tells the old place", async () => {
  Bridge.islandMediaControl = async () => ({ ok: true, now: { ...there, positionMs: 1_300 } });
  Music.take({ ...there, playing: true });
  await Music.send("seek", 40_000);
  assert.equal(Music.position(Music.track()), 40_000);
  there = plays({ watched: true, title: "Pressed", positionMs: 45_200 });
  mock.timers.tick(5_000);
  await look(true);
  assert.equal(Music.position(Music.track()), 45_200);
});

test("a song that has just begun is one to dance to, for some seconds; so is one that goes on after a rest", async () => {
  there = plays({ title: "Three", durationMs: null });
  const read = async (ms) => {
    mock.timers.tick(ms);
    await look();
    return State.newSong;
  };
  mock.timers.tick(60_000);
  await look();
  assert.deepEqual([await read(5_000), await read(5_000), await read(5_000)], [true, true, false]);
  there = { ...there, title: "Four" };
  assert.equal(await read(5_000), true);
  there = { ...there, playing: false };
  assert.equal(await read(5_000), false);
  assert.equal(await read(60_000), false);
  there = { ...there, playing: true };
  assert.equal(await read(5_000), true);
  mock.timers.tick(11_000);
  assert.deepEqual([State.newSong, State.music], [false, false], "nobody has looked for a while: it may be over");
  there = { ...there, watched: true };
  await read(5_000);
  mock.timers.tick(3_600_000);
  assert.equal(State.music, true, "who tells of changes would have told");
  State.settings.islandMedia = false;
  assert.deepEqual([Music.track(), State.music], [null, false], "switched off, nobody hears of music any more");
});
