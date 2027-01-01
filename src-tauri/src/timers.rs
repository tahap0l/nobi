//! Timers: so long from now, to the second. "Tea, 4 minutes."
//!
//! They are set from the mascot's bubble and from the island, and live here, so that they run on
//! while no page is awake. They are kept in `timers.json`, so that they are still there after a
//! restart; one that ran out while Nobi was closed is said as soon as it is back.
//!
//! A timer is the user's own alarm: it rings in quiet hours too, and again until somebody answers it,
//! three times at most. One thread waits for the next one, and sleeps for good while there is none. It
//! looks at the clock at least twice a minute while it waits: a computer that slept, or whose clock was
//! set, must not make it late.

use std::path::{Path, PathBuf};
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tauri_plugin_notification::NotificationExt;

use crate::i18n::pick;
use crate::{log, settings};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Timer {
    pub id: String,
    /// What it is for; may be empty.
    #[serde(default)]
    pub text: String,
    /// When it rings, in milliseconds since 1970.
    pub at: u64,
    /// How long it was set for, in milliseconds.
    pub length: u64,
}

const MAX_TIMERS: usize = 20;
const MAX_TEXT: usize = 120;
const LONGEST: u64 = 7 * 24 * 3_600_000;
/// One that ran out while Nobi was closed is said up to so long after.
const LATE: u64 = 12 * 3_600_000;
/// While it waits, it looks at the clock this often.
const LOOK: Duration = Duration::from_secs(25);
/// So often it rings, and so far apart: the mascot's words with their buttons stand a little longer (src/talk/main.ts).
const RINGS: u8 = 3;
const APART: u64 = 10_000;
/// One that ran out so long ago was missed: Nobi was closed, or the computer slept. It is said, and rings once.
const MISSED: u64 = 90_000;
/// What `timer_set` answers when there is no room left.
pub(crate) const FULL: &str = "timers_full";

/// One that has run out, until it is answered or has rung often enough.
struct Unheard {
    timer: Timer,
    left: u8,
    next: u64,
}

static ALL: Mutex<Option<Vec<Timer>>> = Mutex::new(None);
static CHANGED: Condvar = Condvar::new();
static UNHEARD: Mutex<Vec<Unheard>> = Mutex::new(Vec::new());

fn path() -> PathBuf {
    settings::local_dir().join("timers.json")
}

fn now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn load(path: &Path, now: u64) -> Vec<Timer> {
    let Some(bytes) = crate::sys::read_at_most(path, 64 * 1024) else { return Vec::new() };
    let mut all: Vec<Timer> = serde_json::from_slice(&bytes).unwrap_or_default();
    all.retain(|t| !t.id.is_empty() && t.at + LATE > now && t.at <= now + LONGEST && t.length <= LONGEST);
    all.truncate(MAX_TIMERS);
    all
}

fn save(all: &[Timer]) {
    let bytes = serde_json::to_vec(all).unwrap_or_default();
    if let Err(err) = settings::replace_private(&path(), &bytes) {
        log::line(format!("timers: timers.json could not be written: {err}"));
    }
}

fn all() -> MutexGuard<'static, Option<Vec<Timer>>> {
    let mut all = ALL.lock().unwrap_or_else(PoisonError::into_inner);
    if all.is_none() {
        *all = Some(load(&path(), now()));
    }
    all
}

/// Takes out what has run out by `now`, the earliest first, and says how long until the next one.
fn due(all: &mut Vec<Timer>, now: u64) -> (Vec<Timer>, Option<Duration>) {
    all.sort_by_key(|t| t.at);
    let over = all.iter().take_while(|t| t.at <= now).count();
    let rings: Vec<Timer> = all.drain(..over).collect();
    (rings, all.first().map(|t| Duration::from_millis(t.at - now)))
}

