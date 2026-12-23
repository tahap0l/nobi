use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

/// The island's cards, in the order of the row they are opened from
/// (`src/ui/dock.ts`): any of them can be hidden.
pub const PAGES: [&str; 5] = ["media", "day", "weather", "focus", "system"];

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
}

/// One hour of the forecast strip: what it is like from its time on.
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Hour {
    /// Local time as "HH:00", when the hour begins.
    time: String,
    temperature: f64,
    code: u8,
    /// Whether the sun is up then, at that city on that day (Open-Meteo's
    /// `is_day`); missing from an answer that lacks it.
    #[serde(skip_serializing_if = "Option::is_none")]
    is_day: Option<bool>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Weather {
    pub temperature: f64,
    pub code: u8,
    feels_like: f64,
    is_day: bool,
    wind: f64,
    high: Option<f64>,
    low: Option<f64>,
    hours: Vec<Hour>,
    /// The hours to come, one by one, the running one first: what is said of them in a
    /// sentence is the page's (`src/core/weather-words.ts`).
    ahead: Vec<Hour>,
    tomorrow: Option<Day>,
}

/// A day of the forecast.
#[derive(Serialize, Clone, Debug)]
pub struct Day {
    /// "2026-12-24"
    date: String,
    code: u8,
    high: f64,
    low: f64,
}

#[derive(Deserialize)]
struct Current {
    temperature_2m: f64,
    weather_code: u8,
    apparent_temperature: Option<f64>,
    is_day: Option<u8>,
    wind_speed_10m: Option<f64>,
}

#[derive(Deserialize, Default)]
struct Hourly {
    time: Vec<String>,
    temperature_2m: Vec<f64>,
    weather_code: Vec<u8>,
    #[serde(default)]
    is_day: Vec<u8>,
}

#[derive(Deserialize, Default)]
struct Daily {
    #[serde(default)]
    time: Vec<String>,
    temperature_2m_max: Vec<f64>,
    temperature_2m_min: Vec<f64>,
    #[serde(default)]
    weather_code: Vec<u8>,
}

impl Daily {
    fn tomorrow(&self) -> Option<Day> {
        Some(Day {
            date: self.time.get(1)?.clone(),
            code: *self.weather_code.get(1)?,
            high: *self.temperature_2m_max.get(1)?,
            low: *self.temperature_2m_min.get(1)?,
        })
    }
}

#[derive(Deserialize)]
struct Forecast {
    current: Current,
    #[serde(default)]
    hourly: Hourly,
    #[serde(default)]
    daily: Daily,
}

/// Rain, snow or thunder at a WMO code; below that it is the sky's, and fog.
fn falls(code: u8) -> bool {
    code >= 51
}

impl Hourly {
    /// The hour that begins at row `at`. Open-Meteo stamps what falls with the end of its hour:
    /// rain at "15:00" fell from two to three. Temperature, sky, fog and daylight are those of the
    /// stamp itself. So what falls in this hour stands in the next row, and rain in its own row
    /// is over.
    fn begins(&self, at: usize) -> Option<Hour> {
        let time = self.time.get(at)?;
        let (own, next) = (*self.weather_code.get(at)?, *self.weather_code.get(at + 1)?);
        Some(Hour {
            time: time.get(11..16).unwrap_or(time).to_string(),
            temperature: *self.temperature_2m.get(at)?,
            code: if falls(own) || falls(next) { next } else { own },
            is_day: self.is_day.get(at).map(|d| *d == 1),
        })
    }
}

impl Forecast {
    fn into_weather(self) -> Weather {
        let c = self.current;
        // Every third hour from now: what the next half day looks like.
        let hours = (1..=4).filter_map(|i| self.hourly.begins(i * 3)).collect();
        let ahead = (0..HOURS).filter_map(|i| self.hourly.begins(i)).collect();
        Weather {
            temperature: c.temperature_2m,
            code: c.weather_code,
            feels_like: c.apparent_temperature.unwrap_or(c.temperature_2m),
            is_day: c.is_day.unwrap_or(1) == 1,
            wind: c.wind_speed_10m.unwrap_or(0.0),
            high: self.daily.temperature_2m_max.first().copied(),
            low: self.daily.temperature_2m_min.first().copied(),
            hours,
            ahead,
            tomorrow: self.daily.tomorrow(),
        }
    }
}

/// The hours told of, the running one first.
const HOURS: usize = 13;

/// How long a forecast is reused. The compact island and the weather card both
/// ask; one request serves both.
const WEATHER_TTL: std::time::Duration = std::time::Duration::from_secs(10 * 60);

/// The cached forecast, with the wall-clock time it came: `Instant` stands
/// still while the computer sleeps on Linux and macOS, so last night's forecast
/// would still count as fresh in the morning.
type WeatherCache = std::sync::Mutex<Option<(String, std::time::SystemTime, Weather)>>;

/// Whether a forecast fetched at `at` may still be shown at `now`. A clock that
/// went back (`now` before `at`) makes it stale too.
fn still_fresh(at: std::time::SystemTime, now: std::time::SystemTime) -> bool {
    now.duration_since(at).is_ok_and(|age| age < WEATHER_TTL)
}

fn weather_cache() -> &'static WeatherCache {
    static CACHE: std::sync::OnceLock<WeatherCache> = std::sync::OnceLock::new();
    CACHE.get_or_init(|| std::sync::Mutex::new(None))
}

