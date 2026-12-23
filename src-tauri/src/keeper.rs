//! Writes settings.json on a thread of its own. The windows, the tray and the
//! menus all hang on the main thread, and a disk may take its time (a scanner
//! that looks at every file, a drive that has to spin up): nothing on the
//! screen waits for it.
//!
//! What is written is always what the preferences are at that moment, so the
//! file never ends up older than memory, and changes that come in a burst go
//! into one write.

use std::sync::{mpsc, Mutex, PoisonError};
use std::time::Duration;

use tauri::{AppHandle, Emitter};

use crate::{log, settings};

/// How a write went; `Err` as the settings window understands it (`save_failed: …`, `settings_unreadable`).
type Written = Result<(), String>;

/// Something changed; whoever waits for the write leaves an address.
type Change = Option<mpsc::Sender<Written>>;

static LINE: Mutex<Option<mpsc::Sender<Change>>> = Mutex::new(None);

/// The preferences changed: they are written soon, and nobody waits.
pub fn changed(app: &AppHandle) {
    tell(app, None);
}

/// Waits until everything changed so far is written. Beside the main thread:
/// the one exception is `finish`.
pub fn written(app: &AppHandle) -> Written {
    let (tx, rx) = mpsc::channel();
    tell(app, Some(tx));
    rx.recv().unwrap_or_else(|_| Err("save_failed: the writer is gone".into()))
}

/// Nobi is about to end: the last changes go to the disk first.
pub fn finish(app: &AppHandle) {
    let (tx, rx) = mpsc::channel();
    tell(app, Some(tx));
    let _ = rx.recv_timeout(Duration::from_secs(3));
}

fn tell(app: &AppHandle, change: Change) {
    let mut line = LINE.lock().unwrap_or_else(PoisonError::into_inner);
    let change = match line.as_ref() {
        Some(tx) => match tx.send(change) {
            Ok(()) => return,
            Err(mpsc::SendError(change)) => change,
        },
        None => change,
    };
    let (tx, rx) = mpsc::channel();
    let handle = app.clone();
    let started = std::thread::Builder::new().name("nobi-settings".into()).spawn(move || keep(&rx, || write(&handle)));
    if started.is_ok() {
        let _ = tx.send(change);
        *line = Some(tx);
    } else {
        // No thread to be had: here and now.
        drop(line);
        answer(change, &write(app));
    }
}

/// Told to the island when a change could not be saved: it stands until Nobi ends, and is gone then.
const NOT_KEPT: &str = "settings-not-kept";

fn write(app: &AppHandle) -> Written {
    settings::save(&crate::current(app)).map_err(|err| {
        log::line(format!("could not save settings: {err}"));
        let _ = app.emit_to(crate::island::WINDOW_LABEL, NOT_KEPT, ());
        err.code()
    })
}

fn answer(change: Change, written: &Written) {
    if let Some(tx) = change {
        let _ = tx.send(written.clone());
    }
}

/// One write for every change that is waiting, and an answer to each who asked for one.
fn keep(changes: &mpsc::Receiver<Change>, write: impl Fn() -> Written) {
    while let Ok(first) = changes.recv() {
        let waiting: Vec<Change> = std::iter::once(first).chain(changes.try_iter()).collect();
        let written = write();
        for change in waiting {
            answer(change, &written);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::Cell;

    #[test]
    fn a_burst_is_one_write_and_everybody_hears_of_it() {
        let (tx, rx) = mpsc::channel();
        let ask = || {
            let (to, from) = mpsc::channel();
            tx.send(Some(to)).unwrap();
            from
        };
        let first = ask();
        tx.send(None).unwrap();
        let second = ask();
        drop(tx);
        let writes = Cell::new(0);
        keep(&rx, || {
            writes.set(writes.get() + 1);
            Err("save_failed: disk full".into())
        });
        assert_eq!(writes.get(), 1);
        for asked in [first, second] {
            assert_eq!(asked.recv().unwrap(), Err("save_failed: disk full".to_string()));
        }
    }

    /// Whoever asks while a write is on its way is told of the next one: their
    /// change may not have been in the first.
    #[test]
    fn a_change_during_a_write_gets_a_write_of_its_own() {
        let (tx, rx) = mpsc::channel::<Change>();
        tx.send(None).unwrap();
        let late = Cell::new(Some(tx));
        let writes = Cell::new(0);
        let (to, from) = mpsc::channel();
        let to = Cell::new(Some(to));
        keep(&rx, || {
            if let Some(tx) = late.take() {
                tx.send(to.take()).unwrap();
            }
            writes.set(writes.get() + 1);
            Ok(())
        });
        assert_eq!(writes.get(), 2);
        assert_eq!(from.recv().unwrap(), Ok(()));
    }
}
