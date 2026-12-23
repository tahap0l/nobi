// The weather card as somebody uses it, small and large (src/ui/cards/weather*.ts), and its view in the mascot's
// bubble (src/talk/weather.ts). The place's clock stands at twenty past two on Wednesday, 23 December 2026: it
// rains on the way home, and freezes in the night (src/demo-weather.ts).

import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { fire } from "./fake-dom.mjs";

process.env.TZ = "Europe/Istanbul";
globalThis.location ??= { search: "" };
globalThis.HTMLElement ??= class {};
mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-12-23T11:20:00Z") });
const { Bridge } = await import("../src/core/bridge.ts");
const { State } = await import("../src/core/state.ts");
const { demoForecast } = await import("../src/demo-weather.ts");
const { buildWeather } = await import("../src/ui/cards/weather.ts");
const { cityOf } = await import("../src/ui/cards/weather-place.ts");
const { weatherView } = await import("../src/talk/weather.ts");
const { setLang } = await import("../src/i18n/core.ts");
await setLang("en");

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const words = (el) => el.textContent.replace(/\s+/g, " ").trim();
const all = (el, cls) => el.byClass(cls).map(words);
const press = (el) => { fire(el, "click"); };
const EVERY = [1, 2, 3, 4, 5, 6, 7];
const HOME = { kind: "home", from: "18:00", minutes: 40, days: EVERY };
const WORK = { kind: "work", from: "08:15", minutes: 40, days: EVERY };

let kept, asked, settings;
/** Every test has a place of its own: what is known of the last one would be the first answer here. */
let place = 0;
beforeEach(() => {
  kept = [];
  asked = [];
  settings = 0;
  const latitude = ++place;
  Object.assign(State.settings, { islandWeatherCity: "place", islandWeatherPlace: { name: "Istanbul", latitude, longitude: 1 }, weatherTimes: [], weatherPlaces: [], weatherAir: false, weatherUnits: "metric" });
  Bridge.islandWeather = async (id) => (asked.push(id), demoForecast(3));
  Bridge.weatherKeep = async (what) => void kept.push(what);
});

/** The card, drawn as the row under the sessions does it (dock.ts). */
async function open(build = () => buildWeather(() => settings++, () => kept.push("away"))) {
  const card = build();
  const frame = { classes: new Set(), classList: { toggle: (name, on) => (on ? frame.classes.add(name) : frame.classes.delete(name)) } };
  card.el.closest = () => frame;
  const draw = () => { card.want(); card.draw(true); };
  draw();
  await settle();
  draw();
  return { ...card, draw, fold: () => card.draw(false), frame };
}
const large = async () => {
  const small = await open();
  return open(small.large);
};

test("no city yet: the one of the computer's clock is a press away", async () => {
  State.settings.islandWeatherCity = "";
  const card = await open();
  assert.deepEqual(card.el.byTag("button").filter((b) => b.className.includes("dash-btn")).map(words), ["Istanbul", "Somewhere else", "Hide this card"]);
  assert.deepEqual(asked, [], "nobody is asked before");
  press(card.el.byTag("button").find((b) => words(b) === "Somewhere else"));
  assert.equal(settings, 1);
  press(card.el.byTag("button").find((b) => words(b) === "Istanbul"));
  assert.deepEqual([kept, State.settings.islandWeatherCity], [[{ city: "istanbul" }], "istanbul"]);
  assert.deepEqual(["Europe/Istanbul", "America/Argentina/Buenos_Aires", "Etc/UTC", "UTC", ""].map(cityOf), ["Istanbul", "Buenos Aires", "", "", ""]);
});

