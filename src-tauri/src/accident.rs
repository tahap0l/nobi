//! What is left when Nobi ends by accident: a line in the log, and Nobi again.
//!
//! The shipped build ends at the first panic, in whatever thread. Without the owl every
//! request goes to the terminal and the brake is off for every agent, and nobody is told: so
//! the panic hook writes down where it was, starts Nobi again, and the island says so. Not
//! twice within a minute: a Nobi that ends as it starts would go on for ever.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::{log, settings, sys};

/// Where the last accident is kept: when it was.
const NOTE: &str = "accident.txt";
/// Set for the Nobi that starts in place of the one that ended: its process, which has to be gone
/// first, or the new one would take it for the one that is running.
const AFTER: &str = "NOBI_AFTER";
const NOT_AGAIN_WITHIN: u64 = 60;
/// An accident is news for this long, in seconds.
const NEWS_FOR: u64 = 10 * 60;

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

fn note() -> PathBuf {
    settings::local_dir().join(NOTE)
}

/// When the last accident was, in seconds.
fn last(note: &Path) -> Option<u64> {
    std::fs::read_to_string(note).ok()?.trim().parse().ok()
}

/// Whether Nobi may be started again after an accident at `now`.
fn once_more(last: Option<u64>, now: u64) -> bool {
    last.is_none_or(|then| now.saturating_sub(then) >= NOT_AGAIN_WITHIN || then > now)
}

/// First thing in the process: from here on a panic leaves a trace.
pub fn watch() {
    if let Some(before) = std::env::var(AFTER).ok().and_then(|pid| pid.parse().ok()) {
        std::env::remove_var(AFTER);
        for _ in 0..50 {
            if !crate::pulse::alive(before) {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
    std::panic::set_hook(Box::new(|info| {
        static ONCE: AtomicBool = AtomicBool::new(false);
        let thread = std::thread::current();
        log::last(&format!("PANIC in {}: {info}", thread.name().unwrap_or("a thread")));
        // A debug build goes on after it, as does every thread but this one.
        if cfg!(panic = "abort") && !ONCE.swap(true, Ordering::Relaxed) {
            start_again();
        }
    }));
}

fn start_again() {
    let (note, now) = (note(), now());
    let again = once_more(last(&note), now);
    let _ = settings::replace_private(&note, now.to_string().as_bytes());
    if !again {
        log::last("the second time within a minute: Nobi is not started again");
        return;
    }
    // An AppImage's own program lies in a folder that goes with this process.
    let image = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|image| image.is_file());
    let Some(program) = image.or_else(|| std::env::current_exe().ok()) else { return };
    let started = sys::spawn_detached(sys::command(&program).env(AFTER, std::process::id().to_string()));
    log::last(&match started {
        Ok(_) => "Nobi is started again".to_string(),
        Err(err) => format!("Nobi could not be started again: {err}"),
    });
}

/// When Nobi ended by accident, in milliseconds, if that was just before this start. Once.
pub fn news() -> Option<u64> {
    static TOLD: AtomicBool = AtomicBool::new(false);
    let at = last(&note()).filter(|at| now().saturating_sub(*at) < NEWS_FOR)?;
    (!TOLD.swap(true, Ordering::Relaxed)).then_some(at * 1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_gets_up_again_but_not_for_ever() {
        assert!(once_more(None, 1000));
        assert!(!once_more(Some(990), 1000), "it ends as it starts");
        assert!(once_more(Some(900), 1000));
        assert!(once_more(Some(5000), 1000), "a clock that was set back says nothing");
    }

    #[test]
    fn a_note_that_is_no_time_is_none() {
        let dir = std::env::temp_dir().join(format!("nobi-accident-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(NOTE);
        assert_eq!(last(&file), None);
        std::fs::write(&file, "1766400000\n").unwrap();
        assert_eq!(last(&file), Some(1_766_400_000));
        std::fs::write(&file, "yesterday").unwrap();
        assert_eq!(last(&file), None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
