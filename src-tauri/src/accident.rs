//! What is left when Nobi ends by accident: a line in the log, and Nobi again.
//!
//! The shipped build ends at the first panic, in whatever thread. Without the owl every
//! request goes to the terminal and the brake is off for every agent, and nobody is told: so
//! the panic hook writes down where it was, starts Nobi again, and the island says so. Not
//! twice within a minute, nor more than a few times an hour: a Nobi that ends as it starts,
//! or a while after, would go on for ever.

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crate::{log, settings, sys};

/// Where the accidents of the last hour are kept: when each was, a line each.
const NOTE: &str = "accident.txt";
/// Set for the Nobi that starts in place of the one that ended: its process, which has to be gone
/// first, or the new one would take it for the one that is running.
const AFTER: &str = "NOBI_AFTER";
const NOT_AGAIN_WITHIN: u64 = 60;
const AN_HOUR: u64 = 60 * 60;
const AT_MOST: usize = 5;
/// An accident is news for this long, in seconds.
const NEWS_FOR: u64 = 10 * 60;
/// So long the one that ended may take to be gone: something may be collecting what is left of it.
const GONE_WITHIN: Duration = Duration::from_secs(60);

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

fn note() -> PathBuf {
    settings::local_dir().join(NOTE)
}

/// When the accidents of the last hour were, in seconds, the last one last. One that is still to
/// come says nothing: the clock was set back.
fn times(note: &Path, now: u64) -> Vec<u64> {
    let text = std::fs::read_to_string(note).unwrap_or_default();
    let all = text.lines().filter_map(|line| line.trim().parse().ok());
    all.filter(|at| *at <= now && now - at < AN_HOUR).collect()
}

/// Whether Nobi may be started again after an accident at `now`, with these before it.
fn once_more(before: &[u64], now: u64) -> bool {
    before.len() < AT_MOST && before.iter().all(|then| now.saturating_sub(*then) >= NOT_AGAIN_WITHIN)
}

/// First thing in the process: from here on a panic leaves a trace.
pub fn watch() {
    if let Some(before) = std::env::var(AFTER).ok().and_then(|pid| pid.parse().ok()) {
        std::env::remove_var(AFTER);
        let since = Instant::now();
        while crate::pulse::alive(before) && since.elapsed() < GONE_WITHIN {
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
    let mut times = times(&note, now);
    let again = once_more(&times, now);
    times.push(now);
    let text: String = times.iter().map(|at| format!("{at}\n")).collect();
    // Without the note the next one would take its own accident for the first, and so on for ever.
    if let Err(err) = settings::replace_private(&note, text.as_bytes()) {
        log::last(&format!("Nobi is not started again: that could not be written down: {err}"));
        return;
    }
    if !again {
        log::last("too many accidents in too short a time: Nobi is not started again");
        return;
    }
    // An AppImage's own program lies in a folder that goes with this process.
    let image = std::env::var_os("APPIMAGE").map(PathBuf::from).filter(|image| image.is_file());
    let Some(program) = image.or_else(|| std::env::current_exe().ok()) else { return };
    let mut next = sys::command(&program);
    next.env(AFTER, std::process::id().to_string());
    next.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    // launchd, which started a Nobi that starts at login on a Mac, ends what is left of the group with it.
    #[cfg(unix)]
    std::os::unix::process::CommandExt::process_group(&mut next, 0);
    match next.spawn() {
        Ok(_) => {
            log::last("Nobi is started again");
            end();
        }
        Err(err) => log::last(&format!("Nobi could not be started again: {err}")),
    }
}

/// The end, here and now. Aborted, the process would go to whoever collects what crashes, and stay for as
/// long as that takes, with all that says that a Nobi is running.
fn end() -> ! {
    const PANICKED: u8 = 101;
    // SAFETY: nothing is handed over, and nothing of ours runs after it.
    #[cfg(unix)]
    unsafe {
        libc::_exit(i32::from(PANICKED))
    }
    #[cfg(windows)]
    {
        use windows::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
        // SAFETY: the pseudo handle of this very process.
        let _ = unsafe { TerminateProcess(GetCurrentProcess(), u32::from(PANICKED)) };
        std::process::abort()
    }
}

/// When Nobi ended by accident, in milliseconds, if that was just before this start. Once.
pub fn news() -> Option<u64> {
    static TOLD: AtomicBool = AtomicBool::new(false);
    let now = now();
    let at = times(&note(), now).pop().filter(|at| now - at < NEWS_FOR)?;
    (!TOLD.swap(true, Ordering::Relaxed)).then_some(at * 1000)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_gets_up_again_but_not_for_ever() {
        assert!(once_more(&[], 1000));
        assert!(!once_more(&[990], 1000), "it ends as it starts");
        assert!(once_more(&[900], 1000));
        assert!(!once_more(&[100, 990, 200], 1000), "whatever order they stand in");
        // Something goes wrong a minute and a half after every start.
        let mut before = Vec::new();
        let ends = (1..100).map(|i| i * 90).find(|now| !once_more(&before, *now) || (before.push(*now), false).1);
        assert_eq!((ends, before.len()), (Some(6 * 90), AT_MOST));
    }

    #[test]
    fn the_note_keeps_the_last_hour() {
        let dir = std::env::temp_dir().join(format!("nobi-accident-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(NOTE);
        let now = 1_766_400_000;
        assert_eq!(times(&file, now), Vec::<u64>::new());
        std::fs::write(&file, format!("{}\n{}\nyesterday\n{}\n{}\n", now - 7200, now - 1800, now, now + 60)).unwrap();
        assert_eq!(times(&file, now), [now - 1800, now], "and nothing that is still to come");
        std::fs::write(&file, "yesterday").unwrap();
        assert_eq!(times(&file, now), Vec::<u64>::new());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