/// Where a forecast may be asked for: only the city saved in the settings, so
/// the network is used for the one place the user chose and nothing else
/// (none while no city is picked).
fn weather_target(saved: &str, own: Option<&Place>, asked: &str) -> Option<(f64, f64)> {
    if saved != asked {
        return None;
    }
    if asked == OWN_PLACE {
        return own.filter(|place| place.real()).map(|place| (place.latitude, place.longitude));
    }
    city(asked)
}

#[tauri::command]
pub async fn island_weather(app: AppHandle, city_id: String) -> Option<Weather> {
    let s = super::current(&app);
    let (latitude, longitude) = weather_target(&s.island_weather_city, s.island_weather_place.as_ref(), &city_id)?;
    let place = format!("{latitude},{longitude}");
    if let Some((cached, at, w)) = weather_cache().lock().ok()?.as_ref() {
        if *cached == place && still_fresh(*at, std::time::SystemTime::now()) {
            return Some(w.clone());
        }
    }
    let response = asking()?
        .get(format!(
            "https://api.open-meteo.com/v1/forecast?latitude={latitude}&longitude={longitude}\
             &current=temperature_2m,weather_code,apparent_temperature,is_day,wind_speed_10m\
             &hourly=temperature_2m,weather_code,is_day&forecast_hours={rows}\
             &daily=temperature_2m_max,temperature_2m_min,weather_code&forecast_days=2&timezone=auto",
            // What falls in the last hour stands in the row after it (`begins`).
            rows = HOURS + 1
        ))
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;
    let weather = response.json::<Forecast>().await.ok()?.into_weather();
    if let Ok(mut cache) = weather_cache().lock() {
        *cache = Some((place, std::time::SystemTime::now(), weather.clone()));
    }
    Some(weather)
}

/// Where the forecast comes from, in the browser: its licence (CC BY 4.0) wants a link beside the data.
#[tauri::command(async)]
pub fn weather_source() -> bool {
    crate::sys::open_url("https://open-meteo.com/")
}

fn asking() -> Option<reqwest::Client> {
    let patience = std::time::Duration::from_secs(8);
    reqwest::Client::builder().timeout(patience).redirect(reqwest::redirect::Policy::none()).build().ok()
}

/// A place Open-Meteo knows by a name, with what tells it from another of the same name.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Found {
    name: String,
    /// The state or province, and the country, in the asked language where there is one.
    #[serde(default)]
    admin1: String,
    #[serde(default)]
    country: String,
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
        .get("https://geocoding-api.open-meteo.com/v1/search")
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

pub mod media;
pub mod stats;

/// Runs one of the small programs the cards ask (osascript, ioreg, nvidia-smi),
/// or a terminal's own (`jump`), and returns what it printed, or None when it
/// fails or is still running after `limit`; then it is stopped. A program that
/// hangs must not hold a thread, or pile up, while the card keeps asking.
pub(crate) fn output_within(command: std::process::Command, limit: Duration) -> Option<std::process::Output> {
    output_of(command, None, limit)
}

