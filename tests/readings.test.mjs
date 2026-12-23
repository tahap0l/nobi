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

test("another place on the card, and the air, by where they are", async () => {
  const asked = [];
  Bridge.islandWeather = async (id) => (asked.push(id), warm(id.length));
  const bern = { name: "Bern", latitude: 46.95, longitude: 7.45 };
  assert.equal(Weather.beside(bern).now(), null);
  Weather.beside(bern).want();
  await settle();
  assert.deepEqual([asked, Weather.beside({ ...bern }).now().temperature], [["46.95,7.45"], 10]);
  Bridge.weatherAir = async (id) => ({ offset: 0, hours: [], id });
  Weather.air("46.95,7.45").want();
  await settle();
  assert.equal(Weather.air("46.95,7.45").value.id, "46.95,7.45");
  // The user's own place keeps its id when it moves: not the air of the old one.
  State.settings.islandWeatherCity = "place";
  State.settings.islandWeatherPlace = bern;
  Weather.air(Weather.city).want();
  await settle();
  State.settings.islandWeatherPlace = { ...bern, name: "Quito", latitude: -0.23 };
  assert.equal(Weather.air(Weather.city).value, null);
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
