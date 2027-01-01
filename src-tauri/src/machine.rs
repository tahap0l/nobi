//! What the computer has left: room on its disks, its battery, and the way out to the internet.
//!
//! The pages ask while somebody looks. By itself Nobi looks every few minutes at two things, whether
//! an agent will be out of battery or out of room before long, and says each once, on the pill
//! (`machine-low`). Nobody else is asked anything: whether there is internet the system knows.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::{log, settings};

#[cfg(target_os = "linux")]
#[path = "machine/linux.rs"]
mod here;
#[cfg(target_os = "macos")]
#[path = "machine/mac.rs"]
mod here;
#[cfg(windows)]
#[path = "machine/win.rs"]
mod here;

#[derive(Serialize, Clone, Debug, PartialEq)]
pub struct Disk {
    /// What the user calls it; "" the one they live on.
    name: String,
    free: u64,
    total: u64,
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
pub struct Battery {
    /// Percent.
    level: u8,
    /// There is a cable.
    plugged: bool,
    /// Until it is empty, or with a cable full, where the system tells.
    minutes: Option<u32>,
}

/// The network most goes through.
#[derive(Serialize, Clone, Debug, Default, PartialEq)]
pub struct Network {
    /// Its name, where the system gives it away.
    name: Option<String>,
    /// Through the air; null: nobody knows.
    wifi: Option<bool>,
    /// There is internet; null: nobody knows.
    online: Option<bool>,
    /// Bytes a second since the last look.
    down: Option<u64>,
    up: Option<u64>,
    /// The Wi-Fi the computer is in, though most may go by a cable.
    air: Option<String>,
}

/// A network as its system tells of it, with what has gone through it so far.
#[derive(Default)]
struct Found {
    name: Option<String>,
    wifi: Option<bool>,
    online: Option<bool>,
    /// Which one it is, received and sent.
    through: Option<(String, u64, u64)>,
    air: Option<String>,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Machine {
    /// The one the user lives on first.
    disks: Vec<Disk>,
    /// Going on like this, that one is full in so many days.
    full_in: Option<u32>,
    battery: Option<Battery>,
    /// Null: there is no way out.
    network: Option<Network>,
}

// ── Network ──────────────────────────────────────────────────────────────────

/// What had gone through which one, and when.
static BEFORE: Mutex<Option<(Instant, String, u64, u64)>> = Mutex::new(None);

/// How fast it goes: what came through since the last look, if that was not long ago.
fn speed(now: Instant, through: Option<(String, u64, u64)>) -> (Option<u64>, Option<u64>) {
    let mut before = BEFORE.lock().unwrap_or_else(PoisonError::into_inner);
    let next = through.map(|(which, down, up)| (now, which, down, up));
    let was = std::mem::replace(&mut *before, next.clone());
    let (Some((now, which, down, up)), Some((then, its, had, sent))) = (next, was) else { return (None, None) };
    let gone = now.saturating_duration_since(then).as_secs_f64();
    if which != its || !(0.3..=60.0).contains(&gone) {
        return (None, None);
    }
    // A counter that began anew says nothing.
    let rate = |is: u64, was: u64| is.checked_sub(was).map(|bytes| (bytes as f64 / gone) as u64);
    (rate(down, had), rate(up, sent))
}

fn network() -> Option<Network> {
    let found = here::network();
    let (down, up) = speed(Instant::now(), found.as_ref().and_then(|found| found.through.clone()));
    found.map(|Found { name, wifi, online, air, .. }| Network { name, wifi, online, down, up, air })
}

// ── How long the room lasts ──────────────────────────────────────────────────

/// One number a day: what was free that day.
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq)]
struct Day {
    /// Days since 1970.
    day: u64,
    free: u64,
}

/// What is kept between two starts of Nobi.
#[derive(Serialize, Deserialize, Default, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
struct Kept {
    days: Vec<Day>,
    /// It has been said that the disk is nearly full.
    told_disk: bool,
}

const GB: u64 = 1024 * 1024 * 1024;
const DAYS: usize = 30;

