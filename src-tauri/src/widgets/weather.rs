//! The forecast, from Open-Meteo, for the island's weather card and the mascot's bubble.
//!
//! One question every half hour at most, while something shows it, for the places the user has
//! chosen and no other. Its answer is put right here, once (`Hourly::begins`), and handed over whole:
//! eight days, hour by hour, from yesterday's first on. The page cuts it to the hour it is
//! (`src/core/forecast.ts`), so the card goes on with the clock, and through a night without a network.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::settings::Settings;

/// Cities the weather card offers: (id, latitude, longitude). The front end has
/// their names, in Turkish and English, in `island-widgets.ts`.
pub(crate) const CITIES: &[(&str, f64, f64)] = &[
    ("istanbul", 41.01, 28.97),
    ("ankara", 39.93, 32.86),
    ("izmir", 38.42, 27.14),
    ("bursa", 40.19, 29.06),
    ("antalya", 36.90, 30.71),
    ("adana", 37.00, 35.32),
    ("konya", 37.87, 32.48),
    ("gaziantep", 37.07, 37.38),
    ("kayseri", 38.73, 35.48),
    ("eskisehir", 39.78, 30.52),
    ("samsun", 41.29, 36.33),
    ("trabzon", 41.00, 39.72),
    ("diyarbakir", 37.91, 40.24),
    ("kocaeli", 40.77, 29.94),
    ("mersin", 36.81, 34.64),
    ("london", 51.51, -0.13),
    ("berlin", 52.52, 13.40),
    ("amsterdam", 52.37, 4.90),
    ("paris", 48.86, 2.35),
    ("new-york", 40.71, -74.01),
    ("san-francisco", 37.77, -122.42),
    ("tokyo", 35.68, 139.69),
];

pub fn city(id: &str) -> Option<(f64, f64)> {
    CITIES.iter().find(|(c, _, _)| *c == id).map(|&(_, lat, lon)| (lat, lon))
}

/// Instead of a city's id: the place the user looked for (`Place`).
pub const OWN_PLACE: &str = "place";

/// How many other places the card can show, and how many times to go out it knows.
pub const MOST: usize = 4;

/// A place on the map that isn't among `CITIES`.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Place {
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
}

impl Place {
    /// Whether it is one: a name and a point on the earth.
    pub fn real(&self) -> bool {
        let named = !self.name.trim().is_empty() && self.name.chars().count() <= 80;
        named && (-90.0..=90.0).contains(&self.latitude) && (-180.0..=180.0).contains(&self.longitude)
    }

    fn at(&self) -> (f64, f64) {
        (self.latitude, self.longitude)
    }
}

/// What people go out for (`src/core/outside.ts`).
pub const OUTINGS: [&str; 7] = ["work", "home", "school", "run", "walk", "dog", "bike"];

/// A time the user is outside: the card says what awaits them then. It stays here.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Outing {
    pub kind: String,
    /// 1 Monday … 7 Sunday
    pub days: Vec<u8>,
    /// "18:00"
    pub from: String,
    pub minutes: u32,
}

/// The times as they can be used: known, on a day at least, and only so many.
pub fn real_outings(times: Vec<Outing>) -> Vec<Outing> {
    let real = |mut o: Outing| {
        o.from = crate::quiet::normalized(&o.from)?;
        o.days.retain(|day| (1..=7).contains(day));
        o.days.sort_unstable();
        o.days.dedup();
        o.minutes = o.minutes.clamp(10, 10 * 60);
        (OUTINGS.contains(&o.kind.as_str()) && !o.days.is_empty()).then_some(o)
    };
    times.into_iter().filter_map(real).take(MOST).collect()
}

/// What the card and the bubble keep of the weather, one thing at a time and where it is used:
/// the settings window has a row for the city and the units, and none for these.
#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Keep {
    /// The city, by its id (`CITIES`), or a place that isn't one of them.
    City(String),
    Place(Place),
    /// All the other places, and all the times, as they are from now on.
    Places(Vec<Place>),
    Times(Vec<Outing>),
    /// The air and its pollen beside the weather.
    Air(bool),
}