fn unheard() -> MutexGuard<'static, Vec<Unheard>> {
    UNHEARD.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Unheard {
    fn new(timer: &Timer, now: u64) -> Self {
        Self { timer: timer.clone(), left: if timer.at + MISSED < now { 1 } else { RINGS }, next: now }
    }
}

/// Those that ring by `now`, and how long until one rings again.
fn ringing(unheard: &mut Vec<Unheard>, now: u64) -> (Vec<Timer>, Option<Duration>) {
    let mut rings = Vec::new();
    for one in unheard.iter_mut().filter(|one| one.next <= now) {
        rings.push(one.timer.clone());
        (one.left, one.next) = (one.left - 1, now + APART);
    }
    unheard.retain(|one| one.left > 0);
    let next = unheard.iter().map(|one| one.next).min();
    (rings, next.map(|at| Duration::from_millis(at - now)))
}

/// Text as it is shown: one line, no control characters.
fn clean(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ").chars().filter(|c| !c.is_control()).take(MAX_TEXT).collect()
}

fn told(app: &AppHandle, all: &[Timer]) -> Vec<Timer> {
    let _ = app.emit("timers-changed", all);
    all.to_vec()
}

/// All that run, the next one first.
#[tauri::command(async)]
pub fn timers() -> Vec<Timer> {
    let mut all = all();
    let all = all.get_or_insert_default();
    all.sort_by_key(|t| t.at);
    all.clone()
}

/// A new one, `ms` from now. Answers with all of them, or `timers_full`.
#[tauri::command(async)]
pub fn timer_set(app: AppHandle, text: String, ms: f64) -> Result<Vec<Timer>, String> {
    let length = if ms.is_finite() { (ms.max(1000.0) as u64).min(LONGEST) } else { return Err("bad_length".into()) };
    let mut guard = all();
    let all = guard.get_or_insert_default();
    if all.len() >= MAX_TIMERS {
        return Err(FULL.into());
    }
    let at = now() + length;
    let mut bytes = [0u8; 8];
    let _ = getrandom::fill(&mut bytes);
    all.push(Timer { id: format!("{:016x}", u64::from_le_bytes(bytes)), text: clean(&text), at, length });
    all.sort_by_key(|t| t.at);
    save(all);
    let now = told(&app, all);
    CHANGED.notify_all();
    Ok(now)
}

/// Away with it. Answers with the ones that are left.
#[tauri::command(async)]
pub fn timer_stop(app: AppHandle, id: String) -> Vec<Timer> {
    let mut guard = all();
    let all = guard.get_or_insert_default();
    let before = all.len();
    all.retain(|t| t.id != id);
    if all.len() != before {
        save(all);
        CHANGED.notify_all();
    }
    told(&app, all)
}

/// Somebody has heard it: it rings no more.
#[tauri::command(async)]
pub fn timer_over(app: AppHandle, id: String) {
    unheard().retain(|one| one.timer.id != id);
    // The mascot holds its hourglass up until then.
    let _ = app.emit_to(crate::buddy::LABEL, "timer-heard", ());
}

/// Waits for them for as long as Nobi runs.
pub fn spawn(app: AppHandle) {
    let _ = std::thread::Builder::new().name("timers".into()).spawn(move || {
        let mut guard = all();
        loop {
            let list = guard.get_or_insert_default();
            let (rings, wait) = due(list, now());
            if !rings.is_empty() {
                save(list);
                told(&app, list);
                drop(guard);
                for timer in &rings {
                    ring(&app, timer);
                }
                guard = all();
                continue;
            }
            let (rings, again) = ringing(&mut unheard(), now());
            for timer in &rings {
                let _ = app.emit("timer-rings", timer);
            }
            guard = match [wait, again].into_iter().flatten().min() {
                Some(wait) => CHANGED.wait_timeout(guard, wait.min(LOOK)).unwrap_or_else(PoisonError::into_inner).0,
                None => CHANGED.wait(guard).unwrap_or_else(PoisonError::into_inner),
            };
        }
    });
}

