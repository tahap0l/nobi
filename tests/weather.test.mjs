// The weather card's reading of Open-Meteo's WMO codes (src/ui/weather-icon.ts):
// the kind picks the icon and the card's tint (style.css `data-kind`), the
// label says it in the island's language.

import { test } from "node:test";
import assert from "node:assert/strict";

const { setLang } = await import("../src/i18n/core.ts");
const { weatherKind, weatherLabel } = await import("../src/ui/weather-icon.ts");

/** Every code Open-Meteo documents, by what it means. */
const CODES = {
  clear: [0],
  mostly: [1],
  partly: [2],
  cloudy: [3],
  fog: [45, 48],
  drizzle: [51, 53, 55, 56, 57],
  rain: [61, 63, 65, 66, 67, 80, 81, 82],
  snow: [71, 73, 75, 77, 85, 86],
  storm: [95, 96, 99],
};

test("every documented code has its kind", () => {
  for (const [kind, codes] of Object.entries(CODES)) {
    for (const code of codes) assert.equal(weatherKind(code), kind, `code ${code}`);
  }
});

test("snow showers are snow and rain showers rain, though their codes sit among the rain's", () => {
  assert.equal(weatherKind(80), "rain");
  assert.equal(weatherKind(85), "snow");
  assert.equal(weatherKind(86), "snow");
});

test("the label follows the island's language", () => {
  setLang("tr");
  assert.equal(weatherLabel(0), "Açık");
  assert.equal(weatherLabel(1), "Az bulutlu");
  assert.equal(weatherLabel(95), "Fırtına");
  setLang("en");
  assert.equal(weatherLabel(0), "Clear");
  assert.equal(weatherLabel(1), "Mainly clear");
  assert.equal(weatherLabel(95), "Thunderstorm");
  const labels = new Set(Object.values(CODES).map((codes) => weatherLabel(codes[0])));
  assert.equal(labels.size, Object.keys(CODES).length, "one label per kind");
});
