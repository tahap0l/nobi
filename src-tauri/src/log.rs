// Small append-only log, nobi.log in Nobi's data folder
// (%LOCALAPPDATA%\Nobi on Windows, ~/Library/Application Support/Nobi on
// macOS, ~/.local/share/nobi on Linux). Nothing leaves the machine. On Linux
// and macOS the folder and the file are the user's alone (0700 / 0600): the log
// names projects and paths. Where the file system cannot keep them private, the
// log is still written and says so (`settings::tighten`); where it cannot be
// written at all, the line goes to stderr, so a failure is never silent.

use std::io::Write;
use std::path::Path;
use std::sync::{Mutex, PoisonError};

use crate::settings;

/// One line at a time, the size check and the fresh start included: lines come
/// from many threads (a relay connection each, the windows, the hotkeys, the
/// click guard), and a fresh start must not delete a file another thread has
/// just opened. Never log while holding it.
static LOCK: Mutex<()> = Mutex::new(());

/// Past this size the log starts afresh, so it never grows for good.
const MAX_LEN: u64 = 1_000_000;

pub fn line(message: impl AsRef<str>) {
    let stamp = crate::sys::local_time().stamp();
    let message = message.as_ref();
    let dir = settings::local_dir();
    let _in_turn = LOCK.lock().unwrap_or_else(PoisonError::into_inner);
    let written = settings::private_dir(&dir).and_then(|()| {
        append(&dir.join("nobi.log"), || {
            // Notes about files that could not be made private, the log's own
            // included: they go in after the line that found them.
            let mut text = format!("{stamp} {message}\n");
            for note in settings::take_loose() {
                text.push_str(&format!("{stamp} {note}\n"));
            }
            text
        })
    });
    if let Err(err) = written {
        eprintln!("{stamp} {message} (nobi.log could not be written: {err})");
        for note in settings::take_loose() {
            eprintln!("{stamp} {note}");
        }
    }
}

/// Appends `text()` to the log at `path` in one write, so a line is never cut
/// into by another, whichever thread or process writes. Starts the file afresh
/// first when it has grown past MAX_LEN. Called with LOCK held.
fn append(path: &Path, text: impl FnOnce() -> String) -> std::io::Result<()> {
    if std::fs::metadata(path).map(|m| m.len() > MAX_LEN).unwrap_or(false) {
        let _ = std::fs::remove_file(path);
    }
    let mut file = open(path)?;
    file.write_all(text().as_bytes())
}

/// Opens the log for appending, owner-only on Linux and macOS — including a log
/// an older version created with the default mode.
fn open(path: &Path) -> std::io::Result<std::fs::File> {
    let mut options = std::fs::OpenOptions::new();
    options.create(true).append(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let file = options.open(path)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let meta = file.metadata()?;
        settings::tighten(path, &meta, || file.set_permissions(std::fs::Permissions::from_mode(0o600)))?;
    }
    Ok(file)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("nobi-log-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// The way `line` writes: with the lock, one write per call.
    fn write(path: &Path, text: String) {
        let _in_turn = LOCK.lock().unwrap_or_else(PoisonError::into_inner);
        append(path, || text).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn the_log_is_private_even_when_an_older_version_made_it() {
        use std::os::unix::fs::PermissionsExt;
        let dir = scratch("private");
        let path = dir.join("nobi.log");
        std::fs::write(&path, b"old\n").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).unwrap();
        super::open(&path).unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        let fresh = dir.join("new.log");
        super::open(&fresh).unwrap();
        assert_eq!(std::fs::metadata(&fresh).unwrap().permissions().mode() & 0o777, 0o600);
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Lines from many threads at once come out whole, none lost.
    #[test]
    fn lines_from_many_threads_stay_whole() {
        let dir = scratch("threads");
        let path = dir.join("nobi.log");
        std::thread::scope(|s| {
            for t in 0..8 {
                let path = &path;
                s.spawn(move || {
                    for i in 0..500 {
                        write(path, format!("2026-01-01 00:00:00 thread {t} line {i} {}\n", "x".repeat(i % 40)));
                    }
                });
            }
        });
        let log = std::fs::read_to_string(&path).unwrap();
        let lines: Vec<&str> = log.lines().collect();
        assert_eq!(lines.len(), 8 * 500);
        for l in &lines {
            let rest = l.strip_prefix("2026-01-01 00:00:00 thread ").unwrap_or_else(|| panic!("cut into: {l:?}"));
            let words: Vec<&str> = rest.split(' ').collect();
            assert_eq!(words.len(), 4, "{l:?}");
            let i: usize = words[2].parse().unwrap();
            assert_eq!(words[1], "line");
            assert_eq!(words[3], "x".repeat(i % 40), "{l:?}");
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    /// A fresh start past the size limit loses no line written at the same time.
    #[test]
    fn a_fresh_start_loses_no_line_written_meanwhile() {
        let dir = scratch("reset");
        let path = dir.join("nobi.log");
        std::fs::write(&path, vec![b'.'; MAX_LEN as usize + 1]).unwrap();
        let start = std::sync::Barrier::new(4);
        std::thread::scope(|s| {
            for t in 0..4 {
                let (path, start) = (&path, &start);
                s.spawn(move || {
                    start.wait();
                    write(path, format!("stamp line {t}\n"));
                });
            }
        });
        let log = std::fs::read_to_string(&path).unwrap();
        for t in 0..4 {
            assert!(log.contains(&format!("stamp line {t}\n")), "line {t} is there: {log:?}");
        }
        assert!(log.len() < 100, "the old log went");
        let _ = std::fs::remove_dir_all(dir);
    }
}