/// It has run out: the island rings, the mascot says it, and a notification reaches who is away from both.
fn ring(app: &AppHandle, timer: &Timer) {
    unheard().push(Unheard::new(timer, now()));
    crate::talk::say(app, "timer", &serde_json::to_string(timer).unwrap_or_default());
    if !crate::current(app).toast_enabled {
        return;
    }
    let title = pick("Time's up", "Süre doldu");
    let body = crate::redact::redact(&timer.text);
    #[cfg(target_os = "linux")]
    let body = if crate::sys::notifications_read_markup() { crate::sys::escape_markup(&body) } else { body };
    let _ = app.notification().builder().title(title).body(body).show();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn timer(id: &str, at: u64) -> Timer {
        Timer { id: id.into(), text: String::new(), at, length: 60_000 }
    }
    fn ids(all: &[Timer]) -> Vec<&str> {
        all.iter().map(|t| t.id.as_str()).collect()
    }

    #[test]
    fn it_rings_three_times_until_it_is_answered() {
        let (at, second) = (1_000_000, Duration::from_secs(1));
        let mut all = vec![Unheard::new(&timer("tea", at), at + 20), Unheard::new(&timer("eggs", at), at + 20)];
        let look = |all: &mut Vec<Unheard>, after: u64| {
            let (rings, wait) = ringing(all, at + 20 + after);
            (rings.len(), wait)
        };
        assert_eq!(look(&mut all, 0), (2, Some(10 * second)));
        assert_eq!(look(&mut all, 4_000), (0, Some(6 * second)), "a look in between rings nothing");
        all.retain(|one| one.timer.id != "eggs");
        assert_eq!(look(&mut all, 10_000), (1, Some(10 * second)), "the one somebody has answered is silent");
        assert_eq!(look(&mut all, 20_500), (1, None));
        assert_eq!(look(&mut all, 60_000), (0, None));
    }

    #[test]
    fn one_that_was_missed_rings_once() {
        let mut all = vec![Unheard::new(&timer("a", 1_000), 1_000 + MISSED + 1)];
        assert_eq!(ringing(&mut all, 2_000_000), (vec![timer("a", 1_000)], None));
    }

    #[test]
    fn what_has_run_out_rings_once_and_the_next_one_is_waited_for() {
        let mut all = vec![timer("c", 9_000), timer("a", 1_000), timer("b", 2_000)];
        let (rings, wait) = due(&mut all, 2_000);
        assert_eq!(ids(&rings), ["a", "b"]);
        assert_eq!((ids(&all), wait), (vec!["c"], Some(Duration::from_secs(7))));
        let (rings, wait) = due(&mut all, 2_001);
        assert_eq!((rings.len(), wait), (0, Some(Duration::from_millis(6_999))));
        let (rings, wait) = due(&mut all, 20_000);
        assert_eq!((ids(&rings), wait), (vec!["c"], None), "nothing is left to wait for");
    }

    #[test]
    fn a_file_gives_back_what_may_still_matter() {
        let dir = std::env::temp_dir().join(format!("nobi-timers-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("timers.json");
        assert!(load(&file, 0).is_empty(), "no file, no timers");
        let now = 100 * 24 * 3_600_000;
        let all = vec![
            timer("coming", now + 5_000),
            timer("just-missed", now - 60_000),
            timer("yesterday", now - LATE - 1),
            timer("next-year", now + 2 * LONGEST),
        ];
        std::fs::write(&file, serde_json::to_vec(&all).unwrap()).unwrap();
        assert_eq!(ids(&load(&file, now)), ["coming", "just-missed"]);
        std::fs::write(&file, b"{ not a list").unwrap();
        assert!(load(&file, now).is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_name_is_one_plain_line() {
        assert_eq!(clean("  tea \n and\tcake\u{7}"), "tea and cake");
        assert_eq!(clean(&"ü".repeat(500)).chars().count(), MAX_TEXT);
    }
}