/// `s` with only this changed; what can't be read changes nothing.
fn with_kept(mut s: Settings, keep: Keep) -> Settings {
    match keep {
        Keep::City(id) if city(&id).is_some() => s.island_weather_city = id,
        Keep::Place(place) if place.real() => {
            s.island_weather_city = OWN_PLACE.into();
            s.island_weather_place = Some(place);
        }
        Keep::City(_) | Keep::Place(_) => {}
        Keep::Places(places) => s.weather_places = places,
        Keep::Times(times) => s.weather_times = times,
        Keep::Air(on) => s.weather_air = on,
    }
    s
}

#[tauri::command]
pub fn weather_keep(app: AppHandle, keep: Keep) {
    let next = with_kept(crate::current(&app), keep);
    crate::store(&app, next);
}

// ── What the page gets ───────────────────────────────────────────────────────

/// `IslandForecast` in `src/core/forecast.ts`.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Forecast {
    /// When it came, in ms.
    as_of: u64,
    /// How far the place's clock is ahead of UTC, in seconds: every time below is that clock's.
    offset: i64,
    now: Now,
    hours: Vec<Hour>,
    days: Vec<Day>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Now {
    temperature: f64,
    feels_like: f64,
    code: u8,
    is_day: bool,
    /// km/h, as all winds are.
    wind: f64,
    gust: Option<f64>,
    humidity: Option<f64>,
}

/// An hour from its time on.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Hour {
    /// "2026-12-23T18:00"
    at: String,
    temperature: f64,
    feels_like: f64,
    code: u8,
    /// Whether the sun is up then (Open-Meteo's `is_day`).
    is_day: bool,
    /// What falls, in millimetres of water, and the chance of it in percent.
    rain: f64,
    chance: f64,
    gust: f64,
    uv: f64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
struct Day {
    /// "2026-12-24"
    date: String,
    code: u8,
    high: f64,
    low: f64,
    /// "08:24"; null where the sun doesn't come up, or doesn't go down.
    sunrise: Option<String>,
    sunset: Option<String>,
    uv: f64,
    rain: f64,
    chance: f64,
    /// In centimetres.
    snow: f64,
    gust: f64,
}

// ── What Open-Meteo says ─────────────────────────────────────────────────────

/// One variable, a number an hour or a day. There are gaps: not every model has every number.
type Column = Vec<Option<f64>>;

fn of(column: &Column, row: usize) -> Option<f64> {
    column.get(row).copied().flatten()
}

#[derive(Deserialize)]
struct Answer {
    #[serde(default)]
    utc_offset_seconds: i64,
    current: Current,
    #[serde(default)]
    hourly: Hourly,
    #[serde(default)]
    daily: Daily,
}