/// In how many days there is no room any more, going on like this; None while that isn't worth a word.
fn full_in(days: &[Day]) -> Option<u32> {
    if days.len() < 8 {
        return None;
    }
    let mut lost: Vec<i128> = days
        .windows(2)
        .map(|two| (i128::from(two[0].free) - i128::from(two[1].free)) / i128::from((two[1].day - two[0].day).max(1)))
        .collect();
    lost.sort_unstable();
    // The middle one: a big download, or a big clean-up, says nothing.
    let daily = lost[lost.len() / 2];
    if daily < i128::from(GB / 2) {
        return None;
    }
    let left = i128::from(days[days.len() - 1].free) / daily;
    u32::try_from(left).ok().filter(|left| *left <= 60)
}

fn file() -> PathBuf {
    settings::local_dir().join("machine.json")
}

fn kept(file: &Path) -> Kept {
    std::fs::read(file).ok().and_then(|text| serde_json::from_slice(&text).ok()).unwrap_or_default()
}

/// Notes what is free today. Returns whether that is news.
fn note(kept: &mut Kept, day: u64, free: u64) -> bool {
    // A clock that was set back begins anew.
    kept.days.retain(|known| known.day <= day);
    if kept.days.last().is_some_and(|last| last.day == day) {
        return false;
    }
    kept.days.push(Day { day, free });
    let over = kept.days.len().saturating_sub(DAYS);
    kept.days.drain(..over);
    true
}

fn today() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs() / 86_400
}

// ── What is asked for ────────────────────────────────────────────────────────

fn look() -> Machine {
    Machine {
        disks: here::disks(),
        full_in: full_in(&kept(&file()).days),
        battery: here::battery(),
        network: network(),
    }
}

/// How full the battery is, in percent; None without one.
pub fn level() -> Option<u8> {
    here::battery().map(|battery| battery.level)
}

/// Whether it runs on its battery. One without, or whose system doesn't say, doesn't.
pub fn on_battery() -> bool {
    here::battery().is_some_and(|battery| !battery.plugged)
}

/// What the computer has left; None when that couldn't be found out.
#[tauri::command]
pub async fn machine() -> Option<Machine> {
    // Each page waits for an answer before it asks again: a disk that is gone, and holds up whoever asks,
    // has them wait and nobody else.
    tauri::async_runtime::spawn_blocking(look).await.ok()
}

// ── What it says by itself ───────────────────────────────────────────────────

/// Under so many percent an agent that works is told of, and from there on up it is over.
const BATTERY_LOW: u8 = 15;
const BATTERY_FINE: u8 = 20;
const DISK_LOW: u64 = 5 * GB;
const DISK_FINE: u64 = 7 * GB;
/// How often it is looked at.
const EVERY: Duration = Duration::from_secs(180);

/// What there is too little of just now.
#[derive(Serialize, Clone, Copy, Debug, Default, PartialEq)]
pub struct Low {
    /// Percent left, while an agent works.
    battery: Option<u8>,
    /// Bytes free.
    disk: Option<u64>,
    /// Which of them is news: said once, until it was better in between.
    news: Option<&'static str>,
}

#[derive(Default)]
struct Watch {
    told_battery: bool,
    told_disk: bool,
}

impl Watch {
    /// `quiet` is asked only when there is something to say. That is news once it is over, if it is still so.
    fn look(&mut self, battery: Option<Battery>, works: bool, disk: Option<u64>, quiet: impl FnOnce() -> bool) -> Low {
        let level = battery.filter(|battery| !battery.plugged).map(|battery| battery.level);
        self.told_battery &= level.is_some_and(|level| level < BATTERY_FINE);
        self.told_disk &= disk.is_none_or(|free| free < DISK_FINE);
        let mut low = Low {
            battery: level.filter(|level| *level < BATTERY_LOW && works),
            disk: disk.filter(|free| *free < DISK_LOW),
            news: None,
        };
        // One thing at a time: the battery can't wait.
        let (told, news) = if low.battery.is_some() && !self.told_battery {
            (&mut self.told_battery, "battery")
        } else if low.disk.is_some() && !self.told_disk {
            (&mut self.told_disk, "disk")
        } else {
            return low;
        };
        if !quiet() {
            (*told, low.news) = (true, Some(news));
        }
        low
    }
}

