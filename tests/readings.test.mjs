// What the cards, the row and the pill read of the world: one question at a time.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { Bridge } from "../src/core/bridge.ts";
import { Music, Reading, Weather } from "../src/core/readings.ts";
import { State } from "../src/core/state.ts";

mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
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

test("the weather is the chosen city's", async () => {
  const cities = [];
  Bridge.islandWeather = async (city) => (cities.push(city), { temperature: city.length, code: 0 });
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

test("music: off asks nobody, and a cover outlives the readings without one", async () => {
  const asks = [];
  let title = "One";
  Bridge.islandMedia = async (art) => (asks.push(art), {
    title, artist: "x", source: "s", playing: true, artwork: art ? `cover of ${title}` : null, canPrevious: true, canToggle: true, canNext: true, positionMs: 1_000, durationMs: 5_000, canSeek: true,
  });
  State.settings.islandMedia = false;
  Music.want(true);
  assert.deepEqual([asks, Music.track()], [[], null]);
  State.settings.islandMedia = true;
  Music.want(true);
  await settle();
  mock.timers.tick(5_000);
  Music.want(false);
  await settle();
  assert.deepEqual([asks, Music.track().artwork], [[true, false], "cover of One"]);
  mock.timers.tick(1_500);
  assert.equal(Music.position(Music.track()), 2_500, "it moves on between two readings");
  mock.timers.tick(60_000);
  assert.equal(Music.position(Music.track()), 5_000, "and not past its end");
  title = "Two";
  Music.want(false);
  await settle();
  assert.equal(Music.track().artwork, null, "another track's cover isn't its own");
  Bridge.islandMedia = async () => ({ title: "", artist: "", source: "Spotify", playing: false, denied: true });
  mock.timers.tick(5_000);
  Music.want(false);
  await settle();
  assert.deepEqual([Music.track(), Music.now().denied], [null, true]);
});

test("a song that has just begun is one to dance to, for some seconds; so is one that goes on after a rest", async () => {
  let playing = true;
  let title = "Three";
  Bridge.islandMedia = async () => ({ title, artist: "x", source: "s", playing, canPrevious: true, canToggle: true, canNext: true });
  const read = async (ms) => {
    mock.timers.tick(ms);
    Music.want(false);
    await settle();
    return State.newSong;
  };
  assert.deepEqual([await read(5_000), await read(5_000), await read(5_000), await read(5_000)], [true, true, true, false]);
  title = "Four";
  assert.equal(await read(5_000), true);
  playing = false;
  assert.equal(await read(5_000), false);
  assert.equal(await read(60_000), false);
  playing = true;
  assert.equal(await read(5_000), true);
  mock.timers.tick(11_000);
  assert.equal(State.newSong, false, "nobody has looked for a while: it may be over");
});