/// `output_within`, with `input` on its standard input: what is no other user's to
/// read in the list of processes, as an argument would be.
pub(crate) fn output_of(
    mut command: std::process::Command,
    input: Option<&[u8]>,
    limit: Duration,
) -> Option<std::process::Output> {
    use std::io::{Read, Write};
    use std::process::Stdio;
    let mut child = crate::quiet_spawn(&mut command)
        .stdin(if input.is_some() { Stdio::piped() } else { Stdio::null() })
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    // A few kilobytes at most: a pipe takes them before anyone reads.
    if let (Some(input), Some(mut stdin)) = (input, child.stdin.take()) {
        let _ = stdin.write_all(input);
    }
    // Read while it runs: a full pipe must not stall it.
    let mut stdout = child.stdout.take();
    let reader = std::thread::spawn(move || {
        let mut out = Vec::new();
        if let Some(pipe) = stdout.as_mut() {
            let _ = pipe.read_to_end(&mut out);
        }
        out
    });
    let deadline = Instant::now() + limit;
    // Most are done in a few milliseconds, and some are asked several in a row.
    let mut nap = Duration::from_millis(2);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if Instant::now() < deadline => {
                std::thread::sleep(nap);
                nap = (nap * 2).min(Duration::from_millis(20));
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
        }
    };
    let stdout = reader.join().unwrap_or_default();
    status.map(|status| std::process::Output { status, stdout, stderr: Vec::new() })
}

#[cfg(test)]
mod weather_tests {
    use super::*;

    /// Every city Rust can forecast has a name in the front end's table, and
    /// the table offers no city Rust can't (it would read as "off").
    #[test]
    fn the_front_end_names_exactly_these_cities() {
        let table = include_str!("../../src/core/island-widgets.ts");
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

    #[test]
    fn a_forecast_becomes_the_card() {
        let json = r#"{
          "current": {"temperature_2m": 12.4, "weather_code": 3, "apparent_temperature": 10.1, "is_day": 0, "wind_speed_10m": 14.2},
          "hourly": {"time": ["2026-11-15T02:00","2026-11-15T03:00","2026-11-15T04:00","2026-11-15T05:00","2026-11-15T06:00","2026-11-15T07:00","2026-11-15T08:00","2026-11-15T09:00","2026-11-15T10:00","2026-11-15T11:00","2026-11-15T12:00","2026-11-15T13:00","2026-11-15T14:00","2026-11-15T15:00"],
                     "temperature_2m": [12,11,11,10,10,10,11,12,13,14,15,15,16,16],
                     "weather_code": [3,3,3,61,61,61,3,3,2,2,1,1,0,45],
                     "is_day": [0,0,0,0,0,0,0,0,1,1,1,1,1,1]},
          "daily": {"time": ["2026-11-15","2026-11-16"], "temperature_2m_max": [16.2,18.0], "temperature_2m_min": [9.8,8.1], "weather_code": [61,2]}
        }"#;
        let w = serde_json::from_str::<Forecast>(json).unwrap().into_weather();
        assert!(!w.is_day);
        assert_eq!(w.high, Some(16.2));
        assert_eq!(w.hours.len(), 4);
        assert_eq!(w.hours[0].time, "05:00");
        assert_eq!(w.hours[0].code, 61);
        assert_eq!(w.hours[3].time, "14:00");
        // The city's own daylight: 08:00 in a November dawn is still dark.
        let days: Vec<Option<bool>> = w.hours.iter().map(|h| h.is_day).collect();
        assert_eq!(days, [Some(false), Some(false), Some(true), Some(true)]);
        let sent = serde_json::to_value(&w.hours[2]).unwrap();
        assert_eq!(sent["isDay"], true);
        // Every hour to come, the running one first, for the sentence, and the day after.
        assert_eq!(w.ahead.len(), HOURS);
        // Rain at 05:00, 06:00 and 07:00 fell from four to seven; fog at 15:00 begins at three.
        let told: Vec<(&str, u8)> = w.ahead.iter().map(|h| (h.time.as_str(), h.code)).collect();
        assert_eq!(
            told[..7],
            [("02:00", 3), ("03:00", 3), ("04:00", 61), ("05:00", 61), ("06:00", 61), ("07:00", 3), ("08:00", 3)]
        );
        assert_eq!(told[12], ("14:00", 0));
        let sent = serde_json::to_value(&w.tomorrow).unwrap();
        assert_eq!(sent, serde_json::json!({ "date": "2026-11-16", "code": 2, "high": 18.0, "low": 8.1 }));
    }