test("the small card: what matters, twelve hours, and my times", async () => {
  const card = await open();
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain from 18:00");
  assert.equal(words(card.el.byClass("wx-line")[0]), "Istanbul · ↑8° ↓5° · Feels like 4° · Wind 22 km/h");
  assert.deepEqual(all(card.el, "wx-hour").map((h) => h.slice(0, 2)), ["14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "00", "01"]);
  assert.equal(card.el.byClass("wx-times")[0].hidden, true);
  assert.ok(!card.frame.classes.has("wx-tall"));
  State.settings.weatherTimes = [WORK, HOME];
  card.draw();
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain at 18:00, take an umbrella");
  assert.deepEqual(all(card.el, "wx-time"), ["Home 18:00Rain 70%", "Work 08:15Ice is possible"]);
  assert.ok(card.frame.classes.has("wx-tall"));
});

test("the head tells the hour under the hand", async () => {
  const card = await open();
  fire(card.el.byClass("wx-hour")[5], "pointerenter");
  assert.equal(words(card.el.byClass("wx-says")[0]), "19:00");
  assert.match(words(card.el.byClass("wx-line")[0]), /^Rain · Rain 85% · 1.4 mm · Feels like/);
  card.draw();
  assert.equal(words(card.el.byClass("wx-says")[0]), "19:00", "also while something else on the island changes");
  fire(card.el.byClass("wx-hour")[11], "pointerenter");
  assert.equal(words(card.el.byClass("wx-says")[0]), "Thursday 01:00");
  fire(card.el.byClass("wx-hours")[0], "pointerleave");
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain from 18:00");
});

test("nobody answers: the card says so, and with old numbers from when they are", async () => {
  Bridge.islandWeather = async () => null;
  const card = await open();
  assert.equal(words(card.el.byClass("wx-says")[0]), "Weather unavailable");
  assert.equal(words(card.el.byClass("wx-line")[0]), "Istanbul");
  State.settings.islandWeatherPlace = { ...State.settings.islandWeatherPlace, longitude: 2 };
  Bridge.islandWeather = async () => { const f = demoForecast(3); return { ...f, asOf: f.asOf - 5 * 3_600_000 }; };
  const old = await open();
  assert.match(words(old.el.byClass("wx-line")[0]), /^Istanbul · as of 09:20 · /);
});

test("the large card: a week, and a day that is pressed takes the curve", async () => {
  State.settings.weatherTimes = [HOME];
  const card = await large();
  const days = () => card.el.byClass("wx-day");
  assert.deepEqual(days().map((d) => words(d.children[0])), ["Today", "Thu", "Fri", "Sat", "Sun", "Mon", "Tue"]);
  assert.deepEqual(all(card.el, "wx-side-line"), ["Best time outsideNow", "Air and pollenShow it"]);
  press(days()[3]);
  assert.equal(words(card.el.byClass("wx-says")[0]), "Snow 09:00–17:00");
  assert.match(words(card.el.byClass("wx-line")[0]), /^Saturday 26|^26 Saturday/);
  assert.equal(days()[3].getAttribute("aria-pressed"), "true");
  assert.deepEqual(all(card.el, "wx-time")[0], "Home 18:00Dry, 1°", "my time on that day");
  // Escape goes back to the next two days before it does anything else.
  let stopped = 0;
  fire(card.el, "keydown", { key: "Escape", stopPropagation: () => stopped++ });
  assert.deepEqual([stopped, words(card.el.byClass("wx-says")[0])], [1, "Rain at 18:00, take an umbrella"]);
  fire(card.el, "keydown", { key: "Escape", stopPropagation: () => stopped++ });
  assert.equal(stopped, 1, "then it is the island's");
});

test("along the curve by key, hour by hour", async () => {
  const card = await large();
  const [curve] = card.el.byClass("wx-graph");
  const key = (name) => fire(curve, "keydown", { key: name, stopPropagation() {} });
  key("ArrowRight");
  assert.equal(words(card.el.byClass("wx-says")[0]), "14:00");
  key("PageDown");
  assert.equal(curve.getAttribute("aria-valuetext"), "Wednesday 20:00 6° Rain 70% · 0.7 mm");
  key("End");
  assert.equal(words(card.el.byClass("wx-says")[0]), "Friday 13:00");
  key("Escape");
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain from 18:00");
});

test("a time of my own is set where one sees what it means", async () => {
  const card = await large();
  const [ask] = card.el.byClass("wx-ask");
  assert.equal(words(ask), "When do you go out?");
  press(ask);
  assert.deepEqual([card.el.byClass("wx-below")[0].hidden, card.el.byClass("wx-panel")[0].hidden], [true, false]);
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain at 18:00, take an umbrella", "as it would be, before it is kept");
  const pressed = () => card.el.byClass("wx-panel")[0].byClass("wx-pill").filter((b) => b.getAttribute("aria-pressed") === "true").map(words);
  assert.deepEqual(pressed(), ["Home", "40 min", "Mon", "Tue", "Wed", "Thu", "Fri"]);
  const pill = (name) => card.el.byClass("wx-pill").find((b) => words(b) === name);
  press(pill("Bike"));
  press(pill("1 hr"));
  press(pill("Fri"));
  const [range] = card.el.byTag("input");
  range.value = String(8 * 60);
  fire(range, "input");
  assert.equal(words(card.el.byClass("wx-from")[0]), "08:00");
  assert.equal(words(card.el.byClass("wx-says")[0]), "Rain from 18:00", "tomorrow at eight there is ice, and it is farther than the rain");
  assert.deepEqual(kept, [], "nothing is kept yet");
  press(card.el.byTag("button").find((b) => words(b) === "OK"));
  const mine = { kind: "bike", from: "08:00", minutes: 60, days: [1, 2, 3, 4] };
  assert.deepEqual([kept, State.settings.weatherTimes], [[{ times: [mine] }], [mine]]);
  assert.deepEqual(all(card.el, "wx-time"), ["Bike 08:00Ice is possible", "When do you go out?"]);
  // Pressed, it is changed, or taken away.
  press(card.el.byClass("wx-time")[0]);
  press(card.el.byTag("button").find((b) => words(b) === "Delete"));
  assert.deepEqual(kept.at(-1), { times: [] });
  assert.deepEqual(all(card.el, "wx-time"), ["When do you go out?"]);
});

test("a press on one of them on the small card opens the large one with it in hand", async () => {
  State.settings.weatherTimes = [HOME, WORK];
  const small = await open();
  press(small.el.byClass("wx-time").find((el) => words(el).startsWith("Work")));
  assert.equal(State.cardLarge, true);
  const card = await open(small.large);
  assert.equal(words(card.el.byClass("wx-from")[0]), "08:15");
  assert.deepEqual(card.el.byClass("wx-panel")[0].byClass("wx-pill").filter((b) => b.getAttribute("aria-pressed") === "true").map(words)[0], "Work");
  State.cardLarge = false;
});

test("a time that is begun and left again leaves nothing behind", async () => {
  const card = await large();
  press(card.el.byClass("wx-ask")[0]);
  fire(card.el, "keydown", { key: "Escape", stopPropagation() {} });
  assert.deepEqual([kept, all(card.el, "wx-time")], [[], ["When do you go out?"]]);
  press(card.el.byClass("wx-ask")[0]);
  card.fold();
  card.draw();
  assert.deepEqual([card.el.byClass("wx-panel")[0].hidden, kept], [true, []]);
});

test("another place: looked for by its name, shown, and taken away again", async () => {
  const card = await large();
  const [pin] = card.el.byClass("wx-pin");
  assert.deepEqual([card.el.byClass("wx-places")[0].hidden, pin.hidden, pin.title], [true, false, "Add a place"], "alone it needs no name on a button");
  Bridge.weatherFind = async (name) => (asked.push(`? ${name}`), name === "Nowhere" ? [] : [{ name: "Bern", admin1: "Bern", country: "Switzerland", timezone: "Europe/Zurich", latitude: 46.95, longitude: 7.45 }]);
  press(pin);
  const [field] = card.el.byClass("wx-name");
  const look = async (name) => { field.value = name; fire(field, "keydown", { key: "Enter", stopPropagation() {} }); await settle(); };
  await look("Nowhere");
  assert.equal(words(card.el.byClass("wx-found")[0]), "Found no “Nowhere”");
  await look("Bern");
  assert.deepEqual(all(card.el, "wx-place"), ["BernSwitzerland"], "what its name says already isn't said twice");
  press(card.el.byClass("wx-place")[0]);
  assert.deepEqual(kept, [{ places: [{ name: "Bern", latitude: 46.95, longitude: 7.45 }] }]);
  card.draw();
  await settle();
  card.draw();
  assert.ok(asked.includes("46.95,7.45"));
  assert.deepEqual([all(card.el, "wx-pill"), pin.hidden], [["Istanbul8°", "Bern8°", ""], true]);
  assert.match(words(card.el.byClass("wx-line")[0]), /^Bern · /);
  assert.deepEqual(all(card.el, "wx-time"), [], "my times are where I live");
  press(card.el.byTag("button").find((b) => b.getAttribute("aria-label") === "Remove Bern"));
  assert.deepEqual([kept.at(-1), State.settings.weatherPlaces], [{ places: [] }, []]);
  assert.match(words(card.el.byClass("wx-line")[0]), /^Istanbul · /);
});

test("the air comes when it is asked for, and not before", async () => {
  let airs = 0;
  Bridge.weatherAir = async () => (airs++, { offset: demoForecast(3).offset, hours: Array.from({ length: 24 }, (_, h) => ({ at: `2026-12-23T${String(h).padStart(2, "0")}:00`, europe: 44, us: 90, pollen: [30, 0, 0, 0, 0, 0] })) });
  const card = await large();
  assert.equal(airs, 0);
  press(card.el.byClass("wx-show")[0]);
  assert.deepEqual(kept, [{ air: true }]);
  card.draw();
  await settle();
  card.draw();
  assert.deepEqual(all(card.el, "wx-side-line"), ["Best time outsideNow", "Air quality44", "PollenAlder"]);
  assert.equal(airs, 1);
  press(card.el.byClass("wx-away")[0]);
  assert.deepEqual([kept.at(-1), all(card.el, "wx-side-line")], [{ air: false }, ["Best time outsideNow", "Air and pollenShow it"]]);
});

test("in the bubble: now, a day to come, and a day too far", async () => {
  State.settings.weatherTimes = [HOME];
  const waiting = weatherView(null);
  await settle();
  mock.timers.tick(200);
  const now = await waiting;
  assert.match(words(now), /^8°Rain at 18:00, take an umbrellaIstanbul · ↑8° ↓5°/);
  assert.equal(now.byClass("wx-hour").length, 8);
  const saturday = await weatherView("2026-12-26");
  assert.match(words(saturday), /^-2° – 1°Snow 09:00–17:00/);
  assert.deepEqual(all(saturday, "wx-hour").map((h) => h.slice(0, 2)), ["07", "09", "11", "13", "15", "17", "19", "21"]);
  assert.equal(words(await weatherView("2027-01-20")), "I can't see that far ahead.");
  State.settings.islandWeatherCity = "";
  const which = await weatherView(null);
  assert.equal(words(which), "Weather for which city?IstanbulSomewhere else");
});