static LOW: Mutex<Low> = Mutex::new(Low { battery: None, disk: None, news: None });

/// What there is too little of, for a page that has just been loaded.
#[tauri::command(async)]
pub fn machine_low() -> Low {
    let low = *LOW.lock().unwrap_or_else(PoisonError::into_inner);
    Low { news: None, ..low }
}

/// Whether so many bytes of memory are left for something that can wait. Where the system doesn't say, they are.
pub fn has_room(bytes: u64) -> bool {
    let Ok(mut system) = sysinfo::System::new() else { return true };
    system.refresh_memory();
    system.total_memory() == 0 || system.available_memory() >= bytes
}

/// Told to the island whenever that changes.
const CHANGED: &str = "machine-low";

/// Looks after both for as long as Nobi runs.
pub fn spawn(app: AppHandle) {
    let _ = std::thread::Builder::new().name("machine".into()).spawn(move || {
        let place = file();
        let mut kept = kept(&place);
        let mut watch = Watch { told_disk: kept.told_disk, ..Watch::default() };
        loop {
            // Not while Nobi starts, when everything else does.
            std::thread::sleep(EVERY);
            let disk = here::home_disk().map(|disk| disk.free);
            let quiet = || crate::quiet::reason(&crate::current(&app)).is_some();
            let low = watch.look(here::battery(), crate::awake::somebody_works(), disk, quiet);
            let noted = disk.is_some_and(|free| note(&mut kept, today(), free));
            if noted || kept.told_disk != watch.told_disk {
                kept.told_disk = watch.told_disk;
                let text = serde_json::to_vec(&kept).unwrap_or_default();
                if let Err(err) = settings::replace_private(&place, &text) {
                    log::line(format!("{} could not be written: {err}", place.display()));
                }
            }
            let mut last = LOW.lock().unwrap_or_else(PoisonError::into_inner);
            if low != *last {
                *last = low;
                drop(last);
                let _ = app.emit_to("island", CHANGED, low);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn days(free: &[u64]) -> Vec<Day> {
        free.iter().enumerate().map(|(i, gb)| Day { day: 20_000 + i as u64, free: gb * GB }).collect()
    }

    #[test]
    fn it_says_when_the_disk_is_full_only_where_it_goes_down_steadily() {
        assert_eq!(full_in(&days(&[80, 78, 76, 74, 72, 70, 68, 66])), Some(33));
        assert_eq!(full_in(&days(&[80, 78, 76, 74, 72, 70, 68])), None, "a week isn't over yet");
        assert_eq!(full_in(&days(&[90, 90, 90, 40, 40, 40, 40, 40, 40])), None, "one big download");
        assert_eq!(full_in(&days(&[80, 78, 76, 74, 90, 88, 86, 84, 82])), Some(41), "one big clean-up");
        assert_eq!(full_in(&days(&[900, 899, 898, 897, 896, 895, 894, 893])), None, "in years");
        let mut away = days(&[80, 78, 76, 74, 72, 70, 68, 60]);
        away[7].day += 3;
        assert_eq!(full_in(&away), Some(30), "over the weekend nobody was there");
    }

    #[test]
    fn a_day_has_one_number_and_a_month_thirty() {
        let mut kept = Kept::default();
        assert!(note(&mut kept, 100, 5) && !note(&mut kept, 100, 4));
        for day in 101..150 {
            assert!(note(&mut kept, day, day));
        }
        assert_eq!((kept.days.len(), kept.days[0].day, kept.days[29].day), (DAYS, 120, 149));
        assert!(note(&mut kept, 119, 1), "the clock was set back");
        assert_eq!(kept.days, [Day { day: 119, free: 1 }]);
        let read: Kept = serde_json::from_str(r#"{"days":[{"day":3,"free":4}]}"#).unwrap();
        assert_eq!((read.days.len(), read.told_disk), (1, false));
    }

    #[test]
    fn each_is_said_once_until_it_was_better_in_between() {
        let mut watch = Watch::default();
        let look = |watch: &mut Watch, battery, works, disk| watch.look(battery, works, disk, || false);
        let on = |level: u8| Some(Battery { level, plugged: false, minutes: None });
        let cable = Some(Battery { level: 9, plugged: true, minutes: None });
        let plenty = Some(90 * GB);
        assert_eq!(look(&mut watch, on(14), false, plenty), Low::default(), "nobody works");
        assert_eq!(
            look(&mut watch, on(14), true, plenty),
            Low { battery: Some(14), disk: None, news: Some("battery") }
        );
        assert_eq!(look(&mut watch, on(13), true, plenty), Low { battery: Some(13), disk: None, news: None });
        assert_eq!(look(&mut watch, cable, true, plenty), Low::default());
        assert_eq!(look(&mut watch, on(12), true, plenty).news, Some("battery"), "the cable was there in between");
        assert_eq!(look(&mut watch, on(12), true, Some(4 * GB)).news, Some("disk"));
        assert_eq!(look(&mut watch, None, true, Some(6 * GB)), Low::default(), "a little better");
        assert_eq!(look(&mut watch, None, true, Some(4 * GB)), Low { battery: None, disk: Some(4 * GB), news: None });
        assert_eq!(look(&mut watch, None, true, Some(8 * GB)), Low::default());
        assert_eq!(look(&mut watch, None, false, Some(4 * GB)).news, Some("disk"));
        assert_eq!(look(&mut watch, None, false, None), Low::default(), "nobody says how much is free");
        // Both at once: one after the other.
        let mut watch = Watch::default();
        assert_eq!(look(&mut watch, on(9), true, Some(GB)).news, Some("battery"));
        assert_eq!(look(&mut watch, on(9), true, Some(GB)).news, Some("disk"));
        assert_eq!(look(&mut watch, on(9), true, Some(GB)).news, None);
        // In a call, a film or a quiet hour it waits, and is news after that if it is still so.
        let mut watch = Watch::default();
        assert_eq!(watch.look(on(9), true, plenty, || true), Low { battery: Some(9), disk: None, news: None });
        assert_eq!(watch.look(on(8), true, plenty, || false).news, Some("battery"));
        let asked = || panic!("nobody is asked whether it is quiet with nothing to say");
        assert_eq!(watch.look(on(8), true, plenty, asked).news, None, "it has been said");
        assert_eq!(watch.look(cable, true, plenty, asked), Low::default());
    }

    #[test]
    fn speed_is_what_went_through_since_the_last_look() {
        let begin = Instant::now();
        let at = |seconds: u64, which: &str, down: u64, up: u64| {
            speed(begin + Duration::from_secs(seconds), Some((which.into(), down, up)))
        };
        assert_eq!(at(0, "wlan0", 1_000, 10), (None, None));
        assert_eq!(at(2, "wlan0", 5_000, 30), (Some(2_000), Some(10)));
        assert_eq!(at(4, "eth0", 9_000, 90), (None, None), "another one");
        assert_eq!(at(6, "eth0", 8_000, 190), (None, Some(50)), "a counter that began anew");
        assert_eq!(at(600, "eth0", 9_000, 200), (None, None), "that was long ago");
        assert_eq!(speed(begin, None), (None, None));
    }

    #[test]
    fn this_computer_says_what_it_has() {
        let home = here::home_disk().expect("a disk to live on");
        assert!(home.total > 0 && home.free <= home.total && home.name.is_empty());
        let machine = look();
        assert!(machine.disks.first().is_some_and(|disk| disk.name.is_empty()), "{machine:?}");
        assert!(machine.disks[1..].iter().all(|disk| !disk.name.is_empty() && disk.total > 0), "{machine:?}");
        assert!(machine.battery.is_none_or(|battery| battery.level <= 100));
    }
}