    #[test]
    fn an_old_style_answer_still_parses() {
        let json = r#"{"current": {"temperature_2m": 20.0, "weather_code": 0}}"#;
        let w = serde_json::from_str::<Forecast>(json).unwrap().into_weather();
        assert_eq!(w.feels_like, 20.0);
        assert!(w.hours.is_empty() && w.ahead.is_empty() && w.tomorrow.is_none());
        // Hours without a word on daylight leave it to the island's guess.
        let json = r#"{"current": {"temperature_2m": 20.0, "weather_code": 0},
          "hourly": {"time": ["a","b","c","2026-11-15T12:00","d"], "temperature_2m": [1,2,3,4,5], "weather_code": [0,0,0,0,0]}}"#;
        let w = serde_json::from_str::<Forecast>(json).unwrap().into_weather();
        assert_eq!(w.hours[0].is_day, None);
        assert!(serde_json::to_value(&w.hours[0]).unwrap().get("isDay").is_none());
    }

    #[test]
    fn only_the_saved_city_is_ever_asked_for() {
        let (id, lat, lon) = CITIES[0];
        assert_eq!(weather_target(id, None, id), Some((lat, lon)));
        assert_eq!(weather_target("", None, id), None, "weather is off until a city is picked");
        assert_eq!(weather_target("", None, ""), None);
        assert_eq!(weather_target(id, None, CITIES[1].0), None, "not a city other than the saved one");
        assert_eq!(weather_target("atlantis", None, "atlantis"), None, "nor one Nobi doesn't know");
        // A place of the user's own, once one is chosen and as long as it is on the map.
        let own = Place { name: "Kraków".into(), latitude: 50.06, longitude: 19.94 };
        assert_eq!(weather_target(OWN_PLACE, Some(&own), OWN_PLACE), Some((50.06, 19.94)));
        assert_eq!(weather_target(OWN_PLACE, None, OWN_PLACE), None);
        assert_eq!(weather_target(id, Some(&own), OWN_PLACE), None, "it isn't the one in use");
        let nowhere = Place { latitude: 500.0, ..own };
        assert_eq!(weather_target(OWN_PLACE, Some(&nowhere), OWN_PLACE), None);
    }

    /// The cache is aged by the wall clock: a night's sleep (which `Instant`
    /// does not count on Linux and macOS) makes the forecast stale.
    #[test]
    fn a_forecast_goes_stale_by_the_wall_clock() {
        use std::time::{Duration, SystemTime};
        let at = SystemTime::UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        assert!(still_fresh(at, at));
        assert!(still_fresh(at, at + Duration::from_secs(9 * 60)));
        assert!(!still_fresh(at, at + WEATHER_TTL), "ten minutes on");
        assert!(!still_fresh(at, at + Duration::from_secs(8 * 3600)), "the morning after");
        assert!(!still_fresh(at, at - Duration::from_secs(60)), "a clock that went back");
    }

    #[test]
    fn cities_are_unique_and_plausible() {
        for (i, (id, lat, lon)) in CITIES.iter().enumerate() {
            assert!(lat.abs() <= 90.0 && lon.abs() <= 180.0, "{id}");
            assert!(CITIES[i + 1..].iter().all(|(other, _, _)| other != id), "{id}");
        }
    }
}

#[cfg(all(test, unix))]
mod helper_tests {
    use super::*;

    fn sh(script: &str) -> std::process::Command {
        let mut command = std::process::Command::new("sh");
        command.args(["-c", script]);
        command
    }

    #[test]
    fn a_helper_program_answers_in_full() {
        let out = output_within(sh("printf 'a\\nb'"), Duration::from_secs(10)).unwrap();
        assert!(out.status.success());
        assert_eq!(out.stdout, b"a\nb");
        let failed = output_within(sh("exit 3"), Duration::from_secs(10)).unwrap();
        assert_eq!(failed.status.code(), Some(3));
        // More than a pipe holds: read while it runs, so it never stalls.
        let big = output_within(sh("head -c 300000 /dev/zero"), Duration::from_secs(10)).unwrap();
        assert_eq!(big.stdout.len(), 300_000);
    }

    #[test]
    fn a_helper_program_that_hangs_is_stopped_and_reaped() {
        let pid_file = std::env::temp_dir().join(format!("nobi-hang-{}", std::process::id()));
        let _ = std::fs::remove_file(&pid_file);
        let started = Instant::now();
        let script = format!("echo $$ > '{}'; exec sleep 30", pid_file.display());
        assert!(output_within(sh(&script), Duration::from_millis(400)).is_none());
        assert!(started.elapsed() < Duration::from_secs(5), "{:?}", started.elapsed());
        let pid: i32 = std::fs::read_to_string(&pid_file).unwrap().trim().parse().unwrap();
        let _ = std::fs::remove_file(&pid_file);
        // Gone, not even a zombie: signal 0 finds no such process.
        let alive = unsafe { libc::kill(pid, 0) } == 0;
        assert!(!alive, "process {pid} is still there");
    }
}
