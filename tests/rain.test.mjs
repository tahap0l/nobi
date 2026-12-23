// The mascot's umbrella asks for the weather by itself: seldom, and only while there is somebody to hold it.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { Bridge } from "../src/core/bridge.ts";
import { rains, watchRain } from "../src/core/rain.ts";
import { State } from "../src/core/state.ts";

const F = JSON.parse(readFileSync(new URL("./fixtures/forecast.json", import.meta.url), "utf8"));
const [DRY, RAIN] = [3, 61];

mock.timers.enable({ apis: ["Date", "setTimeout", "setInterval"], now: F.asOf });

test("the umbrella goes by the weather of the place, asked for once an hour", async () => {
  let asked = 0;
  let sky = DRY;
  let inSight = true;
  Bridge.islandWeather = async () => {
    asked++;
    if (sky === null) throw new Error("no network");
    return { ...F, asOf: Date.now(), now: { ...F.now, code: sky } };
  };
  Object.assign(State.settings, { islandWeatherCity: "", islandHidden: [] });
  const look = watchRain(() => inSight, () => {});
  const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const pass = async (minutes) => {
    for (let i = 0; i < minutes; i += 10) {
      mock.timers.tick(10 * 60_000);
      await settle();
    }
  };

  look();
  assert.equal(asked, 0, "no city is chosen");
  State.settings.islandWeatherCity = "istanbul";
  look();
  await settle();
  assert.deepEqual([asked, rains()], [1, false]);

  sky = RAIN;
  await pass(50);
  assert.equal(asked, 1);
  await pass(10);
  assert.deepEqual([asked, rains()], [2, true]);

  State.settings.islandHidden = ["weather"];
  await pass(120);
  assert.deepEqual([asked, rains()], [2, false], "its card is put away: it is nobody's business");
  Object.assign(State.settings, { islandHidden: [] });
  inSight = false;
  await pass(60);
  assert.equal(asked, 2, "nobody would hold it");

  // Another place, and no network: that is no reason to wait for an hour.
  inSight = true;
  sky = null;
  State.settings.islandWeatherCity = "izmir";
  await pass(20);
  assert.deepEqual([asked, rains()], [4, false]);
  sky = RAIN;
  await pass(10);
  assert.deepEqual([asked, rains()], [5, true]);
});