#[derive(Deserialize)]
struct Current {
    temperature_2m: f64,
    weather_code: f64,
    apparent_temperature: Option<f64>,
    is_day: Option<f64>,
    wind_speed_10m: Option<f64>,
    wind_gusts_10m: Option<f64>,
    relative_humidity_2m: Option<f64>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Hourly {
    time: Vec<String>,
    temperature_2m: Column,
    apparent_temperature: Column,
    weather_code: Column,
    is_day: Column,
    precipitation: Column,
    precipitation_probability: Column,
    wind_gusts_10m: Column,
    uv_index: Column,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Daily {
    time: Vec<String>,
    weather_code: Column,
    temperature_2m_max: Column,
    temperature_2m_min: Column,
    sunrise: Vec<Option<String>>,
    sunset: Vec<Option<String>>,
    uv_index_max: Column,
    precipitation_sum: Column,
    precipitation_probability_max: Column,
    snowfall_sum: Column,
    wind_gusts_10m_max: Column,
}

/// The service's addresses.
const FORECAST: &str = "https://api.open-meteo.com";
const AIR: &str = "https://air-quality-api.open-meteo.com";
const PLACES: &str = "https://geocoding-api.open-meteo.com";

/// One of them. A developer's build can be pointed at a stand-in (`NOBI_WEATHER=http://127.0.0.1:…`); a build
/// that people get can't.
fn host(own: &str) -> String {
    let stand_in = || std::env::var("NOBI_WEATHER").ok().filter(|at| at.starts_with("http://127.0.0.1:"));
    cfg!(debug_assertions).then(stand_in).flatten().unwrap_or_else(|| own.into())
}

const CURRENT: &str =
    "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,relative_humidity_2m";
const HOURLY: &str = "temperature_2m,apparent_temperature,weather_code,is_day,precipitation,\
                      precipitation_probability,wind_gusts_10m,uv_index";
const DAILY: &str = "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,\
                     precipitation_sum,precipitation_probability_max,snowfall_sum,wind_gusts_10m_max";

/// Yesterday too: whether it is colder than it was, and what may have frozen since.
fn address((latitude, longitude): (f64, f64)) -> String {
    let host = host(FORECAST);
    format!(
        "{host}/v1/forecast?latitude={latitude}&longitude={longitude}&timezone=auto\
         &past_days=1&forecast_days=7&current={CURRENT}&hourly={HOURLY}&daily={DAILY}"
    )
}

/// Rain, snow or thunder at a WMO code; below that it is the sky's, and fog.
fn falls(code: u8) -> bool {
    code >= 51
}

impl Hourly {
    /// The hour that begins at row `at`. Open-Meteo stamps what falls with the end of its hour:
    /// rain at "15:00" fell from two to three, and gusts and the sun's strength are of that hour
    /// too. Temperature, sky, fog and daylight are those of the stamp itself. So what falls in
    /// this hour stands in the next row, and rain in its own row is over.
    fn begins(&self, at: usize) -> Option<Hour> {
        let next = at + 1;
        let (own, coming) = (of(&self.weather_code, at)? as u8, of(&self.weather_code, next)? as u8);
        let temperature = of(&self.temperature_2m, at)?;
        let rain = of(&self.precipitation, next).unwrap_or(0.0);
        Some(Hour {
            at: self.time.get(at)?.clone(),
            temperature,
            feels_like: of(&self.apparent_temperature, at).unwrap_or(temperature),
            code: if falls(own) || falls(coming) { coming } else { own },
            is_day: of(&self.is_day, at) != Some(0.0),
            rain,
            // Where no chance is told, what is said to fall is taken at its word.
            chance: of(&self.precipitation_probability, next).unwrap_or(if rain >= 0.1 { 100.0 } else { 0.0 }),
            gust: of(&self.wind_gusts_10m, next).unwrap_or(0.0),
            uv: of(&self.uv_index, next).unwrap_or(0.0),
        })
    }
}

impl Daily {
    fn day(&self, at: usize) -> Option<Day> {
        let clock = |column: &[Option<String>]| {
            let time = column.get(at).cloned().flatten()?;
            time.get(11..16).map(str::to_string)
        };
        // The same time for both: no day, or no night.
        let sun = clock(&self.sunrise).zip(clock(&self.sunset)).filter(|(up, down)| up != down);
        let number = |column: &Column| of(column, at).unwrap_or(0.0);
        Some(Day {
            date: self.time.get(at)?.clone(),
            code: of(&self.weather_code, at)? as u8,
            high: of(&self.temperature_2m_max, at)?,
            low: of(&self.temperature_2m_min, at)?,
            sunrise: sun.as_ref().map(|(up, _)| up.clone()),
            sunset: sun.map(|(_, down)| down),
            uv: number(&self.uv_index_max),
            rain: number(&self.precipitation_sum),
            chance: number(&self.precipitation_probability_max),
            snow: number(&self.snowfall_sum),
            gust: number(&self.wind_gusts_10m_max),
        })
    }
}

impl Answer {
    fn told(self, as_of: u64) -> Forecast {
        let c = self.current;
        Forecast {
            as_of,
            offset: self.utc_offset_seconds,
            now: Now {
                temperature: c.temperature_2m,
                feels_like: c.apparent_temperature.unwrap_or(c.temperature_2m),
                code: c.weather_code as u8,
                is_day: c.is_day != Some(0.0),
                wind: c.wind_speed_10m.unwrap_or(0.0),
                gust: c.wind_gusts_10m,
                humidity: c.relative_humidity_2m,
            },
            hours: (0..self.hourly.time.len()).filter_map(|at| self.hourly.begins(at)).collect(),
            days: (0..self.daily.time.len()).filter_map(|at| self.daily.day(at)).collect(),
        }
    }
}

// ── Asking, and keeping what was said ────────────────────────────────────────

/// How long a forecast is as good as new. The models are renewed every one to six hours.
const FRESH: Duration = Duration::from_secs(30 * 60);
/// How long one is better than none: a night without a network, a flight.
const USEFUL: Duration = Duration::from_secs(24 * 3600);

/// What was said, of which place and when, by the wall clock: `Instant` stands still while the
/// computer sleeps on Linux and macOS, and last night's forecast would be new in the morning.
struct Kept<T> {
    place: (f64, f64),
    at: SystemTime,
    said: T,
}

struct Shelf<T>(Mutex<Vec<Kept<T>>>);

impl<T: Clone> Shelf<T> {
    const fn new() -> Self {
        Shelf(Mutex::new(Vec::new()))
    }

    /// What was said of `place`, if it is younger than `age`. A clock that went back makes it old.
    fn get(&self, place: (f64, f64), age: Duration, now: SystemTime) -> Option<T> {
        let all = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let young = |k: &&Kept<T>| k.place == place && now.duration_since(k.at).is_ok_and(|past| past < age);
        all.iter().find(young).map(|k| k.said.clone())
    }

    fn put(&self, place: (f64, f64), at: SystemTime, said: T) {
        let mut all = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        all.retain(|k| k.place != place);
        all.insert(0, Kept { place, at, said });
        // The chosen one and the others beside it.
        all.truncate(MOST + 1);
    }
}

static FORECASTS: Shelf<Forecast> = Shelf::new();
/// The pill, the card and the bubble may ask at the same moment: one question serves them all.
static ASKING: tauri::async_runtime::Mutex<()> = tauri::async_runtime::Mutex::const_new(());

fn ms(at: SystemTime) -> u64 {
    at.duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

/// Where a forecast may be asked for: the city in the settings, or one of the other places on the
/// card ("50.06,19.94"), so the network is used for what the user chose and nothing else (nothing
/// at all while no city is picked).
fn chosen(s: &Settings, asked: &str) -> Option<(f64, f64)> {
    let city_of = |id: &str| match id {
        OWN_PLACE => s.island_weather_place.as_ref().filter(|place| place.real()).map(Place::at),
        id => city(id),
    };
    let first = city_of(&s.island_weather_city)?;
    if asked == s.island_weather_city {
        return Some(first);
    }
    let (latitude, longitude) = asked.split_once(',')?;
    let at = (latitude.parse().ok()?, longitude.parse().ok()?);
    s.weather_places.iter().any(|place| place.at() == at).then_some(at)
}

#[tauri::command]
pub async fn island_weather(app: AppHandle, city_id: String) -> Option<Forecast> {
    let place = chosen(&crate::current(&app), &city_id)?;
    let fresh = || FORECASTS.get(place, FRESH, SystemTime::now());
    if let Some(known) = fresh() {
        return Some(known);
    }
    let _turn = ASKING.lock().await;
    if let Some(known) = fresh() {
        return Some(known);
    }
    match ask::<Answer>(&address(place)).await {
        Some(answer) => {
            let now = SystemTime::now();
            let forecast = answer.told(ms(now));
            FORECASTS.put(place, now, forecast.clone());
            Some(forecast)
        }
        // Without a network what came last goes on; the page says from when it is.
        None => FORECASTS.get(place, USEFUL, SystemTime::now()),
    }
}

// ── The air ──────────────────────────────────────────────────────────────────

/// Whose pollen is counted, in Europe and in its season (`src/core/air.ts`).
pub const PLANTS: [&str; 6] = ["alder", "birch", "grass", "mugwort", "olive", "ragweed"];

/// The air of today and tomorrow, hour by hour: `IslandAir` in `src/core/air.ts`.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Air {
    offset: i64,
    hours: Vec<AirHour>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
struct AirHour {
    at: String,
    /// The index Europe counts by, 20 to a step, and the American one, 50 to a step.
    europe: Option<f64>,
    us: Option<f64>,
    /// Grains in a cubic metre, in the order of `PLANTS`.
    pollen: [Option<f64>; 6],
}

#[derive(Deserialize)]
struct AirAnswer {
    #[serde(default)]
    utc_offset_seconds: i64,
    hourly: AirHourly,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct AirHourly {
    time: Vec<String>,
    european_aqi: Column,
    us_aqi: Column,
    alder_pollen: Column,
    birch_pollen: Column,
    grass_pollen: Column,
    mugwort_pollen: Column,
    olive_pollen: Column,
    ragweed_pollen: Column,
}

impl AirAnswer {
    fn told(self) -> Air {
        let h = self.hourly;
        let pollen =
            [&h.alder_pollen, &h.birch_pollen, &h.grass_pollen, &h.mugwort_pollen, &h.olive_pollen, &h.ragweed_pollen];
        let hour = |(row, at): (usize, &String)| AirHour {
            at: at.clone(),
            europe: of(&h.european_aqi, row),
            us: of(&h.us_aqi, row),
            pollen: pollen.map(|plant| of(plant, row)),
        };
        Air { offset: self.utc_offset_seconds, hours: h.time.iter().enumerate().map(hour).collect() }
    }
}

fn air_address((latitude, longitude): (f64, f64)) -> String {
    let plants = PLANTS.map(|plant| format!("{plant}_pollen")).join(",");
    let host = host(AIR);
    format!(
        "{host}/v1/air-quality?latitude={latitude}&longitude={longitude}\
         &timezone=auto&forecast_days=2&hourly=european_aqi,us_aqi,{plants}"
    )
}

/// The model behind it is renewed once a day.
const AIR_FRESH: Duration = Duration::from_secs(6 * 3600);
static AIRS: Shelf<Air> = Shelf::new();

/// Null: no answer, or the user hasn't asked to see it.
#[tauri::command]
pub async fn weather_air(app: AppHandle, city_id: String) -> Option<Air> {
    let s = crate::current(&app);
    let place = chosen(&s, &city_id).filter(|_| s.weather_air)?;
    if let Some(known) = AIRS.get(place, AIR_FRESH, SystemTime::now()) {
        return Some(known);
    }
    let air = ask::<AirAnswer>(&air_address(place)).await?.told();
    AIRS.put(place, SystemTime::now(), air.clone());
    Some(air)
}

/// Where the forecast comes from, in the browser: its licence (CC BY 4.0) wants a link beside the data.
#[tauri::command(async)]
pub fn weather_source() -> bool {
    crate::sys::open_url("https://open-meteo.com/")
}

async fn ask<T: serde::de::DeserializeOwned>(address: &str) -> Option<T> {
    asking()?.get(address).send().await.ok()?.error_for_status().ok()?.json().await.ok()
}

fn asking() -> Option<reqwest::Client> {
    let patience = Duration::from_secs(8);
    reqwest::Client::builder().timeout(patience).redirect(reqwest::redirect::Policy::none()).build().ok()
}

// ── Looking for a place ──────────────────────────────────────────────────────

/// A place Open-Meteo knows by a name, with what tells it from another of the same name.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Found {
    name: String,
    /// The state or province, and the country, in the asked language where there is one.
    #[serde(default)]
    admin1: String,
    #[serde(default)]
    country: String,
    /// "Europe/Istanbul": the first offer is the city of the computer's own time zone.
    #[serde(default)]
    timezone: String,
    latitude: f64,
    longitude: f64,
}

/// Looks a place up by its name, for the weather card: the one word the user typed goes to
/// Open-Meteo, when they press the button and not before. Null: no answer.
#[tauri::command]
pub async fn weather_find(name: String) -> Option<Vec<Found>> {
    #[derive(Deserialize)]
    struct Answer {
        #[serde(default)]
        results: Vec<Found>,
    }
    let name: String = name.trim().chars().take(80).collect();
    if name.chars().count() < 2 {
        return Some(Vec::new());
    }
    // `zh-Hans` is `zh` there; a language it hasn't got falls back to English.
    let language = crate::i18n::current().split('-').next().unwrap_or("en");
    let asked = asking()?
        .get(format!("{}/v1/search", host(PLACES)))
        .query(&[("name", name.as_str()), ("count", "6"), ("language", language), ("format", "json")])
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;
    let found = asked.json::<Answer>().await.ok()?.results;
    let real = |f: &Found| Place { name: f.name.clone(), latitude: f.latitude, longitude: f.longitude }.real();
    Some(found.into_iter().filter(real).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Every city Rust can forecast has a name in the front end's table, and
    /// the table offers no city Rust can't (it would read as "off").
    #[test]
    fn the_front_end_names_exactly_these_cities() {
        let table = include_str!("../../../src/core/island-widgets.ts");
        let start = table.find("export const WEATHER_CITIES = {").expect("the table");
        let body = &table[start..table[start..].find("} as const").map(|end| start + end).expect("its end")];
        let named: Vec<&str> = body
            .lines()
            .filter_map(|line| line.trim().split_once(": [").map(|(key, _)| key.trim_matches('"')))
            .collect();
        let ours: Vec<&str> = CITIES.iter().map(|(id, _, _)| *id).collect();
        assert_eq!(named, ours);
        for line in body.lines().filter(|l| l.contains(": [")) {
            assert_eq!(line.matches('"').count(), if line.trim().starts_with('"') { 6 } else { 4 }, "{line}");
        }
    }

    fn told(answer: &str) -> Forecast {
        serde_json::from_str::<Answer>(answer).expect("it reads").told(1_798_024_500_000)
    }

    /// `forecast.json` was made from the same numbers by Open-Meteo's words, not by this code: the
    /// page's tests go by it (`tests/forecast.test.mjs`).
    #[test]
    fn an_answer_becomes_what_the_page_is_told() {
        let told = told(include_str!("../../../tests/fixtures/open-meteo.json"));
        let meant: serde_json::Value =
            serde_json::from_str(include_str!("../../../tests/fixtures/forecast.json")).unwrap();
        assert_eq!(serde_json::to_value(&told).unwrap(), meant);
        // Rain that is stamped 19:00, 20:00 and 21:00 falls from six to nine.
        let wet: Vec<&str> = told.hours.iter().filter(|h| h.rain >= 0.5).map(|h| h.at.as_str()).collect();
        assert_eq!(wet, ["2026-12-23T18:00", "2026-12-23T19:00", "2026-12-23T20:00"]);
    }

    #[test]
    fn an_answer_with_gaps_still_reads() {
        let bare = told(r#"{"current": {"temperature_2m": 20, "weather_code": 0}}"#);
        assert_eq!((bare.now.feels_like, bare.now.gust), (20.0, None));
        assert!(bare.now.is_day && bare.hours.is_empty() && bare.days.is_empty());
        let gaps = told(
            r#"{"current": {"temperature_2m": 3.5, "weather_code": 0, "wind_gusts_10m": null},
                "hourly": {"time": ["2026-06-21T00:00", "2026-06-21T01:00", "2026-06-21T02:00", "2026-06-21T03:00"],
                           "temperature_2m": [1, 2, null, 4], "weather_code": [0, 45, 61, 61],
                           "precipitation": [0, 0, 0.4, 0.2], "precipitation_probability": [0, null, null, null]},
                "daily": {"time": ["2026-06-21", "2026-06-22"], "weather_code": [61, null],
                          "temperature_2m_max": [6, 7], "temperature_2m_min": [1, 2],
                          "sunrise": ["2026-06-21T00:00", null], "sunset": ["2026-06-21T00:00", null]}}"#,
        );
        let hours: Vec<(&str, u8, f64)> = gaps.hours.iter().map(|h| (&h.at[11..], h.code, h.chance)).collect();
        // An hour without a temperature is none; the last row has no hour after it.
        assert_eq!(hours, [("00:00", 0, 0.0), ("01:00", 61, 100.0)]);
        assert_eq!(gaps.days.len(), 1, "a day without its weather is none");
        assert_eq!((&gaps.days[0].sunrise, &gaps.days[0].sunset), (&None, &None), "the sun doesn't go down");
    }

    #[test]
    fn only_what_the_user_chose_is_ever_asked_for() {
        let (id, lat, lon) = CITIES[0];
        let with = |city: &str, own: Option<Place>, others: Vec<Place>| Settings {
            island_weather_city: city.into(),
            island_weather_place: own,
            weather_places: others,
            ..Settings::default()
        };
        let place = |name: &str, latitude, longitude| Place { name: name.into(), latitude, longitude };
        assert_eq!(chosen(&with(id, None, vec![]), id), Some((lat, lon)));
        assert_eq!(chosen(&with("", None, vec![]), id), None, "weather is off until a city is picked");
        assert_eq!(chosen(&with("", None, vec![]), ""), None);
        assert_eq!(chosen(&with(id, None, vec![]), CITIES[1].0), None, "not a city other than the saved one");
        assert_eq!(chosen(&with("atlantis", None, vec![]), "atlantis"), None, "nor one Nobi doesn't know");
        // A place of the user's own, once one is chosen and as long as it is on the map.
        let own = place("Kraków", 50.06, 19.94);
        assert_eq!(chosen(&with(OWN_PLACE, Some(own.clone()), vec![]), OWN_PLACE), Some((50.06, 19.94)));
        assert_eq!(chosen(&with(OWN_PLACE, None, vec![]), OWN_PLACE), None);
        assert_eq!(chosen(&with(id, Some(own.clone()), vec![]), OWN_PLACE), None, "it isn't the one in use");
        assert_eq!(chosen(&with(OWN_PLACE, Some(place("?", 500.0, 0.0)), vec![]), OWN_PLACE), None);
        // The others beside it, by where they are.
        let beside = with(id, None, vec![own, place("Quito", -0.23, -78.52)]);
        assert_eq!(chosen(&beside, "-0.23,-78.52"), Some((-0.23, -78.52)));
        assert_eq!(chosen(&beside, "50.06,19.94"), Some((50.06, 19.94)));
        for nobody in ["50.06,19.95", "50.06", "a,b", ",", "50.06,19.94,1"] {
            assert_eq!(chosen(&beside, nobody), None, "{nobody}");
        }
        assert_eq!(chosen(&with("", None, beside.weather_places), "50.06,19.94"), None, "off is off for all of them");
    }

    /// Aged by the wall clock: a night's sleep (which `Instant` does not count on Linux and
    /// macOS) makes the forecast old, though it is still better than none.
    #[test]
    fn a_forecast_grows_old_by_the_wall_clock() {
        let shelf = Shelf::new();
        let at = UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        let here = (41.0, 29.0);
        shelf.put(here, at, "rain");
        let after = |minutes: u64| at + Duration::from_secs(minutes * 60);
        assert_eq!(shelf.get(here, FRESH, at), Some("rain"));
        assert_eq!(shelf.get(here, FRESH, after(29)), Some("rain"));
        assert_eq!(shelf.get(here, FRESH, after(30)), None);
        assert_eq!(shelf.get(here, USEFUL, after(8 * 60)), Some("rain"), "a night without a network");
        assert_eq!(shelf.get(here, USEFUL, after(24 * 60)), None);
        assert_eq!(shelf.get(here, USEFUL, at - Duration::from_secs(60)), None, "a clock that went back");
        assert_eq!(shelf.get((41.0, 29.1), USEFUL, at), None, "another place");
        shelf.put(here, after(30), "sun");
        assert_eq!(shelf.get(here, FRESH, after(31)), Some("sun"));
        for n in 0..=MOST {
            shelf.put((n as f64, 0.0), after(40), "more");
        }
        assert_eq!(shelf.get(here, USEFUL, after(41)), None, "only as many as the card shows");
    }

    #[test]
    fn cities_are_unique_and_plausible() {
        for (i, (id, lat, lon)) in CITIES.iter().enumerate() {
            assert!(lat.abs() <= 90.0 && lon.abs() <= 180.0, "{id}");
            assert!(CITIES[i + 1..].iter().all(|(other, _, _)| other != id), "{id}");
        }
    }

    #[test]
    fn a_time_to_go_out_is_one_that_comes() {
        let outing = |kind: &str, days: &[u8], from: &str, minutes| Outing {
            kind: kind.into(),
            days: days.to_vec(),
            from: from.into(),
            minutes,
        };
        let kept = real_outings(vec![
            outing("home", &[5, 1, 1, 9, 0], "18:00", 40),
            outing("moon", &[1], "18:00", 40),
            outing("run", &[], "18:00", 40),
            outing("run", &[6], "25:00", 40),
            outing("dog", &[7], "7:5", 5),
        ]);
        assert_eq!(kept, [outing("home", &[1, 5], "18:00", 40), outing("dog", &[7], "07:05", 10)]);
        assert_eq!(real_outings(vec![outing("dog", &[7], "07:00", 20); 9]).len(), MOST);
    }

    #[test]
    fn the_card_changes_the_weathers_settings_and_no_others() {
        let place = |name: &str, latitude| Place { name: name.into(), latitude, longitude: 10.0 };
        let kept = |s: &Settings, json: serde_json::Value| {
            with_kept(s.clone(), serde_json::from_value(json).expect("it reads")).sanitized()
        };
        let none = Settings::default();
        let s = kept(&none, serde_json::json!({ "city": "izmir" }));
        assert_eq!(s.island_weather_city, "izmir");
        assert_eq!(kept(&s, serde_json::json!({ "city": "atlantis" })).island_weather_city, "izmir");
        assert_eq!(kept(&s, serde_json::json!({ "city": OWN_PLACE })).island_weather_city, "izmir");
        let s = kept(&s, serde_json::json!({ "place": place("Bern", 46.9) }));
        assert_eq!(
            (s.island_weather_city.as_str(), s.island_weather_place.clone()),
            (OWN_PLACE, Some(place("Bern", 46.9)))
        );
        assert_eq!(
            kept(&s, serde_json::json!({ "place": place("", 46.9) })).island_weather_place,
            s.island_weather_place
        );
        let many: Vec<Place> = (0..9).map(|n| place("Somewhere", n as f64 * 20.0)).collect();
        let s = kept(&s, serde_json::json!({ "places": many }));
        assert_eq!(s.weather_places, many[..MOST], "as many as fit, and on the map");
        let times = serde_json::json!([{ "kind": "home", "days": [1, 2], "from": "18:00", "minutes": 40 }]);
        let s = kept(&s, serde_json::json!({ "times": times }));
        assert_eq!(serde_json::to_value(&s.weather_times).unwrap(), times);
        assert!(!s.weather_air && kept(&s, serde_json::json!({ "air": true })).weather_air);
        // Nothing else has moved.
        let mut back = s;
        back.island_weather_city = none.island_weather_city.clone();
        back.island_weather_place = None;
        back.weather_places.clear();
        back.weather_times.clear();
        assert_eq!(serde_json::to_value(back).unwrap(), serde_json::to_value(none.sanitized()).unwrap());
    }

    #[test]
    fn the_air_is_told_hour_by_hour() {
        let answer = r#"{"utc_offset_seconds": 3600, "hourly": {"time": ["2026-04-20T00:00", "2026-04-20T01:00"],
            "european_aqi": [18, 22], "us_aqi": [null, 40], "birch_pollen": [81.5, null], "grass_pollen": [0, 0.2]}}"#;
        let air = serde_json::from_str::<AirAnswer>(answer).unwrap().told();
        assert_eq!(
            serde_json::to_value(&air).unwrap(),
            serde_json::json!({ "offset": 3600, "hours": [
                { "at": "2026-04-20T00:00", "europe": 18.0, "us": null, "pollen": [null, 81.5, 0.0, null, null, null] },
                { "at": "2026-04-20T01:00", "europe": 22.0, "us": 40.0, "pollen": [null, null, 0.2, null, null, null] },
            ]})
        );
        assert!(air_address((41.0, 29.0)).ends_with(
            "european_aqi,us_aqi,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen"
        ));
    }

    /// The real service, by hand: `cargo test --lib -- --ignored a_real_answer --nocapture`. Shows what
    /// the card would be told, and looks at what `begins` goes by: that the code for rain stands in
    /// the row its rain stands in, and in no other.
    #[test]
    #[ignore = "asks Open-Meteo"]
    fn a_real_answer_reads_as_it_should() {
        // Somewhere it always rains.
        let places = [("Istanbul", 41.01, 28.97), ("Bergen", 60.39, 5.32), ("Singapore", 1.35, 103.82)];
        let more = [("Quito", -0.23, -78.52), ("Hokitika", -42.72, 170.97), ("Seattle", 47.61, -122.33)];
        let (mut own, mut before, mut after, mut wet) = (0, 0, 0, 0);
        for (name, latitude, longitude) in places.into_iter().chain(more) {
            let answer: Answer =
                tauri::async_runtime::block_on(ask(&address((latitude, longitude)))).expect("an answer");
            let h = &answer.hourly;
            let code = |row: usize| of(&h.weather_code, row).is_some_and(|code| falls(code as u8));
            for row in 1..h.time.len() - 1 {
                if of(&h.precipitation, row).unwrap_or(0.0) >= 0.3 {
                    wet += 1;
                    own += usize::from(code(row));
                    before += usize::from(code(row - 1));
                    after += usize::from(code(row + 1));
                }
            }
            let forecast = answer.told(ms(SystemTime::now()));
            assert_eq!((forecast.days.len(), forecast.hours.len() / 24), (8, 7), "{name}");
            let air: AirAnswer =
                tauri::async_runtime::block_on(ask(&air_address((latitude, longitude)))).expect("an answer on the air");
            println!("\n{name}: {:?}, {:?}", forecast.now, air.told().hours.get(12));
            for day in &forecast.days {
                println!("  {day:?}");
            }
            for hour in forecast.hours.iter().filter(|h| h.rain >= 0.1).take(8) {
                println!("    {hour:?}");
            }
        }
        println!("\n{wet} wet rows: the code says so in {own} of them, {before} the row before, {after} the row after");
        assert!(wet > 20 && own * 10 >= wet * 9 && own > before && own > after);
    }
}
